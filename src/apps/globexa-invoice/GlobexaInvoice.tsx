import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { Badge, Field, PageHeader, Segmented, useToast } from "../../components/ui";
import {
  copyText,
  formatDate,
  isoOffset,
  num,
  todayISO,
  uid,
} from "../../lib/format";
import { usePersistentState } from "../../lib/store";
import { lineTotals, computeInvoice } from "./engine";
import type {
  CustomTaxLine,
  InvoiceSettings,
  LineItem,
  InvoiceComputation,
} from "./engine";
import {
  CURRENCIES,
  PRESETS,
  formatMoney,
  presetById,
  presetForCurrency,
  resolveCurrency,
  type TaxPreset,
  type TaxPresetId,
} from "./taxes";

type Profile = {
  logo: string;
  business: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  payment: string;
  defaultCurrency: string;
  supplierState: string;
  customCurrency: { code: string; symbol: string } | null;
};

type InvoiceDoc = {
  number: string;
  clientName: string;
  clientEmail: string;
  clientAddress: string;
  issueDate: string;
  dueDate: string;
  currencyCode: string;
  notes: string;
  terms: string;
  items: LineItem[];
  settings: InvoiceSettings;
};

type Store = { profile: Profile; doc: InvoiceDoc };

const VIEWS = ["Edit", "Preview"] as const;
type View = (typeof VIEWS)[number];
const SUPPLY = ["Intra-state", "Inter-state"] as const;
const AMOUNT_KINDS = ["Percent %", "Fixed amount"] as const;
const DISCOUNT_STAGES = ["Before tax", "After tax"] as const;

const formatRate = (rate: number) =>
  `${Math.round(Math.max(0, Number.isFinite(rate) ? rate : 0) * 100) / 100}%`;

const seed = (): Store => ({
  profile: {
    logo: "",
    business: "GlobexaTech",
    address: "14 Residency Road\nBengaluru 560025\nIndia",
    phone: "+91 80 4567 1200",
    email: "billing@globexatech.com",
    taxId: "29AABCG1234F1Z5",
    payment:
      "UPI globexatech@okhdfcbank\nHDFC Bank · A/c 0012 3456 7890 · IFSC HDFC0001234",
    defaultCurrency: "INR",
    supplierState: "Karnataka",
    customCurrency: null,
  },
  doc: {
    number: `GT-${new Date().getFullYear()}-014`,
    clientName: "Northwind Coffee",
    clientEmail: "dana@northwindcoffee.com",
    clientAddress: "220 Clay Street\nSan Francisco, CA 94111",
    issueDate: todayISO(),
    dueDate: isoOffset(14),
    currencyCode: "INR",
    notes: "Covers the ordering app build and two rounds of revisions.",
    terms: "Payment due within 14 days. Late payments carry 1.5% monthly interest.",
    items: [
      {
        id: uid("li"),
        description: "Ordering app — UI build",
        qty: 1,
        unitPrice: 84000,
        discountKind: "percent",
        discountValue: 0,
        taxRate: 18,
      },
      {
        id: uid("li"),
        description: "Design handoff workshop",
        qty: 2,
        unitPrice: 9500,
        discountKind: "percent",
        discountValue: 0,
        taxRate: 18,
      },
    ],
    settings: {
      applyTaxes: true,
      autoMatch: true,
      presetId: "gst",
      presetRate: 18,
      intraState: true,
      withholdingEnabled: false,
      withholdingKind: "percent",
      withholdingValue: 2,
      customLines: [],
      invoiceDiscountKind: "percent",
      invoiceDiscountValue: 0,
      invoiceDiscountStage: "before",
      shipping: 0,
      roundOff: false,
      advancePaid: 0,
      forexEnabled: false,
      homeCurrency: "USD",
      fxRate: 1,
      fxMarkupPct: 1.5,
      fxFixedFee: 15,
    },
  },
});

const blankLine = (taxRate: number): LineItem => ({
  id: uid("li"),
  description: "",
  qty: 1,
  unitPrice: 0,
  discountKind: "percent",
  discountValue: 0,
  taxRate,
});

