export type ChainId = 'solana' | 'ethereum' | 'base' | 'bsc';

export interface SeedToken {
  id: string;
  symbol: string;
  name: string;
  chain: ChainId;
  contractAddress: string;
  peakMultiplier: number; // e.g. 4500 for 4500x, 750 for 750x
  launchDate: string;
  currentStatus: 'Low-Cap Runner' | 'Retraced -90% (Forensic)' | 'Dead /归零 (Forensic Ideal)';
  historicalNote: string;
  entryMcapUsd?: number;
  priceUsd?: number;
  liquidityUsd?: number;
  fdvUsd?: number;
  volume24hUsd?: number;
}

export type WalletClassification =
  | 'Smart Money (Human)'
  | 'Dormant (>30d Inactive)'
  | 'MEV Sandwich Bot'
  | 'Sub-Second Sniper Bot'
  | 'Dev / Insider Wallet';

export type LiveHoldingStatus = 'HOLD_FULL' | 'PARTIAL_SOLD' | 'SOLD_OUT';

export interface ActiveTokenPosition {
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  buyTimestamp: string; // e.g., "4 hari lalu" or "Baru saja (Live Radar)"
  daysAgo: number;
  investedUsd: number;
  currentValueUsd: number;
  holdRatioPercent: number; // 0 to 100 (% still held unsold in real-time)
  soldPercent?: number; // 0 to 100 (% already sold in real-time)
  holdingStatus?: LiveHoldingStatus; // HOLD_FULL (100%), PARTIAL_SOLD (1-99%), SOLD_OUT (0%)
  lastHoldCheckLabel?: string; // e.g., "Real-Time · 17:42:10 WIB"
  lastHoldCheckMs?: number;
  avgBuyMcapUsd: number;
  currentMcapUsd: number;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  isSellingAlert?: boolean; // True if smart wallet recently dumped a portion
  recentSellPercent?: number;
  isNewRadarAlert?: boolean; // True if detected by Live Radar Monitor
  txHash?: string; // Real on-chain transaction signature / hash proof
}

export interface EarlyBuyerWallet {
  id: string;
  address: string;
  shortAddress: string;
  seedTokenId: string;
  seedBuyRank: number; // 1 to 20 (Earliest 20 buyers)
  seedEntryUsd: number;
  seedRealizedMultiple: number;
  seedRealizedProfitUsd: number;
  lastActiveDaysAgo: number; // Step 3: <= 30 days is active
  txCount30d: number;
  avgTradeIntervalSeconds: number; // Step 4: < 15s = Bot
  winRatePercent: number;
  isBotOrInsider: boolean;
  classification: WalletClassification;
  eliminationReason?: string;
  isStarred: boolean;
  isInRadarDatabase?: boolean; // Stored in anti-duplication Radar DB
  discoveredViaRadar?: boolean; // Discovered via Auto-Radar Alpha Hunter
  alphaScore?: number; // Quantitative 0-100 Smart Money Forensic Score
  notes?: string;
  recentPositions: ActiveTokenPosition[]; // Step 5: 30-day portfolio + CA
}

export interface RadarBuyNotification {
  id: string;
  walletId: string;
  walletAddress: string;
  walletShortAddress: string;
  walletWinRatePercent: number;
  walletAlphaScore: number; // 0-100 forensic score
  walletSeedMultiple: number; // e.g. 1180x
  walletRealizedProfitUsd: number; // e.g. $460,200
  walletTxCount30d?: number;
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  investedUsd: number;
  investedNative?: number;
  nativeSymbol?: 'SOL' | 'ETH' | 'BNB';
  entryMcapUsd: number;
  currentMcapUsd?: number;
  liquidityUsd: number;
  timestampLabel: string;
  boughtAtMs?: number;
  txHash?: string; // Verified on-chain transaction signature / hash proof
  blockTimeUnix?: number; // On-chain unix timestamp of the transaction
  isAutoTraded?: boolean;
  coBuyerCount?: number;
  otherDbBuyerWallets?: {
    shortAddress: string;
    address: string;
    investedUsd: number;
    alphaScore?: number;
    holdRatioPercent?: number;
  }[];
  totalCombinedDbInvestedUsd?: number;
}

export interface ParallelTpStageBreakdownItem {
  stageLabel: string;
  targetMultiplier: number;
  sellPercentOfRemaining: number;
  cashOutUsd: number;
}

export interface ParallelTpCloseResult {
  tradeId: string;
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  investedUsd: number;
  previousOpenValUsd: number;
  totalExitUsd: number;
  netPnlUsd: number;
  netPnlPercent: number;
  effectiveMultiple: number;
  stages: ParallelTpStageBreakdownItem[];
}

export interface AlphaDiscoveryReport {
  id: string;
  timestampLabel: string;
  scannedCount: number;
  botsFilteredCount: number;
  duplicatesBlockedCount: number;
  newAlphaAddedCount: number;
  newWalletsSummary: {
    shortAddress: string;
    address: string;
    winRatePercent: number;
    alphaScore?: number;
    topTokenSymbol: string;
    topTokenCa: string;
  }[];
}

export interface FollowBuyPayload {
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  entryMcapUsd: number;
  liquidityUsd: number;
  referenceWalletAddress?: string;
  referenceWalletShort?: string;
  entryScore?: number;
  defaultAmountUsd?: number;
  sourceLabel: string;
}

