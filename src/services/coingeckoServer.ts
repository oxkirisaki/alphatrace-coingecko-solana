// Unified CoinGecko Onchain / Analyst API Server Adapter
// Supports COINGECKO_API_KEY (pro/analyst or demo) with automatic public CoinGecko/GeckoTerminal fallback.

export type ChainId = 'solana' | 'ethereum' | 'base' | 'bsc';

export interface MarketPair {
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
    address?: string;
  };
  priceUsd?: string;
  liquidity?: {
    usd?: number;
  };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  volume?: {
    m5?: number;
    h1?: number;
    h6?: number;
    h24?: number;
  };
  priceChange?: {
    m5?: number;
    h1?: number;
    h6?: number;
    h24?: number;
  };
  txns?: {
    m5?: { buys: number; sells: number };
    h1?: { buys: number; sells: number };
    h6?: { buys: number; sells: number };
    h24?: { buys: number; sells: number };
  };
  info?: {
    imageUrl?: string;
    websites?: { label?: string; url: string }[];
    socials?: { type: string; url: string }[];
  };
  dataSource: 'coingecko';
}

export interface TokenDossier {
  address: string;
  network: string;
  chainId: ChainId;
  poolAddress: string | null;
  pair: MarketPair | null;
  info: {
    name: string;
    symbol: string;
    coingeckoCoinId: string | null;
    gtScore: number | null;
    gtScoreDetails: Record<string, number> | null;
    gtVerified: boolean;
    isHoneypot: string | boolean | null;
    mintAuthority: string | null;
    freezeAuthority: string | null;
    developerHoldingPct: number | null;
    holdersCount: number | null;
    categories: string[];
    description: string;
    imageUrl: string | null;
    twitterHandle: string | null;
    twitterUrl: string | null;
    telegramHandle: string | null;
    telegramUrl: string | null;
    discordUrl: string | null;
    websites: string[];
  };
  ohlcv24h: { t: number; o: number; h: number; l: number; c: number; v: number }[];
  recentTrades: {
    kind: string;
    volumeUsd: number;
    priceUsd: number;
    txHash: string;
    timestamp: string;
    traderAddress: string;
  }[];
  computed: {
    priceChangeM5: number;
    priceChangeH1: number;
    priceChangeH24: number;
    buysH1: number;
    sellsH1: number;
    buyRatioH1: number;
    buysM5: number;
    sellsM5: number;
    volume24hUsd: number;
    liquidityUsd: number;
    fdvUsd: number;
    turnover24h: number;
    whaleBuyUsdRecent: number;
    whaleSellUsdRecent: number;
    ohlcvRangePct24h: number;
    riskFlags: string[];
  };
  sourceMode: 'pro' | 'demo' | 'public';
}

const CACHE = new Map<string, { exp: number; data: unknown }>();
const PAIR_CACHE = new Map<string, { exp: number; pair: MarketPair }>();
function rememberPair(pair: MarketPair | null) {
  if (!pair || !pair.baseToken?.address) return;
  const entry = { exp: Date.now() + 300_000, pair };
  PAIR_CACHE.set(pair.baseToken.address.toLowerCase(), entry);
  PAIR_CACHE.set(pair.baseToken.address, entry);
}
function getRememberedPair(addr: string): MarketPair | null {
  const hit = PAIR_CACHE.get(addr) || PAIR_CACHE.get(addr.toLowerCase());
  if (hit && hit.exp > Date.now()) return hit.pair;
  return null;
}
function getCached<T>(key: string): T | null {
  const hit = CACHE.get(key);
  if (hit && hit.exp > Date.now()) return hit.data as T;
  if (hit) CACHE.delete(key);
  return null;
}
function setCached(key: string, data: unknown, ttlMs: number) {
  if (CACHE.size > 400) {
    const firstKey = CACHE.keys().next().value;
    if (firstKey) CACHE.delete(firstKey);
  }
  CACHE.set(key, { exp: Date.now() + ttlMs, data });
}

export function chainToCgNetwork(chain: string): string {
  const c = String(chain || 'solana').toLowerCase();
  if (c === 'ethereum' || c === 'eth') return 'eth';
  if (c === 'bsc' || c === 'bnb') return 'bsc';
  if (c === 'base') return 'base';
  return 'solana';
}

