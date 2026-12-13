/**
 * CoinGecko API client — SERVER ONLY.
 *
 * The API key lives in COINGECKO_API_KEY (or .coingecko-key during local dev)
 * and must never be shipped to the browser. All browser calls go through the
 * proxy routes in app/api/cg/*.
 *
 * Modes:
 *  - With a Pro/Analyst key: everything goes to pro-api.coingecko.com.
 *  - Keyless: coins endpoints use the public api.coingecko.com (works without
 *    a key). Most onchain endpoints return 401 without a key, so onchain
 *    calls fall back to the public GeckoTerminal API (api.geckoterminal.com),
 *    which is the same CoinGecko onchain API surface with identical response
 *    shapes. Endpoints that exist only on paid plans (e.g. megafilter) throw
 *    a CgError with needsKey=true so the UI can degrade honestly.
 */
import type {
  CgCategory,
  CgGlobal,
  CgList,
  CgPool,
  CgTokenInfo,
  CgTrade,
  OhlcvResponse,
} from "./types";

const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_BASE = "https://api.coingecko.com/api/v3";
const GT_BASE = "https://api.geckoterminal.com/api/v2";

export class CgError extends Error {
  status: number;
  needsKey: boolean;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.needsKey = status === 401 || status === 403;
  }
}

function apiKey(): string | undefined {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY;
  try {
    // Local-dev convenience: key file kept out of git (see .gitignore).
    const fs = require("fs") as typeof import("fs");
    const path = require("path") as typeof import("path");
    const f = path.join(process.cwd(), ".coingecko-key");
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim() || undefined;
  } catch {
    /* ignore */
  }
  return undefined;
}

export function hasApiKey(): boolean {
  return apiKey() !== undefined;
}

type Params = Record<string, string | number | boolean | undefined>;

function qs(params: Params): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined);
  if (!entries.length) return "";
  return `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}`;
}

async function fetchJson<T>(
  url: string,
  headers: Record<string, string>,
  revalidateSeconds: number,
): Promise<T> {
  const res = await fetch(url, {
    headers: { accept: "application/json", ...headers },
    next: { revalidate: revalidateSeconds },
  });
  if (!res.ok) {
    let msg = `CoinGecko ${res.status}`;
    try {
      const body = (await res.json()) as {
        status?: { error_message?: string };
        error?: string;
      };
      msg = body?.status?.error_message || body?.error || msg;
    } catch {
      /* keep default */
    }
    throw new CgError(res.status, msg);
  }
  return (await res.json()) as T;
}

/** Coins/markets endpoints (categories, global, ...). */
export async function cg<T = unknown>(
  path: string,
  params: Params = {},
  revalidateSeconds = 120,
): Promise<T> {
  const key = apiKey();
  const url = `${key ? PRO_BASE : PUBLIC_BASE}${path}${qs(params)}`;
  return fetchJson<T>(
    url,
    key ? { "x-cg-pro-api-key": key } : {},
    revalidateSeconds,
  );
}

/**
 * Onchain endpoints. `path` is the GeckoTerminal-style path, e.g.
 * "/networks/solana/new_pools". With a key it is served from the Pro API
 * under /onchain; keyless it tries the public CoinGecko API first and falls
 * back to the public GeckoTerminal API on 401/403/429.
 */
export async function onchain<T = unknown>(
  path: string,
  params: Params = {},
  revalidateSeconds = 60,
): Promise<T> {
  const key = apiKey();
  if (key) {
    return fetchJson<T>(
      `${PRO_BASE}/onchain${path}${qs(params)}`,
      { "x-cg-pro-api-key": key },
      revalidateSeconds,
    );
  }
  try {
    return await fetchJson<T>(
      `${PUBLIC_BASE}/onchain${path}${qs(params)}`,
      {},
      revalidateSeconds,
    );
  } catch (e) {
    if (
      e instanceof CgError &&
      (e.status === 401 || e.status === 403 || e.status === 429)
    ) {
      return fetchJson<T>(`${GT_BASE}${path}${qs(params)}`, {}, revalidateSeconds);
    }
    throw e;
  }
}

const INCLUDE = "base_token,quote_token,dex";

/** Newest Solana pools (works keyless). */
export function getNewPools(page = 1, revalidateSeconds = 60) {
  return onchain<CgList<CgPool>>(
    "/networks/solana/new_pools",
    { include: INCLUDE, page },
    revalidateSeconds,
  );
}

/** Trending Solana pools (keyless via GeckoTerminal fallback). */
export function getTrendingPools(revalidateSeconds = 120) {
  return onchain<CgList<CgPool>>(
    "/networks/solana/trending_pools",
    { include: INCLUDE },
    revalidateSeconds,
  );
}

/** Megafilter — paid plans only. Throws CgError(needsKey) when keyless. */
export function getMegafilter(
  params: Params = {},
  revalidateSeconds = 60,
) {
  if (!hasApiKey()) {
    throw new CgError(
      401,
      "Megafilter requires a CoinGecko API key (paid plans).",
    );
  }
  return onchain<CgList<CgPool>>(
    "/networks/solana/pools/megafilter",
    { include: INCLUDE, sort: "pool_created_at_desc", page: 1, ...params },
    revalidateSeconds,
  );
}

/** Token info: holders, supply, security flags (when the API provides them). */
export function getTokenInfo(address: string, revalidateSeconds = 300) {
  return onchain<{ data: CgTokenInfo }>(
    `/networks/solana/tokens/${address}/info`,
    {},
    revalidateSeconds,
  );
}

/** All pools for a token, best liquidity first as returned by the API. */
export function getTokenPools(address: string, revalidateSeconds = 120) {
  return onchain<CgList<CgPool>>(
    `/networks/solana/tokens/${address}/pools`,
    { include: INCLUDE },
    revalidateSeconds,
  );
}

/** OHLCV for one pool. timeframe: minute | hour | day. */
export function getPoolOhlcv(
  poolAddress: string,
  timeframe: "minute" | "hour" | "day" = "hour",
  aggregate = 1,
  limit = 100,
  revalidateSeconds = 60,
) {
  return onchain<OhlcvResponse>(
    `/networks/solana/pools/${poolAddress}/ohlcv/${timeframe}`,
    { aggregate, limit, currency: "usd" },
    revalidateSeconds,
  );
}

/** Recent trades for one pool. */
export function getPoolTrades(poolAddress: string, revalidateSeconds = 30) {
  return onchain<CgList<CgTrade>>(
    `/networks/solana/pools/${poolAddress}/trades`,
    {},
    revalidateSeconds,
  );
}

/** Coin categories with market data (narrative panel; market-wide). */
export function getCategories(revalidateSeconds = 600) {
  return cg<CgCategory[]>("/coins/categories", {}, revalidateSeconds);
}

/** Global market context for the header strip. */
export function getGlobal(revalidateSeconds = 300) {
  return cg<CgGlobal>("/global", {}, revalidateSeconds);
}

/** Simple token prices for a batch of Solana mint addresses. */
export function solanaTokenPrices(addresses: string[]) {
  return onchain(
    `/simple/networks/solana/token_price/${addresses.join(",")}`,
    { include_24hr_price_change: true },
    30,
  );
}
