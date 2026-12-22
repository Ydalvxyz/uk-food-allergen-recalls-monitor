import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import Ajv from "ajv";
import { matchesFilters, normalizeFsaAlert } from "../src/utils.js";

const datasetSchema = JSON.parse(
  readFileSync(new URL("../.actor/dataset_schema.json", import.meta.url), "utf8")
);
const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(datasetSchema.fields);

describe("UK FSA Food Alert normalization & schema", () => {
  it("normalizes a full allergy alert and validates against dataset_schema.json", () => {
    const rec = normalizeFsaAlert(
      {
        "@id": "http://data.food.gov.uk/food-alerts/id/FSA-AA-01-2026",
        notation: "FSA-AA-01-2026",
        title: "Retailer recalls Chocolate Biscuits because of undeclared milk",
        shortTitle: "Chocolate Biscuits undeclared milk",
        created: "2026-12-10",
        modified: "2026-12-10T14:22:00+00:00",
        type: [
          "http://data.food.gov.uk/food-alerts/def/Alert",
          "http://data.food.gov.uk/food-alerts/def/AA",
        ],
        status: { label: "Published" },
        alertURL: "https://www.food.gov.uk/news-alerts/alert/FSA-AA-01-2026",
        reportingBusiness: { commonName: "Example Grocer" },
        country: [{ label: "England" }, { label: "Wales" }],
        problem: [
          {
            riskStatement: "Contains milk not mentioned on the label.",
            allergen: [{ label: "Milk" }],
          },
        ],
        productDetails: [{ productName: "Dark Chocolate Biscuits 200g" }],
      },
      "2026-12-22T20:00:00.000Z"
    );
    assert.ok(rec);
    assert.equal(validate(rec), true, JSON.stringify(validate.errors));
    assert.equal(rec.alertType, "AA");
    assert.deepEqual(rec.allergens, ["Milk"]);
    assert.equal(rec.productCount, 1);
  });

  it("validates records with null optional fields", () => {
    const rec = normalizeFsaAlert(
      {
        notation: "FSA-PRIN-99-2026",
        title: "Minimal recall notice",
      },
      "2026-12-22T20:00:00.000Z"
    );
    assert.ok(rec);
    assert.equal(rec.reportingBusiness, null);
    assert.equal(rec.riskStatement, null);
    assert.equal(rec.createdDate, null);
    assert.equal(validate(rec), true, JSON.stringify(validate.errors));
  });

  it("filters by alertType, allergen, and keyword", () => {
    const rec = normalizeFsaAlert(
      {
        notation: "FSA-AA-15-2026",
        title: "Bakery recalls Nutty Granola due to undeclared peanuts",
        created: "2026-12-15",
        problem: [{ allergen: [{ label: "Peanuts" }] }],
      },
      "2026-12-22T20:00:00.000Z"
    );
    assert.ok(rec);
    assert.equal(matchesFilters(rec, { alertTypes: ["AA"], allergens: ["peanut"], keywords: ["granola"] }), true);
    assert.equal(matchesFilters(rec, { alertTypes: ["PRIN"] }), false);
  });
});