export function cgNetworkToChain(net: string): ChainId {
  const n = String(net || 'solana').toLowerCase();
  if (n === 'eth' || n === 'ethereum') return 'ethereum';
  if (n === 'bsc') return 'bsc';
  if (n === 'base') return 'base';
  return 'solana';
}

export function getCoinGeckoStatus() {
  const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
  const tierRaw = (process.env.COINGECKO_API_TIER || 'pro').trim().toLowerCase();
  const mode: 'pro' | 'demo' | 'public' = apiKey
    ? tierRaw === 'demo'
      ? 'demo'
      : 'pro'
    : 'public';
  return {
    provider: 'CoinGecko Onchain API',
    mode,
    hasApiKey: Boolean(apiKey),
    attribution: 'Powered by CoinGecko API',
  };
}

async function fetchCgJson(
  onchainPath: string,
  opts: { isCoreApi?: boolean; ttlMs?: number } = {}
): Promise<{ json: any; mode: 'pro' | 'demo' | 'public' }> {
  const ttlMs = opts.ttlMs ?? 30_000;
  const cacheKey = `${opts.isCoreApi ? 'core' : 'onchain'}:${onchainPath}`;
  const cached = getCached<{ json: any; mode: 'pro' | 'demo' | 'public' }>(cacheKey);
  if (cached) return cached;

  const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
  const tierRaw = (process.env.COINGECKO_API_TIER || 'pro').trim().toLowerCase();

  const attempts: { url: string; headers: Record<string, string>; mode: 'pro' | 'demo' | 'public' }[] = [];

  if (apiKey) {
    if (tierRaw === 'demo') {
      attempts.push({
        url: opts.isCoreApi
          ? `https://api.coingecko.com/api/v3${onchainPath}`
          : `https://api.coingecko.com/api/v3/onchain${onchainPath}`,
        headers: { accept: 'application/json', 'x-cg-demo-api-key': apiKey },
        mode: 'demo',
      });
    } else {
      attempts.push({
        url: opts.isCoreApi
          ? `https://pro-api.coingecko.com/api/v3${onchainPath}`
          : `https://pro-api.coingecko.com/api/v3/onchain${onchainPath}`,
        headers: { accept: 'application/json', 'x-cg-pro-api-key': apiKey },
        mode: 'pro',
      });
    }
  }

  // Public CoinGecko / GeckoTerminal mirror fallback (identical /onchain JSON:API schema)
  attempts.push({
    url: opts.isCoreApi
      ? `https://api.coingecko.com/api/v3${onchainPath}`
      : `https://api.geckoterminal.com/api/v2${onchainPath}`,
    headers: { accept: 'application/json' },
    mode: 'public',
  });

  let lastErr: Error | null = null;
  for (const att of attempts) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      let res = await fetch(att.url, { headers: att.headers, signal: controller.signal });
      clearTimeout(timer);
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1200));
        const c2 = new AbortController();
        const t2 = setTimeout(() => c2.abort(), 10_000);
        res = await fetch(att.url, { headers: att.headers, signal: c2.signal });
        clearTimeout(t2);
      }
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status} from ${att.url}`);
        continue;
      }
      const json = await res.json();
      const out = { json, mode: att.mode };
      setCached(cacheKey, out, ttlMs);
      return out;
    } catch (e: any) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }

  throw lastErr || new Error('CoinGecko API request failed');
}

function num(v: any, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function buildIncludedMaps(included: any[] = []) {
  const tokens = new Map<string, any>();
  const pools = new Map<string, any>();
  const dexes = new Map<string, any>();
  for (const item of included) {
    if (!item || !item.id) continue;
    if (item.type === 'token') tokens.set(item.id, item);
    else if (item.type === 'pool') pools.set(item.id, item);
    else if (item.type === 'dex') dexes.set(item.id, item);
  }
  return { tokens, pools, dexes };
}

export function poolToMarketPair(
  pool: any,
  networkFallback = 'solana',
  maps?: ReturnType<typeof buildIncludedMaps>
): MarketPair | null {
  if (!pool || !pool.attributes) return null;
  const attrs = pool.attributes;
  const rels = pool.relationships || {};
  const idStr = String(pool.id || '');
  const net = idStr.includes('_') ? idStr.split('_')[0] : networkFallback;
  const chainId = cgNetworkToChain(net);

  const baseId = rels?.base_token?.data?.id || '';
  const quoteId = rels?.quote_token?.data?.id || '';
  const dexIdRaw = rels?.dex?.data?.id || '';

  const baseTokenInc = maps?.tokens.get(baseId)?.attributes;
  const quoteTokenInc = maps?.tokens.get(quoteId)?.attributes;

  const baseAddr =
    baseTokenInc?.address || (baseId.includes('_') ? baseId.split('_').slice(1).join('_') : '');
  const pairNameParts = String(attrs.name || '').split('/').map((s: string) => s.trim());
  const baseSym = baseTokenInc?.symbol || pairNameParts[0] || 'TOKEN';
  const baseName = baseTokenInc?.name || baseSym;
  const quoteSym = quoteTokenInc?.symbol || pairNameParts[1] || 'SOL';
  const quoteAddr = quoteTokenInc?.address || (quoteId.includes('_') ? quoteId.split('_').slice(1).join('_') : undefined);

  const poolAddr = String(attrs.address || (idStr.includes('_') ? idStr.split('_').slice(1).join('_') : ''));
  const dexClean = String(dexIdRaw || 'solana-dex').replace(/-/g, '_');

  const tx = attrs.transactions || {};
  const vol = attrs.volume_usd || {};
  const pc = attrs.price_change_percentage || {};

  const liqUsd = num(attrs.reserve_in_usd, 0);
  const fdvUsd = num(attrs.fdv_usd, 0);
  const mcUsd = num(attrs.market_cap_usd, fdvUsd);
  const createdMs = attrs.pool_created_at ? Date.parse(attrs.pool_created_at) : undefined;

  return {
    chainId,
    dexId: dexClean,
    url: `https://www.geckoterminal.com/${net}/pools/${poolAddr}`,
    pairAddress: poolAddr,
    baseToken: {
      address: baseAddr || poolAddr,
      name: baseName,
      symbol: baseSym,
    },
    quoteToken: {
      symbol: quoteSym,
      address: quoteAddr,
    },
    priceUsd: attrs.base_token_price_usd ? String(attrs.base_token_price_usd) : '0',
    liquidity: { usd: liqUsd },
    fdv: fdvUsd > 0 ? fdvUsd : mcUsd,
    marketCap: mcUsd > 0 ? mcUsd : fdvUsd,
    pairCreatedAt: Number.isFinite(createdMs) ? createdMs : undefined,
    volume: {
      m5: num(vol.m5),
      h1: num(vol.h1),
      h6: num(vol.h6),
      h24: num(vol.h24),
    },
    priceChange: {
      m5: num(pc.m5),
      h1: num(pc.h1),
      h6: num(pc.h6),
      h24: num(pc.h24),
    },
    txns: {
      m5: { buys: num(tx.m5?.buys), sells: num(tx.m5?.sells) },
      h1: { buys: num(tx.h1?.buys), sells: num(tx.h1?.sells) },
      h6: { buys: num(tx.h6?.buys), sells: num(tx.h6?.sells) },
      h24: { buys: num(tx.h24?.buys), sells: num(tx.h24?.sells) },
    },
    info: baseTokenInc?.image_url ? { imageUrl: baseTokenInc.image_url } : undefined,
    dataSource: 'coingecko',
  };
}

