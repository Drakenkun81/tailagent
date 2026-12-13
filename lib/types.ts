/**
 * Shared types for CoinGecko onchain (GeckoTerminal-style JSON:API) responses
 * and CoinGecko coins endpoints. Fields are optional/nullable where the API
 * is known to omit them — never assume a field exists.
 */

export type WindowKey = "m5" | "m15" | "m30" | "h1" | "h6" | "h24";
export type Windowed<T> = Partial<Record<WindowKey, T>>;

export interface TxWindow {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
}

export interface CgPool {
  id: string;
  type: "pool";
  attributes: {
    address: string;
    name: string;
    pool_created_at: string | null;
    base_token_price_usd: string | null;
    quote_token_price_usd: string | null;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    reserve_in_usd: string | null;
    volume_usd: Windowed<string>;
    price_change_percentage: Windowed<string>;
    transactions: Windowed<TxWindow>;
  };
  relationships?: {
    base_token?: { data: { id: string; type: string } };
    quote_token?: { data: { id: string; type: string } };
    dex?: { data: { id: string; type: string } };
  };
}

export interface CgIncluded {
  id: string;
  type: string;
  attributes?: {
    name?: string;
    symbol?: string;
    address?: string;
    image_url?: string;
    decimals?: number;
    [k: string]: unknown;
  };
}

export interface CgList<T> {
  data: T[];
  included?: CgIncluded[];
  links?: { next?: string };
  meta?: unknown;
}

export interface CgTokenInfo {
  id: string;
  type: "token";
  attributes: {
    address: string;
    name: string;
    symbol: string;
    decimals: number;
    image_url?: string | null;
    description?: string | null;
    websites?: string[];
    twitter_handle?: string | null;
    telegram_handle?: string | null;
    discord_url?: string | null;
    gt_score?: number | null;
    gt_verified?: boolean;
    is_honeypot?: boolean | null;
    mint_authority?: string | null;
    freeze_authority?: string | null;
    developer_address?: string | null;
    developer_holding_percentage?: number | null;
    holders?: {
      count?: number | null;
      distribution_percentage?: {
        top_10?: number | null;
        top_25?: number | null;
        top_50?: number | null;
        top_100?: number | null;
        others?: number | null;
      } | null;
      last_updated?: string | null;
    } | null;
    launchpad_details?: {
      graduation_percentage?: number | null;
      completed?: boolean;
      completed_at?: string | null;
      migrated_destination_pool_address?: string | null;
    } | null;
    categories?: string[];
    [k: string]: unknown;
  };
}

export interface CgTrade {
  id: string;
  type: "trade";
  attributes: {
    kind: "buy" | "sell";
    block_timestamp: string;
    tx_hash: string;
    tx_from_address: string;
    from_token_address: string;
    to_token_address: string;
    from_token_amount: string;
    to_token_amount: string;
    price_from_in_usd: string | null;
    price_to_in_usd: string | null;
    volume_in_usd: string | null;
    is_anomalous?: boolean;
  };
}

export interface OhlcvResponse {
  data: {
    attributes: {
      ohlcv_list: Array<[number, number, number, number, number, number]>;
    };
  };
}

export interface CgCategory {
  id: string;
  name: string;
  market_cap: number | null;
  market_cap_change_24h: number | null;
  volume_24h?: number | null;
  updated_at?: string;
}

export interface CgGlobal {
  data: {
    total_market_cap: { usd: number };
    total_volume: { usd: number };
    market_cap_change_percentage_24h_usd: number;
    active_cryptocurrencies: number;
  };
}
