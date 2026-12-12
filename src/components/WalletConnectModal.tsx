import React, { useState } from 'react';
import {
  X,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Sparkles,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Zap,
  ExternalLink,
} from 'lucide-react';
import { ChainId } from '../types';
import {
  ConnectedTradingWallet,
  deriveWalletFromCredential,
  fetchRealOnChainWalletBalance,
  generateRandomSeedPhrase,
  generateRandomPrivateKey,
} from '../services/walletVault';
import { formatChainName, formatUsd, getExplorerWalletUrl } from '../services/dexscreener';

interface WalletConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  connectedWallet: ConnectedTradingWallet | null;
  onConnectWallet: (wallet: ConnectedTradingWallet, enableRealTradeMode?: boolean) => void;
  onDisconnectWallet: () => void;
  realTradeModeEnabled?: boolean;
  onToggleRealTradeMode?: (enabled: boolean) => void;
  onRefreshRealWalletBalance?: () => Promise<void>;
  isSyncingBalance?: boolean;
}

export const WalletConnectModal: React.FC<WalletConnectModalProps> = ({
  isOpen,
  onClose,
  connectedWallet,
  onConnectWallet,
  onDisconnectWallet,
  realTradeModeEnabled = true,
  onToggleRealTradeMode,
  onRefreshRealWalletBalance,
  isSyncingBalance = false,
}) => {
  const [importMode, setImportMode] = useState<'ADDRESS_ONLY' | 'PRIVATE_KEY' | 'SEED_PHRASE'>('PRIVATE_KEY');
  const [selectedChain, setSelectedChain] = useState<ChainId>(
    connectedWallet?.chain || 'solana'
  );
  const [secretInput, setSecretInput] = useState('');
  const [customPublicAddr, setCustomPublicAddr] = useState('');
  const [manualBalanceSol, setManualBalanceSol] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [autoEnableRealTrade, setAutoEnableRealTrade] = useState(true);
  const [isConnectingRpc, setIsConnectingRpc] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  let previewAddress: string | null = null;
  const trimmed = secretInput.trim();
  if (trimmed.length >= 20) {
    try {
      if (importMode === 'ADDRESS_ONLY') {
        previewAddress = trimmed;
      } else {
        const preview = deriveWalletFromCredential(
          importMode,
          trimmed,
          selectedChain,
          customPublicAddr
        );
        previewAddress = preview.activeAddress;
      }
    } catch {
      previewAddress = null;
    }
  }

  const handleGenerateSample = () => {
    setErrorMsg(null);
    if (importMode === 'SEED_PHRASE') {
      setSecretInput(generateRandomSeedPhrase());
    } else {
      setSecretInput(generateRandomPrivateKey());
    }
    setShowSecret(true);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsConnectingRpc(true);
    try {
      const derived = deriveWalletFromCredential(
        importMode,
        trimmed,
        selectedChain,
        customPublicAddr
      );

      const onChainBal = await fetchRealOnChainWalletBalance(derived);

      let finalNative = onChainBal.nativeBalance;
      let finalUsd = onChainBal.realBalanceUsd;

      if (manualBalanceSol && Number(manualBalanceSol) > 0) {
        finalNative = Number(manualBalanceSol);
        finalUsd = Number((finalNative * (onChainBal.solPriceUsd || 184.5)).toFixed(2));
      }

      const enrichedWallet: ConnectedTradingWallet = {
        ...derived,
        importMethod: importMode,
        nativeBalance: finalNative,
        nativeSymbol: onChainBal.nativeSymbol,
        realBalanceUsd: finalUsd,
        solanaBalanceSol: finalNative,
        baseBalanceEth: onChainBal.baseBalanceEth,
        ethMainnetBalanceEth: onChainBal.ethMainnetBalanceEth,
        solPriceUsd: onChainBal.solPriceUsd,
        ethPriceUsd: onChainBal.ethPriceUsd,
        lastRpcSyncAt: onChainBal.lastSyncedAt,
      };

      onConnectWallet(enrichedWallet, autoEnableRealTrade);
      setSecretInput('');
      setCustomPublicAddr('');
      setManualBalanceSol('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect wallet.');
    } finally {
      setIsConnectingRpc(false);
    }
  };

  const activeNativeSym =
    connectedWallet?.nativeSymbol ||
    (selectedChain === 'solana' ? 'SOL' : selectedChain === 'bsc' ? 'BNB' : 'ETH');
  const activeNativeBal =
    connectedWallet?.nativeBalance ??
    (connectedWallet?.chain === 'solana'
      ? connectedWallet?.solanaBalanceSol ?? 0
      : connectedWallet?.baseBalanceEth ?? 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-zinc-200 bg-white text-zinc-950">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-zinc-500" />
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-zinc-950 sm:text-base">
                Connect Trading Wallet
              </h2>
              <p className="text-xs text-zinc-500">
                Real mainnet RPC balances (SOL / ETH / BNB) with local key derivation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close wallet modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-zinc-200 text-xs">
          {/* Signer Notice */}
          <div className="p-5">
            <div className="flex items-center gap-2 font-medium text-zinc-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Local Ed25519 Solana &amp; secp256k1 EVM derivation</span>
            </div>
            <p className="mt-1 leading-relaxed text-zinc-600">
              Supports Solana Base58 private keys, EVM hex keys (<code className="font-mono">0x...</code>), 12/24-word BIP-39 phrases, or read-only public addresses. Live native {activeNativeSym} balances are queried via mainnet RPC.
            </p>
          </div>

          {/* Active Wallet Status */}
          {connectedWallet && (
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 font-medium text-zinc-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>
                      Connected ({formatChainName(connectedWallet.chain)} ·{' '}
                      {connectedWallet.importMethod === 'SEED_PHRASE'
                        ? 'Seed Phrase'
                        : connectedWallet.importMethod === 'ADDRESS_ONLY'
                        ? 'Read-Only'
                        : 'Private Key'}
                      )
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-sm font-semibold text-zinc-950">
                    <span className="break-all">{connectedWallet.activeAddress}</span>
                    <a
                      href={getExplorerWalletUrl(
                        connectedWallet.chain,
                        connectedWallet.activeAddress
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-emerald-700 hover:underline"
                    >
                      <span>Explorer</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                    SOL: {connectedWallet.solanaAddress.slice(0, 10)}... · EVM:{' '}
                    {connectedWallet.evmAddress.slice(0, 10)}...
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onDisconnectWallet();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-2">
                <div className="bg-zinc-50 p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>On-Chain Balance ({activeNativeSym})</span>
                    {onRefreshRealWalletBalance && (
                      <button
                        type="button"
                        onClick={onRefreshRealWalletBalance}
                        disabled={isSyncingBalance}
                        className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isSyncingBalance ? 'animate-spin' : ''}`}
                        />
                        <span>Sync RPC</span>
                      </button>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums">
                    {activeNativeBal.toFixed(4)} {activeNativeSym}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                    ≈ {formatUsd(connectedWallet.realBalanceUsd ?? 0)} USD
                  </div>
                </div>

                <div className="flex flex-col justify-between bg-zinc-50 p-3">
                  <div className="text-[11px] text-zinc-500">Execution Mode</div>
                  {onToggleRealTradeMode && (
                    <button
                      type="button"
                      onClick={() => onToggleRealTradeMode(!realTradeModeEnabled)}
                      className={`mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                        realTradeModeEnabled
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>
                        {realTradeModeEnabled ? 'Mainnet Trade On' : 'Simulation Mode'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Import Tabs + Form */}
          <div className="p-5">
            <div className="mb-4 flex flex-wrap border-b border-zinc-200">
              <button
                type="button"
                onClick={() => {
                  setImportMode('ADDRESS_ONLY');
                  setErrorMsg(null);
                }}
                className={`border-b-2 px-3 pb-2.5 text-xs font-medium transition-colors ${
                  importMode === 'ADDRESS_ONLY'
                    ? 'border-emerald-600 text-zinc-950'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900'
                }`}
              >
                Public Address
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode('PRIVATE_KEY');
                  setErrorMsg(null);
                }}
                className={`border-b-2 px-3 pb-2.5 text-xs font-medium transition-colors ${
                  importMode === 'PRIVATE_KEY'
                    ? 'border-emerald-600 text-zinc-950'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900'
                }`}
              >
                Private Key
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode('SEED_PHRASE');
                  setErrorMsg(null);
                }}
                className={`border-b-2 px-3 pb-2.5 text-xs font-medium transition-colors ${
                  importMode === 'SEED_PHRASE'
                    ? 'border-emerald-600 text-zinc-950'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900'
                }`}
              >
                Seed Phrase
              </button>
            </div>

            <form onSubmit={handleConnect} className="space-y-4">
              <div>
                <label className="mb-1.5 block font-medium text-zinc-700">
                  Primary Network
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['solana', 'base', 'ethereum', 'bsc'] as const).map((chain) => (
                    <button
                      key={chain}
                      type="button"
                      onClick={() => setSelectedChain(chain)}
                      className={`rounded-md border py-2 text-center font-medium transition-colors ${
                        selectedChain === chain
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      {formatChainName(chain)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-medium text-zinc-700">
                    {importMode === 'ADDRESS_ONLY'
                      ? `Public ${selectedChain === 'solana' ? 'Solana' : 'EVM'} Address`
                      : importMode === 'PRIVATE_KEY'
                      ? 'Private Key (Base58 Solana or 0x EVM)'
                      : '12 or 24-Word Seed Phrase'}
                  </label>
                  {importMode !== 'ADDRESS_ONLY' && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleGenerateSample}
                        className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Generate Test Key</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSecret(!showSecret)}
                        className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900"
                      >
                        {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{showSecret ? 'Hide' : 'Show'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {importMode === 'SEED_PHRASE' ? (
                  <textarea
                    rows={3}
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder="word1 word2 word3..."
                    className={`w-full rounded-md border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none ${
                      !showSecret && secretInput ? 'blur-xs select-none focus:blur-none' : ''
                    }`}
                  />
                ) : importMode === 'ADDRESS_ONLY' ? (
                  <input
                    type="text"
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder={
                      selectedChain === 'solana'
                        ? 'e.g. 9xd3HZNme77DFE6pB8J4JtCMxceC8ZmCwCUQcmzSYpst'
                        : 'e.g. 0x71C...392B'
                    }
                    className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                  />
                ) : (
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder="Paste Base58 Solana key or 0x... EVM key"
                    className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                  />
                )}

                {previewAddress && (
                  <div className="mt-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-[11px] text-zinc-700">
                    <span className="font-medium text-zinc-950">Derived ({formatChainName(selectedChain)}): </span>
                    <span className="break-all">{previewAddress}</span>
                  </div>
                )}
              </div>

              {importMode === 'PRIVATE_KEY' && (
                <div>
                  <label className="mb-1 block font-medium text-zinc-700">
                    Public Solana Address Override (optional)
                  </label>
                  <input
                    type="text"
                    value={customPublicAddr}
                    onChange={(e) => setCustomPublicAddr(e.target.value)}
                    placeholder="Paste public Solana address if needed..."
                    className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 focus:border-zinc-950 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block font-medium text-zinc-700">
                  Manual Balance Override (optional fallback if RPC is busy)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={manualBalanceSol}
                    onChange={(e) => setManualBalanceSol(e.target.value)}
                    placeholder="Auto-fetched from Mainnet RPC"
                    className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  />
                  <span className="font-mono font-medium text-zinc-600">
                    {selectedChain === 'solana' ? 'SOL' : selectedChain === 'bsc' ? 'BNB' : 'ETH'}
                  </span>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-zinc-800">
                <input
                  type="checkbox"
                  checked={autoEnableRealTrade}
                  onChange={(e) => setAutoEnableRealTrade(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>Enable Mainnet execution mode immediately on connect</span>
              </label>

              {errorMsg && (
                <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  {errorMsg}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-zinc-200 bg-white px-4 py-2 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isConnectingRpc}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {isConnectingRpc ? 'Reading Mainnet RPC...' : 'Connect & Fetch Balance'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