export async function cgSearchPools(query: string, network = 'solana'): Promise<MarketPair[]> {
  const clean = query.trim();
  if (!clean) return [];
  const net = chainToCgNetwork(network);
  const { json } = await fetchCgJson(
    `/search/pools?query=${encodeURIComponent(clean)}&network=${encodeURIComponent(net)}&include=base_token,quote_token,dex`,
    { ttlMs: 25_000 }
  );
  const maps = buildIncludedMaps(json?.included || []);
  const pools: any[] = Array.isArray(json?.data) ? json.data : [];
  return pools
    .map((p) => poolToMarketPair(p, net, maps))
    .filter((p): p is MarketPair => Boolean(p && p.baseToken?.symbol && (p.liquidity?.usd ?? 0) > 500))
    .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))
    .slice(0, 20)
    .map((p) => { rememberPair(p); return p; });
}

export async function cgFetchTrendingAndNewPools(
  network = 'solana',
  maxFdvUsd = 25_000_000
): Promise<MarketPair[]> {
  const net = chainToCgNetwork(network);
  const [trendRes, newRes] = await Promise.allSettled([
    fetchCgJson(`/networks/${net}/trending_pools?include=base_token,quote_token,dex&page=1`, { ttlMs: 30_000 }),
    fetchCgJson(`/networks/${net}/new_pools?include=base_token,quote_token,dex&page=1`, { ttlMs: 30_000 }),
  ]);

  const byAddr = new Map<string, MarketPair>();
  for (const r of [trendRes, newRes]) {
    if (r.status !== 'fulfilled') continue;
    const json = r.value.json;
    const maps = buildIncludedMaps(json?.included || []);
    const list: any[] = Array.isArray(json?.data) ? json.data : [];
    for (const pool of list) {
      const mp = poolToMarketPair(pool, net, maps);
      if (!mp) continue;
      const addrKey = mp.baseToken.address.toLowerCase();
      const liq = mp.liquidity?.usd ?? 0;
      const fdv = mp.fdv ?? mp.marketCap ?? 0;
      if (liq < 5_000) continue;
      if (maxFdvUsd > 0 && fdv > maxFdvUsd) continue;
      const prev = byAddr.get(addrKey);
      if (!prev || liq > (prev.liquidity?.usd ?? 0)) {
        byAddr.set(addrKey, mp);
      }
      rememberPair(mp);
    }
  }

  return Array.from(byAddr.values()).sort(
    (a, b) => (b.volume?.h24 ?? 0) - (a.volume?.h24 ?? 0)
  );
}

