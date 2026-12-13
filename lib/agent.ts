import { cg, onchain } from "./coingecko";

/** TailAgent core: a grounded research agent. Every number in the memo
 *  comes from a CoinGecko API response fetched in this run; each claim
 *  carries the endpoint it came from. No figure is invented. */

export interface Claim { label: string; value: string; source: string }
export interface Memo {
  title: string; verdict: string; riskScore: number;
  claims: Claim[]; flags: string[]; steps: string[];
  generatedAt: string;
}

const fmtUsd = (n?: number | null) =>
  n == null ? "n/a" : n >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
  : `$${n.toPrecision(3)}`;
const fmtPct = (n?: number | null) => (n == null ? "n/a" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`);
const fmtNum = (n?: number | null) => (n == null ? "n/a" : n.toLocaleString("en-US"));

function looksLikeSolanaAddress(s: string) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
}

export async function runAgent(rawQuery: string): Promise<Memo> {
  const q = rawQuery.trim();
  const steps: string[] = [];
  const claims: Claim[] = [];
  const flags: string[] = [];
  let risk = 0;

  // Step 1: resolve the token (Solana mint address, or ticker/name search).
  let coinId: string | undefined;
  let name = q, symbol = "";
  let solanaMint: string | undefined;

  if (looksLikeSolanaAddress(q)) {
    solanaMint = q;
    steps.push(`Detected a Solana mint address — fetching onchain token info for ${q.slice(0, 6)}…`);
    try {
      const info: any = await onchain(`/networks/solana/tokens/${q}/info`);
      const a = info?.data?.attributes ?? {};
      name = a.name ?? q; symbol = (a.symbol ?? "").toUpperCase();
      claims.push({ label: "Token (onchain)", value: `${name} (${symbol})`, source: "CoinGecko onchain · /networks/solana/tokens/{address}/info" });
      if (a.gt_score != null) {
        claims.push({ label: "GT trust score", value: `${a.gt_score}/100`, source: "CoinGecko onchain token info" });
        if (a.gt_score < 50) { risk += 25; flags.push(`Low GT trust score (${a.gt_score}/100)`); }
      }
      const holders = a.holders?.count;
      if (holders != null) {
        claims.push({ label: "Holders", value: fmtNum(holders), source: "CoinGecko onchain token info" });
        if (holders < 500) { risk += 15; flags.push(`Thin holder base (${fmtNum(holders)})`); }
      }
      const top10 = a.holders?.distribution_percentage?.top_10;
      if (top10 != null) {
        claims.push({ label: "Top-10 holder share", value: `${Number(top10).toFixed(1)}%`, source: "CoinGecko onchain token info" });
        if (Number(top10) > 50) { risk += 20; flags.push(`Top 10 wallets hold ${Number(top10).toFixed(1)}% — concentrated`); }
      }
    } catch { flags.push("Onchain token info unavailable for this mint"); risk += 10; }
  } else {
    steps.push(`Searching CoinGecko for “${q}”…`);
    const search: any = await cg("/search", { query: q }, 300);
    const hit = search?.coins?.[0];
    if (!hit) throw new Error(`No CoinGecko coin found for “${q}”. Try a ticker, name, or Solana mint address.`);
    coinId = hit.id; name = hit.name; symbol = (hit.symbol ?? "").toUpperCase();
    steps.push(`Resolved to ${name} (${symbol}), market-cap rank #${hit.market_cap_rank ?? "—"}.`);
  }

  // Step 2: market data + "why did it move" context.
  if (coinId) {
    const coin: any = await cg(`/coins/${coinId}`, {
      localization: false, tickers: false, community_data: false, developer_data: false,
    }, 120);
    const m = coin?.market_data ?? {};
    solanaMint = coin?.platforms?.solana || solanaMint;
    claims.push({ label: "Price", value: fmtUsd(m.current_price?.usd), source: `CoinGecko · /coins/${coinId}` });
    claims.push({ label: "Market cap", value: fmtUsd(m.market_cap?.usd), source: `CoinGecko · /coins/${coinId}` });
    claims.push({ label: "24h volume", value: fmtUsd(m.total_volume?.usd), source: `CoinGecko · /coins/${coinId}` });
    claims.push({ label: "Move 24h / 7d / 30d",
      value: `${fmtPct(m.price_change_percentage_24h)} / ${fmtPct(m.price_change_percentage_7d)} / ${fmtPct(m.price_change_percentage_30d)}`,
      source: `CoinGecko · /coins/${coinId}` });
    if (m.market_cap_rank) claims.push({ label: "Market-cap rank", value: `#${m.market_cap_rank}`, source: `CoinGecko · /coins/${coinId}` });
    const cats: string[] = coin?.categories ?? [];
    if (cats.length) claims.push({ label: "Categories", value: cats.slice(0, 4).join(", "), source: `CoinGecko · /coins/${coinId}` });

    const volMcap = m.total_volume?.usd && m.market_cap?.usd ? m.total_volume.usd / m.market_cap.usd : null;
    if (volMcap != null) {
      claims.push({ label: "Volume / market cap (24h)", value: `${(volMcap * 100).toFixed(1)}%`, source: "Derived from CoinGecko /coins data above" });
      if (volMcap < 0.01) { risk += 15; flags.push("Very thin trading vs market cap (<1%/day)"); }
    }
    if (Math.abs(m.price_change_percentage_24h ?? 0) > 25) {
      risk += 10;
      flags.push(`Sharp 24h move (${fmtPct(m.price_change_percentage_24h)}) — check category & pool context below`);
    }

    // Category context: is the whole sector moving, or just this token?
    try {
      const allCats: any[] = await cg("/coins/categories", {}, 300);
      const mine = allCats.filter((c) => cats.includes(c.name)).slice(0, 2);
      for (const c of mine) {
        claims.push({ label: `Category “${c.name}” 24h`,
          value: `${fmtPct(c.market_cap_change_24h)} · mcap ${fmtUsd(c.market_cap)}`,
          source: "CoinGecko · /coins/categories" });
      }
      if (mine.length && Math.abs(m.price_change_percentage_24h ?? 0) > 10) {
        const catMove = mine[0].market_cap_change_24h ?? 0;
        const idiosyncratic = Math.abs((m.price_change_percentage_24h ?? 0) - catMove) > 10;
        flags.push(idiosyncratic
          ? `Move looks token-specific: ${symbol} ${fmtPct(m.price_change_percentage_24h)} vs category ${fmtPct(catMove)}`
          : `Move looks sector-wide: ${symbol} ${fmtPct(m.price_change_percentage_24h)} vs category ${fmtPct(catMove)}`);
      }
    } catch { /* category context optional */ }
  }

  // Step 3: Solana onchain pools for the mint (liquidity reality check).
  if (solanaMint) {
    steps.push(`Checking Solana DEX pools for mint ${solanaMint.slice(0, 6)}…`);
    try {
      const pools: any = await onchain(`/networks/solana/tokens/${solanaMint}/pools`, { page: 1 }, 60);
      const list: any[] = pools?.data ?? [];
      const totalLiq = list.reduce((s, p) => s + Number(p.attributes?.reserve_in_usd ?? 0), 0);
      const top = list[0]?.attributes;
      claims.push({ label: "Solana pools found", value: String(list.length), source: "CoinGecko onchain · /networks/solana/tokens/{address}/pools" });
      claims.push({ label: "Total pool liquidity (top page)", value: fmtUsd(totalLiq), source: "CoinGecko onchain pools · reserve_in_usd" });
      if (top) claims.push({ label: "Deepest pool", value: `${top.name} · ${fmtUsd(Number(top.reserve_in_usd))} · 24h vol ${fmtUsd(Number(top.volume_usd?.h24 ?? 0))}`, source: "CoinGecko onchain pools" });
      if (totalLiq > 0 && totalLiq < 50000) { risk += 20; flags.push(`Thin Solana liquidity (${fmtUsd(totalLiq)}) — exits will slip`); }
      if (!list.length) { risk += 15; flags.push("No Solana DEX pools found for this mint"); }
    } catch { flags.push("Solana pool lookup unavailable"); }
  } else {
    flags.push("No Solana mint on CoinGecko for this coin — onchain checks skipped");
  }

  // Step 4: trending context.
  try {
    const trend: any = await cg("/search/trending", {}, 300);
    const names = (trend?.coins ?? []).map((c: any) => c.item?.symbol?.toUpperCase());
    if (symbol && names.includes(symbol)) flags.push(`${symbol} is on CoinGecko trending right now — attention is elevated`);
  } catch { /* optional */ }

  risk = Math.min(100, risk);
  const verdict = risk >= 50 ? "HIGH RISK — multiple red flags; size accordingly or skip."
    : risk >= 25 ? "CAUTION — tradable, but respect the flags below."
    : "NO MAJOR FLAGS from live data — still do your own research.";

  return {
    title: `${name}${symbol ? ` (${symbol})` : ""} — due-diligence memo`,
    verdict, riskScore: risk, claims, flags, steps,
    generatedAt: new Date().toISOString(),
  };
}
