export interface ActorInput {
  alertTypes?: string[];
  allergens?: string[];
  keywords?: string[];
  sinceDate?: string;
  maxItems?: number;
}

export interface RawFsaProblem {
  riskStatement?: string;
  allergen?: Array<{ label?: string; notation?: string }>;
}

export interface RawFsaProductDetail {
  productName?: string;
}

export interface RawFsaCountry {
  label?: string;
  "@id"?: string;
}

export interface RawFsaAlert {
  "@id"?: string;
  notation?: string;
  title?: string;
  shortTitle?: string;
  created?: string;
  modified?: string;
  type?: string[] | string;
  status?: { label?: string } | string;
  alertURL?: string;
  reportingBusiness?: { commonName?: string } | string;
  country?: RawFsaCountry[] | RawFsaCountry;
  problem?: RawFsaProblem[] | RawFsaProblem;
  productDetails?: RawFsaProductDetail[] | RawFsaProductDetail;
}

export interface FoodAlertRecord {
  recordId: string;
  notation: string;
  source: "uk-fsa-food-alerts-v2";
  alertType: string;
  status: string | null;
  title: string;
  shortTitle: string | null;
  reportingBusiness: string | null;
  countryCodes: string[];
  allergens: string[];
  riskStatement: string | null;
  productNames: string[];
  productCount: number;
  createdDate: string | null;
  modifiedDate: string | null;
  alertUrl: string;
  apiUrl: string | null;
  scrapedAt: string;
}