export async function cgFetchTokensByAddresses(
  addresses: string[],
  defaultChain: ChainId = 'solana'
): Promise<Record<string, MarketPair>> {
  const unique = Array.from(new Set(addresses.map((a) => a.trim()).filter((a) => a.length >= 20)));
  const out: Record<string, MarketPair> = {};
  if (unique.length === 0) return out;

  const solAddrs: string[] = [];
  const evmAddrs: string[] = [];
  for (const a of unique) {
    if (a.startsWith('0x')) evmAddrs.push(a);
    else solAddrs.push(a);
  }

  const queryBatch = async (net: string, addrs: string[]) => {
    for (let i = 0; i < addrs.length; i += 25) {
      const chunk = addrs.slice(i, i + 25);
      try {
        const { json } = await fetchCgJson(
          `/networks/${net}/tokens/multi/${chunk.join(',')}?include=top_pools`,
          { ttlMs: 30_000 }
        );
        const maps = buildIncludedMaps(json?.included || []);
        const tokens: any[] = Array.isArray(json?.data) ? json.data : [];
        for (const tok of tokens) {
          const attrs = tok.attributes || {};
          const addr = String(attrs.address || '');
          if (!addr) continue;

          const topPoolIds: string[] = (tok.relationships?.top_pools?.data || []).map((x: any) => x.id);
          let chosenPair: MarketPair | null = null;
          // Prefer a pool where this token is base_token, else fallback to first top_pool
          for (const pid of topPoolIds) {
            const poolObj = maps.pools.get(pid);
            if (!poolObj) continue;
            const cand = poolToMarketPair(poolObj, net, maps);
            if (!cand) continue;
            if (poolObj.relationships?.base_token?.data?.id === tok.id) {
              chosenPair = cand;
              break;
            }
            if (!chosenPair) chosenPair = cand;
          }

          const priceStr = attrs.price_usd ? String(attrs.price_usd) : chosenPair?.priceUsd || '0';
          const fdvVal = num(attrs.fdv_usd, chosenPair?.fdv ?? 0);
          const mcVal = num(attrs.market_cap_usd, fdvVal);
          const liqVal = chosenPair?.liquidity?.usd ?? num(attrs.total_reserve_in_usd, 0);
          const vol24 = num(attrs.volume_usd?.h24, chosenPair?.volume?.h24 ?? 0);

          const merged: MarketPair = {
            chainId: cgNetworkToChain(net),
            dexId: chosenPair?.dexId || `${net}_dex`,
            url: `https://www.geckoterminal.com/${net}/tokens/${addr}`,
            pairAddress: chosenPair?.pairAddress || addr,
            baseToken: {
              address: addr,
              name: attrs.name || chosenPair?.baseToken.name || attrs.symbol || 'Token',
              symbol: attrs.symbol || chosenPair?.baseToken.symbol || 'TOKEN',
            },
            quoteToken: chosenPair?.quoteToken || { symbol: net === 'solana' ? 'SOL' : 'ETH' },
            priceUsd: priceStr,
            liquidity: { usd: liqVal },
            fdv: fdvVal,
            marketCap: mcVal,
            pairCreatedAt: chosenPair?.pairCreatedAt,
            volume: {
              m5: chosenPair?.volume?.m5 ?? 0,
              h1: chosenPair?.volume?.h1 ?? 0,
              h6: chosenPair?.volume?.h6 ?? 0,
              h24: vol24,
            },
            priceChange: chosenPair?.priceChange || { m5: 0, h1: 0, h6: 0, h24: 0 },
            txns: chosenPair?.txns || {
              m5: { buys: 0, sells: 0 },
              h1: { buys: 0, sells: 0 },
              h6: { buys: 0, sells: 0 },
              h24: { buys: 0, sells: 0 },
            },
            info: attrs.image_url ? { imageUrl: attrs.image_url } : chosenPair?.info,
            dataSource: 'coingecko',
          };

          out[addr] = merged;
          out[addr.toLowerCase()] = merged;
          rememberPair(merged);
        }
      } catch {
        // Fallback to cached pairs below
      }
    }
    for (const a of addrs) {
      if (!out[a] && !out[a.toLowerCase()]) {
        const prev = getRememberedPair(a);
        if (prev) {
          out[a] = prev;
          out[a.toLowerCase()] = prev;
        }
      }
    }
  };

  const tasks: Promise<void>[] = [];
  if (solAddrs.length > 0) tasks.push(queryBatch('solana', solAddrs));
  if (evmAddrs.length > 0) {
    const evmNet = defaultChain === 'bsc' ? 'bsc' : defaultChain === 'ethereum' ? 'eth' : 'base';
    tasks.push(queryBatch(evmNet, evmAddrs));
  }
  await Promise.all(tasks);
  return out;
}

