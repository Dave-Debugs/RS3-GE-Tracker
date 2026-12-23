export type DealTier = "S" | "A" | "B" | "C";
export type WorkspaceTab = "dashboard" | "scanner" | "radar" | "portfolio" | "recipes";
export type SubChartMode = "none" | "volume" | "rsi" | "spread";
export type ChartStyle = "line" | "candles";

export interface SearchResult {
  item_id: number;
  name: string;
  description: string | null;
  members: boolean;
  icon_url: string | null;
  buy_limit: number | null;
  current_price: number | null;
  buy_price: number | null;
  sell_price: number | null;
}

export interface TrackedItem {
  item_id: number;
  name: string;
  icon_url: string | null;
  description?: string | null;
  members: boolean;
  buy_limit?: number | null;
  highalch?: number | null;
  favorite: boolean;
  current_price: number | null;
  buy_price: number | null;
  sell_price: number | null;
  margin: number | null;
  tax: number | null;
  net_profit: number | null;
  roi_pct?: number | null;
  limit_profit_4h?: number | null;
  change_24h: number | null;
  change_7d: number | null;
  trend: string;
  volume_24h: number;
  est_fill_hours?: number | null;
  liquidity_score?: number;
  liquidity_rating?: "High" | "Medium" | "Low";
  deal_score?: number;
  deal_tier?: DealTier;
  sparkline?: number[];
  last_updated: number | null;
  backfilled: boolean;
  group_name: string;
}

export interface FlipScannerItem {
  item_id: number;
  name: string;
  icon: string | null;
  icon_url: string | null;
  wiki_url: string;
  description: string | null;
  members: boolean;
  buy_limit: number | null;
  highalch: number | null;
  buy_price: number;
  sell_price: number;
  margin: number;
  tax: number;
  net_profit: number;
  roi_pct: number;
  limit_profit_4h: number;
  volume_24h: number;
  est_fill_hours?: number | null;
  liquidity_score?: number;
  liquidity_rating?: "High" | "Medium" | "Low";
  deal_score?: number;
  deal_tier?: DealTier;
  last_updated: number | null;
}

export interface AlchScannerItem {
  item_id: number;
  name: string;
  icon: string | null;
  icon_url: string | null;
  wiki_url: string;
  description: string | null;
  members: boolean;
  buy_limit: number | null;
  highalch: number;
  buy_price: number;
  sell_price: number;
  nature_rune_price: number;
  cast_cost?: number;
  net_profit: number;
  roi_pct: number;
  limit_profit_4h: number;
  machine_profit_24h?: number;
  volume_24h: number;
  est_fill_hours?: number | null;
  liquidity_score?: number;
  liquidity_rating?: "High" | "Medium" | "Low";
  deal_score?: number;
  deal_tier?: DealTier;
  last_updated: number | null;
}

export interface ArbitrageIngredient {
  item_id: number;
  name: string;
  icon: string | null;
  icon_url: string | null;
  wiki_url: string;
  qty: number;
  unit_cost: number;
  buy_limit: number | null;
}

export interface ArbitrageRecipeItem {
  output_item_id: number;
  name: string;
  icon: string | null;
  icon_url: string | null;
  wiki_url: string;
  description: string | null;
  members: boolean;
  buy_limit: number | null;
  output_price: number;
  total_cost: number;
  tax: number;
  net_profit: number;
  roi_pct: number;
  max_crafts_4h: number;
  limit_profit_4h: number;
  volume_24h: number;
  est_fill_hours?: number | null;
  liquidity_score?: number;
  liquidity_rating?: "High" | "Medium" | "Low";
  deal_score?: number;
  deal_tier?: DealTier;
  execution_mode: "patient" | "instant";
  ingredients: ArbitrageIngredient[];
}

export interface DecantScannerItem {
  source_item_id: number;
  source_name: string;
  source_icon_url: string | null;
  source_dose: number;
  source_unit_cost: number;
  source_buy_limit: number | null;
  inputs_per_output: number;
  flask_cost: number;
  target_item_id: number;
  target_name: string;
  target_icon_url: string | null;
  target_dose: number;
  target_type: "vial4" | "flask6";
  members: boolean;
  input_cost: number;
  output_price: number;
  tax: number;
  net_profit: number;
  roi_pct: number;
  max_outputs_4h: number;
  limit_profit_4h: number;
  volume_24h: number;
  source_volume_24h: number;
  est_fill_hours?: number | null;
  liquidity_score?: number;
  liquidity_rating?: "High" | "Medium" | "Low";
  deal_score?: number;
  deal_tier?: DealTier;
  execution_mode: "patient" | "instant";
  wiki_url: string;
}

