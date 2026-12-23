import type {
  AlchScannerItem,
  Alert,
  AlertEventsResponse,
  AlertMetric,
  ArbitrageRecipeItem,
  ChartRange,
  DecantScannerItem,
  FlipHistoryResponse,
  FlipScannerItem,
  GeSlot,
  InventionMachineResponse,
  ItemStats,
  MachineKey,
  MoversResponse,
  PortfolioAnalyticsResponse,
  PortfolioStats,
  PriceSeries,
  Recipe,
  RecipeTemplateResponse,
  SearchResult,
  Settings,
  ShopRunsResponse,
  StatusInfo,
  TrackedItem,
  TrendInfo,
  UpdateCheckResult,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {}
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  search: (q: string, limit = 25) =>
    request<{ query: string; results: SearchResult[] }>(
      `/api/items/search?q=${encodeURIComponent(q)}&limit=${limit}`
    ),
  tracked: () => request<{ tracked: TrackedItem[] }>("/api/tracked"),
  track: (item_id: number) =>
    request<{ item_id: number; added: boolean }>("/api/tracked", {
      method: "POST",
      body: JSON.stringify({ item_id }),
    }),
  untrack: (item_id: number) =>
    request<{ item_id: number; removed: boolean }>(`/api/tracked/${item_id}`, {
      method: "DELETE",
    }),
  favorite: (item_id: number, favorite: boolean) =>
    request(`/api/tracked/${item_id}/favorite`, {
      method: "PUT",
      body: JSON.stringify({ favorite }),
    }),
  setGroup: (item_id: number, group: string) =>
    request(`/api/tracked/${item_id}/group`, {
      method: "PUT",
      body: JSON.stringify({ group }),
    }),
  deleteGroup: (group: string) =>
    request(`/api/tracked/groups/${encodeURIComponent(group)}`, {
      method: "DELETE",
    }),
  prices: (item_id: number, range: ChartRange, ma: string[] = []) =>
    request<PriceSeries>(
      `/api/prices/${item_id}?range=${range}` +
        (ma.length ? `&ma=${encodeURIComponent(ma.join(","))}` : "")
    ),
  stats: (item_id: number) => request<ItemStats>(`/api/stats/${item_id}`),
  trend: (item_id: number) => request<TrendInfo>(`/api/trends/${item_id}`),
  movers: (period: string, limit = 15) =>
    request<MoversResponse>(`/api/movers?period=${period}&limit=${limit}`),
  status: () => request<StatusInfo>("/api/status"),
  settings: () => request<Settings>("/api/settings"),
  updateSettings: (patch: Partial<Settings>) =>
    request<Settings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  testWebhook: (discord_webhook_url: string) =>
    request<{ ok: boolean }>("/api/settings/test-webhook", {
      method: "POST",
      body: JSON.stringify({ discord_webhook_url }),
    }),
  portfolio: (account?: string) => {
    const qs = account && account !== "__ALL__" ? `?account=${encodeURIComponent(account)}` : "";
    return request<PortfolioStats>(`/api/portfolio${qs}`);
  },
  addPortfolioItem: (data: {
    item_id: number;
    quantity: number;
    buy_price_per_item: number;
    account_name?: string;
  }) =>
    request<{ status: string; id: number }>("/api/portfolio", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  closePortfolioItem: (data: {
    port_id: number;
    sell_price_per_item: number;
    quantity_sold?: number;
    notes?: string;
  }) =>
    request<{ status: string; net_profit: number }>(`/api/portfolio/${data.port_id}/close`, {
      method: "POST",
      body: JSON.stringify({
        sell_price_per_item: data.sell_price_per_item,
        quantity_sold: data.quantity_sold,
        notes: data.notes,
      }),
    }),
  deletePortfolioItem: (id: number) =>
    request(`/api/portfolio/${id}`, { method: "DELETE" }),
  flipHistory: (account?: string) => {
    const qs = account && account !== "__ALL__" ? `?account=${encodeURIComponent(account)}` : "";
    return request<FlipHistoryResponse>(`/api/portfolio/history${qs}`);
  },
  addFlipHistory: (data: {
    item_id: number;
    quantity: number;
    buy_price: number;
    sell_price: number;
    notes?: string;
    account_name?: string;
  }) =>
    request("/api/portfolio/history", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  deleteFlipHistory: (id: number) =>
    request(`/api/portfolio/history/${id}`, { method: "DELETE" }),
  portfolioAnalytics: (account?: string) => {
    const qs = account && account !== "__ALL__" ? `?account=${encodeURIComponent(account)}` : "";
    return request<PortfolioAnalyticsResponse>(`/api/portfolio/analytics${qs}`);
  },
  portfolioExportUrl: (kind: "flips" | "holdings", account?: string) => {
    const qs = new URLSearchParams({ kind });
    if (account && account !== "__ALL__") qs.set("account", account);
    return `/api/portfolio/export?${qs.toString()}`;
  },
  geAccounts: () => request<{ accounts: string[] }>("/api/ge-slots/accounts"),
  addGeAccount: (name: string) =>
    request<{ status: string; accounts: string[] }>("/api/ge-slots/accounts", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  deleteGeAccount: (name: string) =>
    request<{ status: string; accounts: string[] }>(
      `/api/ge-slots/accounts/${encodeURIComponent(name)}`,
      { method: "DELETE" }
    ),
  geSlots: (account = "Main") =>
    request<{ account: string; slots: GeSlot[] }>(
      `/api/ge-slots?account=${encodeURIComponent(account)}`
    ),
  upsertGeSlot: (
    slot_index: number,
    body: {
      item_id: number;
      offer_type: "buy" | "sell";
      target_price: number;
      quantity: number;
      filled_qty?: number;
      buy_cost_ref?: number | null;
      reset_timer?: boolean;
      notes?: string | null;
      account_name?: string;
    },
    account = "Main"
  ) =>
    request(`/api/ge-slots/${slot_index}?account=${encodeURIComponent(account)}`, {
      method: "PUT",
      body: JSON.stringify({ ...body, account_name: body.account_name || account }),
    }),
  completeGeSlot: (
    slot_index: number,
    body: { sell_price?: number; quantity?: number; action?: "portfolio" | "flip" | "auto" },
    account = "Main"
  ) =>
    request(`/api/ge-slots/${slot_index}/complete?account=${encodeURIComponent(account)}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  clearGeSlot: (slot_index: number, account = "Main") =>
    request(`/api/ge-slots/${slot_index}?account=${encodeURIComponent(account)}`, {
      method: "DELETE",
    }),
  recipes: () => request<{ recipes: Recipe[] }>("/api/recipes"),
  recipeTemplate: (item_id: number) =>
    request<RecipeTemplateResponse>(`/api/recipes/catalog/${item_id}`),
  createRecipe: (data: {
    name: string;
    output_item_id: number;
    output_qty: number;
    ingredients: { item_id: number; qty: number }[];
  }) =>
    request("/api/recipes", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  deleteRecipe: (id: number) => request(`/api/recipes/${id}`, { method: "DELETE" }),
  alerts: () => request<{ alerts: Alert[] }>("/api/alerts"),
  createAlert: (data: {
    item_id: number;
    condition: string;
    threshold_price: number;
    metric?: AlertMetric;
    cooldown_minutes?: number;
  }) =>
    request("/api/alerts", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateAlert: (id: number, active: boolean) =>
    request(`/api/alerts/${id}`, {
      method: "PUT",
      body: JSON.stringify({ active }),
    }),
  deleteAlert: (id: number) => request(`/api/alerts/${id}`, { method: "DELETE" }),
  alertEvents: () => request<AlertEventsResponse>("/api/alerts/events"),
  markAlertEventsRead: () =>
    request<{ status: string; marked_read: number }>("/api/alerts/events/read", {
      method: "POST",
    }),
  clearAlertEvents: () =>
    request<{ status: string; deleted: number }>("/api/alerts/events", {
      method: "DELETE",
    }),
  scanFlips: (params: {
    minPrice: number;
    maxPrice: number | null;
    minVolume: number;
    members: boolean | null;
    sortBy: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    qs.set("min_price", String(params.minPrice));
    if (params.maxPrice) qs.set("max_price", String(params.maxPrice));
    if (params.minVolume) qs.set("min_volume", String(params.minVolume));
    if (params.members !== null) qs.set("members", String(params.members));
    qs.set("sort_by", params.sortBy);
    qs.set("limit", String(params.limit ?? 80));
    return request<{ items: FlipScannerItem[]; count: number }>(`/api/scanner/flips?${qs.toString()}`);
  },
  scanAlch: (params: {
    minVolume: number;
    members: boolean | null;
    sortBy: string;
    mode: "manual" | "machine";
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.minVolume) qs.set("min_volume", String(params.minVolume));
    if (params.members !== null) qs.set("members", String(params.members));
    qs.set("sort_by", params.sortBy);
    qs.set("mode", params.mode);
    qs.set("limit", String(params.limit ?? 80));
    return request<{
      mode: string;
      nature_rune_price: number;
      fire_rune_price: number;
      divine_charge_price: number;
      cast_cost: number;
      items: AlchScannerItem[];
    }>(`/api/scanner/alch?${qs.toString()}`);
  },
  scanRecipes: (params: {
    executionMode: "patient" | "instant";
    minVolume: number;
    sortBy: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    qs.set("execution_mode", params.executionMode);
    if (params.minVolume) qs.set("min_volume", String(params.minVolume));
    qs.set("sort_by", params.sortBy);
    qs.set("limit", String(params.limit ?? 80));
    return request<{ items: ArbitrageRecipeItem[]; count: number }>(
      `/api/scanner/recipes?${qs.toString()}`
    );
  },
  scanDecant: (params: {
    executionMode: "patient" | "instant";
    targetType: "all" | "vial4" | "flask6";
    minVolume: number;
    sortBy: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    qs.set("execution_mode", params.executionMode);
    qs.set("target_type", params.targetType);
    if (params.minVolume) qs.set("min_volume", String(params.minVolume));
    qs.set("sort_by", params.sortBy);
    qs.set("limit", String(params.limit ?? 80));
    return request<{ items: DecantScannerItem[]; count: number }>(
      `/api/scanner/decant?${qs.toString()}`
    );
  },
  scanShops: (params: {
    executionMode: "instant" | "patient";
    category?: string;
  }) => {
    const qs = new URLSearchParams();
    qs.set("execution_mode", params.executionMode);
    if (params.category && params.category !== "all") qs.set("category", params.category);
    return request<ShopRunsResponse>(`/api/scanner/shops?${qs.toString()}`);
  },
  scanMachines: (params: {
    machine: MachineKey;
    executionMode: "patient" | "instant";
    minVolume: number;
    sortBy: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    qs.set("machine", params.machine);
    qs.set("execution_mode", params.executionMode);
    if (params.minVolume) qs.set("min_volume", String(params.minVolume));
    qs.set("sort_by", params.sortBy);
    qs.set("limit", String(params.limit ?? 60));
    return request<InventionMachineResponse>(`/api/scanner/machines?${qs.toString()}`);
  },
  exportWorkspace: () => request<Record<string, unknown>>("/api/backup/export"),
  importWorkspace: (payload: Record<string, unknown>) =>
    request<{ status: string; restored: Record<string, number> }>("/api/backup/import", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  collectNow: () =>
    request<{ triggered: boolean; reason?: string }>("/api/status/collect-now", {
      method: "POST",
    }),
  exportUrl: (item_id: number, format: "csv" | "json", range: ChartRange) =>
    `/api/export/${item_id}?format=${format}&range=${range}`,
  checkUpdates: () => request<UpdateCheckResult>("/api/updater/check"),
  applyUpdate: (payload: {
    download_url: string;
    checksum_url?: string | null;
    asset_name?: string | null;
  }) =>
    request<{ ok: boolean; applied: boolean; started: boolean; message: string }>(
      "/api/updater/apply",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
};
