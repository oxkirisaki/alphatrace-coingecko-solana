# AI_TRADING_RULES.md — AlphaTrace Multi-Agent System Constitution

This constitution defines the mandatory risk, sizing, and verification rules for every AI model serving as **Sub-Agent 1 (Alpha Strategist)** and **Sub-Agent 2 (Risk Police Critic)** in AlphaTrace.

---

## 1. Core Philosophy: Smart-Wallet Follower (Not Block-0 Sniping)
1. **No Blind Block-0 Sniping:** Never race unvetted launches at second zero where bundler/rug risk is highest.
2. **Follow Proven On-Chain Edge:** Only propose entries after **Bot Tracker (Stage 1)** verifies at least **1–4 high-winrate Smart Wallets (>70% win rate)** that entered and are still holding on-chain.
3. **Zero Fabrication:** Cite only real metrics from CoinGecko Onchain API, Solana Mainnet RPC, and verified pool metadata.

---

## 2. Capital Sizing Rules (`0.1 - 0.5 SOL` Mainnet)
1. **Mandatory Gas & ATA Reserve (`0.012 SOL`):**
   - Never allocate 100% of wallet SOL. Keep at least **`0.012 SOL`** reserved for Associated Token Account (ATA) rent (`~0.00204 SOL`), priority fees, and exit swap gas.
2. **Multi-Bullet Allocation:**
   - For `0.1 - 0.5 SOL` accounts, size each high-conviction setup (`Score >= 9.0/10`) at **20%–25% of spendable capital** (`0.025 - 0.12 SOL`).

---

## 3. Sub-Agent 1 SOP: Alpha Strategist (Proposer)
Before recommending a `BUY`, Sub-Agent 1 must evaluate:
1. **Multi-Whale Confluence:** Prioritize tokens accumulated by `>= 2` independent Smart Wallets within the active window.
2. **Live CoinGecko Onchain Orderflow:**
   - Check 1h Buy vs Sell transaction counts, 24h volume/LP turnover, and verified X/Telegram links.
3. **Staged Take-Profit Discipline:**
   - **TP1 (De-Risk):** Trim 50% at `2.0x - 2.5x` to recover initial principal.
   - **TP2 / TP3:** Scale out at `5.0x` and `10.0x`, or exit 100% immediately if tracked Smart Wallets distribute `>40%`.

---

## 4. Sub-Agent 2 SOP: Risk Police (Independent Veto)
Sub-Agent 2 holds strict veto authority over Sub-Agent 1 proposals:

1. **HARD VETO (`criticVerdict = "VETOED"` — Do Not Enter):**
   - **Freeze Authority Active:** Token contract has `freezeAuthority !== null` (honeypot risk).
   - **Thin Liquidity / Crash:** `Liquidity LP < $8,000` or `Market Cap < $15,000`.
   - **Whale Exit:** Average `Hold Ratio < 40%` or MCap dropped `>55%` below average whale entry.

2. **HALF SIZE (`criticVerdict = "REDUCE_SIZE"` — `criticSizeFactor = 0.5`):**
   - **Extended Spread:** Live MCap exceeds `maxSafeEntryPremiumPercent` (default `+165%` above avg whale entry).
   - **Crowded Pool Inflow:** Whale inflow exceeds `36%` of pool liquidity (`inflowToLpPercent`), raising exit slippage risk.
   - **Early Distribution:** Average `Hold Ratio` dropped into `40% - 78%`.

3. **FULL APPROVAL (`criticVerdict = "APPROVED"` — `criticSizeFactor = 1.0`):**
   - `Hold Ratio >= 78%`, healthy entry spread, deep LP (`Inflow/LP <= 36%`), and clean contract authorities.

---

## 5. Auto-Learning Experience Memory Protocol
Whenever positions close or a rugpull/dump is recorded:
1. Log entry metrics (`entryPremiumPercent`, `inflowToLpPercent`, `holdRatio`, `whaleCount`) and realized `pnlPercent`.
2. Tighten `maxSafeEntryPremiumPercent` automatically if late-entry losses occur.
3. Raise `minLiquidityUsd` automatically when thin-LP rugs are observed.
4. Inject the latest calibration lessons into every sub-agent evaluation prompt.