export async function cgFetchNativePrices(): Promise<{ SOL: number; ETH: number; BNB: number; source: string }> {
  const cached = getCached<{ SOL: number; ETH: number; BNB: number; source: string }>('native_prices');
  if (cached) return cached;

  let sol = 184.5;
  let eth = 2680.0;
  let bnb = 612.0;
  let source = 'fallback';

  try {
    const { json, mode } = await fetchCgJson(
      '/simple/price?ids=solana,ethereum,binancecoin&vs_currencies=usd',
      { isCoreApi: true, ttlMs: 60_000 }
    );
    if (num(json?.solana?.usd) > 1) sol = num(json.solana.usd);
    if (num(json?.ethereum?.usd) > 100) eth = num(json.ethereum.usd);
    if (num(json?.binancecoin?.usd) > 50) bnb = num(json.binancecoin.usd);
    source = `coingecko:${mode}`;
  } catch {
    try {
      const m = await cgFetchTokensByAddresses(['So11111111111111111111111111111111111111112'], 'solana');
      const sp = num(m['So11111111111111111111111111111111111111112']?.priceUsd);
      if (sp > 1) {
        sol = sp;
        source = 'coingecko:onchain-wsol';
      }
    } catch {
      // keep safe defaults
    }
  }

  const res = { SOL: sol, ETH: eth, BNB: bnb, source };
  setCached('native_prices', res, 60_000);
  return res;
}

