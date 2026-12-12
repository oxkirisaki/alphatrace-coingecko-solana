import React, { useState } from 'react';
import {
  X,
  Search,
  Upload,
  Plus,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Database,
} from 'lucide-react';
import { ChainId, DexScreenerPair, EarlyBuyerWallet, SeedToken } from '../types';
import { searchDexScreenerTokens, formatUsd, formatChainName } from '../services/dexscreener';
import { SAMPLE_GMGN_CSV } from '../data/curatedData';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSeedTokenId: string;
  existingWalletAddresses: Set<string>;
  onAddSeedToken: (token: SeedToken) => void;
  onImportWallets: (
    wallets: EarlyBuyerWallet[],
    duplicatesSkippedCount: number
  ) => void;
  onSelectPairForScoring: (pair: DexScreenerPair) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  activeSeedTokenId,
  existingWalletAddresses,
  onAddSeedToken,
  onImportWallets,
  onSelectPairForScoring,
}) => {
  const [activeTab, setActiveTab] = useState<'dexscreener' | 'csv' | 'manual'>('dexscreener');

  // DexScreener Live Search State — default to micro-cap / pump / agent terms, never mega-caps
  const [searchQuery, setSearchQuery] = useState('AI agent');
  const [onlyLowCapFilter, setOnlyLowCapFilter] = useState<boolean>(true);
  const [maxFdvUsdFilter, setMaxFdvUsdFilter] = useState<number>(15000000);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<DexScreenerPair[]>([]);
  const [peakMultInput, setPeakMultInput] = useState('950');
  const [copiedCa, setCopiedCa] = useState<string | null>(null);

  // CSV Import State
  const [csvText, setCsvText] = useState(SAMPLE_GMGN_CSV);
  const [csvFeedback, setCsvFeedback] = useState<{
    message: string;
    skippedDuplicates: number;
  } | null>(null);

  // Manual Wallet Form State
  const [manualAddress, setManualAddress] = useState('');
  const [manualRank, setManualRank] = useState('6');
  const [manualEntryUsd, setManualEntryUsd] = useState('350');
  const [manualMultiple, setManualMultiple] = useState('620');
  const [manualDaysAgo, setManualDaysAgo] = useState('1');
  const [manualIntervalSec, setManualIntervalSec] = useState('45000');
  const [manualRecentToken, setManualRecentToken] = useState('BIG');
  const [manualRecentTokenCa, setManualRecentTokenCa] = useState(
    '34DXEU2ttEtBSb1TqGJm7izgvYTTkqKcCoiNWdPDpump'
  );
  const [manualRecentChain, setManualRecentChain] = useState<ChainId>('solana');
  const [manualRecentInvested, setManualRecentInvested] = useState('2800');
  const [manualRecentHoldPct, setManualRecentHoldPct] = useState('100');
  const [manualError, setManualError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopyCa = (ca: string) => {
    navigator.clipboard.writeText(ca);
    setCopiedCa(ca);
    setTimeout(() => setCopiedCa(null), 1500);
  };

  const handleDexSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    setSearchError(null);
    try {
      const results = await searchDexScreenerTokens(searchQuery);
      const filtered = onlyLowCapFilter
        ? results.filter((p) => {
            const fdv = p.fdv || p.marketCap || 0;
            return fdv > 0 && fdv <= maxFdvUsdFilter;
          })
        : results;

      setSearchResults(filtered);
      if (filtered.length === 0) {
        setSearchError(
          onlyLowCapFilter
            ? `No low-cap tokens under ${formatUsd(
                maxFdvUsdFilter
              )} found for that query. Try another micro-cap keyword or raise the FDV cap.`
            : 'No active liquidity pools found for that query.'
        );
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Failed to reach CoinGecko Onchain API.');
    } finally {
      setIsSearching(false);
    }
  };

  const handlePromoteToSeed = (pair: DexScreenerPair) => {
    const normalizedChain: ChainId =
      pair.chainId === 'solana' ||
      pair.chainId === 'ethereum' ||
      pair.chainId === 'base' ||
      pair.chainId === 'bsc'
        ? pair.chainId
        : 'solana';

    const newSeed: SeedToken = {
      id: `seed-${pair.baseToken.symbol.toLowerCase()}-${Date.now()}`,
      symbol: pair.baseToken.symbol.toUpperCase(),
      name: pair.baseToken.name,
      chain: normalizedChain,
      contractAddress: pair.baseToken.address,
      peakMultiplier: Math.max(10, Number(peakMultInput) || 750),
      launchDate: 'Live CoinGecko Low-Cap',
      currentStatus: 'Low-Cap Runner',
      historicalNote: `Imported from Live CoinGecko Onchain (${formatChainName(
        pair.chainId
      )}) · CA: ${pair.baseToken.address}.`,
      priceUsd: Number(pair.priceUsd || 0),
      liquidityUsd: pair.liquidity?.usd || 0,
      fdvUsd: pair.fdv || pair.marketCap || 0,
      volume24hUsd: pair.volume?.h24 || 0,
    };

    onAddSeedToken(newSeed);
    onClose();
  };

  const handleParseCsv = () => {
    const lines = csvText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('wallet_address'));

    if (lines.length === 0) {
      setCsvFeedback({ message: 'Format CSV kosong atau tidak valid.', skippedDuplicates: 0 });
      return;
    }

    const parsedWallets: EarlyBuyerWallet[] = [];
    const seenInBatch = new Set<string>();
    let skippedDuplicates = 0;

    lines.forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim());
      if (cols.length < 7) return;

      const [
        address,
        buyRankStr,
        entryUsdStr,
        realizedMultStr,
        lastActiveDaysStr,
        txCount30dStr,
        avgIntervalSecStr,
        recentSymbol,
        recentName,
        recentCaStr,
        recentChainStr,
        recentInvestedStr,
        recentCurrentStr,
        recentHoldPctStr,
      ] = cols;

      const normalizedAddr = address.toLowerCase();

      if (existingWalletAddresses.has(normalizedAddr) || seenInBatch.has(normalizedAddr)) {
        skippedDuplicates += 1;
        return;
      }
      seenInBatch.add(normalizedAddr);

      const lastActiveDaysAgo = Number(lastActiveDaysStr) || 0;
      const avgTradeIntervalSeconds = Number(avgIntervalSecStr) || 60;
      const entryUsd = Number(entryUsdStr) || 350;
      const realizedMultiple = Number(realizedMultStr) || 250;

      const isBot = avgTradeIntervalSeconds < 15;
      const isDormant = lastActiveDaysAgo > 30;

      let classification: EarlyBuyerWallet['classification'] = 'Smart Money (Human)';
      let eliminationReason: string | undefined;

      if (isBot) {
        classification =
          avgTradeIntervalSeconds < 4 ? 'MEV Sandwich Bot' : 'Sub-Second Sniper Bot';
        eliminationReason = `Jeda transaksi rata-rata ${avgTradeIntervalSeconds} detik (< 15 dtk). Terdeteksi robot otomatis.`;
      } else if (isDormant) {
        classification = 'Dormant (>30d Inactive)';
        eliminationReason = `Tidak aktif selama ${lastActiveDaysAgo} hari terakhir (melebihi batas 30 hari).`;
      }

      const shortAddr =
        address.length > 10 ? `${address.slice(0, 4)}...${address.slice(-4)}` : address;

      const validChain: ChainId =
        recentChainStr === 'ethereum' || recentChainStr === 'base' || recentChainStr === 'bsc'
          ? recentChainStr
          : 'solana';

      const tokenCa =
        recentCaStr && recentCaStr !== 'NONE'
          ? recentCaStr
          : '34DXEU2ttEtBSb1TqGJm7izgvYTTkqKcCoiNWdPDpump';

      const recentPositions =
        !isBot && !isDormant && recentSymbol && recentSymbol !== 'NONE'
          ? [
              {
                tokenSymbol: recentSymbol.toUpperCase(),
                tokenName: recentName || recentSymbol,
                contractAddress: tokenCa,
                chain: validChain,
                buyTimestamp: `${Math.max(1, lastActiveDaysAgo)} hari lalu`,
                daysAgo: Math.max(1, lastActiveDaysAgo),
                investedUsd: Number(recentInvestedStr) || 2500,
                currentValueUsd: Number(recentCurrentStr) || 6800,
                holdRatioPercent: Math.min(100, Math.max(0, Number(recentHoldPctStr) || 100)),
                avgBuyMcapUsd: 65000,
                currentMcapUsd: 185000,
                priceUsd: 0.000185,
                liquidityUsd: 52000,
                volume24hUsd: 240000,
                isSellingAlert: (Number(recentHoldPctStr) || 100) < 60,
                recentSellPercent: 100 - (Number(recentHoldPctStr) || 100),
              },
            ]
          : [];

      parsedWallets.push({
        id: `csv-w-${Date.now()}-${idx}`,
        address,
        shortAddress: shortAddr,
        seedTokenId: activeSeedTokenId,
        seedBuyRank: Number(buyRankStr) || idx + 1,
        seedEntryUsd: entryUsd,
        seedRealizedMultiple: realizedMultiple,
        seedRealizedProfitUsd: entryUsd * realizedMultiple,
        lastActiveDaysAgo,
        txCount30d: Number(txCount30dStr) || 25,
        avgTradeIntervalSeconds,
        winRatePercent: isBot ? 49 : 67,
        alphaScore: isBot ? 28 : 94,
        isBotOrInsider: isBot,
        classification,
        eliminationReason,
        isStarred: !isBot && !isDormant,
        isInRadarDatabase: !isBot && !isDormant,
        notes: 'Diimpor via CSV & langsung didaftarkan ke Database Radar Anti-Duplikasi.',
        recentPositions,
      });
    });

    onImportWallets(parsedWallets, skippedDuplicates);
    setCsvFeedback({
      message: `Berhasil menyimpan ${parsedWallets.length} wallet baru ke Database Radar. (${skippedDuplicates} wallet duplikat otomatis dilewati!)`,
      skippedDuplicates,
    });
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const addr = manualAddress.trim();
    if (!addr) return;

    if (existingWalletAddresses.has(addr.toLowerCase())) {
      setManualError(
        `Anti-Duplikasi Database: Wallet ${addr.slice(0, 8)}... sudah terdaftar di Database Radar! Bot otomatis menolak duplikasi.`
      );
      return;
    }

    const shortAddr = addr.length > 10 ? `${addr.slice(0, 4)}...${addr.slice(-4)}` : addr;
    const daysAgo = Number(manualDaysAgo) || 1;
    const intervalSec = Number(manualIntervalSec) || 36000;
    const entryUsd = Number(manualEntryUsd) || 350;
    const mult = Number(manualMultiple) || 400;
    const holdPct = Math.min(100, Math.max(0, Number(manualRecentHoldPct) || 100));
    const invested = Number(manualRecentInvested) || 2800;

    const isBot = intervalSec < 15;
    const isDormant = daysAgo > 30;

    let classification: EarlyBuyerWallet['classification'] = 'Smart Money (Human)';
    let eliminationReason: string | undefined;

    if (isBot) {
      classification = 'Sub-Second Sniper Bot';
      eliminationReason = `Jeda transaksi ${intervalSec} detik (< 15 detik). Dieliminasi oleh Auto Bot Detector.`;
    } else if (isDormant) {
      classification = 'Dormant (>30d Inactive)';
      eliminationReason = `Terakhir aktif ${daysAgo} hari lalu (> 30 hari).`;
    }

    const newWallet: EarlyBuyerWallet = {
      id: `manual-${Date.now()}`,
      address: addr,
      shortAddress: shortAddr,
      seedTokenId: activeSeedTokenId,
      seedBuyRank: Number(manualRank) || 5,
      seedEntryUsd: entryUsd,
      seedRealizedMultiple: mult,
      seedRealizedProfitUsd: entryUsd * mult,
      lastActiveDaysAgo: daysAgo,
      txCount30d: isDormant ? 0 : 29,
      avgTradeIntervalSeconds: intervalSec,
      winRatePercent: 69,
      alphaScore: isBot ? 25 : 95,
      isBotOrInsider: isBot,
      classification,
      eliminationReason,
      isStarred: !isBot && !isDormant,
      isInRadarDatabase: !isBot && !isDormant,
      notes: 'Target wallet unik tersimpan di Database Radar & dipantau real-time.',
      recentPositions:
        !isBot && !isDormant && manualRecentToken.trim()
          ? [
              {
                tokenSymbol: manualRecentToken.trim().toUpperCase(),
                tokenName: `${manualRecentToken.trim().toUpperCase()} Micro-Cap`,
                contractAddress:
                  manualRecentTokenCa.trim() ||
                  `7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU`,
                chain: manualRecentChain,
                buyTimestamp: `${daysAgo} hari lalu`,
                daysAgo,
                investedUsd: invested,
                currentValueUsd: invested * 2.4,
                holdRatioPercent: holdPct,
                avgBuyMcapUsd: 68000,
                currentMcapUsd: 163000,
                priceUsd: 0.000163,
                liquidityUsd: 49000,
                volume24hUsd: 215000,
                isSellingAlert: holdPct < 60,
                recentSellPercent: 100 - holdPct,
              },
            ]
          : [],
    };

    onImportWallets([newWallet], 0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-4xl rounded-lg border border-zinc-200 bg-white text-zinc-950">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              CoinGecko Onchain Micro-Cap Scanner &amp; Wallet Database Import (Deduplicated)
            </h2>
            <p className="text-xs text-slate-500">
              Focus on 100x low-cap/micro-cap tokens (with full Contract Address / CA) and automatically deduplicate target wallets
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Control Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-3">
          <button
            onClick={() => setActiveTab('dexscreener')}
            className={`border-b-2 px-4 pb-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'dexscreener'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            CoinGecko Low-Cap Scanner ( + CA )
          </button>
          <button
            onClick={() => setActiveTab('csv')}
            className={`border-b-2 px-4 pb-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'csv'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Import GMGN CSV (DB Deduplication)
          </button>
          <button
            onClick={() => setActiveTab('manual')}
            className={`border-b-2 px-4 pb-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'manual'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Add Target Wallet + Token CA
          </button>
        </div>

        {/* Modal Body */}
        <div className="max-h-[75vh] overflow-y-auto p-6">
          {activeTab === 'dexscreener' && (
            <div className="space-y-4">
              <form onSubmit={handleDexSearch} className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Enter micro-cap ticker or Contract Address (CA)..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={peakMultInput}
                      onChange={(e) => setPeakMultInput(e.target.value)}
                      title="Historical Multiplier Estimate (e.g. 950x)"
                      className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                      placeholder="950x"
                    />
                    <button
                      type="submit"
                      disabled={isSearching}
                      className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isSearching ? 'Scanning...' : 'Scan Low-Cap DEX'}
                    </button>
                  </div>
                </div>

                {/* Low-Cap Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={onlyLowCapFilter}
                      onChange={(e) => setOnlyLowCapFilter(e.target.checked)}
                      className="h-3.5 w-3.5 accent-emerald-600"
                    />
                    <span>
                      Hide Large-Caps (Exclude PEPE/WIF/TRUMP to focus on 100x upside)
                    </span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Max FDV / MCap Cap:</span>
                    <select
                      value={maxFdvUsdFilter}
                      onChange={(e) => setMaxFdvUsdFilter(Number(e.target.value))}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 tabular-nums"
                    >
                      <option value={1000000}>&le; $1.0M (Ultra Micro-Cap)</option>
                      <option value={5000000}>&le; $5.0M (Low-Cap Gem)</option>
                      <option value={15000000}>&le; $15.0M (Mid-Low Runner)</option>
                    </select>
                  </div>
                </div>
              </form>

              {searchError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{searchError}</span>
                </div>
              )}

              {searchResults.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-2.5 px-3 font-semibold">Token &amp; Contract Address (CA)</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Price USD</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Liquidity</th>
                        <th className="py-2.5 px-3 text-right font-semibold">MCap / FDV</th>
                        <th className="py-2.5 px-3 text-right font-semibold">24h Volume</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {searchResults.map((pair) => (
                        <tr key={pair.pairAddress} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">
                              {pair.baseToken.symbol}{' '}
                              <span className="font-normal text-slate-500">
                                ({pair.baseToken.name}) · {formatChainName(pair.chainId)}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-emerald-700">
                              <span>CA: {pair.baseToken.address}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyCa(pair.baseToken.address)}
                                className="text-slate-400 hover:text-slate-900"
                                title="Salin Contract Address (CA)"
                              >
                                {copiedCa === pair.baseToken.address ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                            {formatUsd(Number(pair.priceUsd || 0))}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700 tabular-nums">
                            {formatUsd(pair.liquidity?.usd)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatUsd(pair.fdv || pair.marketCap)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums">
                            {formatUsd(pair.volume?.h24)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handlePromoteToSeed(pair)}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50"
                              >
                                Add as Forensic Seed
                              </button>
                              <button
                                onClick={() => {
                                  onSelectPairForScoring(pair);
                                  onClose();
                                }}
                                className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-emerald-800 hover:bg-emerald-100"
                              >
                                Run 9/10 Gate
                              </button>
                              <a
                                href={pair.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 text-slate-400 hover:text-slate-900"
                                title="Open on CoinGecko Onchain"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Click <strong className="text-slate-800">Scan Low-Cap DEX</strong> to discover micro-cap tokens with full Contract Addresses (CA).
                </div>
              )}
            </div>
          )}

          {activeTab === 'csv' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <Database className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Database Deduplication Active:</strong> Currently tracking{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      {existingWalletAddresses.size}
                    </span>{' '}
                    unique wallet addresses. CSV rows with existing wallets will be skipped automatically.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_GMGN_CSV)}
                  className="text-xs font-semibold whitespace-nowrap text-emerald-700 hover:underline"
                >
                  Load Sample CSV (+CA)
                </button>
              </div>

              <textarea
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
              />

              {csvFeedback && (
                <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{csvFeedback.message}</span>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleParseCsv}
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Deduplicate &amp; Save to Radar DB</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Target Wallet Address (Auto-Checked for Duplicates)
                  </label>
                  <input
                    type="text"
                    required
                    value={manualAddress}
                    onChange={(e) => setManualAddress(e.target.value)}
                    placeholder="e.g. 8xJ9kLmN2pQ4rS6tU8vW0xY2zA4bC6dE8fG0hI2jK4lM"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Initial Buy Rank (1-20)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={manualRank}
                    onChange={(e) => setManualRank(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Initial Entry Size on Seed Token (USD)
                  </label>
                  <input
                    type="number"
                    value={manualEntryUsd}
                    onChange={(e) => setManualEntryUsd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Realized Profit Multiplier (x)
                  </label>
                  <input
                    type="number"
                    value={manualMultiple}
                    onChange={(e) => setManualMultiple(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Last Trade (Days Ago — Step 3)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={manualDaysAgo}
                    onChange={(e) => setManualDaysAgo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Avg Hold Duration (Seconds — Step 4)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={manualIntervalSec}
                    onChange={(e) => setManualIntervalSec(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h4 className="mb-3 font-semibold text-slate-800">
                  Held Low-Cap Token &amp; Contract Address / CA (Step 5 &amp; Radar)
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Low-Cap Token Symbol
                    </label>
                    <input
                      type="text"
                      value={manualRecentToken}
                      onChange={(e) => setManualRecentToken(e.target.value)}
                      placeholder="e.g. KAIJU / NEKO"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Held Token Contract Address (CA)
                    </label>
                    <input
                      type="text"
                      required
                      value={manualRecentTokenCa}
                      onChange={(e) => setManualRecentTokenCa(e.target.value)}
                      placeholder="7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-emerald-700 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">Chain</label>
                    <select
                      value={manualRecentChain}
                      onChange={(e) => setManualRecentChain(e.target.value as ChainId)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="solana">Solana</option>
                      <option value="ethereum">Ethereum</option>
                      <option value="base">Base</option>
                      <option value="bsc">BSC</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Position Size (USD)
                    </label>
                    <input
                      type="number"
                      value={manualRecentInvested}
                      onChange={(e) => setManualRecentInvested(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Remaining Hold Ratio (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={manualRecentHoldPct}
                      onChange={(e) => setManualRecentHoldPct(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {manualError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {manualError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Save to Radar DB</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
