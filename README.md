# UK FSA Food Alerts & Allergen Recalls Monitor

Automated B2B compliance and supply-chain safety monitor for official **UK Food Standards Agency (FSA)** Allergy Alerts (`AA`), Product Recall Information Notices (`PRIN`), and Food Alerts for Action (`FAFA`).

Built by **OrbitGuard Labs** on top of the official UK Food Standards Agency Food Alerts API (`data.food.gov.uk/food-alerts`, Open Government Licence v3.0) — zero API keys required.

## Who Uses This
- **Supermarket, Grocery & Hospitality QA Teams** monitoring daily UK product recalls and undeclared allergen alerts.
- **Food Manufacturers & Supply-Chain Risk Analysts** tracking recall notices by brand, product, or allergen.
- **Compliance & Consumer Safety Automations** feeding structured UK FSA alerts into Slack, email, n8n, Make, or ERP systems.

## Pay-Per-Event Pricing
- `run-start`: $0.01 per run
- `food-alert`: $0.005 per emitted alert

## Output Schema
Each dataset item includes normalized `notation`, `alertType` (`AA`, `PRIN`, `FAFA`), `title`, `reportingBusiness`, `allergens`, `riskStatement`, `productNames`, `productCount`, `createdDate`, `modifiedDate`, and direct `alertUrl`. A structured `RUN_SUMMARY` JSON object is saved to the default Key-Value Store.
