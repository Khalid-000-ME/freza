"use client";

import { useQuery } from "@tanstack/react-query";
import { price } from "@/lib/format";
import { SourceBadge } from "./SourceBadge";

type PriceResponse = {
  assetId: string;
  price?: number;
  conf?: number;
  publishTime?: number;
  sourceKind?: "pyth" | "attested" | "api" | "simulated";
  currency?: string;
  usable?: boolean;
  rejectedReason?: string;
  error?: string;
};

export function usePrice(assetId: string | null) {
  return useQuery<PriceResponse>({
    queryKey: ["price", assetId],
    enabled: Boolean(assetId),
    refetchInterval: 10_000,
    queryFn: async () => {
      const res = await fetch(`/api/price?assetId=${assetId}`);
      return res.json();
    },
  });
}

/** Live spot, 10s poll. Shows an honest error rather than a stale or fake number. */
export function PriceTicker({ assetId }: { assetId: string }) {
  const { data, isLoading } = usePrice(assetId);

  if (isLoading) return <span className="text-sm text-slate-400">reading price…</span>;
  if (!data || data.error) {
    return (
      <span className="text-sm text-amber-300">
        No usable price: {data?.error ?? "source unavailable"}
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold">{price(data.price ?? 0, data.currency)}</span>
      {data.sourceKind ? <SourceBadge kind={data.sourceKind} /> : null}
      {data.usable === false ? (
        <span className="text-amber-300 text-xs">unusable: {data.rejectedReason}</span>
      ) : null}
    </span>
  );
}
