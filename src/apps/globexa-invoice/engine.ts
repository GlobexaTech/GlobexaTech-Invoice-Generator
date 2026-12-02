// Pure invoice engine for app 07. Every number is derived here, in decimal,
// with no rounding — the UI formats for display only.
import type { TaxPreset } from "./taxes";

export type CustomTaxLine = {
  id: string;
  label: string;
  rate: number;
  kind: "tax" | "withholding";
};

export type LineItem = {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  discountKind: "percent" | "fixed";
  discountValue: number;
  /** Line-level rate, so lines can sit in different slabs. */
  taxRate: number;
};

export type InvoiceSettings = {
  applyTaxes: boolean;
  autoMatch: boolean;
  presetId: "gst" | "uae" | "eu" | "uk" | "sales" | "none";
  presetRate: number;
  intraState: boolean;
  withholdingEnabled: boolean;
  withholdingKind: "percent" | "fixed";
  withholdingValue: number;
  customLines: CustomTaxLine[];
  invoiceDiscountKind: "percent" | "fixed";
  invoiceDiscountValue: number;
  invoiceDiscountStage: "before" | "after";
  shipping: number;
  roundOff: boolean;
  advancePaid: number;
  forexEnabled: boolean;
  homeCurrency: string;
  fxRate: number;
  fxMarkupPct: number;
  fxFixedFee: number;
};

export type TaxComponent = { label: string; rate: number; amount: number };

export type LineComputation = {
  item: LineItem;
  gross: number;
  lineDiscount: number;
  invoiceDiscount: number;
  taxable: number;
  tax: number;
  total: number;
  components: TaxComponent[];
};

export type ForexSummary = {
  applied: boolean;
  converted: number;
  markup: number;
  fee: number;
  cut: number;
  net: number;
};

export type InvoiceComputation = {
  lines: LineComputation[];
  subtotal: number;
  lineDiscount: number;
  invoiceDiscount: number;
  taxable: number;
  taxComponents: TaxComponent[];
  taxTotal: number;
  withholdingLines: TaxComponent[];
  withholding: number;
  shipping: number;
  roundOff: number;
  grandTotal: number;
  advancePaid: number;
  balanceDue: number;
  netAfterWithholding: number;
  forex: ForexSummary;
};

const safe = (value: number) => (Number.isFinite(value) ? value : 0);
const atLeastZero = (value: number) => Math.max(0, safe(value));
const percentOf = (base: number, rate: number) =>
  (base * Math.min(Math.max(atLeastZero(rate), 0), 100)) / 100;

const discountOf = (
  base: number,
  kind: "percent" | "fixed",
  value: number,
) => {
  const raw = kind === "percent" ? percentOf(base, value) : atLeastZero(value);
  return Math.min(Math.max(raw, 0), Math.max(base, 0));
};

export const rateLabel = (value: number) =>
  `${Math.round(atLeastZero(value) * 100) / 100}%`;

const addComponent = (
  list: TaxComponent[],
  label: string,
  rate: number,
  amount: number,
) => {
  const existing = list.find(
    (component) => component.label === label && component.rate === rate,
  );
  if (existing) existing.amount += amount;
  else if (amount > 0) list.push({ label, rate, amount });
};

