import { Actor, log } from "apify";
import type { ActorInput, FoodAlertRecord, RawFsaAlert } from "./types.js";
import { DEFAULT_USER_AGENT, matchesFilters, normalizeDateToIso, normalizeFsaAlert, safeCharge } from "./utils.js";

const API_BASE = "https://data.food.gov.uk/food-alerts/id";
const PUSH_BATCH_SIZE = 25;

interface FsaApiResponse {
  items?: RawFsaAlert[];
}

await Actor.init();

try {
  const input = (await Actor.getInput<ActorInput>()) ?? {};
  const maxItems = Math.max(1, Math.min(500, input.maxItems ?? 60));
  const sinceDateRaw = input.sinceDate?.trim() || "2026-01-01";
  const sinceIso = normalizeDateToIso(sinceDateRaw) ?? "2026-01-01T00:00:00.000Z";
  const scrapedAt = new Date().toISOString();

  log.info("Starting UK FSA Food Alerts & Allergen Recalls Monitor", {
    maxItems,
    sinceDate: sinceDateRaw,
    alertTypes: input.alertTypes ?? [],
    allergens: input.allergens ?? [],
    keywords: input.keywords ?? [],
  });

  await safeCharge("run-start", 1);

  const fetchLimit = Math.min(500, Math.max(150, maxItems * 3));
  const url = `${API_BASE}?since=${encodeURIComponent(sinceIso)}&_limit=${fetchLimit}`;
  const response = await fetch(url, {
    headers: {
      "User-Agent": DEFAULT_USER_AGENT,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`UK FSA API returned HTTP ${response.status}: ${response.statusText}`);
  }

  const payload = (await response.json()) as FsaApiResponse;
  const rawItems = Array.isArray(payload.items) ? payload.items : [];

  const normalizedAll: FoodAlertRecord[] = [];
  const seenIds = new Set<string>();

  for (const raw of rawItems) {
    const rec = normalizeFsaAlert(raw, scrapedAt);
    if (!rec) continue;
    if (seenIds.has(rec.recordId)) continue;
    if (!matchesFilters(rec, input)) continue;
    seenIds.add(rec.recordId);
    normalizedAll.push(rec);
  }

  // Sort newest first by createdDate then modifiedDate
  normalizedAll.sort((a, b) => {
    const da = a.createdDate ?? a.modifiedDate ?? "";
    const db = b.createdDate ?? b.modifiedDate ?? "";
    return db.localeCompare(da);
  });

  const collected = normalizedAll.slice(0, maxItems);

  for (let i = 0; i < collected.length; i += PUSH_BATCH_SIZE) {
    const batch = collected.slice(i, i + PUSH_BATCH_SIZE);
    await Actor.pushData(batch);
    await safeCharge("food-alert", batch.length);
  }

  const alertTypeCounts: Record<string, number> = {};
  for (const r of collected) {
    alertTypeCounts[r.alertType] = (alertTypeCounts[r.alertType] ?? 0) + 1;
  }

  const summary = {
    actor: "uk-food-allergen-recalls-monitor",
    scrapedAt,
    fetchedRawCount: rawItems.length,
    matchedCount: normalizedAll.length,
    emittedCount: collected.length,
    alertTypeBreakdown: alertTypeCounts,
    filters: {
      alertTypes: input.alertTypes ?? [],
      allergens: input.allergens ?? [],
      keywords: input.keywords ?? [],
      sinceDate: sinceDateRaw,
      maxItems,
    },
  };

  await Actor.setValue("RUN_SUMMARY", summary);
  log.info("UK FSA Food Alerts Monitor run complete", {
    fetchedRawCount: rawItems.length,
    emittedCount: collected.length,
    alertTypeBreakdown: alertTypeCounts,
  });

  await Actor.exit();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  log.error("UK FSA Food Alerts Monitor failed", { error: message });
  await Actor.fail(message);
}
