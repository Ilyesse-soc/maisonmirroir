import { NextRequest, NextResponse } from "next/server";
import { adminDenied, adminSession } from "@/lib/adminAuth";
import { database, transaction } from "@/lib/newsletterDb";
import { InputError, mutationAllowed, readJson } from "@/lib/requestSecurity";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  productId: z.string().regex(/^[a-z0-9-]{1,80}$/),
  quantity: z.number().int().min(0).max(2147483647).optional(),
  priceCents: z.number().int().min(1).max(10000000).optional(),
  referencePriceCents: z.number().int().min(0).max(2147483647).nullable().optional(),
  referencePriceActive: z.boolean().optional(),
  allowPromotionStacking: z.boolean().optional(),
  referenceEvidence: z.string().trim().min(10).max(1000).optional(),
  referenceEvidenceConfirmed: z.boolean().optional(),
  expected: z.object({
    quantity: z.number().int().min(0).optional(),
    priceCents: z.number().int().min(0).optional(),
    referencePriceCents: z.number().int().min(0).nullable().optional(),
    referencePriceActive: z.boolean().optional(),
    allowPromotionStacking: z.boolean().optional(),
  }).strict().optional(),
  reason: z.string().trim().min(3).max(500).optional(),
  idempotencyKey: z.string().uuid(),
}).strict().refine((value) => value.quantity !== undefined || value.priceCents !== undefined ||
  value.referencePriceCents !== undefined || value.referencePriceActive !== undefined ||
  value.allowPromotionStacking !== undefined);

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  try {
    const result = await database().query(
      `SELECT product_id,name,color,price_cents,reference_price_cents,reference_price_active,
        allow_promotion_stacking,initial_quantity,quantity_on_hand,
        reserved_quantity,sold_quantity,active,updated_at,
        quantity_on_hand-reserved_quantity AS available_quantity,
        EXISTS (SELECT 1 FROM mm_commerce_price_history h
          WHERE h.product_id = mm_commerce_products.product_id
            AND h.recorded_at <= now() - interval '30 days') AS price_history_complete
       FROM mm_commerce_products ORDER BY product_id`,
    );
    return NextResponse.json({ products: result.rows }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Inventaire momentanément indisponible." }, { status: 503, headers: noStore });
  }
}

