import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAsset } from "@/config/assets";
import { Hash } from "@/components/Hash";
import { PageHeader } from "@/components/PageHeader";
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
    <main className="shell pb-28 pt-28">
      <Link
        href="/lock"
        className="inline-flex items-center gap-1.5 text-xs text-dim hover:text-text"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All routes
      </Link>

      <div className="mt-4">
        <PageHeader
          eyebrow={product.direction === "down" ? "Drop protection" : "Fare freeze"}
          title={product.label.split(",")[0]}
          lead={
            product.direction === "down"
              ? `Booked at about $${product.spotAtCreation.toFixed(0)}? Get paid if the fare falls after you paid.`
              : `Hold today's $${product.spotAtCreation.toFixed(0)} fare. If it rises, the rise is paid to you.`
          }
        />
      </div>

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
      <section className="card mt-10 p-6 sm:p-8">
        <h2 className="font-display text-lg font-medium">The markets behind this hold</h2>
        <p className="mt-1 text-sm text-dim">Five pm-AMM markets, each one checkable on the explorer.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="num w-full text-left text-sm [&_td]:py-2.5 [&_th]:pb-2">
            <thead className="label">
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
