import { getProduct } from "../../../lib/catalog.server";

export async function GET(_request: Request, { params }: { params: Promise<{ permit: string }> }) {
  const { permit } = await params;
  const product = getProduct(permit);
  if (!product) return Response.json({ error: "找不到產品" }, { status: 404 });
  return Response.json(product, { headers: { "Cache-Control": "no-cache" } });
}