export async function cgFetchTokenDossier(
  address: string,
  network = 'solana'
): Promise<TokenDossier> {
  const cleanAddr = address.trim();
  const net = cleanAddr.startsWith('0x') && network === 'solana' ? 'base' : chainToCgNetwork(network);
  const dossierCacheKey = `dossier:${net}:${cleanAddr.toLowerCase()}`;
  const cachedDossier = getCached<TokenDossier>(dossierCacheKey);
  if (cachedDossier) return cachedDossier;

  let mode: 'pro' | 'demo' | 'public' = getCoinGeckoStatus().mode;
  let pair: MarketPair | null = getRememberedPair(cleanAddr);
  let poolAddress: string | null = pair?.pairAddress && pair.pairAddress !== cleanAddr ? pair.pairAddress : null;

  const [tokMapRes, infoRes] = await Promise.allSettled([
    pair ? Promise.resolve({ [cleanAddr]: pair } as Record<string, MarketPair>) : cgFetchTokensByAddresses([cleanAddr], cgNetworkToChain(net)),
    fetchCgJson(`/networks/${net}/tokens/${cleanAddr}/info`, { ttlMs: 60_000 }),
  ]);

  if (!pair && tokMapRes.status === 'fulfilled') {
    pair = tokMapRes.value[cleanAddr] || tokMapRes.value[cleanAddr.toLowerCase()] || null;
    if (pair && pair.pairAddress && pair.pairAddress !== cleanAddr) {
      poolAddress = pair.pairAddress;
    }
  }

  if (!poolAddress) {
    try {
      const poolsVal = await fetchCgJson(
        `/networks/${net}/tokens/${cleanAddr}/pools?include=base_token,quote_token,dex&page=1`,
        { ttlMs: 30_000 }
      );
      mode = poolsVal.mode;
      const json = poolsVal.json;
      const maps = buildIncludedMaps(json?.included || []);
      const pools: any[] = Array.isArray(json?.data) ? json.data : [];
      const mapped = pools
        .map((p) => poolToMarketPair(p, net, maps))
        .filter((x): x is MarketPair => Boolean(x))
        .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
      if (mapped.length > 0) {
        pair = mapped[0];
        poolAddress = mapped[0].pairAddress;
      }
    } catch {
      // keep tokMap pair if pools lookup fails
    }
  }

  const infoAttrs = infoRes.status === 'fulfilled' ? infoRes.value.json?.data?.attributes || {} : {};
  const twHandle = infoAttrs.twitter_handle ? String(infoAttrs.twitter_handle).replace(/^@/, '') : null;
  const tgHandle = infoAttrs.telegram_handle ? String(infoAttrs.telegram_handle) : null;
  const websites: string[] = Array.isArray(infoAttrs.websites) ? infoAttrs.websites.filter(Boolean) : [];

  let ohlcv24h: TokenDossier['ohlcv24h'] = [];
  let recentTrades: TokenDossier['recentTrades'] = [];

  if (poolAddress) {
    const [ohlcvRes, tradesRes] = await Promise.allSettled([
      fetchCgJson(`/networks/${net}/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=24`, { ttlMs: 60_000 }),
      fetchCgJson(`/networks/${net}/pools/${poolAddress}/trades?trade_volume_in_usd_greater_than=100`, {
        ttlMs: 20_000,
      }),
    ]);

    if (ohlcvRes.status === 'fulfilled') {
      const list = ohlcvRes.value.json?.data?.attributes?.ohlcv_list;
      if (Array.isArray(list)) {
        ohlcv24h = list
          .map((row: any[]) => ({
            t: num(row[0]),
            o: num(row[1]),
            h: num(row[2]),
            l: num(row[3]),
            c: num(row[4]),
            v: num(row[5]),
          }))
          .reverse();
      }
    }

    if (tradesRes.status === 'fulfilled') {
      const tdata = tradesRes.value.json?.data;
      if (Array.isArray(tdata)) {
        recentTrades = tdata.slice(0, 15).map((tr: any) => {
          const a = tr.attributes || {};
          return {
            kind: String(a.kind || 'trade').toUpperCase(),
            volumeUsd: num(a.volume_in_usd),
            priceUsd: num(a.price_to_in_usd || a.price_from_in_usd),
            txHash: String(a.tx_hash || ''),
            timestamp: String(a.block_timestamp || ''),
            traderAddress: String(a.tx_from_address || ''),
          };
        });
      }
    }
  }

  const buysH1 = pair?.txns?.h1?.buys ?? 0;
  const sellsH1 = pair?.txns?.h1?.sells ?? 0;
  const buysM5 = pair?.txns?.m5?.buys ?? 0;
  const sellsM5 = pair?.txns?.m5?.sells ?? 0;
  const liq = pair?.liquidity?.usd ?? 0;
  const vol24 = pair?.volume?.h24 ?? 0;
  const fdv = pair?.fdv ?? pair?.marketCap ?? 0;
  const turnover24h = liq > 0 ? Number((vol24 / liq).toFixed(2)) : 0;
  const buyRatioH1 = buysH1 + sellsH1 > 0 ? Number(((buysH1 / (buysH1 + sellsH1)) * 100).toFixed(1)) : 50;

  let whaleBuyUsdRecent = 0;
  let whaleSellUsdRecent = 0;
  for (const tr of recentTrades) {
    if (tr.kind === 'BUY') whaleBuyUsdRecent += tr.volumeUsd;
    else if (tr.kind === 'SELL') whaleSellUsdRecent += tr.volumeUsd;
  }

  let ohlcvRangePct24h = 0;
  if (ohlcv24h.length > 0) {
    const hi = Math.max(...ohlcv24h.map((c) => c.h));
    const lo = Math.min(...ohlcv24h.map((c) => c.l));
    if (lo > 0) ohlcvRangePct24h = Number((((hi - lo) / lo) * 100).toFixed(1));
  }

  const riskFlags: string[] = [];
  if (infoAttrs.is_honeypot === 'yes' || infoAttrs.is_honeypot === true) riskFlags.push('HONEYPOT_WARNING');
  if (infoAttrs.mint_authority === 'yes') riskFlags.push('MINT_AUTHORITY_ACTIVE');
  if (infoAttrs.freeze_authority === 'yes') riskFlags.push('FREEZE_AUTHORITY_ACTIVE');
  if (liq > 0 && liq < 15_000) riskFlags.push('LOW_LIQUIDITY_UNDER_15K');
  if (num(infoAttrs.developer_holding_percentage, 0) >= 15) {
    riskFlags.push(`HIGH_DEV_HOLDING_${num(infoAttrs.developer_holding_percentage).toFixed(1)}%`);
  }
  if (!twHandle && !tgHandle && websites.length === 0) riskFlags.push('NO_REGISTERED_SOCIALS');

  const finalDossier: TokenDossier = {
    address: cleanAddr,
    network: net,
    chainId: cgNetworkToChain(net),
    poolAddress,
    pair,
    info: {
      name: String(infoAttrs.name || pair?.baseToken.name || 'Unknown Token'),
      symbol: String(infoAttrs.symbol || pair?.baseToken.symbol || 'TOKEN'),
      coingeckoCoinId: infoAttrs.coingecko_coin_id || null,
      gtScore: infoAttrs.gt_score != null ? num(infoAttrs.gt_score) : null,
      gtScoreDetails: infoAttrs.gt_score_details || null,
      gtVerified: Boolean(infoAttrs.gt_verified),
      isHoneypot: infoAttrs.is_honeypot ?? null,
      mintAuthority: infoAttrs.mint_authority ?? null,
      freezeAuthority: infoAttrs.freeze_authority ?? null,
      developerHoldingPct:
        infoAttrs.developer_holding_percentage != null ? num(infoAttrs.developer_holding_percentage) : null,
      holdersCount: infoAttrs.holders?.count != null ? num(infoAttrs.holders.count) : null,
      categories: Array.isArray(infoAttrs.categories) ? infoAttrs.categories : [],
      description: String(infoAttrs.description || ''),
      imageUrl: infoAttrs.image_url || pair?.info?.imageUrl || null,
      twitterHandle: twHandle ? `@${twHandle}` : null,
      twitterUrl: twHandle ? `https://x.com/${twHandle}` : null,
      telegramHandle: tgHandle,
      telegramUrl: tgHandle
        ? tgHandle.startsWith('http')
          ? tgHandle
          : `https://t.me/${tgHandle.replace(/^@/, '')}`
        : null,
      discordUrl: infoAttrs.discord_url || null,
      websites,
    },
    ohlcv24h,
    recentTrades,
    computed: {
      priceChangeM5: pair?.priceChange?.m5 ?? 0,
      priceChangeH1: pair?.priceChange?.h1 ?? 0,
      priceChangeH24: pair?.priceChange?.h24 ?? 0,
      buysH1,
      sellsH1,
      buyRatioH1,
      buysM5,
      sellsM5,
      volume24hUsd: vol24,
      liquidityUsd: liq,
      fdvUsd: fdv,
      turnover24h,
      whaleBuyUsdRecent: Math.round(whaleBuyUsdRecent),
      whaleSellUsdRecent: Math.round(whaleSellUsdRecent),
      ohlcvRangePct24h,
      riskFlags,
    },
    sourceMode: mode,
  };
  setCached(dossierCacheKey, finalDossier, 45_000);
  return finalDossier;
}
