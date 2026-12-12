# AlphaTrace Design System (Editorial Quantitative Research Terminal)

## Product Purpose & Primary Decision
AlphaTrace is a Solana Long-Tail AI Agent & Smart-Money Terminal powered by the CoinGecko Onchain API. Each workspace answers one clear decision without duplicate widgets:
1. **AI Agent (`dashboard`):** Investigate any Solana token ("Why Did It Move?" + GT security audit + 24h OHLCV sparkline) and review risk-gated Top-5 AI picks.
2. **Market & Whales (`wallets`):** Monitor live smart-wallet radar signals, >$50K whale transactions, and CoinGecko trending/new low-cap pools.
3. **Portfolio (`confluence`):** Manage active positions, PnL (in SOL & USD), take-profit simulation/execution, and swap/follow-trade actions.
4. **Confluence & DB (`scoring` / `pipeline`):** Inspect the tracked smart-wallet roster, confluence trendline, 9/10 scoring matrix, and staged exit plan.

## Visual Tokens & Anti-Slop Constraints
- **Surfaces:** `#F7F8FA` canvas ground, `#FFFFFF` primary flat surface, `1px solid #E2E8F0` borders. Zero heavy drop shadows, zero dark-purple/cyan gradients, zero background grids, zero glassmorphism bloat.
- **Ink & Hierarchy:** `#0F172A` headings & primary values, `#475569` body copy, `#64748B` metadata.
- **Single Primary Accent:** `#059669` (CoinGecko Emerald) used deliberately for primary CTAs, active workspace indicator, and positive flow. Semantic `#DC2626` (negative flow / freeze / honeypot) and `#D97706` (caution / reduce size) strictly for real state.
- **Typography:** `Plus Jakarta Sans` for section headings, `DM Sans` for UI copy, `JetBrains Mono` (`tabular-nums`) for prices, percentages, and contract addresses.
- **Ornament Rules:** Zero decorative emojis in UI text, headings, badges, or buttons. No endless pulse animations on dots; status dots reflect live state only.
- **Radii:** Sharp-clean hierarchy (`rounded-md` inputs/buttons, `rounded-lg` cards, `rounded-xl` modals).
