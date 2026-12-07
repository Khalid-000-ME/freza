import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAsset } from "@/config/assets";
import { Hash } from "@/components/Hash";
import { LockFlow, type FlowTerm } from "@/components/LockFlow";
import { loadProducts, onSale } from "@/lib/products";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  const products = await loadProducts();
  const product = products.find((p) => p.id === productId);
  return { title: product ? `Freeze ${product.label}` : "Freeze a fare" };
}

export default async function LockPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  const products = await loadProducts();
  const product = products.find((p) => p.id === productId);
  if (!product) notFound();

  const asset = requireAsset(product.assetId);
  const now = Math.floor(Date.now() / 1000);

  const terms: FlowTerm[] = products
    .filter((p) => p.assetId === product.assetId && onSale(p, now))
    .sort((a, b) => a.tenorDays - b.tenorDays)
    .map((p) => ({ id: p.id, tenorDays: p.tenorDays, expiryTs: p.expiryTs }));

  return (
    <main className="shell pt-28">
      <Link
        href="/lock"
        className="inline-flex items-center gap-1.5 text-xs text-dim hover:text-text"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All routes
      </Link>

      <h1 className="mt-4 font-display text-2xl font-medium">
        {product.label}
        {product.direction === "down" ? <span className="text-dim"> · drop protection</span> : null}
      </h1>

      <div className="mt-8">
        <LockFlow
          product={{
            id: product.id,
            assetId: product.assetId,
            label: product.label,
            direction: product.direction,
            priceCurrency: product.priceCurrency,
            sourceKind: product.sourceKind,
            maxSeats: asset.maxSeats,
            tenorDays: product.tenorDays,
            expiryTs: product.expiryTs,
            fare: product.spotAtCreation,
          }}
          terms={
            terms.length > 0
              ? terms
              : [{ id: product.id, tenorDays: product.tenorDays, expiryTs: product.expiryTs }]
          }
        />
      </div>

      {/* The markets behind this lock, each verifiable on the explorer. */}
      <section className="mt-10">
        <h2 className="label">The markets behind this lock</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="num w-full text-xs">
            <thead className="text-faint">
              <tr>
                <th>Step</th>
                <th>Pays if the fare is {product.direction === "down" ? "below" : "above"}</th>
                <th>Seeded</th>
                <th>Market</th>
              </tr>
            </thead>
            <tbody>
              {product.rungs.map((r) => (
                <tr key={r.index} className="border-t border-edge">
                  <td>{r.index + 1}</td>
                  <td className="font-mono">${r.strike.toFixed(2)}</td>
                  <td className="font-mono">{(r.seededPriceBps / 100).toFixed(2)}%</td>
                  <td>
                    <Hash value={r.market} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
