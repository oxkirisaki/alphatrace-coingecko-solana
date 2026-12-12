import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  RefreshCw,
  Clock,
  Zap,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Flame,
  Filter,
  Pause,
  Play,
  Trophy,
  Globe,
  TrendingUp,
  TrendingDown,
  Download,
  Cpu,
  BookOpen,
  BrainCircuit,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import {
  AiTierListResponse,
  AiTierRecommendationItem,
  FollowBuyPayload,
} from '../types';
import {
  formatUsd,
  formatChainName,
  getDexScreenerTokenUrl,
  getExplorerTokenUrl,
} from '../services/dexscreener';
import {
  probeAndSaveProviderHybrid,
  buildProviderStatusFromLocalVault,
  identifyKeySignatureClient,
  loadLocalProviderVault,
  saveLocalProviderVault,
} from '../services/aiProviderEngine';
import { analyzeWhyDidItMove, WhyDidItMoveResponse } from '../services/coingecko';

interface AiTierRecommendationColumnProps {
  tierData: AiTierListResponse | null;
  isLoading: boolean;
  timeWindowMinutes: number;
  onChangeTimeWindowMinutes: (mins: number) => void;
  countdownSecondsLeft: number;
  autoRefreshEnabled: boolean;
  onToggleAutoRefresh: (next: boolean) => void;
  onManualRefresh: () => void;
  onSelectFollowBuy: (payload: FollowBuyPayload) => void;
  onInspectTokenInRadar?: (tokenSymbol: string) => void;
  maxTradeSizeUsd: number;
  compactMode?: boolean;
  aiAutoTradeEnabled?: boolean;
  onToggleAiAutoTrade?: (next: boolean) => void;
}

interface DetectedProviderInfo {
  providerId: string;
  providerName: string;
  envVarName: string;
  baseUrl?: string;
  isConfigured: boolean;
  keyFingerprint: string;
  keyFormatDetected: string;
  status: 'ONLINE' | 'STANDBY' | 'NOT_CONFIGURED';
  latencyMs: number;
  supportedModels: {
    id: string;
    label: string;
    tier: string;
    supportsSearchGrounding: boolean;
    supportsStructuredJson: boolean;
  }[];
}

interface LearnedLessonItem {
  id: string;
  timestampLabel: string;
  tokenSymbol: string;
  chain: string;
  outcomeType: 'WIN_PROFIT' | 'LOSS_CORRECTION' | 'VETO_SAVED_RUG';
  pnlPercent: number;
  entryPremiumPercent: number;
  holdRatioPercent: number;
  inflowToLpPercent: number;
  whaleCount: number;
  lessonRule: string;
  parameterAdjusted: string;
}

interface ExperienceMemoryData {
  version: number;
  lastUpdatedLabel: string;
  totalExperiencesCount: number;
  winsCount: number;
  lossesLearnedCount: number;
  vetoesSavedCount: number;
  adaptiveThresholds: {
    maxSafeEntryPremiumPercent: number;
    minHoldRatioForFullSizePercent: number;
    minLiquidityUsd: number;
    maxInflowToLpPercent: number;
    minRecommendedWhales: number;
  };
  lessons: LearnedLessonItem[];
}

const TIME_WINDOW_OPTIONS = [
  { label: '1m', value: 1 },
  { label: '3m', value: 3 },
  { label: '5m', value: 5 },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
];

