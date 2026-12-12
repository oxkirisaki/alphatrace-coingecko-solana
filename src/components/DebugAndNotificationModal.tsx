import React from 'react';
import {
  X,
  BellRing,
  Download,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertTriangle,
  Terminal,
  RefreshCw,
  Radio,
  Zap,
} from 'lucide-react';
import {
  BrowserNotifPermissionState,
  DebugTelemetryEntry,
} from '../services/browserNotification';

interface DebugAndNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifPermission: BrowserNotifPermissionState;
  notifStatusMessage: string | null;
  onRequestBrowserPermission: () => void;
  soundAlertEnabled: boolean;
  onToggleSoundAlert: (next: boolean) => void;
  backgroundPollingEnabled: boolean;
  onToggleBackgroundPolling: (next: boolean) => void;
  pollingIntervalSeconds: number;
  onChangePollingIntervalSeconds: (sec: number) => void;
  onTestInstantNotification: () => void;
  onDownloadDebugAppHtml: () => void;
  onDownloadDebugJson: () => void;
  telemetryLogs: DebugTelemetryEntry[];
  onClearTelemetryLogs: () => void;
  radarWalletsCount: number;
}

export const DebugAndNotificationModal: React.FC<DebugAndNotificationModalProps> = ({
  isOpen,
  onClose,
  notifPermission,
  notifStatusMessage,
  onRequestBrowserPermission,
  soundAlertEnabled,
  onToggleSoundAlert,
  backgroundPollingEnabled,
  onToggleBackgroundPolling,
  pollingIntervalSeconds,
  onChangePollingIntervalSeconds,
  onTestInstantNotification,
  onDownloadDebugAppHtml,
  onDownloadDebugJson,
  telemetryLogs,
  onClearTelemetryLogs,
  radarWalletsCount,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white text-zinc-950">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-4 w-4 text-zinc-500" />
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-zinc-950">
                Alerts, Audio &amp; RPC Diagnostics
              </h2>
              <p className="text-xs text-zinc-500">
                Manage browser push notifications, background polling, and standalone diagnostic exports
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close alerts diagnostics"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="divide-y divide-zinc-200 overflow-y-auto text-xs">
          {/* Export Strip */}
          <div className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
            <div>
              <div className="font-medium text-zinc-950">Standalone Diagnostics Export</div>
              <p className="mt-0.5 text-zinc-500">
                Export an offline HTML monitor or raw JSON telemetry bundle ({radarWalletsCount} tracked wallets).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onDownloadDebugAppHtml}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Monitor (.html)</span>
              </button>
              <button
                type="button"
                onClick={onDownloadDebugJson}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Terminal className="h-3.5 w-3.5 text-zinc-500" />
                <span>Export Log (.json)</span>
              </button>
            </div>
          </div>

          {/* Notification Permission & Background Polling */}
          <div className="grid grid-cols-1 divide-y divide-zinc-200 md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-zinc-950">Browser Push Permission</span>
                <span
                  className={`font-mono text-[11px] font-medium ${
                    notifPermission === 'granted'
                      ? 'text-emerald-700'
                      : notifPermission === 'denied'
                      ? 'text-rose-600'
                      : 'text-amber-600'
                  }`}
                >
                  {notifPermission === 'granted'
                    ? 'Granted'
                    : notifPermission === 'denied'
                    ? 'Denied'
                    : notifPermission}
                </span>
              </div>
              <p className="text-zinc-500">
                Delivers desktop push alerts, tab title flashes, and sonar audio cues when a tracked Smart Wallet enters a token.
              </p>

              {notifStatusMessage && (
                <div className="flex items-start gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-2.5 text-[11px] text-zinc-700">
                  {notifPermission === 'granted' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                  <span>{notifStatusMessage}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onRequestBrowserPermission}
                  className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 px-3 py-1.5 font-medium text-white hover:bg-zinc-800"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>
                    {notifPermission === 'granted' ? 'Refresh Permission' : 'Enable Notifications'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSoundAlert(!soundAlertEnabled)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  {soundAlertEnabled ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Sound: On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
                      <span>Sound: Off</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-zinc-950">Background Radar Polling</span>
                <button
                  type="button"
                  onClick={() => onToggleBackgroundPolling(!backgroundPollingEnabled)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                    backgroundPollingEnabled
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                  }`}
                >
                  <Radio className="h-3 w-3" />
                  <span>{backgroundPollingEnabled ? 'Active' : 'Paused'}</span>
                </button>
              </div>
              <p className="text-zinc-500">
                Polls on-chain wallet buys at your selected cadence and emits instant alerts with wallet Alpha Score.
              </p>

              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-600">Poll interval</span>
                <div className="flex items-center gap-1 font-mono tabular-nums">
                  {[20, 40, 60].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChangePollingIntervalSeconds(sec)}
                      className={`rounded-md border px-2.5 py-1 font-medium ${
                        pollingIntervalSeconds === sec
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onTestInstantNotification}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Send Test Live Alert</span>
              </button>
            </div>
          </div>

          {/* Telemetry Console */}
          <div className="p-5">
            <div className="rounded-lg border border-zinc-200 bg-zinc-950 p-4 text-zinc-100">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="font-mono text-[11px] font-medium text-zinc-100">
                    Telemetry Console — CoinGecko Onchain &amp; Mainnet RPC
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClearTelemetryLogs}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="mt-3 max-h-52 space-y-2 overflow-y-auto font-mono text-[11px]">
                {telemetryLogs.length > 0 ? (
                  telemetryLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded border border-zinc-800 bg-zinc-900 px-3 py-2"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-medium ${
                            entry.status === 'SUCCESS'
                              ? 'text-emerald-400'
                              : entry.status === 'WARN'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          [{entry.category}] {entry.title}
                        </span>
                        <span className="text-zinc-400 tabular-nums">
                          {entry.timestamp}
                          {entry.latencyMs !== undefined ? ` · ${entry.latencyMs}ms` : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 break-all text-zinc-300">{entry.detail}</div>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center text-zinc-500">
                    No telemetry entries yet. Trigger a test alert or live scan to inspect RPC timing.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3 text-xs">
          <span className="text-zinc-500">
            Clicking any push alert opens the Follow Buy execution modal.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-zinc-950 px-4 py-1.5 font-medium text-white hover:bg-zinc-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
