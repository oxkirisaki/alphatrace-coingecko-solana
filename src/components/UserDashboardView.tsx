import React, { useState, useMemo } from 'react';
import {
  Power,
  Cpu,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  Copy,
  Check,
  BellRing,
  Radio,
  Radar,
  Zap,
  TrendingUp,
  ArrowUpRight,
  Layers,
  CheckCircle2,
  BarChart3,
  ExternalLink,
  Download,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ConfluenceSignal,
  ChainId,
  RadarBuyNotification,
  EarlyBuyerWallet,
  FollowBuyPayload,
  AlphaDiscoveryReport,
  TakeProfitStage,
  ParallelTpCloseResult,
  WhaleTransactionEvent,
} from '../types';
import { ConnectedTradingWallet } from '../services/walletVault';
import {
  formatUsd,
  formatChainName,
  getChainNativeSymbol,
  NativeChainPrices,
  getExplorerWalletUrl,
  getExplorerTokenUrl,
  getExplorerTxUrl,
  getExplorerName,
  getDexScreenerTokenUrl,
} from '../services/dexscreener';
import { WhaleWatchPanel } from './WhaleWatchPanel';

export interface UserTradeRecord {
  id: string;
  uid: string;
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  executionMode: 'AI_AUTO' | 'MANUAL';
  action: 'BUY' | 'SELL';
  status: 'OPEN' | 'CLOSED';
  investedUsd: number;
  currentOrExitUsd: number;
  pnlUsd: number;
  pnlPercent: number;
  entryScore: number;
  aiReasoning: string;
  walletAddressUsed: string;
  createdAtLabel: string;
  txSignature?: string;
  isRealWalletSigned?: boolean;
  entryMcapUsd?: number;
  entryPriceUsd?: number;
}

interface UserDashboardViewProps {
  currentUser: User | null;
  onLoginGoogle: () => void;
  onLogoutGoogle: () => void;
  connectedWallet: ConnectedTradingWallet | null;
  onOpenWalletModal: () => void;
  aiAutoTradeEnabled: boolean;
  onToggleAiAutoTrade: (next: boolean) => void;
  maxTradeSizeUsd: number;
  onChangeMaxTradeSize: (val: number) => void;
  minScoreThreshold: number;
  onChangeMinScoreThreshold: (val: number) => void;
  virtualBalanceUsd: number;
  isAiEvaluating: boolean;
  aiStatusMessage: string | null;
  onTriggerAiAutoTradeCycle: () => void;
  trades: UserTradeRecord[];
  onExitTradePosition: (tradeId: string, sellPercent: number) => void;
  onAutoCloseAllOpenPositionsTpStages: () => void;
  isClosingAllPositions: boolean;
  lastParallelCloseResults: ParallelTpCloseResult[];
  tpStages: TakeProfitStage[];
  onSimulateMarketTick: (customMultiplier?: number) => void;
  onOpenFollowBuyModal: (payload: FollowBuyPayload) => void;
  confluenceSignals: ConfluenceSignal[];
  radarWallets: EarlyBuyerWallet[];
  duplicatesBlockedCount: number;
  radarNotifications: RadarBuyNotification[];
  isLiveRadarMonitoring: boolean;
  onToggleLiveRadarMonitoring: (next: boolean) => void;
  onSimulateNewWalletBuyEvent: () => void;
  isScanningAlphaWallets: boolean;
  onTriggerAutoScanAlphaWallets: () => void;
  latestDiscoveryReport: AlphaDiscoveryReport | null;
  onOpenDebugAndNotifModal?: () => void;
  onDownloadDebugAppHtml?: () => void;
  notifPermission?: string;
  onWhaleAlertDetected?: (event: WhaleTransactionEvent) => void;
  realTradeModeEnabled?: boolean;
  onToggleRealTradeMode?: (next: boolean) => void;
  onRefreshRealWalletBalance?: () => void;
  isSyncingWalletBalance?: boolean;
  nativePrices?: NativeChainPrices;
  activeNativeSymbol?: 'SOL' | 'ETH' | 'BNB';
  hideWhaleWatch?: boolean;
  hideRadarFeed?: boolean;
}