export interface ConfluenceSignal {
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  buyerWallets: {
    walletId: string;
    shortAddress: string;
    address: string;
    investedUsd: number;
    currentValueUsd: number;
    pnlUsd: number;
    pnlPercent: number;
    avgBuyMcapUsd: number;
    holdRatioPercent: number;
    soldPercent: number;
    holdingStatus: LiveHoldingStatus;
    buyTimestamp: string;
    isSellingAlert?: boolean;
  }[];
  walletCount: number;
  totalInvestedUsd: number;
  totalCurrentValueUsd: number;
  totalPnlUsd: number;
  totalPnlPercent: number;
  avgHoldRatioPercent: number;
  avgEntryMcapUsd: number;
  currentMcapUsd: number;
  mcapChangeFromEntryPercent: number;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  hasSellPressure: boolean;
  isRugpullOrCrash: boolean;
  // Pre-calculated baseline metrics for Step 7 scoring
  suggestedMetrics: {
    confluenceStrength: number; // 0-10
    holdConviction: number; // 0-10
    liquidityHealth: number; // 0-10
    mcapUpside: number; // 0-10
    botFreeDistribution: number; // 0-10
    narrativeMomentum: number; // 0-10
  };
}

export interface ScoringCriterion {
  id: keyof ConfluenceSignal['suggestedMetrics'];
  label: string;
  description: string;
  weight: number; // Percentage weight (sum to 100)
  score: number; // 0 to 10
}

export interface TakeProfitStage {
  id: string;
  label: string;
  targetMultiplier: number; // e.g. 2x, 5x, 10x, 25x
  sellPercentOfRemaining: number; // e.g. 50%
  note: string;
}

export interface DexScreenerPair {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  quoteToken: {
    symbol: string;
  };
  priceUsd?: string;
  liquidity?: {
    usd?: number;
  };
  fdv?: number;
  marketCap?: number;
  volume?: {
    h24?: number;
  };
  priceChange?: {
    h24?: number;
  };
}

export interface WhaleTransactionEvent {
  id: string;
  txHash: string;
  timestampLabel: string;
  minutesAgo: number;
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  action?: 'BUY' | 'SELL' | 'WHALE_BUY' | 'WHALE_SELL';
  txType?: 'BUY' | 'SELL' | 'WHALE_BUY' | 'WHALE_SELL';
  amountUsd: number; // Always >= 50,000 for Whale Watch
  tokenPriceUsd?: number;
  priceAtTxUsd?: number;
  marketCapAtTxUsd?: number;
  mcapAtTxUsd?: number;
  liquidityPoolUsd?: number;
  liquidityUsd?: number;
  lpImpactPercent: number;
  whaleAddress: string;
  whaleShortAddress: string;
  whaleLabel: string;
  isTrackedRadarWallet?: boolean;
  isRadarSmartWallet?: boolean;
  radarHoldersCount?: number; // Number of Smart Wallets in Radar DB holding this token
  radarHolderCount?: number;
  radarHoldersShortList?: string[];
  radarCombinedHoldUsd?: number;
  whaleWinRatePercent?: number;
  whaleAlphaScore?: number;
  tokenAmountFormatted?: string;
}

export type RiskPoliceVerdict = 'APPROVED' | 'REDUCE_SIZE' | 'VETOED';

export interface AiTierRecommendationItem {
  rank: number; // 1 to 5
  tierBadge: string; // e.g. "TIER #1 · S+ ALPHA"
  tokenSymbol: string;
  tokenName: string;
  contractAddress: string;
  chain: ChainId;
  aiConvictionScore: number; // 0.0 to 10.0 (Final score after Risk Police audit)
  multiWhaleCount: number; // Number of Smart Wallets / Whales in DB buying together
  buyerShortAddresses: string[];
  totalSmartMoneyUsd: number;
  avgHoldRatioPercent: number;
  currentMcapUsd: number;
  entryMcapUsd: number;
  liquidityUsd: number;
  recommendedAction: string;
  targetMultiple: number;
  aiReasoning: string;
  detectedAgoText: string;
  isTheyKnowSomething: boolean;
  socialSentiment: 'Bullish' | 'Bearish';
  socialSentimentSummary?: string;
  socialSources?: { title: string; uri: string }[];
  // 3-Stage Architecture: Bot Tracker -> AI Sub-Agent 1 (Proposer) -> AI Sub-Agent 2 (Risk Police/Critic)
  trackerFactsSummary?: string;
  entryPremiumPercent?: number;
  inflowToLpPercent?: number;
  proposerPitch?: string;
  criticVerdict?: RiskPoliceVerdict;
  criticAuditNote?: string;
  criticSizeFactor?: number; // 1.0 = 100% modal, 0.5 = 50% modal, 0 = Vetoed
}

export interface AiTierListResponse {
  generatedAtIso: string;
  generatedAtLabel: string;
  timeWindowMinutes: number;
  totalIncomingSignalsScanned: number;
  noiseFilteredOutCount: number;
  vetoedByPoliceCount?: number;
  modelUsed: string;
  marketRegimeSummary: string;
  tierList: AiTierRecommendationItem[];
}