export function computeInvoice(
  items: LineItem[],
  settings: InvoiceSettings,
  preset: TaxPreset,
  currencyCode: string,
): InvoiceComputation {
  const bases = items.map((item) => {
    const gross = atLeastZero(item.qty) * atLeastZero(item.unitPrice);
    const lineDiscount = discountOf(
      gross,
      item.discountKind,
      item.discountValue,
    );
    return { item, gross, lineDiscount, taxable: gross - lineDiscount };
  });

  const subtotal = bases.reduce((sum, line) => sum + line.gross, 0);
  const lineDiscount = bases.reduce((sum, line) => sum + line.lineDiscount, 0);
  const taxableBase = bases.reduce((sum, line) => sum + line.taxable, 0);

  const invoiceDiscount = discountOf(
    taxableBase,
    settings.invoiceDiscountKind,
    settings.invoiceDiscountValue,
  );
  const beforeTaxDiscount =
    settings.invoiceDiscountStage === "before" ? invoiceDiscount : 0;
  const afterTaxDiscount =
    settings.invoiceDiscountStage === "after" ? invoiceDiscount : 0;

  const customTax = settings.applyTaxes
    ? settings.customLines.filter((line) => line.kind === "tax")
    : [];
  const customWithholding = settings.applyTaxes
    ? settings.customLines.filter((line) => line.kind === "withholding")
    : [];

  const taxComponents: TaxComponent[] = [];
  const lines: LineComputation[] = bases.map((base) => {
    const share =
      taxableBase > 0 ? (base.taxable / taxableBase) * beforeTaxDiscount : 0;
    const taxable = Math.max(0, base.taxable - share);
    const components: TaxComponent[] = [];

    if (settings.applyTaxes) {
      const rate = Math.min(Math.max(atLeastZero(base.item.taxRate), 0), 100);
      if (rate > 0) {
        if (preset.split && settings.intraState) {
          addComponent(
            components,
            `CGST ${rateLabel(rate / 2)}`,
            rate / 2,
            percentOf(taxable, rate / 2),
          );
          addComponent(
            components,
            `SGST ${rateLabel(rate / 2)}`,
            rate / 2,
            percentOf(taxable, rate / 2),
          );
        } else {
          addComponent(
            components,
            `${preset.taxLabel} ${rateLabel(rate)}`,
            rate,
            percentOf(taxable, rate),
          );
        }
      }
      for (const line of customTax) {
        const customRate = Math.min(Math.max(atLeastZero(line.rate), 0), 100);
        addComponent(
          components,
          `${line.label} ${rateLabel(customRate)}`,
          customRate,
          percentOf(taxable, customRate),
        );
      }
    }

    const tax = components.reduce((sum, component) => sum + component.amount, 0);
    for (const component of components) {
      addComponent(
        taxComponents,
        component.label,
        component.rate,
        component.amount,
      );
    }

    return {
      item: base.item,
      gross: base.gross,
      lineDiscount: base.lineDiscount,
      invoiceDiscount: share,
      taxable,
      tax,
      total: taxable + tax,
      components,
    };
  });

  const taxable = lines.reduce((sum, line) => sum + line.taxable, 0);
  const taxTotal = taxComponents.reduce(
    (sum, component) => sum + component.amount,
    0,
  );

  const withholdingLines: TaxComponent[] = [];
  if (settings.applyTaxes && settings.withholdingEnabled) {
    if (settings.withholdingKind === "percent") {
      const rate = Math.min(atLeastZero(settings.withholdingValue), 100);
      addComponent(
        withholdingLines,
        `${preset.withholdingLabel} ${rateLabel(rate)}`,
        rate,
        percentOf(taxable, rate),
      );
    } else {
      const amount = Math.min(atLeastZero(settings.withholdingValue), taxable);
      if (amount > 0) {
        withholdingLines.push({
          label: `${preset.withholdingLabel} (fixed)`,
          rate: 0,
          amount,
        });
      }
    }
  }
  for (const line of customWithholding) {
    const rate = Math.min(Math.max(atLeastZero(line.rate), 0), 100);
    addComponent(
      withholdingLines,
      `${line.label} ${rateLabel(rate)}`,
      rate,
      percentOf(taxable, rate),
    );
  }
  const withholding = withholdingLines.reduce(
    (sum, component) => sum + component.amount,
    0,
  );

  const shipping = atLeastZero(settings.shipping);
  const beforeRound = taxable + taxTotal - afterTaxDiscount + shipping;
  const roundOff = settings.roundOff ? Math.round(beforeRound) - beforeRound : 0;
  const grandTotal = beforeRound + roundOff;
  const advancePaid = atLeastZero(settings.advancePaid);
  const balanceDue = grandTotal - advancePaid;
  const netAfterWithholding = grandTotal - withholding;

  const fxApplied =
    settings.forexEnabled &&
    settings.homeCurrency !== currencyCode &&
    atLeastZero(settings.fxRate) > 0;
  const converted = fxApplied ? grandTotal * atLeastZero(settings.fxRate) : 0;
  const markup = fxApplied
    ? percentOf(converted, settings.fxMarkupPct)
    : 0;
  const fee = fxApplied ? atLeastZero(settings.fxFixedFee) : 0;
  const cut = markup + fee;
  const forex: ForexSummary = {
    applied: fxApplied,
    converted,
    markup,
    fee,
    cut,
    net: converted - cut,
  };

  return {
    lines,
    subtotal,
    lineDiscount,
    invoiceDiscount,
    taxable,
    taxComponents,
    taxTotal,
    withholdingLines,
    withholding,
    shipping,
    roundOff,
    grandTotal,
    advancePaid,
    balanceDue,
    netAfterWithholding,
    forex,
  };
}

/** One line, for the mobile line editor, with invoice-level charges excluded. */
export function lineTotals(
  item: LineItem,
  settings: InvoiceSettings,
  preset: TaxPreset,
) {
  const { lines } = computeInvoice(
    [item],
    {
      ...settings,
      invoiceDiscountValue: 0,
      shipping: 0,
      roundOff: false,
      advancePaid: 0,
      forexEnabled: false,
    },
    preset,
    "",
  );
  const line = lines[0];
  return {
    gross: line.gross,
    discount: line.lineDiscount,
    tax: line.tax,
    total: line.total,
  };
}