export const UserDashboardView: React.FC<UserDashboardViewProps> = ({
  currentUser,
  onLoginGoogle,
  onLogoutGoogle,
  connectedWallet,
  onOpenWalletModal,
  aiAutoTradeEnabled,
  onToggleAiAutoTrade,
  maxTradeSizeUsd,
  onChangeMaxTradeSize,
  minScoreThreshold,
  onChangeMinScoreThreshold,
  virtualBalanceUsd,
  isAiEvaluating,
  aiStatusMessage,
  onTriggerAiAutoTradeCycle,
  trades,
  onExitTradePosition,
  onAutoCloseAllOpenPositionsTpStages,
  isClosingAllPositions,
  lastParallelCloseResults,
  tpStages,
  onSimulateMarketTick,
  onOpenFollowBuyModal,
  confluenceSignals,
  radarWallets,
  duplicatesBlockedCount,
  radarNotifications,
  isLiveRadarMonitoring,
  onToggleLiveRadarMonitoring,
  onSimulateNewWalletBuyEvent,
  isScanningAlphaWallets,
  onTriggerAutoScanAlphaWallets,
  latestDiscoveryReport,
  onOpenDebugAndNotifModal,
  onDownloadDebugAppHtml,
  notifPermission,
  onWhaleAlertDetected,
  realTradeModeEnabled = false,
  onToggleRealTradeMode,
  onRefreshRealWalletBalance,
  isSyncingWalletBalance = false,
  nativePrices = { SOL: 184.5, ETH: 2680, BNB: 612 },
  activeNativeSymbol = 'SOL',
  hideWhaleWatch = false,
  hideRadarFeed = false,
}) => {
  const [copiedCa, setCopiedCa] = useState<string | null>(null);
  const [tradeFilter, setTradeFilter] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');
  const activeNativeRate = nativePrices[activeNativeSymbol] || 184.5;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCa(text);
    setTimeout(() => setCopiedCa(null), 1500);
  };

  // Calculate Performance Metrics
  const totalTrades = trades.length;
  const openPositions = trades.filter((t) => t.status === 'OPEN');
  const closedPositions = trades.filter((t) => t.status === 'CLOSED');

  const filteredTrades = trades.filter((t) => {
    if (tradeFilter === 'OPEN') return t.status === 'OPEN';
    if (tradeFilter === 'CLOSED') return t.status === 'CLOSED';
    return true;
  });

  const totalInvestedOpenUsd = openPositions.reduce((acc, t) => acc + t.investedUsd, 0);
  const totalOpenValuationUsd = openPositions.reduce((acc, t) => acc + t.currentOrExitUsd, 0);
  const unrealizedPnlUsd = totalOpenValuationUsd - totalInvestedOpenUsd;

  const realizedPnlUsd = closedPositions.reduce((acc, t) => acc + t.pnlUsd, 0);
  const totalNetPnlUsd = unrealizedPnlUsd + realizedPnlUsd;

  const winningTradesCount = trades.filter((t) => t.pnlUsd > 0).length;
  const winRatePercent =
    totalTrades > 0 ? Math.round((winningTradesCount / totalTrades) * 100) : 0;

  const totalEquityUsd = virtualBalanceUsd + totalOpenValuationUsd;

  // Preview what Parallel TP Stages Auto-Close will yield for current Open Positions
  const parallelTpPreview = useMemo(() => {
    if (openPositions.length === 0) {
      return { totalProjectedExitUsd: 0, totalProjectedNetPnlUsd: 0, effectiveMultiple: 0 };
    }
    let sumInvested = 0;
    let sumExit = 0;

    openPositions.forEach((pos) => {
      let rem = 1.0;
      let exitForToken = 0;
      tpStages.forEach((st) => {
        const sellFrac = rem * (st.sellPercentOfRemaining / 100);
        exitForToken += pos.investedUsd * st.targetMultiplier * sellFrac;
        rem -= sellFrac;
      });
      if (rem > 0.0001) {
        const lastMult = tpStages[tpStages.length - 1]?.targetMultiplier || 10;
        exitForToken += pos.investedUsd * lastMult * rem;
      }
      sumInvested += pos.investedUsd;
      sumExit += exitForToken;
    });

    return {
      totalProjectedExitUsd: Math.round(sumExit),
      totalProjectedNetPnlUsd: Math.round(sumExit - sumInvested),
      effectiveMultiple: sumInvested > 0 ? sumExit / sumInvested : 0,
    };
  }, [openPositions, tpStages]);

  // Build SVG Cumulative PnL & Equity Curve points
  const pnlChartData = useMemo(() => {
    const chronological = [...trades].reverse();
    const baseEquity = 5000;
    let runningPnl = 0;

    const points = [
      {
        label: 'Modal Awal',
        token: 'START',
        cumulativePnl: 0,
        equity: baseEquity,
        tradePnl: 0,
      },
    ];

    chronological.forEach((t, i) => {
      runningPnl += t.pnlUsd;
      points.push({
        label: `#${i + 1} $${t.tokenSymbol}`,
        token: `$${t.tokenSymbol}`,
        cumulativePnl: Math.round(runningPnl),
        equity: Math.round(baseEquity + runningPnl),
        tradePnl: Math.round(t.pnlUsd),
      });
    });

    // If open positions exist, add a dashed projection point for TP Stages Auto-Close
    const projectedFinalPnl =
      runningPnl - unrealizedPnlUsd + parallelTpPreview.totalProjectedNetPnlUsd;

    return {
      points,
      currentCumulativePnl: runningPnl,
      projectedTpCumulativePnl: Math.round(projectedFinalPnl),
    };
  }, [trades, unrealizedPnlUsd, parallelTpPreview.totalProjectedNetPnlUsd]);

  // SVG coordinate helper
  const svgChartGeometry = useMemo(() => {
    const width = 640;
    const height = 190;
    const padLeft = 52;
    const padRight = 24;
    const padTop = 20;
    const padBottom = 32;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = pnlChartData.points.map((p) => p.cumulativePnl);
    const minVal = Math.min(0, ...values);
    const maxVal = Math.max(500, ...values, Math.round(pnlChartData.currentCumulativePnl * 1.15));
    const range = Math.max(100, maxVal - minVal);

    const coords = pnlChartData.points.map((pt, idx) => {
      const x =
        pnlChartData.points.length > 1
          ? padLeft + (idx / (pnlChartData.points.length - 1)) * plotW
          : padLeft + plotW / 2;
      const y = padTop + plotH - ((pt.cumulativePnl - minVal) / range) * plotH;
      return { ...pt, x, y };
    });

    const zeroY = padTop + plotH - ((0 - minVal) / range) * plotH;
    const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 1
        ? `M ${coords[0].x.toFixed(1)} ${zeroY.toFixed(1)} ` +
          coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ') +
          ` L ${coords[coords.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
        : '';

    return { width, height, padLeft, padRight, zeroY, minVal, maxVal, coords, polylinePoints, areaPath };
  }, [pnlChartData]);

  return (
    <div className="space-y-5">
      {/* Row 1: Market Live Benchmark & Interactive PnL Visualization Suite (Equity Curve + Per-Token PnL Breakdown) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 7 Cols: Cumulative PnL & Equity Trajectory SVG Chart */}
        <div className="rounded-lg border border-zinc-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-emerald-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Cumulative PnL &amp; Equity Curve
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Tracks realized &amp; open trade returns plus projected equity when TP Stages are triggered.
              </p>
            </div>
            <div className="text-right font-mono text-xs tabular-nums">
              <div>
                <span className="text-slate-500">Cumulative PnL: </span>
                <strong
                  className={
                    pnlChartData.currentCumulativePnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }
                >
                  {pnlChartData.currentCumulativePnl >= 0 ? '+' : ''}
                  {(pnlChartData.currentCumulativePnl / activeNativeRate).toFixed(4)}{' '}
                  {activeNativeSymbol}
                </strong>
              </div>
              <div className="text-[11px] text-slate-500">
                ≈ {pnlChartData.currentCumulativePnl >= 0 ? '+' : ''}
                {formatUsd(pnlChartData.currentCumulativePnl)} USD
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 max-w-full">
            <svg
              viewBox={`0 0 ${svgChartGeometry.width} ${svgChartGeometry.height}`}
              className="h-48 w-full overflow-hidden max-w-full"
              role="img"
              aria-label="Grafik Pertumbuhan PnL Kumulatif"
            >
              <defs>
                <linearGradient id="pnlAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0.2, 0.5, 0.8].map((ratio, idx) => {
                const y = 20 + ratio * (svgChartGeometry.height - 52);
                const val = Math.round(
                  svgChartGeometry.maxVal -
                    ratio * (svgChartGeometry.maxVal - svgChartGeometry.minVal)
                );
                return (
                  <g key={idx}>
                    <line
                      x1={svgChartGeometry.padLeft}
                      y1={y}
                      x2={svgChartGeometry.width - svgChartGeometry.padRight}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={svgChartGeometry.padLeft - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      ${val}
                    </text>
                  </g>
                );
              })}

              {/* Baseline Zero Line */}
              <line
                x1={svgChartGeometry.padLeft}
                y1={svgChartGeometry.zeroY}
                x2={svgChartGeometry.width - svgChartGeometry.padRight}
                y2={svgChartGeometry.zeroY}
                stroke="#cbd5e1"
                strokeWidth="1"
              />

              {/* Area Fill */}
              {svgChartGeometry.areaPath && (
                <path d={svgChartGeometry.areaPath} fill="url(#pnlAreaGrad)" />
              )}

              {/* Line Stroke */}
              {svgChartGeometry.coords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={svgChartGeometry.polylinePoints}
                />
              )}

              {/* Data Nodes & Labels */}
              {svgChartGeometry.coords.map((pt, idx) => (
                <g key={idx}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={4.5}
                    className="fill-white stroke-emerald-600"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 9}
                    textAnchor="middle"
                    className="fill-slate-700 font-mono text-[10px] font-semibold"
                  >
                    {pt.cumulativePnl >= 0 ? `+$${pt.cumulativePnl}` : `-$${Math.abs(pt.cumulativePnl)}`}
                  </text>
                  <text
                    x={pt.x}
                    y={svgChartGeometry.height - 10}
                    textAnchor="middle"
                    className="fill-slate-500 font-mono text-[10px]"
                  >
                    {pt.token}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Right 5 Cols: Per-Token PnL & ROI Comparative Bars */}
        <div className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Per-Token PnL &amp; ROI Breakdown
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {trades.length} Positions
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Entry capital compared against live CoinGecko Onchain valuation or realized exit.
            </p>

            <div className="mt-4 space-y-3">
              {trades.slice(0, 5).map((t) => {
                const isPositive = t.pnlUsd >= 0;
                const widthPct = Math.min(100, Math.max(12, Math.abs(t.pnlPercent) / 3));
                const tSym = getChainNativeSymbol(t.chain);
                const tRate = nativePrices[tSym] || activeNativeRate;
                const investedNative = t.investedUsd / tRate;
                const pnlNative = t.pnlUsd / tRate;
                return (
                  <div
                    key={t.id}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-slate-900">
                          ${t.tokenSymbol}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {t.status === 'OPEN' ? 'AKTIF' : 'CLOSED'} · Modal{' '}
                          {investedNative.toFixed(4)} {tSym} ({formatUsd(t.investedUsd)})
                        </span>
                      </div>
                      <div
                        className={`text-right font-mono font-bold tabular-nums ${
                          isPositive ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        <div>
                          {isPositive ? '+' : ''}
                          {pnlNative.toFixed(4)} {tSym} ({isPositive ? '+' : ''}
                          {t.pnlPercent.toFixed(1)}%)
                        </div>
                        <div className="text-[10px] font-normal text-slate-500">
                          ≈ {isPositive ? '+' : ''}
                          {formatUsd(t.pnlUsd)} USD
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isPositive ? 'bg-emerald-600' : 'bg-rose-500'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            Active TP Schedule:{' '}
            <strong className="font-mono text-slate-700">
              {tpStages.map((s) => `${s.targetMultiplier}x (${s.sellPercentOfRemaining}%)`).join(' → ')}
            </strong>
          </div>
        </div>
      </section>

      {!hideWhaleWatch && (
        <WhaleWatchPanel
          radarWallets={radarWallets}
          maxTradeSizeUsd={maxTradeSizeUsd}
          onOpenFollowBuyModal={onOpenFollowBuyModal}
          onWhaleAlertDetected={onWhaleAlertDetected}
        />
      )}

      {/* Row 4: Live Portfolio, 1-Click 'Auto-Close All Open Positions' (Parallel TP Stages) & Partial/Full Exit Manager */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Active Positions &amp; Staged Take-Profit Execution
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Close all open positions in parallel via TP Stages, or manage partial exits per token.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onAutoCloseAllOpenPositionsTpStages}
              disabled={openPositions.length === 0 || isClosingAllPositions}
              className="flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              title="Close all open positions in parallel via TP Stages"
            >
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                {isClosingAllPositions
                  ? 'Executing Exit...'
                  : `Auto-Close All Open (${openPositions.length})`}
              </span>
            </button>

            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 text-xs">
              <button
                onClick={() => setTradeFilter('ALL')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  tradeFilter === 'ALL'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({trades.length})
              </button>
              <button
                onClick={() => setTradeFilter('OPEN')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  tradeFilter === 'OPEN'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Open ({openPositions.length})
              </button>
              <button
                onClick={() => setTradeFilter('CLOSED')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  tradeFilter === 'CLOSED'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Closed ({closedPositions.length})
              </button>
            </div>

            <button
              onClick={() => onSimulateMarketTick()}
              className="flex items-center gap-1.5 rounded-md border border-zinc-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-emerald-800 transition-colors hover:bg-emerald-100"
              title="Sync live token prices from CoinGecko Onchain API"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync Live (CoinGecko)</span>
            </button>
            <button
              onClick={() => onSimulateMarketTick(1.25)}
              className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="Simulate +25% move"
            >
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              <span>Sim +25%</span>
            </button>
            <button
              onClick={() => onSimulateMarketTick(2.0)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="Simulate 2x TP target"
            >
              Sim 2x TP
            </button>
          </div>
        </div>

        {/* Parallel TP-Stages Execution Report Banner (Displayed after clicking Auto-Close All Open Positions) */}
        {lastParallelCloseResults.length > 0 && (
          <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  Laporan Eksekusi Paralel &lsquo;Auto-Close All Open Positions&rsquo; ({lastParallelCloseResults.length} Token Ditutup Serentak via TP Stages)
                </span>
              </div>
              <div className="font-mono text-xs font-bold text-emerald-800 tabular-nums">
                Total Cash-Out: +
                {formatUsd(
                  lastParallelCloseResults.reduce((acc, r) => acc + r.totalExitUsd, 0)
                )}{' '}
                (Net Profit: +
                {formatUsd(
                  lastParallelCloseResults.reduce((acc, r) => acc + r.netPnlUsd, 0)
                )}
                )
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {lastParallelCloseResults.map((res) => (
                <div
                  key={res.tradeId}
                  className="rounded-lg border border-zinc-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-slate-900">
                      ${res.tokenSymbol}{' '}
                      <span className="font-mono text-xs font-normal text-slate-500">
                        (Modal {formatUsd(res.investedUsd)} &rarr; Exit{' '}
                        {formatUsd(res.totalExitUsd)} · {res.effectiveMultiple.toFixed(2)}x)
                      </span>
                    </span>
                    <span className="font-mono font-bold text-emerald-600 tabular-nums">
                      +{formatUsd(res.netPnlUsd)} (+{res.netPnlPercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px] text-slate-600 tabular-nums">
                    {res.stages.map((st, i) => (
                      <span
                        key={i}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5"
                      >
                        T{i + 1} ({st.targetMultiplier}x · {st.sellPercentOfRemaining}%):{' '}
                        <strong className="text-emerald-700">+{formatUsd(st.cashOutUsd)}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {filteredTrades.length > 0 ? (
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-3.5 font-semibold">Time &amp; Mode</th>
                  <th className="py-3 px-3.5 font-semibold">Token &amp; Contract Address</th>
                  <th className="py-3 px-3.5 text-right font-semibold">Entry Score</th>
                  <th className="py-3 px-3.5 text-right font-semibold">
                    Size ({activeNativeSymbol} &amp; USD)
                  </th>
                  <th className="py-3 px-3.5 text-right font-semibold">
                    Current / Exit ({activeNativeSymbol})
                  </th>
                  <th className="py-3 px-3.5 text-right font-semibold">Real-Time PnL</th>
                  <th className="py-3 px-3.5 font-semibold">Strategy &amp; TP Notes</th>
                  <th className="py-3 px-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filteredTrades.map((trade) => {
                  const isProfit = trade.pnlUsd >= 0;
                  const tSym = getChainNativeSymbol(trade.chain);
                  const tRate = nativePrices[tSym] || activeNativeRate;
                  const investedNative = trade.investedUsd / tRate;
                  const currentNative = trade.currentOrExitUsd / tRate;
                  const pnlNative = trade.pnlUsd / tRate;
                  return (
                    <tr key={trade.id} className="hover:bg-slate-50/80 align-top">
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-slate-900">
                          {trade.executionMode === 'AI_AUTO'
                            ? 'AI Auto-Trade'
                            : 'Follow Buy'}
                          {trade.isRealWalletSigned && (
                            <span className="ml-1.5 font-mono text-[10px] font-bold text-emerald-700">
                              [REAL SIGNER]
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {trade.createdAtLabel} ·{' '}
                          <span
                            className={
                              trade.status === 'OPEN'
                                ? 'text-emerald-600 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            {trade.status}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          Signer: {trade.walletAddressUsed.slice(0, 8)}...
                          {trade.walletAddressUsed.slice(-4)}
                        </div>
                        {trade.txSignature && (
                          <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-emerald-700">
                            <span>
                              Sig: {trade.txSignature.slice(0, 8)}...
                              {trade.txSignature.slice(-6)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(trade.txSignature!)}
                              className="text-slate-400 hover:text-slate-800"
                              title="Salin Transaction Signature"
                            >
                              {copiedCa === trade.txSignature ? (
                                <Check className="h-2.5 w-2.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-2.5 w-2.5" />
                              )}
                            </button>
                            <a
                              href={getExplorerTxUrl(trade.chain, trade.txSignature)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 hover:underline"
                            >
                              <span>Tx</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-display text-sm font-bold text-slate-900">
                          ${trade.tokenSymbol}{' '}
                          <span className="font-normal text-xs text-slate-500">
                            ({formatChainName(trade.chain)})
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-emerald-700">
                          <span>
                            CA: {trade.contractAddress.slice(0, 8)}...
                            {trade.contractAddress.slice(-6)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(trade.contractAddress)}
                            className="text-slate-400 hover:text-slate-800"
                            title="Salin Contract Address lengkap"
                          >
                            {copiedCa === trade.contractAddress ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          <a
                            href={getDexScreenerTokenUrl(trade.chain, trade.contractAddress)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:border-zinc-200 hover:bg-emerald-50 hover:text-emerald-800"
                            title="Cek chart & transaksi real-time di CoinGecko Onchain"
                          >
                            <span>DEX</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                          <a
                            href={getExplorerTokenUrl(trade.chain, trade.contractAddress)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:border-zinc-200 hover:bg-emerald-50 hover:text-emerald-800"
                            title="Verifikasi Contract Address di Block Explorer On-Chain"
                          >
                            <span>Explorer</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {trade.entryScore.toFixed(1)} / 10
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-slate-900 tabular-nums">
                        <div className="font-bold">
                          {investedNative.toFixed(4)} {tSym}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          ≈ {formatUsd(trade.investedUsd)}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        <div className="font-bold">
                          {currentNative.toFixed(4)} {tSym}
                        </div>
                        <div className="text-[11px] font-normal text-slate-500">
                          ≈ {formatUsd(trade.currentOrExitUsd)}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums">
                        <div
                          className={`font-bold ${
                            isProfit ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isProfit ? '+' : ''}
                          {pnlNative.toFixed(4)} {tSym}
                        </div>
                        <div
                          className={`text-[11px] ${
                            isProfit ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          ≈ {isProfit ? '+' : ''}
                          {formatUsd(trade.pnlUsd)} ({isProfit ? '+' : ''}
                          {trade.pnlPercent.toFixed(1)}%)
                        </div>
                      </td>
                      <td className="py-3 px-3.5 max-w-xs text-slate-600 leading-relaxed">
                        {trade.aiReasoning}
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        {trade.status === 'OPEN' ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              onClick={() => onExitTradePosition(trade.id, 50)}
                              className="rounded-md border border-zinc-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-emerald-800 transition-colors hover:bg-emerald-100"
                              title="Jual 50% posisi untuk mengamankan modal pokok & sisakan 50% Moonbag"
                            >
                              Jual 50% (Tarik Modal)
                            </button>
                            <button
                              onClick={() => onExitTradePosition(trade.id, 100)}
                              className="rounded-md border border-zinc-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-amber-900 transition-colors hover:bg-amber-100"
                              title="Jual 100% posisi dan kunci seluruh profit ke saldo kas"
                            >
                              Exit 100% (TP Penuh)
                            </button>
                            <button
                              onClick={() =>
                                onOpenFollowBuyModal({
                                  tokenSymbol: trade.tokenSymbol,
                                  tokenName: trade.tokenName,
                                  contractAddress: trade.contractAddress,
                                  chain: trade.chain,
                                  entryMcapUsd: 165000,
                                  liquidityUsd: 54000,
                                  entryScore: trade.entryScore,
                                  defaultAmountUsd: maxTradeSizeUsd,
                                  sourceLabel: 'Tambah Posisi Aktif',
                                })
                              }
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              + Beli Lagi
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-mono text-[11px] text-slate-500">
                              Selesai (Closed)
                            </span>
                            <button
                              onClick={() =>
                                onOpenFollowBuyModal({
                                  tokenSymbol: trade.tokenSymbol,
                                  tokenName: trade.tokenName,
                                  contractAddress: trade.contractAddress,
                                  chain: trade.chain,
                                  entryMcapUsd: 165000,
                                  liquidityUsd: 54000,
                                  entryScore: trade.entryScore,
                                  defaultAmountUsd: maxTradeSizeUsd,
                                  sourceLabel: 'Re-Entry',
                                })
                              }
                              className="text-[11px] font-medium text-emerald-700 hover:underline"
                            >
                              Re-Enter &rarr;
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-8 text-center text-xs text-slate-600">
            {connectedWallet && realTradeModeEnabled ? (
              <div className="space-y-1.5">
                <div className="font-semibold text-zinc-950">
                  On-Chain Signer Connected{' '}
                  <span className="font-mono font-normal text-zinc-500">
                    ({connectedWallet.shortAddress})
                  </span>
                </div>
                <div className="text-zinc-600 tabular-nums">
                  On-Chain Balance:{' '}
                  <strong className="text-zinc-950">
                    {(connectedWallet.nativeBalance ?? 0).toFixed(4)} {activeNativeSymbol}
                  </strong>
                  .
                </div>
                <div className="text-[11px] text-zinc-500">
                  No trades executed yet. Click{' '}
                  <strong className="text-emerald-700">Follow Buy</strong> on any Radar signal or{' '}
                  <strong className="text-zinc-950">+ Add Token CA</strong> to place your first on-chain order.
                </div>
              </div>
            ) : (
              <div>
                No positions matching this filter. Click{' '}
                <strong className="text-emerald-700">Open Trade Ticket</strong> from any CoinGecko AI card or Smart Wallet signal to simulate or execute.
              </div>
            )}
          </div>
        )}
      </section>

      {/* Row 5: Live Radar Wallet Monitor (Hidden when consolidated in Market & Whales tab) */}
      {!hideRadarFeed && <section className="rounded-xl border border-zinc-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-emerald-600" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Notifikasi Radar Target Wallet (Dilengkapi Skor, Win Rate &amp; Rekor Profit Wallet)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Setiap kali Target Wallet di Database Radar membeli koin baru, notifikasi menampilkan <strong>Skor Forensik</strong>, <strong>Win Rate (%)</strong>, dan <strong>Rekor Multiplier</strong> wallet tersebut agar Anda langsung tahu kualitas sinyalnya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onTriggerAutoScanAlphaWallets}
              disabled={isScanningAlphaWallets}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Radar className={`h-3.5 w-3.5 text-emerald-600 ${isScanningAlphaWallets ? 'animate-spin' : ''}`} />
              <span>
                {isScanningAlphaWallets
                  ? 'Bot Mencari Wallet Alpha Baru...'
                  : 'Radar: Auto-Cari Wallet Alpha Baru'}
              </span>
            </button>

            <button
              onClick={() => onToggleLiveRadarMonitoring(!isLiveRadarMonitoring)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                isLiveRadarMonitoring
                  ? 'border-zinc-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-slate-100 text-slate-600'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{isLiveRadarMonitoring ? 'Live Monitor: AKTIF' : 'Live Monitor: PAUSED'}</span>
            </button>

            {onOpenDebugAndNotifModal && (
              <button
                onClick={onOpenDebugAndNotifModal}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-emerald-50 px-3 py-2 text-xs font-bold whitespace-nowrap text-emerald-800 hover:bg-emerald-100"
                title="Atur Web Notification API agar alert muncul saat tab ditutup/diminimize"
              >
                <BellRing className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  {notifPermission === 'granted'
                    ? 'Notif Browser: AKTIF'
                    : 'Pengaturan Notif OS'}
                </span>
              </button>
            )}

            <button
              onClick={onSimulateNewWalletBuyEvent}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white hover:bg-emerald-700"
              title="Pindai token micro-cap live dari CoinGecko Onchain & pembeli on-chain nyata"
            >
              + Deteksi Beli Token Baru (Data On-Chain Live)
            </button>
          </div>
        </div>

        {/* Latest Alpha Wallet Discovery Report Banner */}
        {latestDiscoveryReport && (
          <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="font-semibold text-emerald-900">
                Hasil Pemindaian Bot Auto-Radar ({latestDiscoveryReport.timestampLabel}): Ditemukan{' '}
                {latestDiscoveryReport.newAlphaAddedCount} Wallet Alpha Baru!
              </div>
              <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                Dipindai: {latestDiscoveryReport.scannedCount} wallet · Bot Dibuang:{' '}
                {latestDiscoveryReport.botsFilteredCount} · Duplikat Diblokir:{' '}
                {latestDiscoveryReport.duplicatesBlockedCount}
              </div>
            </div>
            {latestDiscoveryReport.newWalletsSummary.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {latestDiscoveryReport.newWalletsSummary.map((w) => (
                  <div
                    key={w.address}
                    className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px]"
                  >
                    <span className="font-bold text-slate-900">{w.shortAddress}</span>
                    <span className="font-semibold text-emerald-700">
                      Win {w.winRatePercent}%
                    </span>
                    {w.alphaScore && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700">Skor {w.alphaScore}/100</span>
                      </>
                    )}
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600">Hold ${w.topTokenSymbol}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {radarNotifications.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {radarNotifications.slice(0, 6).map((notif) => {
              const chainSym =
                notif.chain === 'solana' ? 'SOL' : notif.chain === 'bsc' ? 'BNB' : 'ETH';
              const chainRate = nativePrices[chainSym] || activeNativeRate;
              const buyNativeAmt =
                typeof notif.investedNative === 'number'
                  ? notif.investedNative
                  : notif.investedUsd / Math.max(1, chainRate);
              const trueBlockMs = notif.blockTimeUnix
                ? notif.blockTimeUnix * 1000
                : notif.boughtAtMs;
              const elapsedSec = trueBlockMs
                ? Math.max(1, Math.floor((Date.now() - trueBlockMs) / 1000))
                : 25;
              const elapsedLabel =
                elapsedSec < 60
                  ? `Just now (${elapsedSec}s ago)`
                  : elapsedSec < 3600
                  ? `${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}s ago`
                  : `${Math.floor(elapsedSec / 3600)}h ${Math.floor((elapsedSec % 3600) / 60)}m ago`;
              const liveMcap = notif.currentMcapUsd || notif.entryMcapUsd;
              const mcapDiffPct =
                notif.entryMcapUsd > 0
                  ? ((liveMcap - notif.entryMcapUsd) / notif.entryMcapUsd) * 100
                  : 0;
              const lpImpactPct =
                notif.liquidityUsd > 0
                  ? Math.min(99, (notif.investedUsd / notif.liquidityUsd) * 100)
                  : 3.5;
              const isStillEarly = mcapDiffPct <= 18 && elapsedSec <= 300;
              const isModerate = !isStillEarly && mcapDiffPct <= 50 && elapsedSec <= 900;

              return (
                <div
                  key={notif.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-emerald-700">
                          SINYAL BELI · Wallet
                        </span>
                        <span className="font-mono text-slate-900 font-bold">
                          {notif.walletShortAddress}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(notif.walletAddress)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition-colors hover:border-zinc-200 hover:bg-emerald-50 hover:text-emerald-800"
                          title={`Copy alamat lengkap Wallet: ${notif.walletAddress}`}
                        >
                          {copiedCa === notif.walletAddress ? (
                            <>
                              <Check className="h-2.5 w-2.5 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-2.5 w-2.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                          isStillEarly
                            ? 'bg-emerald-100 text-emerald-800'
                            : isModerate
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {isStillEarly
                          ? 'MASIH AWAL (BELUM TELAT)'
                          : isModerate
                          ? 'MOMENTUM NAIK'
                          : 'SUDAH NAIK TINGGI'}
                      </span>
                    </div>

                    {/* Target Wallet Performance / Scoring / Winrate Strip right inside the Notification */}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-[11px] text-slate-700 tabular-nums">
                      <span>
                        Skor Wallet:{' '}
                        <strong className="text-emerald-800">
                          {notif.walletAlphaScore || 95}/100 (
                          {((notif.walletAlphaScore || 95) / 10).toFixed(1)}/10)
                        </strong>
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>
                        Win Rate:{' '}
                        <strong className="text-emerald-800">
                          {notif.walletWinRatePercent || 68}%
                        </strong>
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>
                        Rekor:{' '}
                        <strong className="text-slate-900">
                          {notif.walletSeedMultiple || 920}x (
                          {formatUsd(notif.walletRealizedProfitUsd || 386400)})
                        </strong>
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between">
                      <span className="font-display text-base font-bold text-slate-900">
                        Membeli ${notif.tokenSymbol}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({notif.tokenName} · {formatChainName(notif.chain)})
                        </span>
                      </span>
                    </div>

                    {/* Explicit Kapan Membeli & Berapa Jumlahnya Grid */}
                    <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="font-sans text-[10px] text-slate-500">
                          Kapan Dia Membeli (Waktu On-Chain)
                        </div>
                        <div className="mt-0.5 font-bold text-emerald-700">{elapsedLabel}</div>
                        <div className="text-[10px] text-slate-500">{notif.timestampLabel}</div>
                      </div>
                      <div>
                        <div className="font-sans text-[10px] text-slate-500">
                          Jumlah Pembelian (Size)
                        </div>
                        <div className="mt-0.5 font-bold text-slate-900">
                          {buyNativeAmt.toFixed(3)} {chainSym}{' '}
                          <span className="font-normal text-slate-500">
                            (≈ {formatUsd(notif.investedUsd)})
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Porsi LP: {lpImpactPct.toFixed(1)}% dari LP {formatUsd(notif.liquidityUsd)}
                        </div>
                      </div>
                    </div>

                    {/* Bukti Transaction Hash (txHash) On-Chain */}
                    {notif.txHash && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px]">
                        <span className="truncate text-emerald-950">
                          Bukti Tx Hash:{' '}
                          <strong className="text-emerald-800">
                            {notif.txHash.slice(0, 12)}...{notif.txHash.slice(-8)}
                          </strong>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(notif.txHash!)}
                            className="flex items-center gap-1 font-semibold text-emerald-800 hover:text-emerald-950"
                          >
                            {copiedCa === notif.txHash ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>Tx Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Salin Tx</span>
                              </>
                            )}
                          </button>
                          <a
                            href={getExplorerTxUrl(notif.chain, notif.txHash)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-2 py-0.5 font-sans text-[10px] font-bold text-white hover:bg-emerald-700"
                          >
                            <span>Cek Bukti Tx ({getExplorerName(notif.chain)})</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Full Contract Address (CA) with Copy & On-Chain Verification Links */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]">
                      <span className="truncate text-slate-600">
                        CA: <strong className="text-slate-900">{notif.contractAddress}</strong>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(notif.contractAddress)}
                          className="flex items-center gap-1 text-slate-500 hover:text-slate-900"
                        >
                          {copiedCa === notif.contractAddress ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span className="text-emerald-600">Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Salin CA</span>
                            </>
                          )}
                        </button>
                        <a
                          href={getDexScreenerTokenUrl(notif.chain, notif.contractAddress)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-emerald-700 hover:underline"
                        >
                          <span>DEX</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        <a
                          href={getExplorerWalletUrl(notif.chain, notif.walletAddress)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          <span>Cek Wallet On-Chain</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    <div>
                      <span>Entry MCap: {formatUsd(notif.entryMcapUsd)}</span>
                      <span className="mx-1.5">·</span>
                      <span>
                        Live MCap: {formatUsd(liveMcap)} ({mcapDiffPct >= 0 ? '+' : ''}
                        {mcapDiffPct.toFixed(1)}%)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenFollowBuyModal({
                          tokenSymbol: notif.tokenSymbol,
                          tokenName: notif.tokenName,
                          contractAddress: notif.contractAddress,
                          chain: notif.chain,
                          entryMcapUsd: liveMcap,
                          liquidityUsd: notif.liquidityUsd,
                          referenceWalletAddress: notif.walletAddress,
                          referenceWalletShort: notif.walletShortAddress,
                          entryScore: Number(((notif.walletAlphaScore || 94) / 10).toFixed(1)),
                          defaultAmountUsd: maxTradeSizeUsd,
                          sourceLabel: `Radar Alert (${notif.walletShortAddress} · ${buyNativeAmt.toFixed(2)} ${chainSym})`,
                        })
                      }
                      className="flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 font-sans text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Zap className="h-3 w-3" />
                      <span>Follow Buy</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Menunggu aktivitas beli token baru on-chain dari {radarWallets.length} wallet di Database Radar. Klik tombol <strong>+ Pindai Tx Beli Baru On-Chain (RPC Live)</strong> untuk menarik transaksi terbaru langsung dari Mainnet RPC.
          </div>
        )}
      </section>}
    </div>
  );
};
