import { AlertTriangle, ExternalLink, FileText, Scale, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { usePreferencesStore } from "../store/preferencesStore";

export type LegalTabId = "impressum" | "privacy" | "disclaimer";

interface LegalModalProps {
  open: boolean;
  initialTab?: LegalTabId;
  onClose: () => void;
}

const IMPRESSUM_OPERATOR =
  import.meta.env.VITE_IMPRESSUM_OPERATOR ||
  "Privates, nicht-kommerzielles Open-Source-Projekt (Betreiber konfigurierbar via VITE_IMPRESSUM_OPERATOR)";
const IMPRESSUM_ADDRESS =
  import.meta.env.VITE_IMPRESSUM_ADDRESS ||
  "Österreich (Anschrift konfigurierbar via VITE_IMPRESSUM_ADDRESS)";
const IMPRESSUM_EMAIL =
  import.meta.env.VITE_IMPRESSUM_EMAIL ||
  "Konfigurierbar via VITE_IMPRESSUM_EMAIL (GitHub Issues: DanielBallardP/GeoSphereAustria)";
const IMPRESSUM_WEBSITE =
  import.meta.env.VITE_IMPRESSUM_WEBSITE ||
  "https://github.com/DanielBallardP/GeoSphereAustria";

export function LegalModal({ open, initialTab = "impressum", onClose }: LegalModalProps) {
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab);
  const language = usePreferencesStore((s) => s.language);
  const isDe = language === "de";

  if (!open) return null;

  const tabs: Array<{ id: LegalTabId; label: string; icon: typeof Scale }> = [
    { id: "impressum", label: isDe ? "Impressum" : "Imprint", icon: Scale },
    { id: "privacy", label: isDe ? "Datenschutz (DSGVO)" : "Privacy (GDPR)", icon: ShieldCheck },
    {
      id: "disclaimer",
      label: isDe ? "Haftung & Transparenz" : "Disclaimer & Models",
      icon: FileText,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      data-testid="legal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="legal-modal-title" className="text-base font-semibold text-white">
              {isDe
                ? "KlimaAtlas 3D Österreich — Rechtliches & Transparenz"
                : "KlimaAtlas 3D Austria — Legal Notice & Privacy"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isDe
                ? "Impressum (§ 25 MedienG / § 5 ECG), Datenschutzerklärung (DSGVO) & Haftungsausschluss"
                : "Austrian Imprint (§ 25 MedienG / § 5 ECG), GDPR Privacy Notice & Hazard Disclaimer"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isDe ? "Schließen" : "Close"}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 bg-slate-950/50 px-6 py-2.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-sky-400/70 bg-sky-500/20 text-white"
                    : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs leading-relaxed text-slate-300">
          {activeTab === "impressum" && (
            <>
              <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 text-sky-200">
                <strong className="font-semibold text-white">
                  {isDe ? "Unabhängigkeitshinweis:" : "Independence Notice:"}
                </strong>{" "}
                {isDe
                  ? "KlimaAtlas 3D Österreich ist ein unabhängiges, nicht-kommerzielles Open-Source-Informationsprojekt und steht in keiner amtlichen oder organisatorischen Verbindung zur Bundesanstalt GeoSphere Austria, dem BMLUK, dem BEV oder den Hydrographischen Diensten der Länder. Alle verwendeten amtlichen Datensätze werden unter Creative Commons Namensnennung 4.0 (CC BY 4.0) eingebunden."
                  : "KlimaAtlas 3D Austria is an independent, non-commercial open-source civic information project and is NOT affiliated with or endorsed by the Austrian federal agency GeoSphere Austria, BMLUK, BEV, or state hydrography offices. Official datasets are used strictly under CC BY 4.0 open-data licenses."}
              </div>

              <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {isDe
                    ? "Offenlegung gemäß § 25 MedienG & § 5 ECG"
                    : "Austrian Statutory Disclosure (§ 25 MedienG / § 5 ECG)"}
                </h3>
                <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <dt className="font-medium text-slate-400">
                    {isDe ? "Medieninhaber / Betreiber" : "Operator / Publisher"}
                  </dt>
                  <dd className="sm:col-span-2 text-slate-100">{IMPRESSUM_OPERATOR}</dd>

                  <dt className="font-medium text-slate-400">
                    {isDe ? "Sitz / Anschrift" : "Location / Address"}
                  </dt>
                  <dd className="sm:col-span-2 text-slate-100">{IMPRESSUM_ADDRESS}</dd>

                  <dt className="font-medium text-slate-400">
                    {isDe ? "Kontakt" : "Contact"}
                  </dt>
                  <dd className="sm:col-span-2 text-slate-100">{IMPRESSUM_EMAIL}</dd>

                  <dt className="font-medium text-slate-400">
                    {isDe ? "Projekt-Repository / Web" : "Repository / Web"}
                  </dt>
                  <dd className="sm:col-span-2">
                    <a
                      href={IMPRESSUM_WEBSITE}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                    >
                      {IMPRESSUM_WEBSITE}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>

                  <dt className="font-medium text-slate-400">
                    {isDe ? "Blattlinie (§ 25 Abs. 4 MedienG)" : "Editorial Purpose"}
                  </dt>
                  <dd className="sm:col-span-2 text-slate-300">
                    {isDe
                      ? "Unabhängige, gemeinwohlorientierte Visualisierung frei zugänglicher österreichischer Klima-, Wetter-, Gewässer- und Geodaten zur sachlichen Information der Öffentlichkeit."
                      : "Independent, civic-interest visualization of freely accessible Austrian climate, weather, hydrology, and geospatial open data for public education."}
                  </dd>
                </dl>
              </section>
            </>
          )}

          {activeTab === "privacy" && (
            <>
              <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {isDe
                    ? "1. Keine Tracking-Cookies & lokale Einstellungen"
                    : "1. Zero Tracking Cookies & Local Preferences"}
                </h3>
                <p>
                  {isDe
                    ? "KlimaAtlas 3D Österreich setzt keine Werbe- oder Analyse-Cookies, kein Google Analytics und kein Nutzer-Tracking ein. Ihre Sprachwahl (DE/EN) und Designwahl (Hell/Dunkel) werden ausschließlich lokal im Browser (localStorage) gespeichert und niemals an Dritte übermittelt."
                    : "KlimaAtlas 3D Austria uses zero advertising or analytics cookies and no user tracking. Your language (DE/EN) and theme (Light/Dark) preferences are stored exclusively locally in your browser's localStorage."}
                </p>
              </section>

              <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {isDe
                    ? "2. Externe Karten- & Höhenmodell-Kachelserver (Art. 13 DSGVO)"
                    : "2. External Map & Elevation Tile Hosts (GDPR Art. 13)"}
                </h3>
                <p>
                  {isDe
                    ? "Zur Darstellung der interaktiven 3D-Österreichkarte lädt Ihr Browser Karten- und Reliefkacheln direkt von folgenden externen Diensten. Dabei wird technisch bedingt Ihre IP-Adresse an diese Server übermittelt (Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO — berechtigtes Interesse an der stabilen Kartenbereitstellung):"
                    : "To render the interactive 3D map of Austria, your browser fetches basemap and elevation tiles directly from the external hosts below, which technically transmits your IP address (legal basis: GDPR Art. 6(1)(f) legitimate interest in delivering map tiles):"}
                </p>
                <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
                  <li>
                    <strong className="text-slate-100">basemap.at</strong> (
                    <code>mapsneu.wien.gv.at</code>) —{" "}
                    {isDe
                      ? "Offizielle Verwaltungsgrundkarte Österreichs (Stadt Wien / Länder, CC BY 4.0)."
                      : "Official Austrian public administration basemap (City of Vienna / States, CC BY 4.0)."}
                  </li>
                  <li>
                    <strong className="text-slate-100">AWS Mapzen Terrarium DEM</strong> (
                    <code>s3.amazonaws.com</code>) —{" "}
                    {isDe
                      ? "Standard-3D-Höhenmodell-Kacheln (sofern der Betreiber keinen selbst gehosteten BEV-Kachelserver via BEV_TERRAIN_TILES_URL konfiguriert hat)."
                      : "Default 3D terrain elevation tiles (unless the operator self-hosts BEV elevation tiles via BEV_TERRAIN_TILES_URL)."}
                  </li>
                </ul>
              </section>

              <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {isDe ? "3. Ihre Rechte nach DSGVO" : "3. Your GDPR Rights"}
                </h3>
                <p>
                  {isDe
                    ? "Sie haben gemäß DSGVO das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung sowie Beschwerde bei der Österreichischen Datenschutzbehörde (dsb.gv.at). Da keine Benutzerkonten oder personenbezogenen Profile gespeichert werden, genügt zum Löschen lokaler Einstellungen das Leeren des Browser-Speichers."
                    : "Under GDPR you have the right to access, rectification, erasure, restriction, and to lodge a complaint with the Austrian Data Protection Authority (dsb.gv.at). Because no user accounts or personal profiles are stored, clearing browser storage removes all local preferences."}
                </p>
              </section>
            </>
          )}

          {activeTab === "disclaimer" && (
            <>
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-amber-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <strong className="font-semibold text-white">
                      {isDe
                        ? "Wichtiger Haftungsausschluss für Naturgefahren & Entscheidungen:"
                        : "Important Hazard & Decision-Making Disclaimer:"}
                    </strong>{" "}
                    {isDe
                      ? "Alle Zukunftsprojektionen (2028–2100), Hochwasserkorridore (HORA-Illustration), Lawinen-/Permafrost-Stufen (EAWS-Illustration), Grundwasser-Prognosen und Hitzekarten dienen ausschließlich der anschaulichen Klimabildung. Sie ersetzen KEINESFALLS amtliche Gefahrenzonenpläne, tagesaktuelle Wetter-/Hochwasser-/Lawinenwarnungen oder gutachterliche Bau- und Grundstücksprüfungen."
                      : "All future climate projections (2028–2100), HORA flood corridor illustrations, EAWS avalanche/permafrost indicators, groundwater projections, and heat maps are strictly for educational climate awareness. They do NOT replace official legal hazard zoning maps, live government warnings, or engineering assessments."}
                  </div>
                </div>
              </div>

              <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {isDe
                    ? "3-Stufen-Transparenzkennzeichnung aller Ebenen"
                    : "3-Tier Honest Provenance System"}
                </h3>
                <ul className="space-y-1.5">
                  <li>
                    <span className="font-semibold text-emerald-300">
                      ● {isDe ? "Live Messdaten:" : "Live Observed:"}
                    </span>{" "}
                    {isDe
                      ? "Direkt aus offiziellen österreichischen Messnetzen übernommene Stationswerte (GeoSphere TAWES, eHYD, Hydrographie OÖ/Tirol/Kärnten)."
                      : "Direct observations ingested from official Austrian monitoring networks (GeoSphere TAWES, eHYD, OÖ/Tirol/Kärnten)."}
                  </li>
                  <li>
                    <span className="font-semibold text-sky-300">
                      ● {isDe ? "Offizielle Geodaten:" : "Official Geodata:"}
                    </span>{" "}
                    {isDe
                      ? "Authentische amtliche Geometrien und Grundkarten (BEV / Statistik Austria Bundesländer- & Bezirksgrenzen, basemap.at)."
                      : "Authentic official geometries and basemaps (BEV / Statistik Austria state & district boundaries, basemap.at)."}
                  </li>
                  <li>
                    <span className="font-semibold text-amber-300">
                      ● {isDe ? "Vereinfachtes Klimamodell:" : "Simplified Climate Model:"}
                    </span>{" "}
                    {isDe
                      ? "Parametrische, an ÖKS15 / EURO-CORDEX / APCC AAR2 kalibrierte Modell- und Regionalapproximationen (inkl. schematischer Risikokorridore und P10–P90-Bandbreiten)."
                      : "Parametric climate approximations and stylized regional corridors calibrated to ÖKS15 / EURO-CORDEX / APCC AAR2 (with P10–P90 uncertainty bands)."}
                  </li>
                </ul>
              </section>

              <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {isDe
                    ? "Offizielle österreichische Warn- & Fachportale"
                    : "Official Austrian Warning & Hazard Portals"}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "hora.gv.at (Hochwasser)", url: "https://www.hora.gv.at/" },
                    { label: "lawinen.report (Lawinen)", url: "https://lawinen.report/" },
                    { label: "warnungen.zamg.at (Wetter)", url: "https://warnungen.zamg.at/" },
                    { label: "ehyd.gv.at (Hydrographie)", url: "https://ehyd.gv.at/" },
                    { label: "geosphere.at (GeoSphere)", url: "https://www.geosphere.at/" },
                  ].map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-400/60 hover:underline"
                    >
                      {link.label}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-6 py-3 text-[11px] text-slate-400">
          <span>
            {isDe
              ? "Datenquellen: GeoSphere Austria, eHYD/BMLUK, BEV, BFW u. a. (CC BY 4.0)"
              : "Data Sources: GeoSphere Austria, eHYD/BMLUK, BEV, BFW et al. (CC BY 4.0)"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            {isDe ? "Schließen" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
