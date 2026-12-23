import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { AlertMetric, ChartRange, MachineKey } from "./types";

export function useStatus() {
  return useQuery({
    queryKey: ["status"],
    queryFn: api.status,
    refetchInterval: (query) => (query.state.data?.api_online ? 30000 : 5000),
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: api.settings,
    staleTime: 60000,
  });
}

export function useTracked() {
  return useQuery({
    queryKey: ["tracked"],
    queryFn: async () => (await api.tracked()).tracked,
    refetchInterval: 60000,
  });
}

export function usePrices(chartIds: number[], range: ChartRange, maKeys: string[]) {
  return useQuery({
    queryKey: ["prices", chartIds, range, maKeys],
    queryFn: async () => {
      if (!chartIds.length) return [];
      const single = chartIds.length === 1;
      const ma = single ? maKeys : [];
      return Promise.all(chartIds.map((id) => api.prices(id, range, ma)));
    },
    enabled: chartIds.length > 0,
    refetchInterval: 120000,
  });
}

export function useStats(itemId: number | null) {
  return useQuery({
    queryKey: ["stats", itemId],
    queryFn: () => (itemId ? api.stats(itemId) : null),
    enabled: !!itemId,
    refetchInterval: 120000,
  });
}

export function useTrend(itemId: number | null) {
  return useQuery({
    queryKey: ["trend", itemId],
    queryFn: () => (itemId ? api.trend(itemId) : null),
    enabled: !!itemId,
    refetchInterval: 120000,
  });
}

export function useMovers(period: string, limit = 15) {
  return useQuery({
    queryKey: ["movers", period, limit],
    queryFn: () => api.movers(period, limit),
    refetchInterval: 120000,
  });
}

export function useCollectNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.collectNow,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["status"] });
    },
  });
}

export function useTrackItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.track,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracked"] }),
  });
}

export function useUntrackItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.untrack,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracked"] }),
  });
}

export function useFavoriteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, fav }: { id: number; fav: boolean }) => api.favorite(id, fav),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracked"] }),
  });
}

export function useSetGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, group }: { id: number; group: string }) => api.setGroup(id, group),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracked"] }),
  });
}

export function useDeleteGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteGroup,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracked"] }),
  });
}

export function usePortfolio(account?: string) {
  return useQuery({
    queryKey: ["portfolio", account || "__ALL__"],
    queryFn: () => api.portfolio(account),
    refetchInterval: 120000,
  });
}

export function usePortfolioAnalytics(account?: string) {
  return useQuery({
    queryKey: ["portfolio", "analytics", account || "__ALL__"],
    queryFn: () => api.portfolioAnalytics(account),
    refetchInterval: 120000,
  });
}

export function useAddPortfolioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.addPortfolioItem,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["portfolio"] }),
  });
}

export function useClosePortfolioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.closePortfolioItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portfolio"] });
      qc.invalidateQueries({ queryKey: ["flip_history"] });
    },
  });
}

export function useDeletePortfolioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deletePortfolioItem,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["portfolio"] }),
  });
}

export function useFlipHistory(account?: string) {
  return useQuery({
    queryKey: ["flip_history", account || "__ALL__"],
    queryFn: () => api.flipHistory(account),
    refetchInterval: 120000,
  });
}

export function useAddFlipHistory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.addFlipHistory,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flip_history"] });
      qc.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });
}

export function useDeleteFlipHistory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteFlipHistory,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flip_history"] });
      qc.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });
}

export function useGeAccounts() {
  return useQuery({
    queryKey: ["ge_accounts"],
    queryFn: async () => (await api.geAccounts()).accounts,
    staleTime: 60000,
  });
}

export function useAddGeAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.addGeAccount,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ge_accounts"] }),
  });
}

export function useDeleteGeAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteGeAccount,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ge_accounts"] });
      qc.invalidateQueries({ queryKey: ["ge_slots"] });
    },
  });
}

export function useGeSlots(account = "Main") {
  return useQuery({
    queryKey: ["ge_slots", account],
    queryFn: async () => (await api.geSlots(account)).slots,
    refetchInterval: 30000,
  });
}