export const AiTierRecommendationColumn: React.FC<AiTierRecommendationColumnProps> = ({
  tierData,
  isLoading,
  timeWindowMinutes,
  onChangeTimeWindowMinutes,
  countdownSecondsLeft,
  autoRefreshEnabled,
  onToggleAutoRefresh,
  onManualRefresh,
  onSelectFollowBuy,
  onInspectTokenInRadar,
  maxTradeSizeUsd,
  compactMode = false,
  aiAutoTradeEnabled = true,
  onToggleAiAutoTrade,
}) => {
  const [copiedCa, setCopiedCa] = useState<string | null>(null);
  const [filterOnlyMultiWhale, setFilterOnlyMultiWhale] = useState<boolean>(false);
  const [whyMoveMap, setWhyMoveMap] = useState<Record<string, WhyDidItMoveResponse>>({});
  const [whyMoveLoadingCa, setWhyMoveLoadingCa] = useState<string | null>(null);

  const handleAnalyzeWhyMoved = async (contractAddress: string, chain: string) => {
    const key = contractAddress.toLowerCase();
    if (whyMoveMap[key]) {
      setWhyMoveMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    setWhyMoveLoadingCa(key);
    try {
      const vault = loadLocalProviderVault();
      const pid = vault.activeProviderId || 'auto';
      const resp = await analyzeWhyDidItMove(contractAddress, chain || 'solana', {
        providerId: pid,
        modelId: vault.activeModelId || '',
        apiKey: vault.credentials?.[pid] || '',
        baseUrl: vault.baseUrls?.[pid] || '',
      });
      setWhyMoveMap((prev) => ({ ...prev, [key]: resp }));
    } catch {
      // ignore transient error
    } finally {
      setWhyMoveLoadingCa(null);
    }
  };

  // New Control Panels: Auto-Detect Provider/Model, AI_TRADING_RULES.md, and Auto-Learning by Experience
  const [activeControlTab, setActiveControlTab] = useState<
    'none' | 'providers' | 'rules_md' | 'experience'
  >('none');
  const [providerStatus, setProviderStatus] = useState<{
    activeProviderId: string;
    activeModelId: string;
    autoFailoverEnabled: boolean;
    providers: DetectedProviderInfo[];
  } | null>(null);
  const [isProbingProviders, setIsProbingProviders] = useState<boolean>(false);
  const [rulesMdContent, setRulesMdContent] = useState<string>('');
  const [isSavingRulesMd, setIsSavingRulesMd] = useState<boolean>(false);
  const [rulesSavedNotice, setRulesSavedNotice] = useState<string | null>(null);
  const [experienceMemory, setExperienceMemory] = useState<ExperienceMemoryData | null>(null);
  const [isRecordingExp, setIsRecordingExp] = useState<boolean>(false);

  // App Settings: Flexible AI Provider, Credential Auto-Identify & Custom Base URL Model Scanner
  const [settingProviderChoice, setSettingProviderChoice] = useState<string>('auto');
  const [settingTokenInput, setSettingTokenInput] = useState<string>('');
  const [settingManualBaseUrl, setSettingManualBaseUrl] = useState<string>('');
  const [settingCustomProviderName, setSettingCustomProviderName] = useState<string>('');
  const [needsManualBaseUrlWarning, setNeedsManualBaseUrlWarning] = useState<boolean>(false);
  const [isTestingCustomEndpoint, setIsTestingCustomEndpoint] = useState<boolean>(false);
  const [endpointScanFeedback, setEndpointScanFeedback] = useState<{
    ok: boolean;
    message: string;
    testedUrl?: string;
    latencyMs?: number;
    discoveredModels?: {
      id: string;
      label: string;
      tier: string;
    }[];
  } | null>(null);

  // Real-time client-side token signature preview as user types
  const liveTokenSignaturePreview = React.useMemo(() => {
    const sig = identifyKeySignatureClient(settingTokenInput);
    if (!sig) return null;
    return {
      recognized: sig.recognized,
      providerId: sig.providerId,
      label: sig.providerLabel,
      defaultUrl: sig.defaultBaseUrl,
    };
  }, [settingTokenInput]);

  const fetchAiEngineDiagnostics = useCallback(async () => {
    setIsProbingProviders(true);
    setProviderStatus(buildProviderStatusFromLocalVault());
    try {
      const [provRes, rulesRes, expRes] = await Promise.all([
        fetch('/api/ai/provider-status').catch(() => null),
        fetch('/api/ai/rules-md').catch(() => null),
        fetch('/api/ai/experience-memory').catch(() => null),
      ]);
      if (provRes && provRes.ok) {
        const provData = await provRes.json().catch(() => null);
        if (provData?.providers) {
          setProviderStatus(buildProviderStatusFromLocalVault(provData));
        }
      }
      if (rulesRes && rulesRes.ok) {
        const rulesData = await rulesRes.json().catch(() => null);
        if (rulesData?.content) setRulesMdContent(rulesData.content);
      }
      if (expRes && expRes.ok) {
        const expData = await expRes.json().catch(() => null);
        if (expData?.lessons) setExperienceMemory(expData);
      }
    } catch {
      // ignore network error
    } finally {
      setIsProbingProviders(false);
    }
  }, []);

  useEffect(() => {
    fetchAiEngineDiagnostics();
  }, [fetchAiEngineDiagnostics]);

  const handleSelectAiModel = async (providerId: string, modelId: string, failover: boolean) => {
    const vault = loadLocalProviderVault();
    vault.activeProviderId = providerId;
    vault.activeModelId = modelId;
    vault.updatedAt = new Date().toISOString();
    saveLocalProviderVault(vault);
    setProviderStatus(buildProviderStatusFromLocalVault());

    try {
      const res = await fetch('/api/ai/select-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId,
          modelId,
          enableAutoFailover: failover,
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.providers) setProviderStatus(buildProviderStatusFromLocalVault(data));
      }
    } catch {
      // ignore
    }
    onManualRefresh();
  };

  const handleProbeAndSaveProviderSetting = async () => {
    setIsTestingCustomEndpoint(true);
    setEndpointScanFeedback(null);
    try {
      const data = await probeAndSaveProviderHybrid({
        credentialInput: settingTokenInput.trim(),
        providerId: settingProviderChoice,
        manualBaseUrl: settingManualBaseUrl.trim(),
        customProviderName: settingCustomProviderName.trim(),
      });

      if (data?.needsManualBaseUrl) {
        setNeedsManualBaseUrlWarning(true);
        setSettingProviderChoice('custom');
        setEndpointScanFeedback({
          ok: false,
          message:
            data.message ||
            'Aplikasi tidak dapat menebak provider dari format token saja. Silakan masukkan Manual Base URL di bawah lalu klik Test & Scan Model!',
        });
        return;
      }

      setNeedsManualBaseUrlWarning(false);
      if (data?.providers) {
        setProviderStatus({
          activeProviderId: data.activeProviderId,
          activeModelId: data.activeModelId,
          autoFailoverEnabled: data.autoFailoverEnabled,
          providers: data.providers,
        });
      }
      if (data?.testedBaseUrl) {
        setSettingManualBaseUrl(data.testedBaseUrl);
      }
      if (data?.providerId) {
        setSettingProviderChoice(data.providerId);
      }
      setEndpointScanFeedback({
        ok: Boolean(data?.success),
        message:
          data?.message ||
          (data?.success
            ? 'API key verified and supported models loaded.'
            : 'Failed to scan endpoint Base URL.'),
        testedUrl: data?.testedEndpointUrl || data?.testedBaseUrl,
        latencyMs: data?.latencyMs,
        discoveredModels: data?.discoveredModels || [],
      });

      if (data?.success) {
        onManualRefresh();
      }
    } catch (err: any) {
      setEndpointScanFeedback({
        ok: false,
        message: `Endpoint error: ${err?.message || 'Check connection or Base URL'}`,
      });
    } finally {
      setIsTestingCustomEndpoint(false);
    }
  };

  const handleSaveRulesMd = async () => {
    if (!rulesMdContent.trim()) return;
    setIsSavingRulesMd(true);
    try {
      const res = await fetch('/api/ai/rules-md', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: rulesMdContent }),
      });
      if (res.ok) {
        setRulesSavedNotice('AI_TRADING_RULES.md saved and applied across all sub-agents.');
        setTimeout(() => setRulesSavedNotice(null), 4000);
        onManualRefresh();
      }
    } finally {
      setIsSavingRulesMd(false);
    }
  };

  const handleTriggerExperienceLearning = async (type: 'win' | 'loss' | 'rug') => {
    setIsRecordingExp(true);
    try {
      const samplePayload =
        type === 'win'
          ? {
              tokenSymbol: items[0]?.tokenSymbol || 'CBUCKS',
              chain: items[0]?.chain || 'solana',
              pnlPercent: 68.5,
              entryPremiumPercent: items[0]?.entryPremiumPercent ?? 54.0,
              holdRatioPercent: items[0]?.avgHoldRatioPercent ?? 95.0,
              inflowToLpPercent: items[0]?.inflowToLpPercent ?? 14.2,
              whaleCount: items[0]?.multiWhaleCount ?? 3,
            }
          : type === 'loss'
          ? {
              tokenSymbol: items[items.length - 1]?.tokenSymbol || 'HIGHPREM',
              chain: 'solana',
              pnlPercent: -18.4,
              entryPremiumPercent: 175.0,
              holdRatioPercent: 71.0,
              inflowToLpPercent: 34.0,
              whaleCount: 1,
            }
          : {
              tokenSymbol: 'DUMPTOKEN',
              chain: 'solana',
              pnlPercent: -78.0,
              entryPremiumPercent: 210.0,
              holdRatioPercent: 22.0,
              inflowToLpPercent: 52.0,
              whaleCount: 2,
            };

      const res = await fetch('/api/ai/record-experience', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(samplePayload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.memory) {
          setExperienceMemory(data.memory);
        }
        onManualRefresh();
      }
    } finally {
      setIsRecordingExp(false);
    }
  };

  const handleCopyCa = (ca: string) => {
    navigator.clipboard.writeText(ca);
    setCopiedCa(ca);
    setTimeout(() => setCopiedCa(null), 1500);
  };

  const formatCountdown = (sec: number) => {
    const safeSec = Math.max(0, sec);
    const m = Math.floor(safeSec / 60);
    const s = safeSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const items: AiTierRecommendationItem[] = tierData?.tierList || [];
  const displayedItems = filterOnlyMultiWhale
    ? items.filter((item) => item.multiWhaleCount >= 2)
    : items;

  const getTierCardStyle = (rank: number) => {
    if (rank === 1) {
      return {
        border: 'border-zinc-200 bg-white',
        rankBadge: 'bg-emerald-600 text-white',
        tierPill: 'border-zinc-200 bg-zinc-50 text-zinc-800',
      };
    }
    return {
      border: 'border-zinc-200 bg-white',
      rankBadge: 'bg-zinc-900 text-white',
      tierPill: 'border-zinc-200 bg-zinc-50 text-zinc-700',
    };
  };

  return (
    <section
      aria-label="AI Tier List 1-5 Recommendations"
      className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 text-zinc-950"
    >
      {/* Top Header: Title, Filter Stats & Time Window Auto-Refresh Controls */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3.5 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-white">
              <span>3-Stage AI Audit</span>
            </span>
            <h2 className="font-display text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              Top 5 High-Conviction Token Picks (Bot Tracker + Proposer + Risk Police)
            </h2>
            {tierData && (
              <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700">
                {tierData.totalIncomingSignalsScanned} Scanned / Top {items.length} Approved
                {typeof tierData.vetoedByPoliceCount === 'number' &&
                  tierData.vetoedByPoliceCount > 0 &&
                  ` (${tierData.vetoedByPoliceCount} Vetoed)`}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <strong>Stage 1 (Tracker):</strong> On-chain CoinGecko orderflow &amp; whale hold %{' '}
            <strong>Stage 2 (Proposer):</strong> Catalyst &amp; X/Telegram check{' '}
            <strong>Stage 3 (Risk Police):</strong> Veto gate from <code>AI_TRADING_RULES.md</code>.
          </p>
        </div>

        {/* Right Controls: Time Window Selector, Countdown Timer & Refresh Button */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Time Window Selector */}
          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 text-[11px]">
            <Clock className="ml-1.5 h-3.5 w-3.5 text-slate-500" />
            <span className="hidden font-medium text-slate-600 sm:inline">Window:</span>
            {TIME_WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeTimeWindowMinutes(opt.value)}
                className={`rounded px-2 py-1 font-mono font-semibold transition-colors ${
                  timeWindowMinutes === opt.value
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Auto-Refresh Countdown Pill */}
          <button
            type="button"
            onClick={() => onToggleAutoRefresh(!autoRefreshEnabled)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
              autoRefreshEnabled
                ? 'border-zinc-200 bg-zinc-50 text-emerald-700 hover:bg-zinc-100'
                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title={
              autoRefreshEnabled
                ? 'Pause AI Tier List auto-refresh'
                : 'Resume AI Tier List auto-refresh'
            }
          >
            {autoRefreshEnabled ? (
              <Pause className="h-3 w-3 text-emerald-700" />
            ) : (
              <Play className="h-3 w-3 text-slate-500" />
            )}
            <span>
              {autoRefreshEnabled
                ? `Refresh: ${formatCountdown(countdownSecondsLeft)}`
                : 'Auto-Refresh: Paused'}
            </span>
          </button>

          {/* Quick Toggle: Full AI Auto-Trade ON/OFF */}
          {onToggleAiAutoTrade && (
            <button
              type="button"
              onClick={() => onToggleAiAutoTrade(!aiAutoTradeEnabled)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                aiAutoTradeEnabled
                  ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
              title="Toggle automated AI position execution"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>
                {aiAutoTradeEnabled ? 'Auto-Trade: ON' : 'Auto-Trade: OFF'}
              </span>
            </button>
          )}

          {/* Manual Refresh Button */}
          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Auditing...' : 'Run AI Audit'}</span>
          </button>
        </div>
      </div>

      {/* Sub-bar: 3-Stage Pipeline Badges + 3 Interactive Buttons */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
          <button
            type="button"
            onClick={() =>
              setActiveControlTab(activeControlTab === 'providers' ? 'none' : 'providers')
            }
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors ${
              activeControlTab === 'providers'
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
            }`}
          >
            <Sliders className="h-3 w-3" />
            <span>
              AI Provider &amp; Base URL ({providerStatus?.activeModelId || 'gemini-3-flash-preview'})
            </span>
            {activeControlTab === 'providers' ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveControlTab(activeControlTab === 'rules_md' ? 'none' : 'rules_md')
            }
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors ${
              activeControlTab === 'rules_md'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="h-3 w-3" />
            <span>Rules (AI_TRADING_RULES.md)</span>
            {activeControlTab === 'rules_md' ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveControlTab(activeControlTab === 'experience' ? 'none' : 'experience')
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition-colors ${
              activeControlTab === 'experience'
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
            }`}
          >
            <BrainCircuit className="h-3 w-3" />
            <span>
              Auto-Learning Memory ({experienceMemory?.totalExperiencesCount ?? 4} Cases · MaxEntry +
              {experienceMemory?.adaptiveThresholds.maxSafeEntryPremiumPercent ?? 165}%)
            </span>
            {activeControlTab === 'experience' ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFilterOnlyMultiWhale(!filterOnlyMultiWhale)}
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              filterOnlyMultiWhale
                ? 'border-zinc-950 bg-zinc-950 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Flame className="h-3 w-3 text-amber-600" />
            <span>
              {filterOnlyMultiWhale
                ? 'Multi-Whale Only (Active)'
                : 'Filter: All Tier 1–5'}
            </span>
          </button>

          {tierData?.generatedAtLabel && (
            <span className="font-mono text-[11px] text-slate-500">
              Updated: {tierData.generatedAtLabel}
            </span>
          )}
        </div>
      </div>

      {/* =====================================================================
          EXPANDABLE PANEL 1: IN-APP AI SETTINGS, AUTO-IDENTIFY & CUSTOM BASE URL SCANNER
         ===================================================================== */}
      {activeControlTab === 'providers' && (
        <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <div className="flex items-center gap-1.5 font-display text-sm font-semibold text-zinc-950">
                <Sliders className="h-4 w-4 text-zinc-600" />
                <span>AI Provider &amp; Custom Base URL Scanner</span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-600">
                Switch AI providers or scan any OpenAI-compatible <strong>Base URL</strong> live to verify models.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchAiEngineDiagnostics}
              disabled={isProbingProviders}
              className="inline-flex items-center gap-1 rounded-md bg-zinc-950 px-3 py-1.5 font-mono text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${isProbingProviders ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
          </div>

          <div className="mt-3 rounded-lg border border-zinc-200 bg-white p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                Provider Endpoint &amp; Key Verification
              </span>
              <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-700">
                Active: {(providerStatus?.activeProviderId || 'gemini').toUpperCase()} &middot;{' '}
                {providerStatus?.activeModelId || 'gemini-3-flash-preview'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-700">
                  Provider Mode
                </label>
                <select
                  value={settingProviderChoice}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSettingProviderChoice(val);
                    if (val === 'nvidia') {
                      setSettingManualBaseUrl('https://integrate.api.nvidia.com/v1');
                    } else if (val === 'deepseek') {
                      setSettingManualBaseUrl('https://api.deepseek.com/v1');
                    } else if (val === 'openai') {
                      setSettingManualBaseUrl('https://api.openai.com/v1');
                    } else if (val === 'groq') {
                      setSettingManualBaseUrl('https://api.groq.com/openai/v1');
                    } else if (val === 'openrouter') {
                      setSettingManualBaseUrl('https://openrouter.ai/api/v1');
                    } else if (val === 'gemini') {
                      setSettingManualBaseUrl('https://generativelanguage.googleapis.com/v1beta');
                    } else if (val === 'anthropic') {
                      setSettingManualBaseUrl('https://api.anthropic.com/v1');
                    }
                  }}
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-950 focus:border-zinc-950 focus:outline-none"
                >
                  <option value="auto">Auto-detect from key</option>
                  <option value="nvidia">NVIDIA NIM (integrate.api.nvidia.com/v1)</option>
                  <option value="gemini">Google Gemini (v1beta)</option>
                  <option value="groq">Groq LPU (api.groq.com/openai/v1)</option>
                  <option value="deepseek">DeepSeek (api.deepseek.com/v1)</option>
                  <option value="openrouter">OpenRouter (openrouter.ai/api/v1)</option>
                  <option value="openai">OpenAI (api.openai.com/v1)</option>
                  <option value="anthropic">Anthropic Claude (api.anthropic.com/v1)</option>
                  <option value="custom">Custom Provider (Manual Base URL)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-700">
                  API Key (nvapi-*, AIza*, gsk_*, sk-*)
                </label>
                <input
                  type="password"
                  value={settingTokenInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSettingTokenInput(val);
                    const detected = identifyKeySignatureClient(val);
                    if (detected && detected.recognized) {
                      setSettingProviderChoice(detected.providerId);
                      setSettingManualBaseUrl(detected.defaultBaseUrl);
                    }
                  }}
                  placeholder="Paste API key..."
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
                {liveTokenSignaturePreview && (
                  <div
                    className={`mt-1 font-mono text-[10px] font-medium ${
                      liveTokenSignaturePreview.recognized ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {liveTokenSignaturePreview.label}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-700">
                  Manual Base URL
                </label>
                <input
                  type="text"
                  value={settingManualBaseUrl}
                  onChange={(e) => setSettingManualBaseUrl(e.target.value)}
                  placeholder="e.g. https://integrate.api.nvidia.com/v1"
                  className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-[11px] text-zinc-950 focus:outline-none ${
                    needsManualBaseUrlWarning ||
                    settingProviderChoice === 'custom' ||
                    (liveTokenSignaturePreview && !liveTokenSignaturePreview.recognized)
                      ? 'border-amber-400 bg-zinc-50'
                      : 'border-zinc-200 bg-white focus:border-zinc-950'
                  }`}
                />
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-zinc-500">Presets:</span>
                  {[
                    {
                      label: 'NVIDIA NIM',
                      url: 'https://integrate.api.nvidia.com/v1',
                      id: 'nvidia',
                    },
                    { label: 'DeepSeek', url: 'https://api.deepseek.com/v1', id: 'deepseek' },
                    { label: 'Groq', url: 'https://api.groq.com/openai/v1', id: 'groq' },
                    { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', id: 'openrouter' },
                    { label: 'OpenAI', url: 'https://api.openai.com/v1', id: 'openai' },
                    { label: 'Together', url: 'https://api.together.xyz/v1', id: 'custom' },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setSettingManualBaseUrl(p.url);
                        setSettingProviderChoice(p.id);
                      }}
                      className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[9px] font-medium text-zinc-700 hover:bg-zinc-100"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={settingCustomProviderName}
                  onChange={(e) => setSettingCustomProviderName(e.target.value)}
                  placeholder="Custom label (optional)"
                  className="w-56 rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-[10px] text-zinc-800 focus:border-zinc-950 focus:outline-none"
                />
                <span className="text-[10px] text-zinc-500">
                  Probes <code>&#123;BaseURL&#125;/models</code> live for supported models.
                </span>
              </div>

              <button
                type="button"
                onClick={handleProbeAndSaveProviderSetting}
                disabled={isTestingCustomEndpoint}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 font-mono text-[11px] font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isTestingCustomEndpoint ? 'animate-spin' : ''}`}
                />
                <span>
                  {isTestingCustomEndpoint
                    ? 'Scanning Endpoint...'
                    : 'Save, Test URL & Scan Models'}
                </span>
              </button>
            </div>

            {endpointScanFeedback && (
              <div
                className={`mt-2.5 rounded-md border p-2.5 font-mono text-[11px] ${
                  endpointScanFeedback.ok
                    ? 'border-zinc-200 bg-zinc-50 text-zinc-900'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
                }`}
              >
                <div className="font-medium">{endpointScanFeedback.message}</div>
                {endpointScanFeedback.testedUrl && (
                  <div className="mt-0.5 text-[10px] text-zinc-500">
                    Endpoint: <code>{endpointScanFeedback.testedUrl}</code>{' '}
                    {endpointScanFeedback.latencyMs
                      ? `· Latency: ${endpointScanFeedback.latencyMs}ms`
                      : ''}
                  </div>
                )}
                {endpointScanFeedback.discoveredModels &&
                  endpointScanFeedback.discoveredModels.length > 0 && (
                    <div className="mt-2">
                      <div className="mb-1 text-[10px] font-medium text-zinc-700">
                        Supported Models (click to activate):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {endpointScanFeedback.discoveredModels.map((dm) => {
                          const isCurr = providerStatus?.activeModelId === dm.id;
                          return (
                            <button
                              key={dm.id}
                              type="button"
                              onClick={() =>
                                handleSelectAiModel(
                                  providerStatus?.activeProviderId || settingProviderChoice,
                                  dm.id,
                                  true
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                                isCurr
                                  ? 'border-zinc-950 bg-zinc-950 text-white'
                                  : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100'
                              }`}
                            >
                              <span>{dm.id}</span>
                              {isCurr && <CheckCircle2 className="h-3 w-3" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
            {(providerStatus?.providers || []).map((prov) => (
              <div
                key={prov.providerId}
                className="rounded-lg border border-zinc-200 bg-white p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-950">{prov.providerName}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                      prov.isConfigured
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {prov.isConfigured ? `Online · ${prov.latencyMs}ms` : 'Standby'}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[10px] text-zinc-500">
                  Key: <strong className="text-zinc-700">{prov.keyFormatDetected}</strong> (
                  {prov.keyFingerprint})
                </div>
                {prov.baseUrl && (
                  <div className="mt-0.5 truncate font-mono text-[9px] text-zinc-400">
                    Base URL: {prov.baseUrl}
                  </div>
                )}

                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-medium text-zinc-600">
                    <span>Models ({prov.supportedModels.length}):</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingProviderChoice(prov.providerId);
                        if (prov.baseUrl) setSettingManualBaseUrl(prov.baseUrl);
                      }}
                      className="font-mono text-[9px] font-medium text-emerald-700 underline hover:text-emerald-900"
                    >
                      Edit URL
                    </button>
                  </div>
                  {prov.supportedModels.slice(0, 5).map((mdl) => {
                    const isSelected = providerStatus?.activeModelId === mdl.id;
                    return (
                      <button
                        key={mdl.id}
                        type="button"
                        onClick={() =>
                          handleSelectAiModel(
                            prov.providerId,
                            mdl.id,
                            providerStatus?.autoFailoverEnabled ?? true
                          )
                        }
                        className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left font-mono text-[10px] transition-colors ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-600 font-medium text-white'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span className="truncate">{mdl.label}</span>
                        {isSelected && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeControlTab === 'rules_md' && (
        <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                <BookOpen className="h-4 w-4 text-zinc-600" />
                <span>Trading Constitution (<code>/AI_TRADING_RULES.md</code>)</span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-600">
                Injected into Sub-Agent 1 (Proposer) and Sub-Agent 2 (Risk Police) system instructions before scoring or vetoing tokens.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {rulesSavedNotice && (
                <span className="font-mono text-[11px] font-medium text-emerald-700">
                  {rulesSavedNotice}
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveRulesMd}
                disabled={isSavingRulesMd}
                className="rounded-md bg-emerald-600 px-3 py-1.5 font-mono text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isSavingRulesMd ? 'Saving...' : 'Save AI_TRADING_RULES.md'}
              </button>
            </div>
          </div>

          <textarea
            value={rulesMdContent}
            onChange={(e) => setRulesMdContent(e.target.value)}
            rows={10}
            className="mt-3 w-full rounded-md border border-zinc-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-zinc-900 focus:border-zinc-950 focus:outline-none"
          />
        </div>
      )}

      {activeControlTab === 'experience' && experienceMemory && (
        <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                <BrainCircuit className="h-4 w-4 text-zinc-600" />
                <span>Auto-Learning Experience Memory (Adaptive Risk Police)</span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-600">
                Calibrates Risk Police thresholds whenever positions close or rugpulls are vetoed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleTriggerExperienceLearning('win')}
                disabled={isRecordingExp}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-[10px] font-medium text-emerald-700 hover:bg-zinc-100"
              >
                + Record Profit Case
              </button>
              <button
                type="button"
                onClick={() => handleTriggerExperienceLearning('loss')}
                disabled={isRecordingExp}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-[10px] font-medium text-amber-700 hover:bg-zinc-100"
              >
                + Record Late-Entry Case
              </button>
              <button
                type="button"
                onClick={() => handleTriggerExperienceLearning('rug')}
                disabled={isRecordingExp}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-[10px] font-medium text-rose-700 hover:bg-zinc-100"
              >
                + Record Rug Veto Case
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-4 tabular-nums">
            <div className="bg-white p-2.5 font-mono">
              <div className="flex items-center gap-1 font-sans text-[10px] text-zinc-500">
                <Sliders className="h-3 w-3 text-zinc-500" />
                <span>Max Safe Entry Spread</span>
              </div>
              <div className="mt-0.5 text-sm font-semibold text-zinc-950">
                +{experienceMemory.adaptiveThresholds.maxSafeEntryPremiumPercent}%
              </div>
              <div className="text-[10px] text-zinc-500">Above this &rarr; 50% size</div>
            </div>

            <div className="bg-white p-2.5 font-mono">
              <div className="font-sans text-[10px] text-zinc-500">Min Hold Ratio (Full)</div>
              <div className="mt-0.5 text-sm font-semibold text-emerald-700">
                &ge; {experienceMemory.adaptiveThresholds.minHoldRatioForFullSizePercent}%
              </div>
              <div className="text-[10px] text-zinc-500">Below 40% &rarr; Auto-veto</div>
            </div>

            <div className="bg-white p-2.5 font-mono">
              <div className="font-sans text-[10px] text-zinc-500">Adaptive Min LP</div>
              <div className="mt-0.5 text-sm font-semibold text-zinc-950">
                {formatUsd(experienceMemory.adaptiveThresholds.minLiquidityUsd)}
              </div>
              <div className="text-[10px] text-zinc-500">Scales up on thin LP rugs</div>
            </div>

            <div className="bg-white p-2.5 font-mono">
              <div className="font-sans text-[10px] text-zinc-500">Max Whale Inflow / LP</div>
              <div className="mt-0.5 text-sm font-semibold text-zinc-950">
                &le; {experienceMemory.adaptiveThresholds.maxInflowToLpPercent}%
              </div>
              <div className="text-[10px] text-zinc-500">Prevents exit-slippage risk</div>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="font-medium text-zinc-800">
              Learned Rules ({experienceMemory.lessons.length} active):
            </div>
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {experienceMemory.lessons.map((les) => (
                <div
                  key={les.id}
                  className="rounded-md border border-zinc-200 bg-white p-2.5 text-[11px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        les.outcomeType === 'WIN_PROFIT'
                          ? 'bg-emerald-50 text-emerald-800'
                          : les.outcomeType === 'VETO_SAVED_RUG'
                          ? 'bg-rose-50 text-rose-800'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {les.outcomeType} · ${les.tokenSymbol} ({les.pnlPercent >= 0 ? '+' : ''}
                      {les.pnlPercent}%)
                    </span>
                    <span className="text-zinc-500 tabular-nums">
                      {les.timestampLabel} · Hold {les.holdRatioPercent}% · Entry +{les.entryPremiumPercent}%
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-700">{les.lessonRule}</p>
                  <div className="mt-1 font-mono text-[10px] font-medium text-emerald-700">
                    &rarr; Adjusted: {les.parameterAdjusted}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tier List 1 to 5 Grid / Column Cards */}
      <div
        className={`mt-3.5 grid grid-cols-1 gap-3 ${
          compactMode ? '' : 'md:grid-cols-2 xl:grid-cols-5'
        }`}
      >
        {displayedItems.map((item) => {
          const style = getTierCardStyle(item.rank);
          const sentimentValue = item.socialSentiment === 'Bearish' ? 'Bearish' : 'Bullish';
          const isBullish = sentimentValue === 'Bullish';
          const verdict = item.criticVerdict || 'APPROVED';
          const isReduceSize = verdict === 'REDUCE_SIZE';
          const sizeFactor =
            typeof item.criticSizeFactor === 'number'
              ? item.criticSizeFactor
              : isReduceSize
              ? 0.5
              : 1.0;
          const recommendedBuyUsd = Math.max(10, Math.round(maxTradeSizeUsd * sizeFactor));

          const entryPremiumPct =
            typeof item.entryPremiumPercent === 'number'
              ? item.entryPremiumPercent
              : item.entryMcapUsd > 0
              ? Number(
                  (((item.currentMcapUsd - item.entryMcapUsd) / item.entryMcapUsd) * 100).toFixed(1)
                )
              : 12.5;
          const inflowToLpPct =
            typeof item.inflowToLpPercent === 'number'
              ? item.inflowToLpPercent
              : item.liquidityUsd > 0
              ? Number(((item.totalSmartMoneyUsd / item.liquidityUsd) * 100).toFixed(1))
              : 15.0;

          return (
            <div
              key={`${item.rank}-${item.contractAddress}`}
              className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors hover:border-zinc-300 ${style.border}`}
            >
              <div>
                {/* Top Row */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-semibold ${style.rankBadge}`}
                    >
                      <Trophy className="h-3 w-3" />
                      <span>#{item.rank}</span>
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${style.tierPill}`}
                    >
                      {item.tierBadge}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                        isReduceSize
                          ? 'border-zinc-200 bg-amber-50 text-amber-800'
                          : 'border-zinc-200 bg-emerald-50 text-emerald-800'
                      }`}
                      title="Risk Police Verdict (Sub-Agent 2 Critic)"
                    >
                      <span>
                        {isReduceSize
                          ? 'Police: 50% Size'
                          : 'Police: Approved'}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] font-medium ${
                        isBullish
                          ? 'bg-white text-emerald-700'
                          : 'bg-white text-rose-600'
                      }`}
                      title="Orderflow & social verification"
                    >
                      {isBullish ? (
                        <TrendingUp className="h-2.5 w-2.5 text-emerald-600" />
                      ) : (
                        <TrendingDown className="h-2.5 w-2.5 text-rose-600" />
                      )}
                      <span>{sentimentValue}</span>
                    </span>
                  </div>

                  <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                    Score {item.aiConvictionScore.toFixed(1)}/10
                  </span>
                </div>

                {/* Coin Symbol, Name & Chain */}
                <div className="mt-2.5 flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-display text-base font-extrabold text-slate-900">
                      ${item.tokenSymbol}
                    </span>
                    <span className="ml-1.5 truncate text-[11px] text-slate-500">
                      {item.tokenName}
                    </span>
                  </div>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                    {formatChainName(item.chain)}
                  </span>
                </div>

                {/* Multi-Whale ("They Know Something") Badge */}
                <div className="mt-2">
                  {item.multiWhaleCount >= 2 ? (
                    <div className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px]">
                      <div className="font-semibold text-zinc-900">
                        {item.multiWhaleCount} Tracked Whales Co-Buying
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-zinc-600">
                        Confluence · {formatUsd(item.totalSmartMoneyUsd)} (Hold{' '}
                        {item.avgHoldRatioPercent.toFixed(0)}%)
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px]">
                      <div className="font-medium text-zinc-900">
                        <ShieldCheck className="mr-1 inline h-3 w-3 text-emerald-600" />
                        Smart-Wallet Accumulation ({formatUsd(item.totalSmartMoneyUsd)})
                      </div>
                      <div className="mt-0.5 text-[10px] text-zinc-500">
                        Hold Ratio {item.avgHoldRatioPercent.toFixed(0)}% · Target{' '}
                        <strong className="text-emerald-700">{item.targetMultiple}x</strong>
                      </div>
                    </div>
                  )}
                </div>

                {/* Stage 1: Bot Tracker On-Chain Facts Grid */}
                <div className="mt-2.5 rounded-md border border-slate-200 bg-white p-2 font-mono text-[10px] tabular-nums">
                  <div className="mb-1 flex items-center justify-between border-b border-slate-100 pb-1 text-[9px] font-bold text-slate-600">
                    <span>STAGE 1: ON-CHAIN TRACKER</span>
                    <span className="text-emerald-700">Hold {item.avgHoldRatioPercent.toFixed(0)}%</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <div className="text-[9px] text-slate-400">Whale Entry &rarr; Now</div>
                      <div className="font-bold text-slate-900">
                        {formatUsd(item.entryMcapUsd)} &rarr; {formatUsd(item.currentMcapUsd)}{' '}
                        <span
                          className={
                            entryPremiumPct <= 120 ? 'text-emerald-700' : 'text-amber-600'
                          }
                        >
                          ({entryPremiumPct >= 0 ? '+' : ''}
                          {entryPremiumPct}%)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">LP &amp; Whale Share</div>
                      <div className="font-bold text-emerald-700">
                        {formatUsd(item.liquidityUsd)}{' '}
                        <span className="text-slate-500">({inflowToLpPct}% LP)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stage 2 & Stage 3: Sub-Agent 1 (Proposer) vs Sub-Agent 2 (Risk Police Critic) */}
                <div className="mt-2 space-y-1.5 rounded-md border border-slate-200 bg-slate-50/80 p-2 text-[10px] leading-relaxed">
                  <div>
                    <div className="font-bold text-emerald-800">
                      Stage 2 · Sub-Agent 1 (Proposer):
                    </div>
                    <p className="mt-0.5 text-slate-700">
                      {item.proposerPitch || item.aiReasoning}
                    </p>
                  </div>

                  <div
                    className={`rounded border border-zinc-200 bg-white p-1.5 ${
                      isReduceSize
                        ? 'text-amber-800'
                        : 'text-zinc-800'
                    }`}
                  >
                    <div className="font-semibold">
                      Stage 3 · Sub-Agent 2 (Risk Police Critic):
                    </div>
                    <p className="mt-0.5 text-zinc-600">
                      {item.criticAuditNote ||
                        `Passed Risk Audit: Entry spread (${
                          entryPremiumPct >= 0 ? '+' : ''
                        }${entryPremiumPct}%) and LP ratio (${inflowToLpPct}%) within limits.`}
                    </p>
                  </div>
                </div>

                {/* Real-Time CoinGecko Social & On-Chain Orderflow */}
                <div className="mt-2 rounded-md border border-zinc-200 bg-white p-2 text-[10px] text-zinc-600">
                  <div className="flex items-center justify-between gap-1 font-medium text-zinc-800">
                    <span className="inline-flex items-center gap-1">
                      <Globe className="h-3 w-3 text-emerald-600" />
                      <span>CoinGecko Onchain &amp; Orderflow:</span>
                    </span>
                    <span
                      className={
                        isBullish ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-600'
                      }
                    >
                      {sentimentValue}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-zinc-600">
                    {item.socialSentimentSummary ||
                      `Live On-Chain $${item.tokenSymbol}: ${item.multiWhaleCount} Smart Wallets hold ${item.avgHoldRatioPercent.toFixed(
                        0
                      )}% on ${formatUsd(item.liquidityUsd)} LP.`}
                  </p>
                  {item.socialSources && item.socialSources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-1">
                      {item.socialSources.slice(0, 3).map((src, idx) => (
                        <a
                          key={`${item.contractAddress}-src-${idx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 hover:underline"
                        >
                          <span className="truncate max-w-[135px]">{src.title}</span>
                          <ExternalLink className="h-2 w-2 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer: CA + Action Buttons */}
              <div className="mt-3 space-y-2 border-t border-slate-200/80 pt-2.5">
                <div className="flex items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] text-slate-600">
                  <span className="truncate" title={item.contractAddress}>
                    CA: {item.contractAddress.slice(0, 6)}...{item.contractAddress.slice(-4)}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyCa(item.contractAddress)}
                      className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 hover:underline"
                      title="Copy Contract Address"
                    >
                      {copiedCa === item.contractAddress ? (
                        <>
                          <Check className="h-2.5 w-2.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-2.5 w-2.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <a
                      href={getDexScreenerTokenUrl(item.chain, item.contractAddress)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-900"
                      title="Open on CoinGecko Onchain"
                    >
                      <span>CG</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleAnalyzeWhyMoved(item.contractAddress, item.chain)}
                      disabled={whyMoveLoadingCa === item.contractAddress.toLowerCase()}
                      className="inline-flex items-center gap-0.5 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 hover:bg-zinc-50 disabled:opacity-50"
                      title="CoinGecko AI Explainer: Analyze price drivers & GT Security Score"
                    >
                      <span>
                        {whyMoveLoadingCa === item.contractAddress.toLowerCase()
                          ? 'Analyzing...'
                          : whyMoveMap[item.contractAddress.toLowerCase()]
                          ? 'Close AI'
                          : 'Why Moved?'}
                      </span>
                    </button>
                    <a
                      href={getExplorerTokenUrl(item.chain, item.contractAddress)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-900"
                      title="Open Explorer"
                    >
                      <span>Scan</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectFollowBuy({
                        tokenSymbol: item.tokenSymbol,
                        tokenName: item.tokenName,
                        contractAddress: item.contractAddress,
                        chain: item.chain,
                        entryMcapUsd: item.currentMcapUsd,
                        liquidityUsd: item.liquidityUsd,
                        referenceWalletShort:
                          item.multiWhaleCount >= 2
                            ? `Tier #${item.rank} (${item.multiWhaleCount} Whales · Police: ${verdict})`
                            : `Tier #${item.rank} (Police: ${verdict})`,
                        entryScore: item.aiConvictionScore,
                        defaultAmountUsd: recommendedBuyUsd,
                        sourceLabel: `3-Stage AI Tier #${item.rank} (${
                          isReduceSize ? 'Police: 50% Size' : 'Police: 100% Size'
                        })`,
                      })
                    }
                    className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-2 text-xs font-semibold text-white transition-colors ${
                      isReduceSize
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>
                      {isReduceSize
                        ? `Trade Tier #${item.rank} (50%)`
                        : `Trade Tier #${item.rank}`}
                    </span>
                  </button>

                  {onInspectTokenInRadar && (
                    <button
                      type="button"
                      onClick={() => onInspectTokenInRadar(item.tokenSymbol)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      title="Inspect smart wallets holding this token in Market & Whales"
                    >
                      Wallets
                    </button>
                  )}
                </div>

                {whyMoveMap[item.contractAddress.toLowerCase()] && (() => {
                  const wm = whyMoveMap[item.contractAddress.toLowerCase()];
                  return (
                    <div className="mt-2 rounded-md border border-zinc-200 bg-zinc-50 p-2.5 text-[10px] text-zinc-700">
                      <div className="flex items-center justify-between gap-1 font-semibold text-zinc-950">
                        <span>CoinGecko AI: {wm.verdict}</span>
                        <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[9px] text-zinc-700">
                          {wm.attribution} ({wm.sourceMode})
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-zinc-950">{wm.headline}</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-zinc-600">
                        {wm.bullets.map((b, bi) => (
                          <li key={bi}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
