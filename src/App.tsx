import { GlobexaInvoice } from "./apps/globexa-invoice/GlobexaInvoice";
import { ToastProvider } from "./components/ui";

export default function App() {
  return (
    <ToastProvider>
      <div className="app-shell">
        <header className="app-top">
          <span className="app-mark">G</span>
          <div className="app-brand">
            <strong>GlobexaTech</strong>
            <small>Invoice Generator</small>
          </div>
          <span className="app-local">
            <span className="app-dot" />
            Local-first · data stays on this device
          </span>
        </header>
        <main className="app-main">
          <GlobexaInvoice />
        </main>
      </div>
    </ToastProvider>
  );
}
