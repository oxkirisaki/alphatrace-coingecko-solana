import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  KeyRound,
  RefreshCw,
  BookOpen,
  BrainCircuit,
  Wallet,
  LogOut,
  LogIn,
  Zap,
  AlertTriangle,
  Eye,
  EyeOff,
  Database,
  Trash2,
  Plus,
  Search,
  Copy,
  Check,
  Settings,
} from 'lucide-react';
import { ConnectedTradingWallet } from '../services/walletVault';
import { formatUsd, formatChainName } from '../services/dexscreener';
import { EarlyBuyerWallet } from '../types';
import {
  probeAndSaveProviderHybrid,
  buildProviderStatusFromLocalVault,
  identifyKeySignatureClient,
  loadLocalProviderVault,
  saveLocalProviderVault,
  testActiveAiModelLive,
  AutonomousAiCycleReport,
} from '../services/aiProviderEngine';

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

interface ExperienceMemorySummary {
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
  lessons: {
    id: string;
    timestampLabel: string;
    tokenSymbol: string;
    chain: string;
    outcomeType: 'WIN_PROFIT' | 'LOSS_CORRECTION' | 'VETO_SAVED_RUG';
    pnlPercent: number;
    lessonRule: string;
    parameterAdjusted: string;
  }[];
}

export interface MasterTrackedWalletRecord {
  id: string;
  address: string;
  shortAddress: string;
  chain: string;
  winRatePercent: number;
  realizedProfitUsd: number;
  realizedMultiple: number;
  txCount30d: number;
  lastActiveDaysAgo: number;
  lastActiveTimestamp: string;
  alphaScore: number;
  performanceCompositeScore: number;
  tier: 'S+' | 'S' | 'A' | 'B';
  tierLabel: string;
  topHoldTokens: string[];
  sourceSeedSymbol: string;
  updatedAt: string;
}

export interface PurgedWalletAuditRecord {
  address: string;
  shortAddress: string;
  lastActiveDaysAgo: number;
  winRatePercent: number;
  purgedAt: string;
  reason: string;
}

export interface MasterWalletDatabaseResponse {
  success: boolean;
  message?: string;
  lastSyncedAt: string;
  autoPurgePolicyDays: number;
  totalEverTrackedCount: number;
  totalPurgedOver30dCount: number;
  wallets: MasterTrackedWalletRecord[];
  purgedHistory: PurgedWalletAuditRecord[];
  tierSummary: {
    tierSPlusCount: number;
    tierSCount: number;
    tierACount: number;
    tierBCount: number;
    avgWinRatePercent: number;
  };
}

export type SystemDrawerTabId =
  | 'ai_apikey'
  | 'wallet_db'
  | 'account_menu'
  | 'rules_md'
  | 'auto_learning';

interface AppSystemDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SystemDrawerTabId;
  currentUser: { uid: string; email: string | null; displayName: string | null } | null;
  onLoginGoogle: () => void;
  onLogoutGoogle: () => void;
  realTradeModeEnabled: boolean;
  onToggleRealTradeMode: (enabled: boolean) => void;
  connectedWallet: ConnectedTradingWallet | null;
  onOpenWalletModal: () => void;
  onTriggerAiRefresh?: () => void;
  aiAutoTradeEnabled?: boolean;
  onToggleAiAutoTrade?: (enabled: boolean) => void;
  onTriggerAiAutoTradeCycle?: () => void;
  isAiEvaluating?: boolean;
  aiStatusMessage?: string;
  maxTradeSizeUsd?: number;
  onChangeMaxTradeSizeUsd?: (usd: number) => void;
  minScoreThreshold?: number;
  trackedWallets?: EarlyBuyerWallet[];
  autonomousAiReport?: AutonomousAiCycleReport | null;
  onResetCacheAndLoadFreshData?: () => Promise<void>;
  isResettingCache?: boolean;
}

async function safeParseJsonResponse(res: Response): Promise<any> {
  const rawText = await res.text();
  if (!rawText) return {};
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      } catch {
        // fall through
      }
    }
    return {
      success: false,
      error: `Non-JSON server response (HTTP ${res.status}). Check that Base URL points to a valid OpenAI-compatible API endpoint.`,
    };
  }
}