export interface ShopRunItem {
  id: string;
  item_id: number;
  name: string;
  icon_url: string | null;
  wiki_url: string;
  category: string;
  shops: string;
  est_minutes: number;
  shop_price: number;
  ge_price: number;
  tax_per_item: number;
  net_unit_profit: number;
  daily_qty: number;
  daily_cost: number;
  daily_tax: number;
  daily_net_profit: number;
  roi_pct: number;
  gp_per_hour_est: number;
  volume_24h: number;
  members: boolean;
  buy_limit: number | null;
}

export interface ShopRunsResponse {
  execution_mode: "instant" | "patient";
  total_daily_profit: number;
  total_daily_cost: number;
  profitable_count: number;
  items: ShopRunItem[];
  count: number;
}

export type MachineKey = "alcher" | "plank" | "tanner" | "potion";

export interface InventionMachineItem {
  item_id: number;
  name: string;
  icon_url: string | null;
  input_item_id: number;
  input_name: string;
  input_icon_url: string | null;
  input_label: string;
  input_cost: number;
  extra_cost: number;
  output_price: number;
  tax: number;
  net_profit: number;
  roi_pct: number;
  hourly_profit: number;
  daily_profit_24h: number;
  volume_24h: number;
  buy_limit: number | null;
  members: boolean;
  est_fill_hours?: number | null;
  liquidity_score?: number;
  liquidity_rating?: "High" | "Medium" | "Low";
  deal_score?: number;
  deal_tier?: DealTier;
  wiki_url: string;
}

export interface InventionMachineResponse {
  machine: MachineKey;
  machine_name: string;
  units_per_hour: number;
  units_per_day: number;
  charges_per_day: number;
  divine_charge_price: number;
  charge_cost_per_unit: number;
  nature_rune_price?: number;
  fire_rune_price?: number;
  items: InventionMachineItem[];
  count: number;
}

export interface PricePoint {
  timestamp: number;
  high_price: number | null;
  low_price: number | null;
  average_price: number | null;
  volume: number;
}

export interface BollingerPoint {
  timestamp: number;
  middle: number;
  upper: number;
  lower: number;
}

export interface SpreadPoint {
  timestamp: number;
  gross: number;
  net: number;
}

export interface PriceSeries {
  item_id: number;
  name: string;
  range: string;
  vwap?: number | null;
  points: PricePoint[];
  moving_averages: Record<string, { timestamp: number; value: number }[]>;
  bollinger_bands?: BollingerPoint[];
  rsi_14?: { timestamp: number; value: number }[];
  net_spread?: SpreadPoint[];
}

export interface ItemStats {
  item_id: number;
  current_price: number | null;
  change_24h: number | null;
  change_7d: number | null;
  high_7d: number | null;
  low_7d: number | null;
  average_7d: number | null;
  median_7d: number | null;
  vwap_7d?: number | null;
  volatility_7d: number | null;
  rsi_14?: number | null;
  range_position_pct?: number | null;
  price_zscore?: number;
  volume_zscore?: number;
  anomaly_label?: string | null;
  total_volume: number;
  points: number;
}

export interface TrendInfo {
  item_id: number;
  classification: string;
  slope_pct_per_day: number;
  short_ma: number | null;
  long_ma: number | null;
  momentum_pct: number;
  volatility_pct: number;
  r_squared: number;
  points_used: number;
}

export interface Mover {
  item_id: number;
  name: string;
  icon_url: string | null;
  current_price: number | null;
  previous_price?: number;
  change_pct?: number;
  volume_24h: number;
  gp_turnover_24h?: number;
}

export interface MoversResponse {
  period: string;
  gainers: Mover[];
  losers: Mover[];
  highest_volume: Mover[];
  most_valuable?: Mover[];
  flash_spreads?: FlipScannerItem[];
}

export interface StatusInfo {
  api_online: boolean;
  collector_running: boolean;
  last_update: number | null;
  next_update: number | null;
  last_run_ok: boolean;
  last_run_error: string | null;
  tracked_items: number;
  database_records: number;
  data_coverage_days: number;
  item_count: number;
  server_time: number;
}

export interface PortfolioItem {
  id: number;
  item_id: number;
  account_name?: string;
  name: string;
  icon: string | null;
  icon_url?: string | null;
  buy_limit?: number | null;
  quantity: number;
  buy_price_per_item: number;
  current_price: number | null;
  instant_sell_price?: number | null;
  tax_per_item?: number;
  net_sell_price?: number;
  break_even_price?: number;
  lot_tax?: number;
  lot_net_value?: number;
  lot_gross_profit?: number;
  lot_net_profit?: number;
}

export interface PortfolioStats {
  items: PortfolioItem[];
  total_cost: number;
  current_value: number;
  total_tax?: number;
  net_liquidation_value?: number;
  unrealized_profit: number;
  net_unrealized_profit?: number;
  realized_profit?: number;
  realized_count?: number;
}

export interface FlipHistoryRecord {
  id: number;
  item_id: number;
  account_name?: string;
  name?: string;
  icon?: string | null;
  icon_url?: string | null;
  quantity: number;
  buy_price: number;
  sell_price: number;
  tax_paid: number;
  net_profit: number;
  roi_pct: number;
  closed_at: number;
  notes?: string | null;
}

