# TailAgent — Grounded Solana Token Research Agent

**Live:** https://tailagent-ryugujiken.vercel.app
**Long Tail Hackathon (CoinGecko API × Superteam) — AI Agents track**

Ask about any token by ticker, name, or Solana mint address. TailAgent runs a
multi-step research loop against live CoinGecko data and writes a
due-diligence memo in which **every number cites the endpoint it came from**.
No figure is invented; if data is unavailable, the memo says so.

## What the agent does

1. **Resolves** the token — CoinGecko search for tickers/names, or onchain
   token info when given a Solana mint address.
2. **Market check** — price, market cap, volume, 24h/7d/30d moves, rank,
   categories, volume/market-cap ratio.
3. **"Why did it move?"** — compares the token's 24h move with its category's
   24h move to call the move token-specific or sector-wide.
4. **Solana onchain reality check** — DEX pools for the mint, total pool
   liquidity, deepest pool, holder count, top-10 holder concentration and
   GT trust score.
5. **Verdict** — a 0–100 risk score from explicit, inspectable rules
   (thin liquidity, holder concentration, low trust score, sharp moves),
   with every flag showing the raw number behind it.

## How CoinGecko API is used

CoinGecko is the **only** data source, called server-side (the key never
reaches the browser):

- `GET /search` — resolve ticker/name to a coin
- `GET /coins/{id}` — price, market cap, volume, moves, categories, Solana mint
- `GET /coins/categories` — sector context for the move explanation
- `GET /search/trending` — attention check
- Onchain: `GET /onchain/networks/solana/tokens/{address}/info` — holders,
  concentration, GT trust score
- Onchain: `GET /onchain/networks/solana/tokens/{address}/pools` — Solana
  DEX liquidity

With a Pro/Analyst key everything goes to `pro-api.coingecko.com`; keyless,
coins endpoints use the public API and onchain calls fall back to the public
GeckoTerminal API (same CoinGecko onchain surface). Data is attributed
("Data by CoinGecko API") in the header, footer and every memo.

## How Solana is used

Solana is the onchain layer the agent verifies against: it accepts Solana
mint addresses directly, reads the token's Solana DEX pools and liquidity,
holder distribution and trust score from CoinGecko's Solana onchain data
(network id `solana`), and flags thin-liquidity or concentrated-holder
Solana tokens before a user trades them.

## Run it

```bash
npm install
cp .env.example .env.local   # put your CoinGecko API key in COINGECKO_API_KEY
npm run dev                  # http://localhost:3000
```

Without a key it still runs on public endpoints with reduced onchain depth.

## Screenshots

![Home](docs/shot-home.png)
![Memo](docs/shot-memo.png)

Built by Ryugujiken (Drakenkun81) for the Long Tail Hackathon. Not financial advice.
