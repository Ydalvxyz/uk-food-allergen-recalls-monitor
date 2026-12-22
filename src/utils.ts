import { createHash } from "node:crypto";
import { Actor, log } from "apify";
import type { ActorInput, FoodAlertRecord, RawFsaAlert } from "./types.js";

export const DEFAULT_USER_AGENT =
  "OrbitGuardLabs-UkFoodAlertsMonitor/0.1 (+https://orbitguard-labs.example; Apify Actor)";

export function cleanNullable(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeDateToIso(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return `${cleaned}T00:00:00.000Z`;
  }
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function computeRecordId(source: string, uniqueKey: string): string {
  const digest = createHash("sha256").update(`${source}:${uniqueKey}`).digest("hex").slice(0, 16);
  return `${source}-${digest}`;
}

export function extractAlertType(rawType: string[] | string | undefined, notation: string): string {
  const list = Array.isArray(rawType) ? rawType : rawType ? [rawType] : [];
  for (const uri of list) {
    const seg = uri.split("/").pop()?.toUpperCase() ?? "";
    if (seg === "AA" || seg === "PRIN" || seg === "FAFA") return seg;
  }
  const upperNotation = notation.toUpperCase();
  if (upperNotation.includes("-AA-")) return "AA";
  if (upperNotation.includes("-PRIN-")) return "PRIN";
  if (upperNotation.includes("-FAFA-")) return "FAFA";
  return "ALERT";
}

export function normalizeFsaAlert(raw: RawFsaAlert, scrapedAt: string): FoodAlertRecord | null {
  const notation = cleanNullable(raw.notation);
  const title = cleanNullable(raw.title) ?? cleanNullable(raw.shortTitle);
  if (!notation || !title) return null;

  const problems = Array.isArray(raw.problem) ? raw.problem : raw.problem ? [raw.problem] : [];
  const riskStatements = problems
    .map((p) => cleanNullable(p.riskStatement))
    .filter((s): s is string => Boolean(s));

  const allergenSet = new Set<string>();
  for (const p of problems) {
    if (Array.isArray(p.allergen)) {
      for (const a of p.allergen) {
        const label = cleanNullable(a.label) ?? cleanNullable(a.notation);
        if (label) allergenSet.add(label);
      }
    }
  }

  const productsRaw = Array.isArray(raw.productDetails)
    ? raw.productDetails
    : raw.productDetails
      ? [raw.productDetails]
      : [];
  const productNames = productsRaw
    .map((p) => cleanNullable(p.productName))
    .filter((s): s is string => Boolean(s));

  const countriesRaw = Array.isArray(raw.country) ? raw.country : raw.country ? [raw.country] : [];
  const countryCodes = countriesRaw
    .map((c) => cleanNullable(c.label))
    .filter((s): s is string => Boolean(s));

  const reportingBusiness =
    typeof raw.reportingBusiness === "string"
      ? cleanNullable(raw.reportingBusiness)
      : cleanNullable(raw.reportingBusiness?.commonName);

  const status =
    typeof raw.status === "string" ? cleanNullable(raw.status) : cleanNullable(raw.status?.label);

  return {
    recordId: computeRecordId("uk-fsa-food-alerts-v2", notation),
    notation,
    source: "uk-fsa-food-alerts-v2",
    alertType: extractAlertType(raw.type, notation),
    status,
    title,
    shortTitle: cleanNullable(raw.shortTitle),
    reportingBusiness,
    countryCodes,
    allergens: Array.from(allergenSet),
    riskStatement: riskStatements.length > 0 ? riskStatements.join(" ") : null,
    productNames,
    productCount: productNames.length,
    createdDate: normalizeDateToIso(raw.created),
    modifiedDate: normalizeDateToIso(raw.modified),
    alertUrl: cleanNullable(raw.alertURL) ?? `https://www.food.gov.uk/news-alerts/alert/${encodeURIComponent(notation)}`,
    apiUrl: cleanNullable(raw["@id"]),
    scrapedAt,
  };
}

export function matchesFilters(record: FoodAlertRecord, input: ActorInput): boolean {
  if (input.alertTypes && input.alertTypes.length > 0) {
    const allowed = input.alertTypes.map((t) => t.trim().toUpperCase());
    if (!allowed.includes(record.alertType.toUpperCase())) return false;
  }

  if (input.allergens && input.allergens.length > 0) {
    const hay = [...record.allergens, record.title, record.riskStatement ?? ""].join(" ").toLowerCase();
    const ok = input.allergens.some((a) => hay.includes(a.trim().toLowerCase()));
    if (!ok) return false;
  }

  if (input.keywords && input.keywords.length > 0) {
    const hay = [
      record.title,
      record.shortTitle ?? "",
      record.reportingBusiness ?? "",
      record.riskStatement ?? "",
      ...record.productNames,
      ...record.allergens,
    ]
      .join(" ")
      .toLowerCase();
    const ok = input.keywords.some((kw) => hay.includes(kw.trim().toLowerCase()));
    if (!ok) return false;
  }

  if (input.sinceDate && input.sinceDate.trim()) {
    const sinceIso = normalizeDateToIso(input.sinceDate);
    const refDate = record.createdDate ?? record.modifiedDate;
    if (sinceIso && refDate && refDate < sinceIso) return false;
  }

  return true;
}

export async function safeCharge(eventName: string, count = 1): Promise<void> {
  if (count <= 0) return;
  try {
    await Actor.charge({ eventName, count });
  } catch (err) {
    log.debug("Actor.charge skipped or not configured in local environment", {
      eventName,
      count,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
