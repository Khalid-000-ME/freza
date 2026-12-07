import { NextResponse } from "next/server";
import { z } from "zod";
import { getProduct } from "@/lib/products";
import { QuoteRejected, buildQuote } from "@/lib/quote";

export const dynamic = "force-dynamic";

const Body = z.object({
  productId: z.string().min(1),
  /** Seats to hold the fare for. The amount held is the attested fare x seats. */
  seats: z.number().int().positive(),
  /** Skip chain reads: fair-value estimate only. Used by tests and offline UI work. */
  offline: z.boolean().optional(),
});

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (e) {
    return NextResponse.json({ error: `Bad request: ${(e as Error).message}` }, { status: 400 });
  }

  const product = await getProduct(body.productId);
  if (!product) {
    return NextResponse.json({ error: `Unknown product: ${body.productId}` }, { status: 404 });
  }

  try {
    const quote = await buildQuote(product, body.seats, { skipChain: body.offline });
    return NextResponse.json(quote);
  } catch (e) {
    if (e instanceof QuoteRejected) {
      return NextResponse.json({ error: e.message, rejected: true }, { status: 409 });
    }
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
