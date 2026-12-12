// Frontend CoinGecko Onchain & AI Agent Client
// Calls backend /api/coingecko/* & /api/ai/why-did-it-move so COINGECKO_API_KEY stays strictly server-side.

import { ChainId, DexScreenerPair } from '../types';

export interface WhyDidItMoveResponse {
  success: boolean;
  attribution: string;
  sourceMode: 'pro' | 'demo' | 'public';
  aiModel: string;
  symbol: string;
  name: string;
  address: string;
  network: string;
  moveDirection: 'SURGE' | 'DROP' | 'CONSOLIDATION';
  headline: string;
  verdict: string;
  bullets: string[];
  dossier?: any;
}

export async function searchCoinGeckoPools(
  query: string,
  network = 'solana'
): Promise<DexScreenerPair[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const res = await fetch(
    `/api/coingecko/search?q=${encodeURIComponent(cleanQuery)}&network=${encodeURIComponent(network)}`
  );
  if (!res.ok) {
    throw new Error(`CoinGecko Onchain search failed with status ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data?.pairs) ? data.pairs : [];
}

export async function fetchCoinGeckoTokensByAddresses(
  addresses: string[],
  chain: ChainId = 'solana'
): Promise<Record<string, DexScreenerPair>> {
  const uniqueAddresses = Array.from(
    new Set(addresses.map((a) => a.trim()).filter((a) => a.length >= 20))
  );
  if (uniqueAddresses.length === 0) return {};

  const out: Record<string, DexScreenerPair> = {};
  for (let i = 0; i < uniqueAddresses.length; i += 25) {
    const chunk = uniqueAddresses.slice(i, i + 25);
    try {
      const res = await fetch(
        `/api/coingecko/tokens?addresses=${encodeURIComponent(chunk.join(','))}&chain=${encodeURIComponent(chain)}`
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.tokens && typeof data.tokens === 'object') {
        Object.assign(out, data.tokens);
      }
    } catch {
      // continue remaining chunks
    }
  }
  return out;
}

export async function fetchCoinGeckoTrendingRunners(
  maxFdvUsd = 25_000_000,
  excludeAddresses?: Set<string>,
  network = 'solana'
): Promise<DexScreenerPair[]> {
  const excludeLower = new Set(Array.from(excludeAddresses || []).map((a) => a.toLowerCase()));
  const res = await fetch(
    `/api/coingecko/trending?network=${encodeURIComponent(network)}&maxFdv=${encodeURIComponent(String(maxFdvUsd))}`
  );
  if (!res.ok) return [];
  const data = await res.json();
  const pairs: DexScreenerPair[] = Array.isArray(data?.pairs) ? data.pairs : [];
  return pairs.filter((p) => {
    const addr = String(p.baseToken?.address || '').toLowerCase();
    const sym = String(p.baseToken?.symbol || '').toLowerCase();
    return Boolean(addr) && !excludeLower.has(addr) && !excludeLower.has(sym);
  });
}

export async function fetchCoinGeckoNativePrices(): Promise<{
  SOL: number;
  ETH: number;
  BNB: number;
}> {
  const fallback = { SOL: 184.5, ETH: 2680.0, BNB: 612.0 };
  try {
    const res = await fetch('/api/coingecko/prices');
    if (!res.ok) return fallback;
    const d = await res.json();
    return {
      SOL: Number(d?.SOL) > 1 ? Number(Number(d.SOL).toFixed(2)) : fallback.SOL,
      ETH: Number(d?.ETH) > 100 ? Number(Number(d.ETH).toFixed(2)) : fallback.ETH,
      BNB: Number(d?.BNB) > 50 ? Number(Number(d.BNB).toFixed(2)) : fallback.BNB,
    };
  } catch {
    return fallback;
  }
}

export interface AgentQueryResultItem {
  symbol: string;
  name: string;
  address: string;
  network: string;
  priceUsd: number;
  fdvUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChangeH1: number;
  buysH1: number;
  sellsH1: number;
  buyRatioH1: number;
  turnover24h: number;
  gtScore: number | null;
  cleanAuthorities: boolean;
  riskFlags: string[];
  verdict: string;
}

export interface AgentQueryResponse {
  ok: boolean;
  prompt: string;
  network: string;
  sourceMode: 'pro' | 'demo' | 'public';
  latencyMs: number;
  toolsExecuted: string[];
  parsedFilters: Record<string, unknown>;
  summary: string;
  results: AgentQueryResultItem[];
}

export async function runAgentScreenerQuery(
  prompt: string,
  network = 'solana'
): Promise<AgentQueryResponse> {
  const res = await fetch('/api/ai/agent-query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, network }),
  });
  if (!res.ok) {
    throw new Error(`CoinGecko Agent query failed (${res.status})`);
  }
  return res.json();
}

export async function analyzeWhyDidItMove(
  address: string,
  network = 'solana',
  customAiConfig?: any
): Promise<WhyDidItMoveResponse> {
  const res = await fetch('/api/ai/why-did-it-move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address, network, customAiConfig }),
  });
  if (!res.ok) {
    throw new Error(`Why-Did-It-Move analysis failed (${res.status})`);
  }
  return res.json();
}

export function getCoinGeckoTokenUrl(chain: ChainId | string, contractAddress: string): string {
  const c = String(chain || 'solana').toLowerCase();
  const net = c === 'ethereum' ? 'eth' : c;
  return `https://www.geckoterminal.com/${net}/tokens/${contractAddress}`;
}