export function useUpsertGeSlot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      slot_index: number;
      item_id: number;
      offer_type: "buy" | "sell";
      target_price: number;
      quantity: number;
      filled_qty?: number;
      buy_cost_ref?: number | null;
      reset_timer?: boolean;
      notes?: string | null;
      account_name?: string;
    }) => {
      const { slot_index, account_name, ...body } = data;
      return api.upsertGeSlot(slot_index, { ...body, account_name }, account_name || "Main");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ge_slots"] });
      qc.invalidateQueries({ queryKey: ["ge_accounts"] });
    },
  });
}

export function useCompleteGeSlot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      slot_index: number;
      sell_price?: number;
      quantity?: number;
      action?: "portfolio" | "flip" | "auto";
      account_name?: string;
    }) => {
      const { slot_index, account_name, ...body } = data;
      return api.completeGeSlot(slot_index, body, account_name || "Main");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ge_slots"] });
      qc.invalidateQueries({ queryKey: ["portfolio"] });
      qc.invalidateQueries({ queryKey: ["flip_history"] });
    },
  });
}

export function useClearGeSlot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: number | { slot_index: number; account_name?: string }) => {
      if (typeof data === "number") return api.clearGeSlot(data, "Main");
      return api.clearGeSlot(data.slot_index, data.account_name || "Main");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ge_slots"] }),
  });
}

export function useRecipes() {
  return useQuery({
    queryKey: ["recipes"],
    queryFn: async () => (await api.recipes()).recipes,
    refetchInterval: 120000,
  });
}

export function useCreateRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createRecipe,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["recipes"] }),
  });
}

export function useDeleteRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteRecipe,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["recipes"] }),
  });
}

export function useAlerts() {
  return useQuery({
    queryKey: ["alerts"],
    queryFn: async () => (await api.alerts()).alerts,
    refetchInterval: 60000,
  });
}

export function useAlertEvents() {
  return useQuery({
    queryKey: ["alert_events"],
    queryFn: api.alertEvents,
    refetchInterval: 60000,
  });
}

export function useMarkAlertEventsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.markAlertEventsRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alert_events"] }),
  });
}

export function useClearAlertEvents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.clearAlertEvents,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alert_events"] }),
  });
}

export function useCreateAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      item_id: number;
      condition: string;
      threshold_price: number;
      metric?: AlertMetric;
      cooldown_minutes?: number;
    }) => api.createAlert(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
  });
}

export function useUpdateAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      api.updateAlert(id, active),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
  });
}

export function useDeleteAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteAlert,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
  });
}

export function useFlipScanner(params: {
  minPrice: number;
  maxPrice: number | null;
  minVolume: number;
  members: boolean | null;
  sortBy: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ["scanner", "flips", params],
    queryFn: async () => (await api.scanFlips(params)).items,
    enabled: params.enabled ?? true,
    refetchInterval: 120000,
  });
}

export function useAlchScanner(params: {
  minVolume: number;
  members: boolean | null;
  sortBy: string;
  mode: "manual" | "machine";
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ["scanner", "alch", params],
    queryFn: () => api.scanAlch(params),
    enabled: params.enabled ?? true,
    refetchInterval: 120000,
  });
}

export function useRecipeScanner(params: {
  executionMode: "patient" | "instant";
  minVolume: number;
  sortBy: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ["scanner", "recipes", params],
    queryFn: async () => (await api.scanRecipes(params)).items,
    enabled: params.enabled ?? true,
    refetchInterval: 120000,
  });
}

export function useDecantScanner(params: {
  executionMode: "patient" | "instant";
  targetType: "all" | "vial4" | "flask6";
  minVolume: number;
  sortBy: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ["scanner", "decant", params],
    queryFn: async () => (await api.scanDecant(params)).items,
    enabled: params.enabled ?? true,
    refetchInterval: 120000,
  });
}

export function useShopRunsScanner(params: {
  executionMode: "instant" | "patient";
  category?: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ["scanner", "shops", params],
    queryFn: () => api.scanShops(params),
    enabled: params.enabled ?? true,
    refetchInterval: 120000,
  });
}

export function useMachineScanner(params: {
  machine: MachineKey;
  executionMode: "patient" | "instant";
  minVolume: number;
  sortBy: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ["scanner", "machines", params],
    queryFn: () => api.scanMachines(params),
    enabled: params.enabled ?? true,
    refetchInterval: 120000,
  });
}