function Section({
  title,
  summary,
  children,
  defaultOpen = false,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`glx-section ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="glx-section-head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="glx-title">{title}</span>
        {summary ? <span className="glx-summary">{summary}</span> : null}
        <Icon
          name="chevronRight"
          size={15}
          className={`glx-chev ${open ? "is-open" : ""}`}
        />
      </button>
      {open ? <div className="glx-section-body">{children}</div> : null}
    </section>
  );
}

export function GlobexaInvoice() {
  const [store, setStore] = usePersistentState<Store>("globexa-invoice", seed);
  const [view, setView] = useState<View>("Edit");
  const [draft, setDraft] = useState<LineItem | null>(null);
  const [customLabel, setCustomLabel] = useState("");
  const [customRate, setCustomRate] = useState("0");
  const [customKind, setCustomKind] = useState<"tax" | "withholding">("tax");
  const toast = useToast();

  const { profile, doc } = store;
  const settings = doc.settings;
  const currency = resolveCurrency(doc.currencyCode, profile.customCurrency);
  const homeCurrency = resolveCurrency(settings.homeCurrency, null);
  const preset = presetById(settings.presetId);

  const totals = useMemo(
    () => computeInvoice(doc.items, settings, preset, currency.code),
    [doc.items, settings, preset, currency.code],
  );

  const fmt = (value: number) => formatMoney(value, currency);
  const fmtHome = (value: number) => formatMoney(value, homeCurrency);

  const patchProfile = (patch: Partial<Profile>) =>
    setStore((current) => ({
      ...current,
      profile: { ...current.profile, ...patch },
    }));

  const patchDoc = (patch: Partial<InvoiceDoc>) =>
    setStore((current) => ({
      ...current,
      doc: { ...current.doc, ...patch },
    }));

  const patchSettings = (patch: Partial<InvoiceSettings>) =>
    setStore((current) => ({
      ...current,
      doc: {
        ...current.doc,
        settings: { ...current.doc.settings, ...patch },
      },
    }));

  const changeCurrency = (code: string) => {
    const nextPreset = settings.autoMatch ? presetForCurrency(code) : settings.presetId;
    const nextDef = presetById(nextPreset);
    setStore((current) => ({
      ...current,
      doc: {
        ...current.doc,
        currencyCode: code,
        settings: {
          ...current.doc.settings,
          presetId: nextPreset,
          presetRate: current.doc.settings.autoMatch
            ? nextDef.defaultRate
            : current.doc.settings.presetRate,
        },
        items: current.doc.settings.autoMatch
          ? current.doc.items.map((item) => ({
              ...item,
              taxRate: nextDef.defaultRate,
            }))
          : current.doc.items,
      },
    }));
    if (settings.autoMatch) toast(`${nextDef.label} loaded for ${code}`);
  };

  const toggleAutoMatch = (enabled: boolean) => {
    const nextPreset = enabled ? presetForCurrency(doc.currencyCode) : settings.presetId;
    const nextDef = presetById(nextPreset);
    setStore((current) => ({
      ...current,
      doc: {
        ...current.doc,
        settings: {
          ...current.doc.settings,
          autoMatch: enabled,
          ...(enabled ? { presetId: nextPreset, presetRate: nextDef.defaultRate } : {}),
        },
        items: enabled
          ? current.doc.items.map((item) => ({
              ...item,
              taxRate: nextDef.defaultRate,
            }))
          : current.doc.items,
      },
    }));
    if (enabled) toast(`${nextDef.label} matched to ${doc.currencyCode}`);
  };

  const pickSystem = (id: TaxPresetId) => {
    const nextDef = presetById(id);
    setStore((current) => ({
      ...current,
      doc: {
        ...current.doc,
        settings: {
          ...current.doc.settings,
          presetId: id,
          presetRate: nextDef.defaultRate,
        },
        items: current.doc.items.map((item) => ({
          ...item,
          taxRate: nextDef.defaultRate,
        })),
      },
    }));
    toast(`${nextDef.label} applied`);
  };

  const pickRate = (rate: number, quiet = false) => {
    const clean = Math.min(Math.max(rate, 0), 100);
    setStore((current) => ({
      ...current,
      doc: {
        ...current.doc,
        settings: { ...current.doc.settings, presetRate: clean },
        items: current.doc.items.map((item) => ({ ...item, taxRate: clean })),
      },
    }));
    if (!quiet) toast(`Tax rate set to ${formatRate(clean)}`);
  };

  const uploadLogo = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Choose an image file", "error");
      return;
    }
    if (file.size > 1_500_000) {
      toast("Keep the logo under 1.5 MB", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => patchProfile({ logo: String(reader.result ?? "") });
    reader.onerror = () => toast("Could not read that image", "error");
    reader.readAsDataURL(file);
  };

  const savedCode = CURRENCIES.some((entry) => entry.code === doc.currencyCode)
    ? doc.currencyCode
    : "CUSTOM";

  const chooseDefaultCurrency = (code: string) => {
    patchProfile({ defaultCurrency: code });
    if (code === "CUSTOM" && !profile.customCurrency) {
      patchProfile({ customCurrency: { code: "CHF", symbol: "CHF" } });
    }
    changeCurrency(code);
  };

  const addCustomLine = () => {
    const label = customLabel.trim();
    if (!label) {
      toast("Give the tax line a name first", "error");
      return;
    }
    const line: CustomTaxLine = {
      id: uid("tax"),
      label,
      rate: Math.min(Math.max(num(customRate), 0), 100),
      kind: customKind,
    };
    patchSettings({ customLines: [...settings.customLines, line] });
    setCustomLabel("");
    setCustomRate("0");
    toast(`${label} saved to this profile`);
  };

  const openNewLine = () =>
    setDraft(blankLine(settings.applyTaxes ? settings.presetRate : 0));

  const saveLine = () => {
    if (!draft) return;
    const line = { ...draft, description: draft.description.trim() };
    setStore((current) => {
      const exists = current.doc.items.some((item) => item.id === line.id);
      return {
        ...current,
        doc: {
          ...current.doc,
          items: exists
            ? current.doc.items.map((item) =>
                item.id === line.id ? line : item,
              )
            : [...current.doc.items, line],
        },
      };
    });
    setDraft(null);
    toast("Line item saved");
  };

  const removeLine = (id: string) => {
    setStore((current) => ({
      ...current,
      doc: {
        ...current.doc,
        items: current.doc.items.filter((item) => item.id !== id),
      },
    }));
    setDraft(null);
    toast("Line removed");
  };

  const buildInvoiceHtml = () => {
    const paper = document.getElementById("glx-paper");
    if (!paper) return "";
    const styles = Array.from(document.styleSheets)
      .map((sheet) => {
        try {
          return Array.from(sheet.cssRules)
            .map((rule) => rule.cssText)
            .join("\n");
        } catch {
          return "";
        }
      })
      .join("\n");
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${styles}</style></head><body>${paper.outerHTML}</body></html>`;
  };

  const ensurePreview = async () => {
    setView("Preview");
    await new Promise((resolve) => window.setTimeout(resolve, 450));
  };

  const printInvoice = () => {
    setView("Preview");
    toast("Opening print…");
    window.setTimeout(async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.isNativePlatform()) {
          const { Printer } = await import("@capgo/capacitor-printer");
          await Printer.printWebView({
            name: `${doc.number} — ${profile.business || "Invoice"}`,
          });
          return;
        }
      } catch {
        // Capacitor not available or native print failed — fall back below.
      }
      try {
        window.print();
      } catch {
        toast("Printing is not supported on this device", "error");
      }
    }, 450);
  };

  const savePdfInvoice = async () => {
    await ensurePreview();
    const html = buildInvoiceHtml();
    if (!html) {
      toast("Could not build the invoice", "error");
      return;
    }
    const fileName = `${doc.number || "invoice"}.pdf`;
    try {
      const { Capacitor } = await import("@capacitor/core");
      if (Capacitor.isNativePlatform()) {
        const { PdfGenerator } = await import("@capgo/capacitor-pdf-generator");
        const result = await PdfGenerator.fromData({
          data: html,
          documentSize: "A4",
          orientation: "portrait",
          type: "base64",
          fileName,
        });
        if (result.type !== "base64") {
          toast("Could not create the PDF", "error");
          return;
        }
        const { Filesystem, Directory } = await import("@capacitor/filesystem");
        await Filesystem.writeFile({
          path: fileName,
          data: result.base64,
          directory: Directory.Documents,
          recursive: true,
        });
        toast(`Saved ${fileName} to Documents`);
        return;
      }
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Could not save the PDF",
        "error",
      );
      return;
    }
    // Web fallback: use the browser print dialog (Save as PDF).
    toast('Choose “Save as PDF” in the print dialog');
    try {
      window.print();
    } catch {
      toast("Saving PDF is not supported on this device", "error");
    }
  };

  const shareInvoice = async () => {
    await ensurePreview();
    const html = buildInvoiceHtml();
    const fileName = `${doc.number || "invoice"}.pdf`;
    try {
      const { Capacitor } = await import("@capacitor/core");
      if (Capacitor.isNativePlatform() && html) {
        try {
          const { PdfGenerator } = await import("@capgo/capacitor-pdf-generator");
          const result = await PdfGenerator.fromData({
            data: html,
            documentSize: "A4",
            orientation: "portrait",
            type: "share",
            fileName,
          });
          if (result.type === "share") {
            return;
          }
        } catch (error) {
          toast(
            error instanceof Error
              ? error.message
              : "Could not share the PDF",
            "error",
          );
          return;
        }
      }
    } catch {
      // Capacitor not available in this build — use web path.
    }

    const text = [
      `${profile.business || "Invoice"} · ${doc.number}`,
      `Bill to ${doc.clientName || "client"}`,
      `Grand total ${fmt(totals.grandTotal)}`,
      `Balance due ${fmt(totals.balanceDue)}`,
      `Due ${formatDate(doc.dueDate)}`,
    ].join("\n");
    const share = (
      navigator as Navigator & {
        share?: (data: { title: string; text: string }) => Promise<void>;
      }
    ).share;
    if (share) {
      try {
        await share.call(navigator, {
          title: `${doc.number} — ${profile.business}`,
          text,
        });
        return;
      } catch {
        return;
      }
    }
    const copied = await copyText(text);
    toast(
      copied ? "Invoice summary copied" : "Could not share on this device",
      copied ? "ok" : "error",
    );
  };

  const draftTotals = draft ? lineTotals(draft, settings, preset) : null;
  const setDraftField = <K extends keyof LineItem>(key: K, value: LineItem[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  return (
    <div className="glx-app">
      <PageHeader
        eyebrow="GlobexaTech · Billing"
        title="GlobexaTech Invoice Generator"
        description="Save your branding once, bill in any currency, and let the tax rules follow the money — built to run from a phone."
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setView(view === "Preview" ? "Edit" : "Preview")}
          >
            <Icon name="file" size={15} />
            {view === "Preview" ? "Back to editing" : "Preview invoice"}
          </button>
        }
      />

      <div className="glx-tabs glx-chrome">
        <Segmented options={VIEWS} value={view} onChange={setView} />
        <div className="row">
          <Badge tone="accent">
            {currency.code} {currency.symbol}
          </Badge>
          {settings.applyTaxes ? (
            <Badge tone="neutral">
              {preset.taxLabel} {formatRate(settings.presetRate)}
            </Badge>
          ) : (
            <Badge tone="warn">No tax added</Badge>
          )}
        </div>
      </div>

      {view === "Edit" ? (
        <div className="glx-build">
          <Section
            title="Business profile"
            summary={profile.business || "Add your details"}
            defaultOpen
          >
            <div className="glx-logo-row">
              {profile.logo ? (
                <img
                  className="glx-logo"
                  src={profile.logo}
                  alt={`${profile.business || "Business"} logo`}
                />
              ) : (
                <span className="glx-logo glx-logo-fallback">
                  {(profile.business || "G").slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="glx-logo-actions">
                <label className="btn btn-sm">
                  <Icon name="upload" size={14} />
                  {profile.logo ? "Replace logo" : "Upload logo"}
                  <input
                    type="file"
                    accept="image/*"
                    className="glx-file"
                    onChange={(event) => uploadLogo(event.target.files?.[0])}
                  />
                </label>
                {profile.logo ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => patchProfile({ logo: "" })}
                  >
                    <Icon name="x" size={14} /> Remove
                  </button>
                ) : null}
              </div>
            </div>
            <p className="glx-help">
              Saved in this browser and attached to every invoice you print or
              share.
            </p>

            <div className="form-grid">
              <Field label="Business name" className="span-2">
                <input
                  className="input"
                  value={profile.business}
                  onChange={(event) =>
                    patchProfile({ business: event.target.value })
                  }
                />
              </Field>
              <Field label="Email">
                <input
                  className="input"
                  type="email"
                  value={profile.email}
                  onChange={(event) =>
                    patchProfile({ email: event.target.value })
                  }
                />
              </Field>
              <Field label="Phone">
                <input
                  className="input"
                  value={profile.phone}
                  onChange={(event) =>
                    patchProfile({ phone: event.target.value })
                  }
                />
              </Field>
              <Field label="Address" className="span-2">
                <textarea
                  className="input"
                  rows={3}
                  value={profile.address}
                  onChange={(event) =>
                    patchProfile({ address: event.target.value })
                  }
                />
              </Field>
              {settings.applyTaxes ? (
                <Field
                  label={preset.taxIdLabel}
                  hint={preset.taxIdHint}
                  className="span-2"
                >
                  <input
                    className="input"
                    value={profile.taxId}
                    onChange={(event) =>
                      patchProfile({ taxId: event.target.value })
                    }
                  />
                </Field>
              ) : null}
              <Field
                label="Payment / bank / UPI notes"
                className="span-2"
                hint="Shown at the foot of the invoice so clients know how to pay."
              >
                <textarea
                  className="input"
                  rows={2}
                  value={profile.payment}
                  onChange={(event) =>
                    patchProfile({ payment: event.target.value })
                  }
                />
              </Field>
              <Field
                label="Default currency"
                hint="Used for new invoices and this one."
              >
                <select
                  className="input"
                  value={
                    CURRENCIES.some(
                      (entry) => entry.code === profile.defaultCurrency,
                    )
                      ? profile.defaultCurrency
                      : "CUSTOM"
                  }
                  onChange={(event) =>
                    chooseDefaultCurrency(event.target.value)
                  }
                >
                  {CURRENCIES.map((entry) => (
                    <option key={entry.code} value={entry.code}>
                      {entry.code} — {entry.label}
                    </option>
                  ))}
                  <option value="CUSTOM">Custom currency…</option>
                </select>
              </Field>
              {preset.split ? (
                <Field
                  label="Supplier state / region"
                  hint="Decides CGST + SGST or IGST."
                >
                  <input
                    className="input"
                    value={profile.supplierState}
                    onChange={(event) =>
                      patchProfile({ supplierState: event.target.value })
                    }
                  />
                </Field>
              ) : null}
            </div>
          </Section>

          <Section
            title="Invoice & client"
            summary={`${doc.number} · ${doc.clientName || "No client"}`}
            defaultOpen
          >
            <div className="form-grid">
              <Field label="Invoice number">
                <input
                  className="input"
                  value={doc.number}
                  onChange={(event) =>
                    patchDoc({ number: event.target.value })
                  }
                />
              </Field>
              <Field label="Currency">
                <span className="glx-readonly">
                  {currency.code} {currency.symbol}
                </span>
              </Field>
              <Field label="Issued">
                <input
                  className="input"
                  type="date"
                  value={doc.issueDate}
                  onChange={(event) =>
                    patchDoc({ issueDate: event.target.value })
                  }
                />
              </Field>
              <Field label="Due">
                <input
                  className="input"
                  type="date"
                  value={doc.dueDate}
                  onChange={(event) =>
                    patchDoc({ dueDate: event.target.value })
                  }
                />
              </Field>
              <Field label="Client name" className="span-2">
                <input
                  className="input"
                  placeholder="Company or person"
                  value={doc.clientName}
                  onChange={(event) =>
                    patchDoc({ clientName: event.target.value })
                  }
                />
              </Field>
              <Field label="Client email" className="span-2">
                <input
                  className="input"
                  type="email"
                  value={doc.clientEmail}
                  onChange={(event) =>
                    patchDoc({ clientEmail: event.target.value })
                  }
                />
              </Field>
              <Field label="Client address" className="span-2">
                <textarea
                  className="input"
                  rows={2}
                  value={doc.clientAddress}
                  onChange={(event) =>
                    patchDoc({ clientAddress: event.target.value })
                  }
                />
              </Field>
            </div>
          </Section>

          <Section
            title="Line items"
            summary={`${doc.items.length} item${doc.items.length === 1 ? "" : "s"} · ${fmt(totals.taxable + totals.taxTotal)}`}
            defaultOpen
          >
            <div className="glx-lines">
              {doc.items.map((item) => {
                const computed = totals.lines.find(
                  (line) => line.item.id === item.id,
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="glx-line-card"
                    onClick={() => setDraft({ ...item })}
                  >
                    <span className="glx-line-main">
                      <strong>{item.description || "Untitled line"}</strong>
                      <span className="glx-help">
                        {item.qty} × {fmt(item.unitPrice)}
                        {settings.applyTaxes
                          ? ` · ${formatRate(item.taxRate)} tax`
                          : ""}
                      </span>
                    </span>
                    <span className="glx-line-amount glx-num">
                      {fmt(computed ? computed.total : 0)}
                    </span>
                    <Icon name="edit" size={15} />
                  </button>
                );
              })}
              {!doc.items.length ? (
                <p className="glx-help">
                  No lines yet — add the first thing you are billing for.
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={openNewLine}
            >
              <Icon name="plus" size={14} /> Add line item
            </button>
            <p className="glx-help">
              Each line is edited in a bottom sheet — easier on small screens
              than a wide table.
            </p>
          </Section>

          <Section
            title="Currency & tax"
            summary={
              settings.applyTaxes
                ? `${currency.code} · ${preset.taxLabel} ${formatRate(settings.presetRate)}`
                : `${currency.code} · tax off`
            }
          >
            <div className="form-grid">
              <Field
                label="Invoice currency"
                className="span-2"
                hint="₹ INR, DH AED, $ USD, € EUR, £ GBP, or add your own."
              >
                <select
                  className="input"
                  value={savedCode}
                  onChange={(event) => {
                    const code = event.target.value;
                    if (code === "CUSTOM") {
                      if (!profile.customCurrency) {
                        patchProfile({
                          customCurrency: { code: "CHF", symbol: "CHF" },
                        });
                      }
                      changeCurrency("CUSTOM");
                    } else {
                      changeCurrency(code);
                    }
                  }}
                >
                  {CURRENCIES.map((entry) => (
                    <option key={entry.code} value={entry.code}>
                      {entry.code} — {entry.label}
                    </option>
                  ))}
                  <option value="CUSTOM">Custom currency…</option>
                </select>
              </Field>
              {savedCode === "CUSTOM" ? (
                <>
                  <Field label="Currency code">
                    <input
                      className="input"
                      maxLength={6}
                      value={profile.customCurrency?.code ?? ""}
                      onChange={(event) =>
                        patchProfile({
                          customCurrency: {
                            code: event.target.value.toUpperCase(),
                            symbol: profile.customCurrency?.symbol ?? "",
                          },
                        })
                      }
                    />
                  </Field>
                  <Field label="Symbol">
                    <input
                      className="input"
                      value={profile.customCurrency?.symbol ?? ""}
                      onChange={(event) =>
                        patchProfile({
                          customCurrency: {
                            code: profile.customCurrency?.code ?? "",
                            symbol: event.target.value,
                          },
                        })
                      }
                    />
                  </Field>
                </>
              ) : null}
            </div>

            <label className="glx-toggle">
              <input
                type="checkbox"
                checked={settings.applyTaxes}
                onChange={(event) =>
                  patchSettings({ applyTaxes: event.target.checked })
                }
              />
              <span>
                <strong>Apply taxes</strong>
                <span className="glx-help">
                  One switch for every tax line, tax column and tax ID on this
                  invoice.
                </span>
              </span>
            </label>

            {settings.applyTaxes ? (
              <>
                <label className="glx-toggle">
                  <input
                    type="checkbox"
                    checked={settings.autoMatch}
                    onChange={(event) =>
                      toggleAutoMatch(event.target.checked)
                    }
                  />
                  <span>
                    <strong>Auto-match tax to currency</strong>
                    <span className="glx-help">
                      Change the currency and the matching regional preset
                      loads itself.
                    </span>
                  </span>
                </label>

                <div className="glx-group">
                  <Field
                    label="Tax system"
                    hint={
                      settings.autoMatch
                        ? "Override the automatic match for this invoice only."
                        : "Keep one billing currency under a different tax regime."
                    }
                  >
                    <select
                      className="input"
                      value={settings.presetId}
                      onChange={(event) =>
                        pickSystem(event.target.value as TaxPresetId)
                      }
                    >
                      {PRESETS.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="glx-help">{preset.helper}</p>
                </div>

                <div className="glx-group">
                  <span className="label">Rate for this invoice</span>
                  <div className="glx-chips">
                    {preset.rates.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        className={`glx-chip ${settings.presetRate === rate ? "is-on" : ""}`}
                        onClick={() => pickRate(rate)}
                      >
                        {rate === 0 ? "0% · exempt" : formatRate(rate)}
                      </button>
                    ))}
                  </div>
                  <Field label="Custom rate %" hint="Any rate — applied to every line.">
                    <input
                      className="input glx-num"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={settings.presetRate}
                      onChange={(event) => pickRate(num(event.target.value), true)}
                    />
                  </Field>
                </div>

                {preset.split ? (
                  <div className="glx-group">
                    <span className="label">Supply type</span>
                    <Segmented
                      options={SUPPLY}
                      value={settings.intraState ? "Intra-state" : "Inter-state"}
                      onChange={(value) =>
                        patchSettings({ intraState: value === "Intra-state" })
                      }
                    />
                    <p className="glx-help">{preset.splitNote}</p>
                  </div>
                ) : null}

                <div className="glx-group">
                  <label className="glx-toggle">
                    <input
                      type="checkbox"
                      checked={settings.withholdingEnabled}
                      onChange={(event) =>
                        patchSettings({
                          withholdingEnabled: event.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>{preset.withholdingLabel} / withholding</strong>
                      <span className="glx-help">
                        An income-tax deduction your client keeps back — shown
                        separately from GST or VAT.
                      </span>
                    </span>
                  </label>
                  {settings.withholdingEnabled ? (
                    <div className="form-grid">
                      <div className="field">
                        <span className="label">
                          {preset.withholdingLabel} type
                        </span>
                        <Segmented
                          options={AMOUNT_KINDS}
                          value={
                            settings.withholdingKind === "percent"
                              ? "Percent %"
                              : "Fixed amount"
                          }
                          onChange={(value) =>
                            patchSettings({
                              withholdingKind:
                                value === "Percent %" ? "percent" : "fixed",
                            })
                          }
                        />
                      </div>
                      <Field label="Value">
                        <input
                          className="input glx-num"
                          type="number"
                          min="0"
                          step="0.5"
                          value={settings.withholdingValue}
                          onChange={(event) =>
                            patchSettings({
                              withholdingValue: num(event.target.value),
                            })
                          }
                        />
                      </Field>
                    </div>
                  ) : null}
                </div>

                <div className="glx-group">
                  <span className="label">Saved tax lines</span>
                  <p className="glx-help">
                    Add or rename a tax or withholding line — it stays with
                    this business profile.
                  </p>
                  {settings.customLines.map((line) => (
                    <div key={line.id} className="glx-saved-line">
                      <div>
                        <strong>{line.label}</strong>
                        <span className="glx-help">
                          {line.kind === "tax" ? "Tax" : "Withholding"} ·{" "}
                          {formatRate(line.rate)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={`Remove ${line.label}`}
                        onClick={() =>
                          patchSettings({
                            customLines: settings.customLines.filter(
                              (entry) => entry.id !== line.id,
                            ),
                          })
                        }
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  ))}
                  <div className="glx-inline-form">
                    <input
                      className="input"
                      placeholder="Line name, e.g. Karnataka cess"
                      value={customLabel}
                      onChange={(event) => setCustomLabel(event.target.value)}
                    />
                    <input
                      className="input glx-num"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      aria-label="Saved tax line rate"
                      value={customRate}
                      onChange={(event) => setCustomRate(event.target.value)}
                    />
                    <select
                      className="input"
                      aria-label="Saved tax line kind"
                      value={customKind}
                      onChange={(event) =>
                        setCustomKind(
                          event.target.value as "tax" | "withholding",
                        )
                      }
                    >
                      <option value="tax">Tax</option>
                      <option value="withholding">Withholding</option>
                    </select>
                    <button
                      type="button"
                      className="btn"
                      onClick={addCustomLine}
                    >
                      <Icon name="plus" size={14} /> Save line
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </Section>

          <Section
            title="Discount, shipping & balance"
            summary={fmt(totals.grandTotal)}
          >
            <div className="form-grid">
              <Field label="Invoice discount">
                <select
                  className="input"
                  value={settings.invoiceDiscountKind}
                  onChange={(event) =>
                    patchSettings({
                      invoiceDiscountKind: event.target.value as
                        | "percent"
                        | "fixed",
                    })
                  }
                >
                  <option value="percent">Percent %</option>
                  <option value="fixed">Fixed amount</option>
                </select>
              </Field>
              <Field label="Discount value">
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  step="0.5"
                  value={settings.invoiceDiscountValue}
                  onChange={(event) =>
                    patchSettings({
                      invoiceDiscountValue: num(event.target.value),
                    })
                  }
                />
              </Field>
              <div className="field span-2">
                <span className="label">Discount applies</span>
                <Segmented
                  options={DISCOUNT_STAGES}
                  value={
                    settings.invoiceDiscountStage === "before"
                      ? "Before tax"
                      : "After tax"
                  }
                  onChange={(value) =>
                    patchSettings({
                      invoiceDiscountStage:
                        value === "Before tax" ? "before" : "after",
                    })
                  }
                />
                <span className="hint">
                  Before tax lowers the taxable base. After tax only lowers the
                  final total.
                </span>
              </div>
              <Field label="Shipping / freight">
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  step="0.01"
                  value={settings.shipping}
                  onChange={(event) =>
                    patchSettings({ shipping: num(event.target.value) })
                  }
                />
              </Field>
              <Field
                label="Advance already paid"
                hint="Taken off the grand total."
              >
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  step="0.01"
                  value={settings.advancePaid}
                  onChange={(event) =>
                    patchSettings({ advancePaid: num(event.target.value) })
                  }
                />
              </Field>
            </div>
            <label className="glx-toggle">
              <input
                type="checkbox"
                checked={settings.roundOff}
                onChange={(event) =>
                  patchSettings({ roundOff: event.target.checked })
                }
              />
              <span>
                <strong>Round off the grand total</strong>
                <span className="glx-help">
                  Rounds to the nearest whole {currency.code} and shows the
                  adjustment.
                </span>
              </span>
            </label>
          </Section>

          <Section
            title="Forex settlement"
            summary={
              settings.forexEnabled
                ? `Payout in ${homeCurrency.code}`
                : "Off"
            }
          >
            <label className="glx-toggle">
              <input
                type="checkbox"
                checked={settings.forexEnabled}
                onChange={(event) =>
                  patchSettings({ forexEnabled: event.target.checked })
                }
              />
              <span>
                <strong>Convert to a home currency</strong>
                <span className="glx-help">
                  Shows the converted amount, the bank cut and what really
                  lands.
                </span>
              </span>
            </label>
            {settings.forexEnabled ? (
              <>
                <div className="form-grid">
                  <Field label="Home currency" className="span-2">
                    <select
                      className="input"
                      value={settings.homeCurrency}
                      onChange={(event) =>
                        patchSettings({ homeCurrency: event.target.value })
                      }
                    >
                      {CURRENCIES.map((entry) => (
                        <option key={entry.code} value={entry.code}>
                          {entry.code} — {entry.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="FX rate"
                    hint={`1 ${currency.code} = ? ${homeCurrency.code}`}
                  >
                    <input
                      className="input glx-num"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={settings.fxRate}
                      onChange={(event) =>
                        patchSettings({ fxRate: num(event.target.value) })
                      }
                    />
                  </Field>
                  <Field label="Markup %">
                    <input
                      className="input glx-num"
                      type="number"
                      min="0"
                      step="0.1"
                      value={settings.fxMarkupPct}
                      onChange={(event) =>
                        patchSettings({
                          fxMarkupPct: num(event.target.value),
                        })
                      }
                    />
                  </Field>
                  <Field label="Fixed bank fee" className="span-2">
                    <input
                      className="input glx-num"
                      type="number"
                      min="0"
                      step="0.01"
                      value={settings.fxFixedFee}
                      onChange={(event) =>
                        patchSettings({
                          fxFixedFee: num(event.target.value),
                        })
                      }
                    />
                  </Field>
                </div>
                {homeCurrency.code === currency.code ? (
                  <p className="glx-help">
                    The invoice currency is already your home currency — no
                    conversion needed.
                  </p>
                ) : totals.forex.applied ? (
                  <div className="glx-fx-summary">
                    <p>
                      <span>Converted</span>
                      <strong className="glx-num">
                        {fmtHome(totals.forex.converted)}
                      </strong>
                    </p>
                    <p>
                      <span>Forex cut</span>
                      <strong className="glx-num">
                        −{fmtHome(totals.forex.cut)}
                      </strong>
                    </p>
                    <p>
                      <span>Net home payout</span>
                      <strong className="glx-num">
                        {fmtHome(totals.forex.net)}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <p className="glx-help">
                    Add an FX rate above zero to see the payout.
                  </p>
                )}
              </>
            ) : null}
          </Section>

          <Section title="Notes & terms" summary={doc.terms ? "Set" : "Empty"}>
            <Field label="Notes on the invoice">
              <textarea
                className="input"
                rows={2}
                value={doc.notes}
                onChange={(event) => patchDoc({ notes: event.target.value })}
              />
            </Field>
            <Field label="Terms">
              <textarea
                className="input"
                rows={2}
                value={doc.terms}
                onChange={(event) => patchDoc({ terms: event.target.value })}
              />
            </Field>
          </Section>
        </div>
      ) : (
        <div className="glx-preview">
          <p className="glx-preview-note">
            <Icon name="file" size={14} /> Live preview · A4
          </p>
          <InvoicePaper
            profile={profile}
            doc={doc}
            preset={preset}
            totals={totals}
            fmt={fmt}
            fmtHome={fmtHome}
            homeCode={homeCurrency.code}
          />
        </div>
      )}

      <div className="glx-bar glx-chrome">
        <div className="glx-bar-totals">
          <p>
            <span>Grand total</span>
            <strong className="glx-num">{fmt(totals.grandTotal)}</strong>
          </p>
          <p className="glx-balance">
            <span>Balance due</span>
            <strong className="glx-num">{fmt(totals.balanceDue)}</strong>
          </p>
        </div>
        <div className="glx-bar-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setView(view === "Preview" ? "Edit" : "Preview")}
          >
            <Icon name="file" size={15} />
            {view === "Preview" ? "Edit" : "Preview"}
          </button>
          <button type="button" className="btn" onClick={printInvoice}>
            <Icon name="print" size={15} /> Print
          </button>
          <button type="button" className="btn" onClick={savePdfInvoice}>
            <Icon name="file" size={15} /> Save PDF
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={shareInvoice}
          >
            <Icon name="send" size={15} /> Share
          </button>
        </div>
      </div>

      {draft ? (
        <div
          className="glx-sheet-backdrop"
          role="presentation"
          onMouseDown={() => setDraft(null)}
        >
          <form
            className="glx-sheet"
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              saveLine();
            }}
          >
            <div className="glx-sheet-grip" />
            <h2>
              {doc.items.some((item) => item.id === draft.id)
                ? "Edit line item"
                : "New line item"}
            </h2>
            <Field label="Description">
              <input
                className="input"
                autoFocus
                placeholder="What did you deliver?"
                value={draft.description}
                onChange={(event) =>
                  setDraftField("description", event.target.value)
                }
              />
            </Field>
            <div className="glx-sheet-grid">
              <Field label="Quantity">
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  step="1"
                  value={draft.qty}
                  onChange={(event) =>
                    setDraftField("qty", num(event.target.value))
                  }
                />
              </Field>
              <Field label="Unit price">
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.unitPrice}
                  onChange={(event) =>
                    setDraftField("unitPrice", num(event.target.value))
                  }
                />
              </Field>
            </div>
            <div className="glx-sheet-grid">
              <Field label="Line discount">
                <select
                  className="input"
                  value={draft.discountKind}
                  onChange={(event) =>
                    setDraftField(
                      "discountKind",
                      event.target.value as "percent" | "fixed",
                    )
                  }
                >
                  <option value="percent">Percent %</option>
                  <option value="fixed">Fixed amount</option>
                </select>
              </Field>
              <Field label="Discount value">
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  step="0.5"
                  value={draft.discountValue}
                  onChange={(event) =>
                    setDraftField("discountValue", num(event.target.value))
                  }
                />
              </Field>
            </div>
            {settings.applyTaxes ? (
              <Field
                label="Tax on this line %"
                hint="Starts from the invoice bracket, but this line can differ."
              >
                <input
                  className="input glx-num"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={draft.taxRate}
                  onChange={(event) =>
                    setDraftField("taxRate", num(event.target.value))
                  }
                />
              </Field>
            ) : null}
            {draftTotals ? (
              <p className="glx-sheet-total">
                <span>Line total</span>
                <strong className="glx-num">
                  {fmt(draftTotals.total)}
                </strong>
              </p>
            ) : null}
            <div className="glx-sheet-actions">
              {doc.items.some((item) => item.id === draft.id) ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => removeLine(draft.id)}
                >
                  <Icon name="trash" size={14} /> Delete
                </button>
              ) : null}
              <button
                type="button"
                className="btn"
                onClick={() => setDraft(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save line
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function InvoicePaper({
  profile,
  doc,
  preset,
  totals,
  fmt,
  fmtHome,
  homeCode,
}: {
  profile: Profile;
  doc: InvoiceDoc;
  preset: TaxPreset;
  totals: InvoiceComputation;
  fmt: (value: number) => string;
  fmtHome: (value: number) => string;
  homeCode: string;
}) {
  const taxesOn = doc.settings.applyTaxes;
  return (
    <article className="glx-paper" id="glx-paper">
      <header className="glx-paper-head">
        <div className="glx-paper-org">
          {profile.logo ? (
            <img
              className="glx-logo"
              src={profile.logo}
              alt={`${profile.business || "Business"} logo`}
            />
          ) : (
            <span className="glx-logo glx-logo-fallback">
              {(profile.business || "G").slice(0, 1).toUpperCase()}
            </span>
          )}
          <div>
            <p className="glx-paper-brand">
              {profile.business || "Your business"}
            </p>
            <p className="glx-paper-addr">{profile.address}</p>
            <p className="glx-paper-addr">
              {[profile.phone, profile.email].filter(Boolean).join(" · ")}
            </p>
            {taxesOn && profile.taxId ? (
              <p className="glx-paper-addr">
                {preset.taxIdLabel}: {profile.taxId}
              </p>
            ) : null}
          </div>
        </div>
        <div className="glx-paper-meta">
          <span>Invoice</span>
          <strong>{doc.number}</strong>
          <p>
            Issued <b>{formatDate(doc.issueDate)}</b>
          </p>
          <p>
            Due <b>{formatDate(doc.dueDate)}</b>
          </p>
          <p>{doc.currencyCode === "CUSTOM" ? "" : doc.currencyCode}</p>
        </div>
      </header>

      <div className="glx-paper-bill">
        <p className="glx-kicker">Billed to</p>
        <strong>{doc.clientName || "Client name"}</strong>
        {doc.clientEmail ? <p>{doc.clientEmail}</p> : null}
        {doc.clientAddress ? (
          <p className="glx-pre">{doc.clientAddress}</p>
        ) : null}
      </div>

      <table className="glx-table">
        <thead>
          <tr>
            <th>Description</th>
            <th className="glx-r">Qty</th>
            <th className="glx-r">Rate</th>
            {taxesOn ? <th className="glx-r">Tax</th> : null}
            <th className="glx-r">Amount</th>
          </tr>
        </thead>
        <tbody>
          {totals.lines.map((line) => (
            <tr key={line.item.id}>
              <td>{line.item.description || "—"}</td>
              <td className="glx-r">{line.item.qty}</td>
              <td className="glx-r">{fmt(line.item.unitPrice)}</td>
              {taxesOn ? (
                <td className="glx-r">{formatRate(line.item.taxRate)}</td>
              ) : null}
              <td className="glx-r">{fmt(line.taxable)}</td>
            </tr>
          ))}
          {!totals.lines.length ? (
            <tr>
              <td colSpan={taxesOn ? 5 : 4} className="glx-empty">
                No line items yet
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <div className="glx-paper-bottom">
        <div className="glx-paper-notes">
          {doc.notes ? (
            <>
              <p className="glx-kicker">Notes</p>
              <p>{doc.notes}</p>
            </>
          ) : null}
          {doc.terms ? (
            <>
              <p className="glx-kicker">Terms</p>
              <p>{doc.terms}</p>
            </>
          ) : null}
          {profile.payment ? (
            <>
              <p className="glx-kicker">Payment details</p>
              <p className="glx-pre">{profile.payment}</p>
            </>
          ) : null}
        </div>

        <div className="glx-totals">
          <p>
            <span>Subtotal</span>
            <strong className="glx-num">{fmt(totals.subtotal)}</strong>
          </p>
          {totals.lineDiscount > 0 ? (
            <p>
              <span>Line discounts</span>
              <strong className="glx-num">−{fmt(totals.lineDiscount)}</strong>
            </p>
          ) : null}
          {totals.invoiceDiscount > 0 ? (
            <p>
              <span>
                Discount ({doc.settings.invoiceDiscountStage === "before"
                  ? "before tax"
                  : "after tax"})
              </span>
              <strong className="glx-num">
                −{fmt(totals.invoiceDiscount)}
              </strong>
            </p>
          ) : null}
          {taxesOn &&
            totals.taxComponents.map((component) => (
              <p key={component.label}>
                <span>{component.label}</span>
                <strong className="glx-num">{fmt(component.amount)}</strong>
              </p>
            ))}
          {totals.shipping > 0 ? (
            <p>
              <span>Shipping</span>
              <strong className="glx-num">{fmt(totals.shipping)}</strong>
            </p>
          ) : null}
          {totals.roundOff !== 0 ? (
            <p>
              <span>Round off</span>
              <strong className="glx-num">
                {totals.roundOff > 0 ? "+" : "−"}
                {fmt(Math.abs(totals.roundOff))}
              </strong>
            </p>
          ) : null}
          <p className="glx-grand">
            <span>Grand total</span>
            <strong className="glx-num">{fmt(totals.grandTotal)}</strong>
          </p>
          {totals.advancePaid > 0 ? (
            <p>
              <span>Advance paid</span>
              <strong className="glx-num">−{fmt(totals.advancePaid)}</strong>
            </p>
          ) : null}
          <p className="glx-balance">
            <span>Balance due</span>
            <strong className="glx-num">{fmt(totals.balanceDue)}</strong>
          </p>
          {totals.withholding > 0 ? (
            <>
              <p>
                <span>Estimated withholding</span>
                <strong className="glx-num">
                  −{fmt(totals.withholding)}
                </strong>
              </p>
              <p>
                <span>Net after withholding</span>
                <strong className="glx-num">
                  {fmt(totals.netAfterWithholding)}
                </strong>
              </p>
            </>
          ) : null}
        </div>
      </div>

      {totals.forex.applied ? (
        <div className="glx-fx">
          <p className="glx-kicker">Settlement in {homeCode}</p>
          <p>
            <span>Converted amount</span>
            <strong className="glx-num">
              {fmtHome(totals.forex.converted)}
            </strong>
          </p>
          <p>
            <span>Forex cut (markup + fee)</span>
            <strong className="glx-num">−{fmtHome(totals.forex.cut)}</strong>
          </p>
          <p className="glx-fx-net">
            <span>Net home payout</span>
            <strong className="glx-num">{fmtHome(totals.forex.net)}</strong>
          </p>
        </div>
      ) : null}

      <footer className="glx-paper-foot">
        {profile.business || "Thank you"} · {doc.number} ·{" "}
        {fmt(totals.balanceDue)} due by {formatDate(doc.dueDate)}
      </footer>
    </article>
  );
}
