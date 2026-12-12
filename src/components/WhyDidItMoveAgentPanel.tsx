import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  AgentQueryResponse,
  analyzeWhyDidItMove,
  getCoinGeckoTokenUrl,
  runAgentScreenerQuery,
  WhyDidItMoveResponse,
} from '../services/coingecko';
import { loadLocalProviderVault } from '../services/aiProviderEngine';
import { formatUsd, getExplorerTokenUrl } from '../services/dexscreener';
import { DexScreenerPair, FollowBuyPayload } from '../types';

interface WhyDidItMoveAgentPanelProps {
  onSelectFollowBuy?: (payload: FollowBuyPayload) => void;
  defaultTradeSizeUsd?: number;
}

function buildSparklinePath(ohlcv: { t: number; c: number }[], width = 320, height = 76) {
  if (!ohlcv || ohlcv.length < 2) return { line: '', area: '', minP: 0, maxP: 0, up: true };
  const closes = ohlcv.map((c) => Number(c.c || 0)).filter((v) => Number.isFinite(v) && v > 0);
  if (closes.length < 2) return { line: '', area: '', minP: 0, maxP: 0, up: true };

  const minP = Math.min(...closes);
  const maxP = Math.max(...closes);
  const span = maxP - minP || maxP * 0.01 || 1;
  const padX = 4;
  const padY = 6;
  const w = width - padX * 2;
  const h = height - padY * 2;

  const pts = closes.map((val, idx) => {
    const x = padX + (idx / (closes.length - 1)) * w;
    const y = padY + h - ((val - minP) / span) * h;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });

  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0]},${height - padY} L${pts[0][0]},${height - padY} Z`;
  const up = closes[closes.length - 1] >= closes[0];
  return { line, area, minP, maxP, up };
}

export const WhyDidItMoveAgentPanel: React.FC<WhyDidItMoveAgentPanelProps> = ({
  onSelectFollowBuy,
  defaultTradeSizeUsd = 100,
}) => {
  const [addressInput, setAddressInput] = useState<string>('');
  const [trendingPools, setTrendingPools] = useState<DexScreenerPair[]>([]);
  const [analysis, setAnalysis] = useState<WhyDidItMoveResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingTrending, setIsLoadingTrending] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [agentPrompt, setAgentPrompt] = useState<string>('');
  const [agentResponse, setAgentResponse] = useState<AgentQueryResponse | null>(null);
  const [isRunningAgentQuery, setIsRunningAgentQuery] = useState<boolean>(false);
  const [agentErrorMsg, setAgentErrorMsg] = useState<string | null>(null);

  const handleRunAgentPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setAgentPrompt(clean);
    setIsRunningAgentQuery(true);
    setAgentErrorMsg(null);
    try {
      const resp = await runAgentScreenerQuery(clean, 'solana');
      setAgentResponse(resp);
    } catch (err: unknown) {
      setAgentErrorMsg(err instanceof Error ? err.message : 'Agent screener failed');
    } finally {
      setIsRunningAgentQuery(false);
    }
  };

  const runAnalysis = async (targetAddress: string, network = 'solana') => {
    const clean = targetAddress.trim();
    if (!clean) return;
    setAddressInput(clean);
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const vault = loadLocalProviderVault();
      const pid = vault.activeProviderId || 'auto';
      const resp = await analyzeWhyDidItMove(clean, network, {
        providerId: pid,
        modelId: vault.activeModelId || '',
        apiKey: vault.credentials?.[pid] || '',
        baseUrl: vault.baseUrls?.[pid] || '',
      });
      setAnalysis(resp);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to analyze token via CoinGecko API');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoadingTrending(true);
      try {
        const res = await fetch('/api/coingecko/trending?network=solana&maxFdv=50000000');
        if (!res.ok) throw new Error(`Trending pools HTTP ${res.status}`);
        const json = await res.json();
        const list: DexScreenerPair[] = Array.isArray(json?.pairs) ? json.pairs.slice(0, 6) : [];
        if (!active) return;
        setTrendingPools(list);
        if (list.length > 0 && list[0].baseToken?.address) {
          void runAnalysis(list[0].baseToken.address, list[0].chainId || 'solana');
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load trending Solana pools');
        }
      } finally {
        if (active) setIsLoadingTrending(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const ohlcv24h = analysis?.dossier?.ohlcv24h || [];
  const spark = useMemo(() => buildSparklinePath(ohlcv24h), [ohlcv24h]);
  const computed = analysis?.dossier?.computed;
  const info = analysis?.dossier?.info;
  const riskFlags: string[] = Array.isArray(computed?.riskFlags) ? computed.riskFlags : [];
  const hasCriticalRisk = riskFlags.some((f) => f.includes('HONEYPOT') || f.includes('FREEZE'));
  const buyRatio = typeof computed?.buyRatioH1 === 'number' ? computed.buyRatioH1 : 50;

  return (
    <section className="mb-6 rounded-lg border border-slate-200 bg-white text-slate-900">
      {/* Header & Search Bar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              CoinGecko Onchain AI: Why Did It Move &amp; Due-Diligence Agent
            </h1>
            <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700">
              Powered by CoinGecko API{analysis?.sourceMode ? ` (${analysis.sourceMode})` : ''}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Inspect any Solana contract address using live CoinGecko Onchain pools, 24h OHLCV candles, swap orderflow, and GT security metadata.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAnalysis(addressInput, 'solana');
          }}
          className="flex w-full items-center gap-2 lg:w-auto"
        >
          <div className="relative flex-1 lg:w-80">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder="Paste Solana token mint address..."
              aria-label="Solana token mint address"
              className="w-full rounded-md border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || !addressInput.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Analyzing...' : 'Analyze Token'}</span>
          </button>
        </form>
      </div>

      {/* Live Trending Quick-Select Strip */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-5 py-2.5 text-xs">
        <span className="font-medium text-zinc-500">Live Trending Solana Pools:</span>
        {isLoadingTrending && trendingPools.length === 0 ? (
          <span className="text-zinc-400">Loading pools from CoinGecko...</span>
        ) : trendingPools.length === 0 ? (
          <span className="text-zinc-400">No trending pools loaded yet. Paste a Solana CA above.</span>
        ) : (
          trendingPools.map((pool) => {
            const addr = pool.baseToken?.address || '';
            const isSelected = analysis?.address?.toLowerCase() === addr.toLowerCase();
            const chg24 = Number((pool as any).priceChange?.h24 ?? 0);
            return (
              <button
                key={addr || pool.pairAddress}
                type="button"
                onClick={() => void runAnalysis(addr, pool.chainId || 'solana')}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                  isSelected
                    ? 'border-zinc-950 bg-zinc-950 font-medium text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                }`}
              >
                <span>${pool.baseToken?.symbol}</span>
                <span
                  className={
                    isSelected
                      ? 'text-emerald-300'
                      : chg24 >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  }
                >
                  {chg24 >= 0 ? '+' : ''}
                  {chg24.toFixed(1)}%
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Natural-Language Solana AI Agent Command Bar (Live CoinGecko Tool Router) */}
      <div className="border-b border-zinc-200 bg-white px-5 py-3.5 text-xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRunAgentPrompt(agentPrompt);
          }}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={agentPrompt}
            onChange={(e) => setAgentPrompt(e.target.value)}
            placeholder='Ask Agent: e.g. "Find trending Solana pools under $2M FDV with >55% buy ratio and clean mint/freeze"'
            aria-label="Solana AI Agent natural-language command"
            className="flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRunningAgentQuery || !agentPrompt.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRunningAgentQuery ? 'animate-spin' : ''}`} />
            <span>{isRunningAgentQuery ? 'Querying CoinGecko...' : 'Run Agent'}</span>
          </button>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-zinc-500">Agent Screener Presets:</span>
          {[
            {
              label: 'Under $2M FDV · >55% Buy Ratio · Clean Audit',
              prompt:
                'Find trending Solana pools under $2M FDV with >55% buy ratio and clean mint/freeze',
            },
            {
              label: 'High Vol/LP Turnover (>$50K LP)',
              prompt: 'Screen Solana pools with >$50K LP sorted by Vol/LP turnover',
            },
            {
              label: 'Safest Trending Solana Pools (Top GT Score)',
              prompt: 'Find the safest trending Solana pools with clean audit sorted by GT Score',
            },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => void handleRunAgentPrompt(preset.prompt)}
              disabled={isRunningAgentQuery}
              className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {agentErrorMsg && (
          <div className="mt-2.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {agentErrorMsg}
          </div>
        )}

        {agentResponse && (
          <div className="mt-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2 text-[11px]">
              <div className="font-medium text-zinc-950">{agentResponse.summary}</div>
              <div className="font-mono text-zinc-500 tabular-nums">
                {agentResponse.sourceMode.toUpperCase()} API · {agentResponse.latencyMs}ms
              </div>
            </div>

            {agentResponse.toolsExecuted.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-zinc-600">
                <span className="font-semibold text-zinc-800">CoinGecko Tool Trace:</span>
                {agentResponse.toolsExecuted.map((tool, ti) => (
                  <span
                    key={`${tool}-${ti}`}
                    className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-zinc-700"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            )}

            {agentResponse.results.length > 0 && (
              <div className="mt-2.5 overflow-x-auto rounded-md border border-zinc-200 bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                      <th className="py-2 px-3 font-medium">Token</th>
                      <th className="py-2 px-3 text-right font-medium">Price / 1h</th>
                      <th className="py-2 px-3 text-right font-medium">FDV / LP</th>
                      <th className="py-2 px-3 text-right font-medium">1h Buy Ratio</th>
                      <th className="py-2 px-3 text-right font-medium">GT Score</th>
                      <th className="py-2 px-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 font-mono text-[11px] tabular-nums">
                    {agentResponse.results.map((row) => (
                      <tr key={row.address} className="hover:bg-zinc-50">
                        <td className="py-2 px-3 font-sans">
                          <div className="font-semibold text-zinc-950">${row.symbol}</div>
                          <div className="text-[10px] text-zinc-500 truncate max-w-[160px]">
                            {row.name} · {row.cleanAuthorities ? 'Clean audit' : row.riskFlags[0] || 'Check audit'}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="text-zinc-950">{formatUsd(row.priceUsd)}</div>
                          <div className={row.priceChangeH1 >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                            {row.priceChangeH1 >= 0 ? '+' : ''}
                            {row.priceChangeH1}%
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="text-zinc-950">{formatUsd(row.fdvUsd)}</div>
                          <div className="text-[10px] text-zinc-500">LP {formatUsd(row.liquidityUsd)}</div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className={row.buyRatioH1 >= 55 ? 'text-emerald-700 font-semibold' : 'text-zinc-800'}>
                            {row.buyRatioH1}%
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {row.buysH1}B / {row.sellsH1}S
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {row.gtScore != null ? `${row.gtScore.toFixed(1)}/100` : 'N/A'}
                        </td>
                        <td className="py-2 px-3 text-right font-sans">
                          <button
                            type="button"
                            onClick={() => void runAnalysis(row.address, row.network || 'solana')}
                            className="rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-900 hover:border-zinc-400 hover:bg-zinc-100"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Body: Asymmetric 7/5 Research Split */}
      <div className="p-5">
        {errorMsg && (
          <div className="mb-4 flex items-center justify-between rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => addressInput && void runAnalysis(addressInput)}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {!analysis && isLoading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Querying CoinGecko Onchain pools, 24h OHLCV candles, recent trades, and GT Security metadata...
          </div>
        ) : !analysis ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Select a trending Solana token above or paste any Solana contract address to run a CoinGecko Onchain due-diligence report.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 7 cols: Movement Thesis, Verdict & Evidence Drivers */}
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xl font-bold text-slate-900">
                      ${analysis.symbol}
                    </span>
                    <span className="text-sm text-slate-500">{analysis.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        analysis.moveDirection === 'SURGE'
                          ? 'border-zinc-200 bg-zinc-50 text-emerald-700'
                          : analysis.moveDirection === 'DROP'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {analysis.moveDirection === 'SURGE' ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : analysis.moveDirection === 'DROP' ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : (
                        <Activity className="h-3 w-3" />
                      )}
                      <span>{analysis.moveDirection}</span>
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-500">
                    <span>CA: {analysis.address}</span>
                    <a
                      href={getCoinGeckoTokenUrl(analysis.network, analysis.address)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                    >
                      <span>CoinGecko Onchain</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={getExplorerTokenUrl(analysis.network, analysis.address)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-slate-600 hover:underline"
                    >
                      <span>Explorer</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
                    {formatUsd(Number(analysis.dossier?.pair?.priceUsd || 0))}
                  </div>
                  <div
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      hasCriticalRisk
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-zinc-200 bg-zinc-50 text-emerald-700'
                    }`}
                  >
                    {analysis.verdict}
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Why Did It Move? ({analysis.aiModel})
                </div>
                <p className="mt-1 text-sm font-medium leading-relaxed text-slate-900">
                  {analysis.headline}
                </p>
                <ul className="mt-2.5 space-y-1.5 border-t border-slate-200 pt-2.5 text-xs text-slate-700">
                  {analysis.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-600">
                  {info?.gtScore != null && (
                    <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      <span>GT Score: {info.gtScore.toFixed(1)}/100</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1">
                    {riskFlags.length === 0 ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Mint &amp; Freeze Clean</span>
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                        <span>{riskFlags.join(' · ')}</span>
                      </>
                    )}
                  </span>
                </div>

                {onSelectFollowBuy && computed && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectFollowBuy({
                        tokenSymbol: analysis.symbol,
                        tokenName: analysis.name,
                        contractAddress: analysis.address,
                        chain: (analysis.dossier?.chainId || 'solana') as any,
                        entryMcapUsd: computed.fdvUsd || 50_000,
                        liquidityUsd: computed.liquidityUsd || 15_000,
                        referenceWalletShort: 'CoinGecko AI Dossier',
                        entryScore: info?.gtScore ? Number((info.gtScore / 10).toFixed(1)) : 8.0,
                        defaultAmountUsd: defaultTradeSizeUsd,
                        sourceLabel: 'CoinGecko AI Why-Did-It-Move Agent',
                      })
                    }
                    className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                  >
                    Open Trade Ticket (${defaultTradeSizeUsd})
                  </button>
                )}
              </div>
            </div>

            {/* Right 5 cols: 24h OHLCV Sparkline, Orderflow Bar, Liquidity Metrics */}
            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    24h Hourly Close Trajectory (OHLCV)
                  </span>
                  {computed && (
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      Range: {computed.ohlcvRangePct24h}%
                    </span>
                  )}
                </div>
                {spark.line ? (
                  <div className="mt-2">
                    <svg viewBox="0 0 320 76" className="h-20 w-full overflow-visible">
                      <path
                        d={spark.area}
                        fill={spark.up ? 'rgba(5,150,105,0.10)' : 'rgba(225,29,72,0.10)'}
                      />
                      <path
                        d={spark.line}
                        fill="none"
                        stroke={spark.up ? '#059669' : '#e11d48'}
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-slate-500">
                      <span>24h Low: {formatUsd(spark.minP)}</span>
                      <span>24h High: {formatUsd(spark.maxP)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    <span>24h OHLCV candles unavailable for this pool yet.</span>
                  </div>
                )}
              </div>

              {computed && (
                <>
                  <div className="rounded-md border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">1h Buy vs Sell Pressure</span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-900">
                        {computed.buysH1}B / {computed.sellsH1}S ({buyRatio}%)
                      </span>
                    </div>
                    <div className="mt-2 flex h-2 w-full overflow-hidden rounded-sm bg-rose-500/80">
                      <div
                        className="h-full bg-emerald-600"
                        style={{ width: `${Math.max(5, Math.min(95, buyRatio))}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="font-sans text-[11px] text-slate-500">Pool Liquidity</div>
                      <div className="mt-0.5 font-bold text-slate-900">
                        {formatUsd(computed.liquidityUsd)}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="font-sans text-[11px] text-slate-500">FDV</div>
                      <div className="mt-0.5 font-bold text-slate-900">
                        {formatUsd(computed.fdvUsd)}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="font-sans text-[11px] text-slate-500">24h Volume</div>
                      <div className="mt-0.5 font-bold text-slate-900">
                        {formatUsd(computed.volume24hUsd)}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="font-sans text-[11px] text-slate-500">Vol / LP Turnover</div>
                      <div className="mt-0.5 font-bold text-slate-900">{computed.turnover24h}x</div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
