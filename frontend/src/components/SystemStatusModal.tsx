import { Activity, Database, RefreshCw, ShieldAlert, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchSystemStatus, syncSingleProvider } from "../api/client";
import { UI_STRINGS } from "../i18n/translations";
import { usePreferencesStore } from "../store/preferencesStore";
import type { ProviderHealthState, SystemStatusResponse } from "../types/api";

interface SystemStatusModalProps {
  open: boolean;
  onClose: () => void;
  onSyncAll: () => Promise<void>;
  onProviderSynced: () => Promise<void>;
  syncingAll: boolean;
}

const STATE_BADGE: Record<ProviderHealthState, { label: string; className: string }> = {
  healthy: {
    label: "Healthy",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  idle: {
    label: "Idle (Not Synced)",
    className: "border-slate-600 bg-slate-800 text-slate-300",
  },
  degraded: {
    label: "Degraded",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  circuit_open: {
    label: "Circuit Open",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${mins}m`;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function SystemStatusModal({
  open,
  onClose,
  onSyncAll,
  onProviderSynced,
  syncingAll,
}: SystemStatusModalProps) {
  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);
  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  const loadStatus = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const snapshot = await fetchSystemStatus(signal);
      setStatus(snapshot);
      setError(null);
    } catch (err) {
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : "Failed to fetch system status");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void loadStatus(controller.signal);
    return () => controller.abort();
  }, [open, loadStatus]);

  if (!open) return null;

  const handleSyncSingle = async (providerId: string) => {
    setSyncingProvider(providerId);
    try {
      await syncSingleProvider(providerId);
      await onProviderSynced();
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Sync failed for ${providerId}`);
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleSyncAllClick = async () => {
    await onSyncAll();
    await loadStatus();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="System Health & Live Data Freshness"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">{t.systemHealthTitle}</h2>
              <p className="text-xs text-slate-400">{t.systemHealthSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !status ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Loading telemetry pipeline status...
            </div>
          ) : status ? (
            <>
              {/* High-level operational KPIs */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Storage Backend
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                    <Database className="h-3.5 w-3.5 text-sky-400" />
                    <span className="truncate">{status.storage_backend}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Env: {status.environment} · Up {formatUptime(status.uptime_seconds)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Auto-Sync Scheduler
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-100">
                    {status.auto_sync_enabled
                      ? `Active (every ${Math.round(status.auto_sync_interval_seconds / 60)}m)`
                      : "Manual On-Demand"}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Next: {formatTimestamp(status.next_scheduled_sync_at)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Live Stations Cached
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-emerald-300">
                    {status.total_stations}
                  </div>
                  <div className="text-[10px] text-slate-500">Weather &amp; groundwater mesh</div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Active OGD Sources
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-sky-300">
                    {status.total_active_sources}/19
                  </div>
                  <div className="text-[10px] text-slate-500">CC BY 4.0 Austria catalog</div>
                </div>
              </div>

              {/* Per-Provider Live Freshness Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Live Ingestion Connectors ({status.providers.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadStatus()}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700"
                    >
                      {t.refresh}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSyncAllClick()}
                      disabled={syncingAll || syncingProvider !== null}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${syncingAll ? "animate-spin" : ""}`} />
                      {syncingAll ? t.syncing : t.syncAllProviders}
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5">Provider</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Stations</th>
                        <th className="px-3 py-2.5 text-right">Obs</th>
                        <th className="px-3 py-2.5">Last Sync</th>
                        <th className="px-3 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-slate-900/50">
                      {status.providers.map((p) => {
                        const badge = STATE_BADGE[p.status] ?? STATE_BADGE.idle;
                        const busy = syncingProvider === p.provider_id || syncingAll;
                        return (
                          <tr key={p.provider_id} className="hover:bg-slate-800/40">
                            <td className="px-3.5 py-2.5">
                              <div className="font-medium text-slate-100">{p.display_name}</div>
                              <div className="text-[10px] text-slate-400">
                                {p.provider_id} · {p.cadence}
                              </div>
                              {p.error_message && (
                                <div className="mt-0.5 max-w-xs truncate text-[10px] text-rose-300">
                                  {p.error_message}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                              {p.stations_upserted}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                              {p.observations_upserted}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-slate-300">
                              {formatTimestamp(p.last_sync_at)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSyncSingle(p.provider_id)}
                                className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-medium text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-40"
                              >
                                {syncingProvider === p.provider_id ? "..." : "Sync"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-6 py-3 text-[11px] text-slate-400">
          <span>
            Enable automated background polling in production via{" "}
            <code className="text-slate-300">AUTO_SYNC_ENABLED=true</code>.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            {t.done}
          </button>
        </div>
      </div>
    </div>
  );
}
