# GlobexaTech Invoice Generator

A mobile-first invoice app: save your business branding once, bill in ₹, DH, $, €, £ or
your own currency, and let the tax rules follow the currency. Every figure recalculates
as you type — there is no "Calculate" button.

Everything runs in the browser. There is no backend, no account and no network call:
the business profile, tax preferences and the current invoice are stored in
`localStorage` on the device.

## What it does

- **Saved branding** — logo upload, business name, address, phone/email, auto-labelled
  tax ID (GSTIN / TRN / VAT Number / Tax ID–EIN), payment, bank or UPI notes, default
  currency and supplier state.
- **Currency-reactive tax** — INR loads Indian GST with CGST + SGST or IGST, AED loads
  UAE VAT, EUR/GBP load VAT, USD and other codes load Sales Tax. Turn *Auto-match* off
  to keep one currency under another regime (for example USD billed under Indian GST
  export rules), or off entirely with the master *Apply taxes* switch.
- **Custom tax lines** — add or rename a tax or withholding line; it is stored with the
  business profile.
- **Live math** — line discounts, invoice discount before/after tax, shipping,
  round-off, advance paid, TDS/withholding, and an optional forex cut showing the net
  home payout.
- **Mobile workflow** — collapsible cards, line items edited in a bottom sheet, a
  sticky bar with Grand Total, Balance Due, Preview, PDF and Share.
- **A4 preview** — one-tap preview and print layout for desktop browsers.

## Run it

Requires Node 20+ (Bun also works).

```bash
# install
npm install

# start the dev server (http://127.0.0.1:5307)
npm run dev

# typecheck + production build into dist/
npm run build

# serve the production build (http://127.0.0.1:4307)
npm run preview
```

Sample data is seeded on first load: an INR invoice for a Bengaluru studio with 18% GST.
Clear the site data or edit the profile to start from your own details.

## Project structure

```
src/
  apps/globexa-invoice/
    taxes.ts             currency table, tax presets, currency formatting
    engine.ts            pure calculation engine (no React)
    GlobexaInvoice.tsx   screens, forms and invoice paper
  components/            icons and small UI primitives
  lib/format.ts          dates, numbers, clipboard
  lib/store.ts           localStorage persistence hook
  styles-base.css        design tokens and controls
  styles-globexa.css     app styles, dark palette, print rules
```

`engine.ts` and `taxes.ts` contain no React: formulas, currency switching and tax
on/off states are plain functions, so they can be tested or reused from a backend or
a native shell.

## Android / Play Store

This app is a static frontend, so **Capacitor can package it as-is** — there is no Node
server to deploy or wrap. The only two browser features that do not exist inside an
Android WebView are the native share sheet and `window.print()`; see the caveats below
before you build the release.

### 1. Prerequisites

- Node 20+, JDK 21 and the latest Android Studio (with SDK 36 / Android 16).
- A Google Play Console developer account (one-time US$25).

### 2. Add Capacitor and the Android project

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/share
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

`capacitor.config.ts` already sets the app id `com.globexatech.invoicegenerator`, the
name and `webDir: "dist"`. The Android project is generated in `android/` and is
intentionally git-ignored; only the web source belongs in this repository.

### 3. App identity and icons

- In `android/app/build.gradle`, set `applicationId "com.globexatech.invoicegenerator"`
  (it must match `capacitor.config.ts`), `versionCode 1`, `versionName "1.0.0"`.
- Replace the launcher icons: put a 1024×1024 PNG at `assets/icon-only.png` and a
  2732×2732 splash at `assets/splash.png`, then run
  `npx @capacitor/assets generate --android`.
- The app name lives in `android/app/src/main/res/values/strings.xml`.

### 4. Make Share and PDF work natively

`navigator.share` is **undefined inside the Android WebView**, and `window.print()`
does not open a print dialog there. Both work in a desktop browser, so wire the native
paths before release:

```bash
npm install @capacitor/share
npm install @capgo/capacitor-printer   # or another maintained Capacitor print plugin
```

```ts
import { Capacitor } from "@capacitor/core";

// Share
if (Capacitor.isNativePlatform()) {
  const { Share } = await import("@capacitor/share");
  await Share.share({ title, text, dialogTitle: "Share invoice" });
} else {
  // existing Web Share / clipboard fallback
}

// Print / Save as PDF
if (Capacitor.isNativePlatform()) {
  const { Printer } = await import("@capgo/capacitor-printer");
  await Printer.printWebView({ name: "Invoice" });
} else {
  window.print();
}
```

Check the plugin's current API before shipping; wrapper names and options change
between major versions. If you would rather send a real PDF file, generate it with a
PDF plugin (for example Capawesome's PDF Generator) and hand the file to
`@capacitor/share`.

### 5. Build the release bundle

1. In Android Studio: **Build → Generate Signed App Bundle / APK → Android App Bundle**.
2. Create or reuse a keystore (`.jks`). Keep it and its passwords safe — Play requires
   the same key for every update. Never commit the keystore.
3. Choose `release`, finish the wizard, and collect
   `android/app/release/app-release.aab`.
4. Test the signed build on a real phone (or `adb install` the release APK) before
   uploading.

### 6. Play Console checklist

1. **Create the app** — name, default language, "App", "Free".
2. **Store listing** — short description (80 chars), full description (4000 chars),
   app icon 512×512, feature graphic 1024×500, at least 2 phone screenshots.
3. **Privacy policy** — required even when you collect nothing. `PRIVACY.md` in this
   repository is a ready statement; publish it (for example as a GitHub Pages page or a
   page on globexatech.com) and paste the public URL into Play Console.
4. **Data safety** — declare *no data collected, no data shared*, no ads, no tracking.
   That is accurate for this build: there is no network call.
5. **Content rating** — complete the questionnaire (a business tool, no user content).
6. **Target audience** — 18+ or "business users"; do not target children.
7. **App access** — all functionality is available without login, so no credentials are
   needed.
8. **Target API level** — new apps and updates must target API 36 (Android 16) since
   31 August 2026.
9. **Testing requirement** — personal developer accounts created after 13 November 2023
   must run a closed test with **at least 12 testers who stay opted in for 14 continuous
   days** before applying for production access. Organisation accounts (with a verified
   D-U-N-S number) are exempt.
10. **Rollout** — internal testing → closed testing → apply for production → staged
    rollout (start at 5–10%). Review usually takes a few days; expect longer for a new
    account.

### Notes and limitations

- Invoices live on the device. Uninstalling the app or clearing app data deletes them —
  tell users to keep exported copies. If you later need cloud backup, that requires a
  backend and a privacy-policy update.
- The print/PDF flow is browser-native today. On Android it needs the plugin step above;
  otherwise the PDF button will do nothing in the app.
- Nothing here is tax advice. Default rates are presets; confirm the rates and tax-ID
  format for your jurisdiction before issuing real invoices.