export const AppSystemDrawerModal: React.FC<AppSystemDrawerModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'ai_apikey',
  currentUser,
  onLoginGoogle,
  onLogoutGoogle,
  realTradeModeEnabled,
  onToggleRealTradeMode,
  connectedWallet,
  onOpenWalletModal,
  onTriggerAiRefresh,
  aiAutoTradeEnabled = false,
  onToggleAiAutoTrade,
  onTriggerAiAutoTradeCycle,
  isAiEvaluating = false,
  aiStatusMessage = 'AI Auto-Trade Guard ready',
  maxTradeSizeUsd = 25,
  onChangeMaxTradeSizeUsd,
  minScoreThreshold = 9.0,
  trackedWallets = [],
  autonomousAiReport = null,
  onResetCacheAndLoadFreshData,
  isResettingCache = false,
}) => {
  const normalizedInitialTab: SystemDrawerTabId =
    initialTab === 'account_menu' ? 'ai_apikey' : initialTab;

  const [activeTab, setActiveTab] = useState<SystemDrawerTabId>(normalizedInitialTab);

  // AI Provider & API Key State
  const [providerStatus, setProviderStatus] = useState<{
    activeProviderId: string;
    activeModelId: string;
    autoFailoverEnabled: boolean;
    providers: DetectedProviderInfo[];
  } | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  const [providerChoice, setProviderChoice] = useState<string>('auto');
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [manualBaseUrl, setManualBaseUrl] = useState<string>('');
  const [customProviderName, setCustomProviderName] = useState<string>('');
  const [customModelIdInput, setCustomModelIdInput] = useState<string>('');
  const [isProbingEndpoint, setIsProbingEndpoint] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<{
    ok: boolean;
    message: string;
    testedUrl?: string;
    latencyMs?: number;
    discoveredModels?: { id: string; label: string; tier: string }[];
  } | null>(null);
  const [isTestingLiveChat, setIsTestingLiveChat] = useState<boolean>(false);
  const [liveChatResult, setLiveChatResult] = useState<{
    ok: boolean;
    providerId: string;
    modelId: string;
    latencyMs: number;
    replyText: string;
  } | null>(null);

  // Master Wallet Database State
  const [masterWalletDb, setMasterWalletDb] = useState<MasterWalletDatabaseResponse | null>(null);
  const [isSyncingWalletDb, setIsSyncingWalletDb] = useState<boolean>(false);
  const [walletTierFilter, setWalletTierFilter] = useState<'ALL' | 'S+' | 'S' | 'A' | 'B'>('ALL');
  const [walletDbSearch, setWalletDbSearch] = useState<string>('');
  const [walletDbNotice, setWalletDbNotice] = useState<string | null>(null);
  const [copiedWalletAddr, setCopiedWalletAddr] = useState<string | null>(null);
  const [showPurgedHistory, setShowPurgedHistory] = useState<boolean>(false);

  // New Wallet Form inside Master DB
  const [newWalletAddr, setNewWalletAddr] = useState<string>('');
  const [newWalletWinRate, setNewWalletWinRate] = useState<number>(82);
  const [newWalletMultiple, setNewWalletMultiple] = useState<number>(320);

  // Trading Rules State
  const [rulesMdContent, setRulesMdContent] = useState<string>('');
  const [isSavingRules, setIsSavingRules] = useState<boolean>(false);
  const [rulesNotice, setRulesNotice] = useState<string | null>(null);

  // Experience Memory State
  const [experienceMemory, setExperienceMemory] = useState<ExperienceMemorySummary | null>(null);
  const [isRecordingLesson, setIsRecordingLesson] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab === 'account_menu' ? 'ai_apikey' : initialTab);
    }
  }, [isOpen, initialTab]);

  const syncMasterWalletDatabase = useCallback(
    async (showFeedback = false) => {
      setIsSyncingWalletDb(true);
      try {
        const res = await fetch('/api/wallets/master-database/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ wallets: trackedWallets }),
        });
        const data = await safeParseJsonResponse(res);
        if (data && Array.isArray(data.wallets)) {
          setMasterWalletDb(data);
          if (showFeedback && data.message) {
            setWalletDbNotice(data.message);
            setTimeout(() => setWalletDbNotice(null), 5000);
          }
        }
      } catch {
        // ignore offline error
      } finally {
        setIsSyncingWalletDb(false);
      }
    },
    [trackedWallets]
  );

  const loadAllSettingsData = useCallback(async () => {
    setIsLoadingStatus(true);
    setProviderStatus(buildProviderStatusFromLocalVault());
    try {
      const [provRes, rulesRes, expRes] = await Promise.all([
        fetch('/api/ai/provider-status').catch(() => null),
        fetch('/api/ai/rules-md').catch(() => null),
        fetch('/api/ai/experience-memory').catch(() => null),
      ]);
      if (provRes && provRes.ok) {
        const provData = await safeParseJsonResponse(provRes);
        if (provData?.providers) {
          setProviderStatus(buildProviderStatusFromLocalVault(provData));
        }
      }
      if (rulesRes && rulesRes.ok) {
        const rulesData = await safeParseJsonResponse(rulesRes);
        if (rulesData?.content) setRulesMdContent(rulesData.content);
      }
      if (expRes && expRes.ok) {
        const expData = await safeParseJsonResponse(expRes);
        if (expData?.lessons) setExperienceMemory(expData);
      }
    } catch {
      // ignore offline error
    } finally {
      setIsLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadAllSettingsData();
      syncMasterWalletDatabase(false);
    }
  }, [isOpen, loadAllSettingsData, syncMasterWalletDatabase]);

  const liveKeyIdentification = useMemo(() => {
    return identifyKeySignatureClient(apiKeyInput);
  }, [apiKeyInput]);

  const handleTestAndSaveApiKeyAndUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsProbingEndpoint(true);
    setScanResult(null);
    setLiveChatResult(null);
    try {
      const data = await probeAndSaveProviderHybrid({
        credentialInput: apiKeyInput.trim(),
        providerId: providerChoice,
        manualBaseUrl: manualBaseUrl.trim(),
        customProviderName: customProviderName.trim(),
        selectedModelId: customModelIdInput.trim() || undefined,
      });

      if (data?.needsManualBaseUrl) {
        setProviderChoice('custom');
        setScanResult({
          ok: false,
          message:
            data.message ||
            'Could not auto-detect provider from key prefix. Select a preset or enter a custom Base URL below.',
        });
        return;
      }

      if (data?.providers) {
        setProviderStatus({
          activeProviderId: data.activeProviderId,
          activeModelId: data.activeModelId,
          autoFailoverEnabled: data.autoFailoverEnabled,
          providers: data.providers,
        });
      }
      if (data?.testedBaseUrl) setManualBaseUrl(data.testedBaseUrl);
      if (data?.providerId) setProviderChoice(data.providerId);

      setScanResult({
        ok: Boolean(data?.success),
        message:
          data?.message ||
          (data?.success
            ? 'API key verified and models loaded.'
            : 'Failed to verify endpoint Base URL.'),
        testedUrl: data?.testedEndpointUrl || data?.testedBaseUrl,
        latencyMs: data?.latencyMs,
        discoveredModels: data?.discoveredModels || [],
      });

      if (data?.success && onTriggerAiRefresh) {
        onTriggerAiRefresh();
      }
    } catch (err: any) {
      setScanResult({
        ok: false,
        message: `Endpoint error: ${err?.message || 'Check your Base URL'}`,
      });
    } finally {
      setIsProbingEndpoint(false);
    }
  };

  const handleRunLiveChatTest = async () => {
    setIsTestingLiveChat(true);
    setLiveChatResult(null);
    try {
      const res = await testActiveAiModelLive();
      setLiveChatResult(res);
    } catch (err: any) {
      setLiveChatResult({
        ok: false,
        providerId: providerStatus?.activeProviderId || providerChoice,
        modelId: providerStatus?.activeModelId || 'unknown',
        latencyMs: 0,
        replyText: `Model test failed: ${err?.message || 'Unknown error'}`,
      });
    } finally {
      setIsTestingLiveChat(false);
    }
  };

  const handleSelectModel = async (providerId: string, modelId: string) => {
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
          enableAutoFailover: true,
        }),
      });
      if (res.ok) {
        const data = await safeParseJsonResponse(res);
        if (data?.providers) setProviderStatus(buildProviderStatusFromLocalVault(data));
      }
    } catch {
      // ignore offline
    }
    if (onTriggerAiRefresh) onTriggerAiRefresh();
  };

  const handleAddWalletToMasterDb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWalletAddr.trim()) return;
    setIsSyncingWalletDb(true);
    try {
      const res = await fetch('/api/wallets/master-database/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: newWalletAddr.trim(),
          winRatePercent: newWalletWinRate,
          realizedMultiple: newWalletMultiple,
          realizedProfitUsd: 95000,
          lastActiveDaysAgo: 1,
          topHoldTokens: ['SOL'],
          sourceSeedSymbol: 'MANUAL / RADAR DB',
        }),
      });
      const data = await safeParseJsonResponse(res);
      if (data && Array.isArray(data.wallets)) {
        setMasterWalletDb(data);
        setNewWalletAddr('');
        if (data.message) {
          setWalletDbNotice(data.message);
          setTimeout(() => setWalletDbNotice(null), 5000);
        }
      }
    } finally {
      setIsSyncingWalletDb(false);
    }
  };

  const handlePurgeInactiveWalletsNow = async () => {
    setIsSyncingWalletDb(true);
    try {
      const res = await fetch('/api/wallets/master-database/purge-inactive', {
        method: 'POST',
      });
      const data = await safeParseJsonResponse(res);
      if (data && Array.isArray(data.wallets)) {
        setMasterWalletDb(data);
        if (data.message) {
          setWalletDbNotice(data.message);
          setTimeout(() => setWalletDbNotice(null), 5000);
        }
      }
    } finally {
      setIsSyncingWalletDb(false);
    }
  };

  const handleSaveRulesMd = async () => {
    if (!rulesMdContent.trim()) return;
    setIsSavingRules(true);
    try {
      const res = await fetch('/api/ai/rules-md', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: rulesMdContent }),
      });
      if (res.ok) {
        setRulesNotice('AI_TRADING_RULES.md saved and applied across active models.');
        setTimeout(() => setRulesNotice(null), 4000);
        if (onTriggerAiRefresh) onTriggerAiRefresh();
      }
    } finally {
      setIsSavingRules(false);
    }
  };

  const handleRecordSampleExperience = async (kind: 'win' | 'loss' | 'rug') => {
    setIsRecordingLesson(true);
    try {
      const payload =
        kind === 'win'
          ? {
              tokenSymbol: 'CBUCKS',
              chain: 'solana',
              pnlPercent: 74.2,
              entryPremiumPercent: 52.0,
              holdRatioPercent: 96.0,
              inflowToLpPercent: 14.0,
              whaleCount: 3,
            }
          : kind === 'loss'
          ? {
              tokenSymbol: 'LATEENTRY',
              chain: 'solana',
              pnlPercent: -19.5,
              entryPremiumPercent: 175.0,
              holdRatioPercent: 68.0,
              inflowToLpPercent: 35.0,
              whaleCount: 1,
            }
          : {
              tokenSymbol: 'RUGTRAP',
              chain: 'solana',
              pnlPercent: -82.0,
              entryPremiumPercent: 210.0,
              holdRatioPercent: 18.0,
              inflowToLpPercent: 54.0,
              whaleCount: 2,
            };

      const res = await fetch('/api/ai/record-experience', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await safeParseJsonResponse(res);
        if (data?.memory) setExperienceMemory(data.memory);
        if (onTriggerAiRefresh) onTriggerAiRefresh();
      }
    } finally {
      setIsRecordingLesson(false);
    }
  };

  const filteredMasterWallets = useMemo(() => {
    const list = masterWalletDb?.wallets || [];
    return list.filter((w) => {
      if (walletTierFilter !== 'ALL' && w.tier !== walletTierFilter) return false;
      if (walletDbSearch.trim()) {
        const q = walletDbSearch.trim().toLowerCase();
        const matchAddr =
          w.address.toLowerCase().includes(q) || w.shortAddress.toLowerCase().includes(q);
        const matchTok = w.topHoldTokens.some((t) => t.toLowerCase().includes(q));
        return matchAddr || matchTok;
      }
      return true;
    });
  }, [masterWalletDb, walletTierFilter, walletDbSearch]);

  if (!isOpen) return null;

  const activeProvider = providerStatus?.providers.find(
    (p) => p.providerId === providerStatus.activeProviderId
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/40">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white text-zinc-950">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Settings className="h-4 w-4 shrink-0 text-zinc-500" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold tracking-tight text-zinc-950">
                Settings &amp; System
              </h2>
              <p className="truncate text-xs text-zinc-500">
                AI providers, wallet database, trading rules, and memory
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Underline Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 px-5">
          {[
            { id: 'ai_apikey' as const, label: 'AI & API Keys', icon: KeyRound },
            {
              id: 'wallet_db' as const,
              label: `Wallet DB (${masterWalletDb?.wallets?.length ?? trackedWallets.length})`,
              icon: Database,
            },
            { id: 'rules_md' as const, label: 'Trading Rules', icon: BookOpen },
            { id: 'auto_learning' as const, label: 'Auto-Learning', icon: BrainCircuit },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-emerald-600 text-zinc-950'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-200">
          {activeTab === 'ai_apikey' && (
            <>
              {/* Section 1: Autonomous AI Guard */}
              <section className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950">Autonomous AI Guard</h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Scores incoming signals with minimum threshold {minScoreThreshold.toFixed(1)}/10 and manages staged exits.
                    </p>
                  </div>
                  {onToggleAiAutoTrade && (
                    <button
                      type="button"
                      onClick={() => onToggleAiAutoTrade(!aiAutoTradeEnabled)}
                      className={`flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        aiAutoTradeEnabled
                          ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          aiAutoTradeEnabled ? 'bg-white' : 'bg-zinc-400'
                        }`}
                      />
                      <span>{aiAutoTradeEnabled ? 'Guard On' : 'Guard Off'}</span>
                    </button>
                  )}
                </div>

                {onChangeMaxTradeSizeUsd && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-600">Max trade size</span>
                    <div className="flex items-center gap-1.5 font-mono tabular-nums">
                      {[15, 25, 45, 75].map((usd) => (
                        <button
                          key={usd}
                          type="button"
                          onClick={() => onChangeMaxTradeSizeUsd(usd)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            maxTradeSizeUsd === usd
                              ? 'border-zinc-950 bg-zinc-950 text-white'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                          }`}
                        >
                          ${usd}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {onTriggerAiAutoTradeCycle && (
                    <button
                      type="button"
                      onClick={onTriggerAiAutoTradeCycle}
                      disabled={isAiEvaluating}
                      className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>{isAiEvaluating ? 'Running AI cycle...' : 'Run AI Analysis'}</span>
                    </button>
                  )}
                  {onResetCacheAndLoadFreshData && (
                    <button
                      type="button"
                      onClick={onResetCacheAndLoadFreshData}
                      disabled={isResettingCache}
                      className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isResettingCache ? 'Refreshing...' : 'Reset Cache & Reload'}</span>
                    </button>
                  )}
                </div>

                <div className="rounded-md bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                  <span className="font-medium text-zinc-900">Status:</span> {aiStatusMessage}
                </div>

                {autonomousAiReport && (
                  <div className="space-y-1 border-t border-zinc-200 pt-3 text-xs text-zinc-600 tabular-nums">
                    <div className="flex items-center justify-between font-medium text-zinc-900">
                      <span>Last Autonomous Cycle ({autonomousAiReport.providerModelLabel})</span>
                      <span className="font-mono text-zinc-500">{autonomousAiReport.evaluatedAtLabel}</span>
                    </div>
                    <p>{autonomousAiReport.decision?.reasoning || autonomousAiReport.decision?.proposerPitch}</p>
                  </div>
                )}
              </section>

              {/* Section 2: AI Provider & API Key */}
              <section className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950">AI Provider &amp; API Key</h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Supports Gemini, NVIDIA NIM, Groq, DeepSeek, OpenRouter, OpenAI, Anthropic, and custom endpoints.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadAllSettingsData}
                    disabled={isLoadingStatus}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isLoadingStatus ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-zinc-50 px-3 py-2 text-xs">
                  <span className="text-zinc-600">
                    Active: <strong className="text-zinc-950">{activeProvider?.providerName || providerStatus?.activeProviderId || 'Gemini'}</strong>
                  </span>
                  <span className="font-mono text-emerald-700">
                    {providerStatus?.activeModelId || 'gemini-3-flash-preview'}
                  </span>
                </div>

                <form onSubmit={handleTestAndSaveApiKeyAndUrl} className="space-y-3 text-xs">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700">
                      API Key (auto-detects nvapi-*, AIza*, gsk_*, sk-*)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder="Paste API key..."
                        className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 pr-9 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="absolute right-2.5 text-zinc-400 hover:text-zinc-700"
                        aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                      >
                        {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    {apiKeyInput.trim() && liveKeyIdentification && (
                      <p className="mt-1 font-mono text-[11px] text-zinc-500">
                        {liveKeyIdentification.providerLabel}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-medium text-zinc-700">Provider preset</label>
                      <select
                        value={providerChoice}
                        onChange={(e) => setProviderChoice(e.target.value)}
                        className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                      >
                        <option value="auto">Auto-detect from key</option>
                        <option value="gemini">Google Gemini</option>
                        <option value="nvidia">NVIDIA NIM</option>
                        <option value="groq">Groq</option>
                        <option value="deepseek">DeepSeek</option>
                        <option value="openrouter">OpenRouter</option>
                        <option value="openai">OpenAI</option>
                        <option value="anthropic">Anthropic</option>
                        <option value="custom">Custom OpenAI-compatible URL</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-zinc-700">Model ID (optional)</label>
                      <input
                        type="text"
                        value={customModelIdInput}
                        onChange={(e) => setCustomModelIdInput(e.target.value)}
                        placeholder="e.g. meta/llama-3.3-70b-instruct"
                        className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                      />
                    </div>
                  </div>

                  {(providerChoice === 'custom' || manualBaseUrl) && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-medium text-zinc-700">Custom Base URL</label>
                        <input
                          type="url"
                          value={manualBaseUrl}
                          onChange={(e) => setManualBaseUrl(e.target.value)}
                          placeholder="https://integrate.api.nvidia.com/v1"
                          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-zinc-700">Label (optional)</label>
                        <input
                          type="text"
                          value={customProviderName}
                          onChange={(e) => setCustomProviderName(e.target.value)}
                          placeholder="My Custom LLM"
                          className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={isProbingEndpoint}
                      className="rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isProbingEndpoint ? 'Verifying key...' : 'Save & Verify Key'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRunLiveChatTest}
                      disabled={isTestingLiveChat}
                      className="rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      {isTestingLiveChat ? 'Testing...' : 'Test Active Model'}
                    </button>
                  </div>
                </form>

                {scanResult && (
                  <div
                    className={`rounded-md border px-3 py-2 text-xs ${
                      scanResult.ok
                        ? 'border-zinc-200 bg-zinc-50 text-zinc-800'
                        : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    <p>{scanResult.message}</p>
                    {scanResult.discoveredModels && scanResult.discoveredModels.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {scanResult.discoveredModels.slice(0, 6).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleSelectModel(providerStatus?.activeProviderId || providerChoice, m.id)}
                            className="rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700 hover:border-zinc-400"
                          >
                            {m.id}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {liveChatResult && (
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                    <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
                      <span>{liveChatResult.providerId} / {liveChatResult.modelId}</span>
                      <span className="tabular-nums">{liveChatResult.latencyMs}ms</span>
                    </div>
                    <p className="mt-1">{liveChatResult.replyText}</p>
                  </div>
                )}
              </section>

              {/* Section 3: Wallet & Session */}
              <section className="space-y-3 p-5 text-xs">
                <h3 className="text-sm font-semibold text-zinc-950">Wallet &amp; Sync</h3>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-zinc-600">
                    <Wallet className="h-4 w-4 text-zinc-400" />
                    {connectedWallet ? (
                      <span className="font-mono text-zinc-950">
                        {connectedWallet.activeAddress.slice(0, 6)}...{connectedWallet.activeAddress.slice(-4)} ·{' '}
                        {realTradeModeEnabled ? 'Mainnet' : 'Sim Mode'}
                      </span>
                    ) : (
                      <span>No signer wallet connected</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleRealTradeMode(!realTradeModeEnabled)}
                      className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      {realTradeModeEnabled ? 'Switch to Sim Mode' : 'Switch to Mainnet'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenWalletModal}
                      className="rounded-md bg-zinc-950 px-3 py-1.5 font-medium text-white hover:bg-zinc-800"
                    >
                      {connectedWallet ? 'Manage Wallet' : 'Connect Wallet'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
                  <span className="text-zinc-500">
                    {currentUser ? `Signed in: ${currentUser.email || currentUser.displayName}` : 'Optional cloud backup'}
                  </span>
                  {currentUser ? (
                    <button
                      type="button"
                      onClick={onLogoutGoogle}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>Sign Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onLoginGoogle}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <LogIn className="h-3 w-3" />
                      <span>Sign In with Google</span>
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          {activeTab === 'wallet_db' && (
            <section className="space-y-4 p-5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-950">Master Smart Wallet Database</h3>
                  <p className="mt-0.5 text-zinc-500">
                    Auto-purges wallets inactive over {masterWalletDb?.autoPurgePolicyDays || 30} days.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => syncMasterWalletDatabase(true)}
                    disabled={isSyncingWalletDb}
                    className="rounded-md border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {isSyncingWalletDb ? 'Syncing...' : 'Sync DB'}
                  </button>
                  <button
                    type="button"
                    onClick={handlePurgeInactiveWalletsNow}
                    className="rounded-md border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Purge Inactive
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-zinc-200 rounded-md border border-zinc-200 bg-zinc-50 py-2.5 text-center tabular-nums">
                <div>
                  <div className="text-[11px] text-zinc-500">Active Wallets</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-950">
                    {masterWalletDb?.wallets?.length ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500">Avg Win Rate</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-700">
                    {masterWalletDb?.tierSummary?.avgWinRatePercent?.toFixed(1) ?? '0.0'}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500">Purged (&gt;30d)</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-700">
                    {masterWalletDb?.totalPurgedOver30dCount ?? 0}
                  </div>
                </div>
              </div>

              {walletDbNotice && (
                <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-700">
                  {walletDbNotice}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={walletDbSearch}
                    onChange={(e) => setWalletDbSearch(e.target.value)}
                    placeholder="Filter address or token..."
                    className="w-full rounded-md border border-zinc-200 bg-white py-1.5 pr-3 pl-8 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(['ALL', 'S+', 'S', 'A', 'B'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setWalletTierFilter(tier)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                        walletTierFilter === tier
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
                {filteredMasterWallets.length > 0 ? (
                  filteredMasterWallets.map((w) => (
                    <div key={w.id} className="flex items-center justify-between gap-3 px-3 py-2.5 tabular-nums">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-zinc-950">{w.shortAddress}</span>
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700">
                            {w.tier}
                          </span>
                          <span className="text-zinc-400">{formatChainName(w.chain)}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500">
                          Win {w.winRatePercent}% · Best {w.realizedMultiple}x · PnL {formatUsd(w.realizedProfitUsd)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(w.address);
                          setCopiedWalletAddr(w.address);
                          setTimeout(() => setCopiedWalletAddr(null), 1500);
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-50"
                      >
                        {copiedWalletAddr === w.address ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedWalletAddr === w.address ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="px-3 py-6 text-center text-zinc-500">No tracked wallets match this filter.</div>
                )}
              </div>

              <form onSubmit={handleAddWalletToMasterDb} className="space-y-2 border-t border-zinc-200 pt-4">
                <div className="font-medium text-zinc-900">Add wallet manually</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newWalletAddr}
                    onChange={(e) => setNewWalletAddr(e.target.value)}
                    placeholder="Wallet address"
                    className="sm:col-span-2 rounded-md border border-zinc-200 px-2.5 py-1.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between rounded-md border border-zinc-200 px-2.5 py-1.5 text-zinc-600">
                    <span>Win %</span>
                    <input
                      type="number"
                      value={newWalletWinRate}
                      onChange={(e) => setNewWalletWinRate(Number(e.target.value) || 0)}
                      className="w-14 text-right font-mono text-zinc-950 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-md border border-zinc-200 px-2.5 py-1.5 text-zinc-600">
                    <span>Peak (x)</span>
                    <input
                      type="number"
                      value={newWalletMultiple}
                      onChange={(e) => setNewWalletMultiple(Number(e.target.value) || 0)}
                      className="w-14 text-right font-mono text-zinc-950 focus:outline-none"
                    />
                  </label>
                </div>
              </form>

              {(masterWalletDb?.purgedHistory?.length ?? 0) > 0 && (
                <div className="border-t border-zinc-200 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowPurgedHistory((v) => !v)}
                    className="font-medium text-zinc-600 hover:text-zinc-950"
                  >
                    {showPurgedHistory ? 'Hide purged log' : `Show purged log (${masterWalletDb?.purgedHistory.length})`}
                  </button>
                  {showPurgedHistory && (
                    <div className="mt-2 divide-y divide-zinc-200 rounded-md border border-zinc-200">
                      {masterWalletDb?.purgedHistory.map((item) => (
                        <div key={item.address} className="px-3 py-2 text-[11px] text-zinc-500">
                          <span className="font-mono text-zinc-800">{item.shortAddress}</span> · {item.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {activeTab === 'rules_md' && (
            <section className="space-y-4 p-5 text-xs">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">AI Trading Rules</h3>
                <p className="mt-0.5 text-zinc-500">
                  Stored in <code className="font-mono text-zinc-700">AI_TRADING_RULES.md</code> and injected directly into Risk Police system prompts.
                </p>
              </div>
              <textarea
                rows={16}
                value={rulesMdContent}
                onChange={(e) => setRulesMdContent(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs leading-relaxed text-zinc-900 focus:border-zinc-950 focus:bg-white focus:outline-none"
              />
              {rulesNotice && (
                <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-700">
                  {rulesNotice}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveRulesMd}
                  disabled={isSavingRules}
                  className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isSavingRules ? 'Saving...' : 'Save Rules'}
                </button>
              </div>
            </section>
          )}

          {activeTab === 'auto_learning' && (
            <section className="space-y-4 p-5 text-xs">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">Auto-Learning Experience Memory</h3>
                <p className="mt-0.5 text-zinc-500">
                  Adaptive Risk Police thresholds calibrated from recorded trade outcomes.
                </p>
              </div>

              {experienceMemory && (
                <>
                  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-4 tabular-nums">
                    <div className="bg-white p-3">
                      <div className="text-[11px] text-zinc-500">Max Entry Spread</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-950">
                        +{experienceMemory.adaptiveThresholds.maxSafeEntryPremiumPercent}%
                      </div>
                    </div>
                    <div className="bg-white p-3">
                      <div className="text-[11px] text-zinc-500">Min Hold Ratio</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-950">
                        {experienceMemory.adaptiveThresholds.minHoldRatioForFullSizePercent}%
                      </div>
                    </div>
                    <div className="bg-white p-3">
                      <div className="text-[11px] text-zinc-500">Min Liquidity</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-950">
                        {formatUsd(experienceMemory.adaptiveThresholds.minLiquidityUsd)}
                      </div>
                    </div>
                    <div className="bg-white p-3">
                      <div className="text-[11px] text-zinc-500">Max Inflow / LP</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-950">
                        {experienceMemory.adaptiveThresholds.maxInflowToLpPercent}%
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-zinc-500">Record calibration case:</span>
                    <button
                      type="button"
                      disabled={isRecordingLesson}
                      onClick={() => handleRecordSampleExperience('win')}
                      className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      + Winning Entry
                    </button>
                    <button
                      type="button"
                      disabled={isRecordingLesson}
                      onClick={() => handleRecordSampleExperience('loss')}
                      className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      + Late Entry Loss
                    </button>
                    <button
                      type="button"
                      disabled={isRecordingLesson}
                      onClick={() => handleRecordSampleExperience('rug')}
                      className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      + Vetoed Rug Case
                    </button>
                  </div>

                  <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
                    {experienceMemory.lessons.slice(0, 8).map((lesson) => (
                      <div key={lesson.id} className="space-y-1 px-3 py-2.5">
                        <div className="flex items-center justify-between font-mono tabular-nums">
                          <span className="font-semibold text-zinc-950">
                            ${lesson.tokenSymbol} · {lesson.outcomeType}
                          </span>
                          <span className={lesson.pnlPercent >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                            {lesson.pnlPercent >= 0 ? '+' : ''}{lesson.pnlPercent}%
                          </span>
                        </div>
                        <p className="text-zinc-600">{lesson.lessonRule}</p>
                        <div className="font-mono text-[11px] text-zinc-400">{lesson.parameterAdjusted}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {!experienceMemory && (
                <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-zinc-600">
                  <AlertTriangle className="h-4 w-4 text-zinc-400" />
                  <span>Experience memory is loading or empty.</span>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
