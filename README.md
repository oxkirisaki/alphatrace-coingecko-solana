# AlphaTrace — Solana AI Agent & Smart-Money Terminal

Built for **Long Tail: A CoinGecko API Hackathon on Solana** (**AI Agents with CoinGecko Data** track).

AlphaTrace combines a **Natural-Language Solana AI Screener & "Why Did It Move?" Due-Diligence Agent** with Smart Wallet confluence scoring, whale orderflow monitoring (`>$50K`), and risk-gated execution — powered by the **CoinGecko Onchain / Analyst API**.

![AlphaTrace Terminal](./docs/alphatrace-desktop.png)

---

## Why AlphaTrace Wins for Long-Tail Solana Discovery

- **Autonomous Solana AI Agent (`POST /api/ai/agent-query`)**: Translates natural-language prompts (e.g. *"Find trending Solana pools under $2M FDV with >55% buy ratio and clean mint/freeze"*) into deterministic CoinGecko Onchain API tool calls (`trending_pools`, `new_pools`, `tokens/{addr}/info`), inspects live liquidity & security authorities, displays an explicit **CoinGecko Tool Trace**, and ranks matching tokens.
- **"Why Did It Move?" Due-Diligence Dossier (`POST /api/ai/why-did-it-move`)**: Combines 1h/5m/24h price action, 24h hourly OHLCV trajectory sparkline, 1h Buy/Sell orderflow dominance, Vol/LP turnover, recent whale swaps, and **CoinGecko / GT Security Score** (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`).
- **3-Stage Anti-Hallucination Risk Police (`POST /api/ai/tier-list-recommendations`)**: Runs `Bot Tracker -> Proposer -> Risk Police Critic` grounded strictly in CoinGecko on-chain data and `AI_TRADING_RULES.md`, automatically issuing `APPROVED` (100% size), `REDUCE_SIZE` (50% size), or `VETOED` decisions.
- **Zero-Key-Leak Proxy & Multi-LLM Support**: All CoinGecko Analyst/Pro calls run server-side in [`server.ts`](./server.ts) and [`src/services/coingeckoServer.ts`](./src/services/coingeckoServer.ts) with in-memory TTL caching and automatic fallback to public endpoints when no key is set.

---

## Architecture

```mermaid
flowchart LR
  User["User / Trader"] --> UI["React + Vite Terminal (WhyDidItMoveAgentPanel)"]
  UI -->|"POST /api/ai/agent-query"| Express["Express Full-Stack Server (server.ts)"]
  UI -->|"POST /api/ai/why-did-it-move"| Express
  UI -->|"POST /api/ai/tier-list-recommendations"| Express
  Express --> CG["CoinGecko Onchain / Analyst API (8 Endpoints + TTL Cache)"]
  Express --> LLM["Optional LLM Synthesis (Gemini / NVIDIA NIM / Groq / DeepSeek / OpenRouter)"]
  CG -->|"Trending, New Pools, Search, Token Info, OHLCV, Trades"| Express
```

---

## CoinGecko API Endpoints Integrated

All CoinGecko requests run through [`src/services/coingeckoServer.ts`](./src/services/coingeckoServer.ts) and [`server.ts`](./server.ts):

| Endpoint | Purpose in AlphaTrace |
| :--- | :--- |
| `/onchain/networks/{network}/trending_pools` | Live discovery of active long-tail Solana pools |
| `/onchain/networks/{network}/new_pools` | Early detection of newly deployed Solana pools |
| `/onchain/search/pools` | Symbol, name, and contract-address pool lookup |
| `/onchain/networks/{network}/tokens/multi/{addresses}?include=top_pools` | Batch price, FDV, and pool liquidity enrichment |
| `/onchain/networks/{network}/tokens/{address}/info` | `gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, dev holding %, and verified socials |
| `/onchain/networks/{network}/pools/{pool}/ohlcv/hour` | 24h hourly OHLCV candles for sparklines & range calculations |
| `/onchain/networks/{network}/pools/{pool}/trades` | Recent swaps & whale buy/sell dollar flow (`>= $100`) |
| `/simple/price` | Live `SOL`, `ETH`, and `BNB` USD reference pricing |

Supports `COINGECKO_API_TIER=pro` (`x-cg-pro-api-key`), `demo` (`x-cg-demo-api-key`), and public fallback.

---

## Local Quickstart

```bash
npm install --legacy-peer-deps
cp .env.example .env
# Add your COINGECKO_API_KEY and COINGECKO_API_TIER=pro inside .env (or leave blank for public fallback)
npm run lint
npx vite build
NODE_OPTIONS="--dns-result-order=ipv4first" NODE_ENV=production ./node_modules/.bin/tsx server.ts
```

Open `http://localhost:3000`.

---

## One-Click Deploy on Render

This repository includes [`render.yaml`](./render.yaml):

1. Push this repo to GitHub and connect it in **Render -> New -> Blueprint**.
2. Add environment variable `COINGECKO_API_KEY` (and optional `GEMINI_API_KEY`) in Render's dashboard.
3. Render runs `npm install --legacy-peer-deps && npm run lint && npm run build` and starts Express on `$PORT`.