export async function PATCH(request: NextRequest) {
  const denied = await adminDenied();
  if (denied) return denied;
  const originDenied = mutationAllowed(request);
  if (originDenied) {
    originDenied.headers.set("Cache-Control", "no-store");
    return originDenied;
  }
  try {
    const body = await readJson(request, updateSchema, 8192);
    const session = await adminSession();
    if (!session) return NextResponse.json({ error: "Authentification requise" }, { status: 401, headers: noStore });
    const reason = body.reason ?? "Modification depuis l'inventaire";
    const result = await transaction(async (db) => {
      const replay = await db.query(
        "SELECT product_id,quantity_after FROM mm_stock_movements WHERE idempotency_key=$1",
        [body.idempotencyKey],
      );
      if (replay.rowCount) {
        if (replay.rows[0].product_id !== body.productId) throw new Error("IDEMPOTENCY_CONFLICT");
        const product = await db.query("SELECT * FROM mm_commerce_products WHERE product_id=$1", [body.productId]);
        return { product: product.rows[0] || null, replayed: true };
      }
      const locked = await db.query(
        "SELECT * FROM mm_commerce_products WHERE product_id=$1 FOR UPDATE",
        [body.productId],
      );
      const current = locked.rows[0];
      if (!current) throw new Error("PRODUCT_NOT_FOUND");
      if (body.expected && (
        (body.expected.quantity !== undefined && body.expected.quantity !== Number(current.quantity_on_hand)) ||
        (body.expected.priceCents !== undefined && body.expected.priceCents !== Number(current.price_cents)) ||
        (body.expected.referencePriceCents !== undefined && body.expected.referencePriceCents !== current.reference_price_cents) ||
        (body.expected.referencePriceActive !== undefined && body.expected.referencePriceActive !== current.reference_price_active) ||
        (body.expected.allowPromotionStacking !== undefined && body.expected.allowPromotionStacking !== current.allow_promotion_stacking)
      )) throw new Error("INVENTORY_CONFLICT");
      const quantity = body.quantity ?? Number(current.quantity_on_hand);
      if (quantity < Number(current.reserved_quantity)) throw new Error("QUANTITY_BELOW_RESERVED");
      const priceCents = body.priceCents ?? Number(current.price_cents);
      const referencePriceCents = body.referencePriceCents === undefined
        ? current.reference_price_cents : body.referencePriceCents;
      const referencePriceActive = body.referencePriceActive ?? current.reference_price_active;
      const allowPromotionStacking = body.allowPromotionStacking ?? current.allow_promotion_stacking;
      if (referencePriceActive && (referencePriceCents === null || referencePriceCents <= priceCents))
        throw new Error("INVALID_REFERENCE_PRICE");
      const priceChanged = priceCents !== Number(current.price_cents) ||
        referencePriceCents !== current.reference_price_cents ||
        referencePriceActive !== current.reference_price_active ||
        allowPromotionStacking !== current.allow_promotion_stacking;
      const newReduction = referencePriceActive && (
        !current.reference_price_active || priceCents !== Number(current.price_cents) ||
        referencePriceCents !== current.reference_price_cents
      );
      let evidence: string | null = null;
      if (newReduction) {
        const history = await db.query(
          `SELECT price_cents, recorded_at FROM mm_commerce_price_history
           WHERE product_id=$1 AND recorded_at >= now() - interval '30 days'
           UNION ALL
           (SELECT price_cents, recorded_at FROM mm_commerce_price_history
            WHERE product_id=$1 AND recorded_at < now() - interval '30 days'
            ORDER BY recorded_at DESC, id DESC LIMIT 1)`,
          [body.productId],
        );
        const prices = history.rows.map((row) => Number(row.price_cents));
        prices.push(Number(current.price_cents));
        const minimum = Math.min(...prices);
        const complete = history.rows.some((row) =>
          new Date(row.recorded_at).getTime() <= Date.now() - 30 * 24 * 60 * 60 * 1000,
        );
        if (referencePriceCents > minimum || (complete && referencePriceCents !== minimum))
          throw new Error("REFERENCE_NOT_LOWEST");
        if (!complete) {
          if (!body.referenceEvidenceConfirmed)
            throw new Error("REFERENCE_EVIDENCE_REQUIRED");
          evidence = body.referenceEvidence ?? "Prix de référence des 30 derniers jours confirmé par l'administrateur";
        }
      }
      const changed = quantity !== Number(current.quantity_on_hand) || priceChanged;
      if (!changed) return { product: current, replayed: false };
      const updated = await db.query(
        `UPDATE mm_commerce_products SET quantity_on_hand=$2,price_cents=$3,
         reference_price_cents=$4,reference_price_active=$5,allow_promotion_stacking=$6,updated_at=now()
         WHERE product_id=$1 RETURNING *`,
        [body.productId, quantity, priceCents, referencePriceCents, referencePriceActive, allowPromotionStacking],
      );
      if (priceChanged) await db.query(
        `INSERT INTO mm_commerce_price_history
         (product_id,price_cents,reference_price_cents,reference_price_active,allow_promotion_stacking,
          reason,reference_evidence,admin_user_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [body.productId, priceCents, referencePriceCents, referencePriceActive,
          allowPromotionStacking, reason, evidence, session.user.id],
      );
      await db.query(
        `INSERT INTO mm_stock_movements
          (idempotency_key,product_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,admin_user_id)
         VALUES($1,$2,'correction',$3,$4,$5,$6,$7)`,
        [body.idempotencyKey, body.productId, quantity - Number(current.quantity_on_hand),
          Number(current.quantity_on_hand), quantity, reason, session.user.id],
      );
      return { product: updated.rows[0], replayed: false };
    });
    if (!result.product) return NextResponse.json({ error: "Produit introuvable." }, { status: 404, headers: noStore });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof InputError) return NextResponse.json({ error: "Requête invalide." }, { status: error.status, headers: noStore });
    const code = error instanceof Error ? error.message : "";
    if (code === "PRODUCT_NOT_FOUND") return NextResponse.json({ error: "Produit introuvable." }, { status: 404, headers: noStore });
    if (code === "IDEMPOTENCY_CONFLICT") return NextResponse.json({ error: "Cette clé d’idempotence est déjà utilisée pour un autre produit." }, { status: 409, headers: noStore });
    if (code === "QUANTITY_BELOW_RESERVED") return NextResponse.json({ error: "La quantité ne peut pas être inférieure au stock réservé." }, { status: 409, headers: noStore });
    if (code === "INVENTORY_CONFLICT") return NextResponse.json({ error: "Ce produit a été modifié entre-temps. Rechargez la page avant de réessayer." }, { status: 409, headers: noStore });
    if (code === "INVALID_REFERENCE_PRICE") return NextResponse.json({ error: "Le prix barré doit être supérieur au prix de vente." }, { status: 400, headers: noStore });
    if (code === "REFERENCE_NOT_LOWEST") return NextResponse.json({ error: "Le prix de référence ne correspond pas au prix le plus bas connu des 30 derniers jours." }, { status: 400, headers: noStore });
    if (code === "REFERENCE_EVIDENCE_REQUIRED") return NextResponse.json({ error: "Cochez la confirmation du prix le plus bas des 30 derniers jours pour publier." }, { status: 400, headers: noStore });
    return NextResponse.json({ error: "Modification d’inventaire impossible." }, { status: 503, headers: noStore });
  }
}