export interface FlipHistoryResponse {
  flips: FlipHistoryRecord[];
  total_realized_profit: number;
  total_tax_paid: number;
  trades_count: number;
  win_rate_pct: number;
}

export interface PortfolioAnalyticsResponse {
  equity_curve: {
    id: number;
    timestamp: number;
    item_id: number;
    name: string;
    net_profit: number;
    cumulative_profit: number;
  }[];
  daily_pnl: {
    day_ts: number;
    net_profit: number;
    tax_paid: number;
    trades: number;
  }[];
  top_items: {
    item_id: number;
    name: string;
    icon_url?: string | null;
    trades: number;
    wins: number;
    win_rate_pct: number;
    net_profit: number;
    tax_paid: number;
  }[];
  total_realized_profit: number;
  total_tax_paid: number;
  total_volume_gp: number;
  trades_count: number;
  win_rate_pct: number;
  profit_factor: number;
  avg_profit_per_trade: number;
  best_trade: { item_id: number; name: string; net_profit: number; closed_at: number } | null;
  worst_trade: { item_id: number; name: string; net_profit: number; closed_at: number } | null;
}

export interface GeSlot {
  account_name?: string;
  slot_index: number;
  empty: boolean;
  item_id?: number;
  name?: string;
  icon?: string | null;
  icon_url?: string | null;
  buy_limit?: number | null;
  offer_type?: "buy" | "sell";
  target_price?: number;
  buy_cost_ref?: number | null;
  quantity?: number;
  filled_qty?: number;
  started_at?: number;
  limit_started_at?: number;
  limit_reset_at?: number;
  limit_remaining_seconds?: number;
  alerted_reset?: boolean;
  market_buy?: number | null;
  market_sell?: number | null;
  notes?: string | null;
}

export interface RecipeIngredient {
  item_id: number;
  name: string;
  icon: string | null;
  icon_url?: string | null;
  description?: string | null;
  members?: boolean;
  buy_limit?: number | null;
  highalch?: number | null;
  input_buy_price: number | null;
  input_sell_price?: number | null;
  wiki_url?: string;
  qty: number;
}

export interface Recipe {
  id: number;
  name: string;
  output_item_id: number;
  output_name: string;
  output_icon: string | null;
  output_description?: string | null;
  output_members?: boolean;
  output_buy_limit?: number | null;
  output_highalch?: number | null;
  output_qty: number;
  output_sell_price: number | null;
  output_buy_price?: number | null;
  wiki_url?: string;
  cost: number;
  revenue: number;
  tax?: number;
  profit: number;
  patient_cost?: number;
  patient_revenue?: number;
  patient_tax?: number;
  patient_profit?: number;
  max_crafts_4h?: number | null;
  limit_profit_instant_4h?: number | null;
  limit_profit_patient_4h?: number | null;
  ingredients: RecipeIngredient[];
}

export interface RecipeTemplateResponse {
  output_item_id: number;
  found: boolean;
  ingredients: {
    item_id: number;
    qty: number;
    name: string;
    icon_url?: string | null;
    buy_limit?: number | null;
    high?: number | null;
    low?: number | null;
  }[];
}

export type AlertMetric = "either" | "high" | "low" | "net_margin" | "volume_24h";

export interface Alert {
  id: number;
  item_id: number;
  name?: string;
  icon_url?: string | null;
  condition: string;
  threshold_price: number;
  metric?: AlertMetric;
  cooldown_minutes?: number;
  active: boolean;
  last_triggered: number | null;
  current_price?: number | null;
  latest_high?: number | null;
  latest_low?: number | null;
  latest_net_margin?: number | null;
}

export interface AlertEvent {
  id: number;
  alert_id: number | null;
  event_type: "alert" | "slot_reset";
  item_id: number | null;
  item_name: string;
  icon_url?: string | null;
  title: string;
  message: string;
  triggered_at: number;
  read: number | boolean;
}

export interface AlertEventsResponse {
  events: AlertEvent[];
  unread_count: number;
}

export interface Settings {
  update_interval_minutes: string;
  theme: string;
  default_chart_range: string;
  show_item_tooltips?: string;
  sound_alerts?: string;
  user_agent: string;
  collector_autostart: string;
  discord_webhook_url?: string;
  database_path: string;
}

export interface UpdateCheckResult {
  update_available: boolean;
  current_version: string;
  latest_version?: string;
  tag_name?: string;
  download_url?: string | null;
  checksum_url?: string | null;
  asset_name?: string | null;
  release_url?: string;
  error?: string;
}

export type ChartRange = "1h" | "6h" | "24h" | "7d" | "14d" | "30d" | "90d" | "6m" | "1y";
export type ChartMode = "price" | "percent";
