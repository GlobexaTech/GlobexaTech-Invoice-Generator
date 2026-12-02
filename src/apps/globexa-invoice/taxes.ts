// Currency + tax presets for the GlobexaTech Invoice Generator.
// Plain data and formatting only — no React, no invoice math (see engine.ts).

export type TaxPresetId = "gst" | "uae" | "eu" | "uk" | "sales" | "none";

export type CurrencyDef = {
  code: string;
  symbol: string;
  label: string;
  locale: string;
  position: "before" | "after";
  minorUnits: number;
  presetId: TaxPresetId;
};

export type CustomCurrency = { code: string; symbol: string } | null;

export const CURRENCIES: CurrencyDef[] = [
  {
    code: "INR",
    symbol: "₹",
    label: "Indian Rupee",
    locale: "en-IN",
    position: "before",
    minorUnits: 2,
    presetId: "gst",
  },
  {
    code: "AED",
    symbol: "DH",
    label: "UAE Dirham",
    locale: "en-US",
    position: "after",
    minorUnits: 2,
    presetId: "uae",
  },
  {
    code: "USD",
    symbol: "$",
    label: "US Dollar",
    locale: "en-US",
    position: "before",
    minorUnits: 2,
    presetId: "sales",
  },
  {
    code: "EUR",
    symbol: "€",
    label: "Euro",
    locale: "en-IE",
    position: "before",
    minorUnits: 2,
    presetId: "eu",
  },
  {
    code: "GBP",
    symbol: "£",
    label: "British Pound",
    locale: "en-GB",
    position: "before",
    minorUnits: 2,
    presetId: "uk",
  },
];

export type TaxPreset = {
  id: TaxPresetId;
  label: string;
  region: string;
  taxLabel: string;
  taxIdLabel: string;
  taxIdHint: string;
  rates: number[];
  defaultRate: number;
  split: boolean;
  splitNote: string;
  withholdingLabel: string;
  helper: string;
};

export const PRESETS: TaxPreset[] = [
  {
    id: "gst",
    label: "Indian GST",
    region: "India",
    taxLabel: "GST",
    taxIdLabel: "GSTIN",
    taxIdHint: "15 characters, for example 29AABCG1234F1Z5",
    rates: [0, 3, 5, 18, 40],
    defaultRate: 18,
    split: true,
    splitNote: "CGST + SGST when you and the client are in the same state, IGST when you are not.",
    withholdingLabel: "TDS",
    helper: "18% is the usual services slab — 0% covers exports and exempt supplies.",
  },
  {
    id: "uae",
    label: "UAE VAT",
    region: "United Arab Emirates",
    taxLabel: "VAT",
    taxIdLabel: "TRN",
    taxIdHint: "15 digits, for example 100123456700003",
    rates: [0, 5],
    defaultRate: 5,
    split: false,
    splitNote: "",
    withholdingLabel: "Withholding",
    helper: "5% is standard VAT — 0% covers exports and zero-rated supplies.",
  },
  {
    id: "eu",
    label: "EU VAT",
    region: "European Union",
    taxLabel: "VAT",
    taxIdLabel: "VAT Number",
    taxIdHint: "For example DE123456789",
    rates: [0, 5, 7, 19, 20, 21],
    defaultRate: 20,
    split: false,
    splitNote: "",
    withholdingLabel: "Withholding",
    helper: "0% applies under the reverse-charge rule for cross-border business clients.",
  },
  {
    id: "uk",
    label: "UK VAT",
    region: "United Kingdom",
    taxLabel: "VAT",
    taxIdLabel: "VAT Number",
    taxIdHint: "For example GB123456789",
    rates: [0, 5, 20],
    defaultRate: 20,
    split: false,
    splitNote: "",
    withholdingLabel: "Withholding",
    helper: "20% standard, 5% reduced and 0% zero-rated.",
  },
  {
    id: "sales",
    label: "Sales Tax",
    region: "United States & others",
    taxLabel: "Sales Tax",
    taxIdLabel: "Tax ID / EIN",
    taxIdHint: "For example 12-3456789",
    rates: [0, 4, 5, 6, 7, 8.25, 10],
    defaultRate: 0,
    split: false,
    splitNote: "",
    withholdingLabel: "Withholding",
    helper: "Sales tax is set locally — type your own rate. 0% is the norm for exports.",
  },
  {
    id: "none",
    label: "No tax",
    region: "Anywhere",
    taxLabel: "Tax",
    taxIdLabel: "Tax ID",
    taxIdHint: "Keep it blank if you do not have one",
    rates: [0],
    defaultRate: 0,
    split: false,
    splitNote: "",
    withholdingLabel: "Withholding",
    helper: "Use this for tax-exempt or private invoices.",
  },
];

export const presetById = (id: TaxPresetId): TaxPreset =>
  PRESETS.find((preset) => preset.id === id) ??
  PRESETS[PRESETS.length - 1];

/** The regional preset that belongs to a billing currency. */
export const presetForCurrency = (code: string): TaxPresetId =>
  CURRENCIES.find((currency) => currency.code === code)?.presetId ?? "sales";

export const resolveCurrency = (
  code: string,
  custom: CustomCurrency,
): CurrencyDef => {
  const known = CURRENCIES.find((currency) => currency.code === code);
  if (known) return known;
  const customCode = (custom?.code || code || "USD").toUpperCase().slice(0, 6);
  return {
    code: customCode,
    symbol: custom?.symbol?.trim() || customCode,
    label: `${customCode} · custom`,
    locale: "en-US",
    position: "before",
    minorUnits: 2,
    presetId: "sales",
  };
};

/** Formats with the currency's own symbol placement and minor units. */
export function formatMoney(value: number, currency: CurrencyDef): string {
  const safe = Number.isFinite(value) ? value : 0;
  const units = currency.minorUnits;
  const text = new Intl.NumberFormat(currency.locale, {
    minimumFractionDigits: units,
    maximumFractionDigits: units,
  }).format(Math.abs(safe));
  const sign = safe < 0 ? "-" : "";
  return currency.position === "before"
    ? `${sign}${currency.symbol}${text}`
    : `${sign}${text} ${currency.symbol}`;
}
