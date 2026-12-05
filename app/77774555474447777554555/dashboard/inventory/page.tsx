"use client";

import { useEffect, useState } from "react";
import ProductPrice from "@/components/ProductPrice";
import { parseEuroCents, reductionPercent } from "@/lib/pricing";

type Product = {
  product_id: string;
  name: string;
  color: string;
  price_cents: number;
  reference_price_cents: number | null;
  reference_price_active: boolean;
  allow_promotion_stacking: boolean;
  price_history_complete: boolean;
  initial_quantity: number;
  quantity_on_hand: number;
  reserved_quantity: number;
  sold_quantity: number;
  available_quantity: number;
  active: boolean;
};

type Draft = {
  quantity: string;
  price: string;
  referencePrice: string;
  referenceActive: boolean;
  allowStacking: boolean;
  evidenceConfirmed: boolean;
};

function draftFor(product: Product): Draft {
  return {
    quantity: String(product.quantity_on_hand),
    price: (product.price_cents / 100).toFixed(2),
    referencePrice: product.reference_price_cents === null ? "" : (product.reference_price_cents / 100).toFixed(2),
    referenceActive: product.reference_price_active,
    allowStacking: product.allow_promotion_stacking,
    evidenceConfirmed: false,
  };
}

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");

  const refresh = async (savedId: string) => {
    const response = await fetch("/api/admin/inventory", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Inventaire indisponible.");
    setProducts((current) => current.map((product) =>
      product.product_id === savedId
        ? (data.products as Product[]).find((entry) => entry.product_id === savedId) ?? product
        : product,
    ));
    setDrafts((current) => {
      const saved = (data.products as Product[]).find((product) => product.product_id === savedId);
      return saved ? { ...current, [savedId]: draftFor(saved) } : current;
    });
  };
  useEffect(() => {
    let active = true;
    fetch("/api/admin/inventory", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Inventaire indisponible.");
        if (!active) return;
        setProducts(data.products);
        setDrafts(Object.fromEntries(data.products.map((product: Product) => [
          product.product_id,
          draftFor(product),
        ])));
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Inventaire indisponible."); });
    return () => { active = false; };
  }, []);

  const save = async (product: Product) => {
    const draft = drafts[product.product_id];
    const price = parseEuroCents(draft.price);
    const reference = draft.referencePrice.trim() ? parseEuroCents(draft.referencePrice) : null;
    if (price === null || price < 1 || price > 10000000 || (draft.referencePrice.trim() && reference === null)) {
      setError("Saisissez un prix de vente entre 0,01 € et 100 000 €, avec au maximum deux décimales.");
      return;
    }
    if (draft.referenceActive && (reference === null || reference <= price)) {
      setError("Le prix barré doit être supérieur au prix de vente.");
      return;
    }
    if (!/^\d+$/.test(draft.quantity) || !Number.isSafeInteger(Number(draft.quantity)) || Number(draft.quantity) > 2147483647) {
      setError("Saisissez une quantité entière positive ou nulle.");
      return;
    }
    const quantity = Number(draft.quantity);
    const quantityChanged = quantity !== product.quantity_on_hand;
    const pricingChanged = price !== product.price_cents || reference !== product.reference_price_cents ||
      draft.referenceActive !== product.reference_price_active || draft.allowStacking !== product.allow_promotion_stacking;
    if (!quantityChanged && !pricingChanged) {
      setError("Aucune modification à enregistrer.");
      return;
    }
    setPending(product.product_id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/admin/inventory", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.product_id,
          ...(quantityChanged ? { quantity } : {}),
          ...(pricingChanged ? {
            priceCents: price, referencePriceCents: reference,
            referencePriceActive: draft.referenceActive, allowPromotionStacking: draft.allowStacking,
          } : {}),
          expected: {
            ...(quantityChanged ? { quantity: product.quantity_on_hand } : {}),
            ...(pricingChanged ? {
              priceCents: product.price_cents, referencePriceCents: product.reference_price_cents,
              referencePriceActive: product.reference_price_active, allowPromotionStacking: product.allow_promotion_stacking,
            } : {}),
          },
          referenceEvidenceConfirmed: draft.evidenceConfirmed,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      setMessage(`Modification enregistrée pour ${product.name}.`);
      await refresh(product.product_id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally { setPending(""); }
  };

  return <main className="admin-page">
    <h1>Stocks et inventaire</h1>
    <p className="admin-muted">Quantités issues du stock commerce, réservations et ventes réelles. Toute correction est journalisée.</p>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {message && <p className="admin-success" role="status">{message}</p>}
    <div className="admin-grid">{products.map((product) => {
      const draft = drafts[product.product_id];
      if (!draft) return null;
      const price = parseEuroCents(draft.price);
      const reference = parseEuroCents(draft.referencePrice);
      const previewReference = draft.referenceActive && price !== null && reference !== null && reference > price ? reference : null;
      const needsConfirmation = draft.referenceActive && !product.price_history_complete && (
        !product.reference_price_active || price !== product.price_cents || reference !== product.reference_price_cents
      );
      const setDraft = (changes: Partial<Draft>) => setDrafts((value) => ({
        ...value, [product.product_id]: { ...value[product.product_id], ...changes },
      }));
      return <section className="admin-card" key={product.product_id}>
        <h2>{product.name}</h2><p className="admin-muted">{product.color} · {product.product_id}</p>
        <p>Initial : {product.initial_quantity} · Réservé : {product.reserved_quantity} · Vendu : {product.sold_quantity}</p>
        <p><strong>Disponible : {product.available_quantity}</strong></p>
        <label>Quantité totale<input type="number" min={product.reserved_quantity} step="1" value={draft.quantity} onChange={(event) => setDrafts((value) => ({ ...value, [product.product_id]: { ...value[product.product_id], quantity: event.target.value } }))} /></label>
        <label>Prix de vente TTC en euros<input inputMode="decimal" value={draft.price} onChange={(event) => setDraft({ price: event.target.value, evidenceConfirmed: false })} /></label>
        <label>Prix barré TTC en euros (facultatif)<input inputMode="decimal" value={draft.referencePrice} onChange={(event) => setDraft({ referencePrice: event.target.value, evidenceConfirmed: false })} /></label>
        <label><input type="checkbox" checked={draft.referenceActive} onChange={(event) => setDraft({ referenceActive: event.target.checked, evidenceConfirmed: false })} /> Afficher le prix barré</label>
        <label><input type="checkbox" checked={draft.allowStacking} onChange={(event) => setDraft({ allowStacking: event.target.checked })} /> Autoriser le cumul avec les codes promotionnels</label>
        {needsConfirmation && <label><input type="checkbox" checked={draft.evidenceConfirmed} onChange={(event) => setDraft({ evidenceConfirmed: event.target.checked })} /> Je confirme, justificatifs à l&apos;appui, que ce prix barré est le prix le plus bas pratiqué pendant les 30 derniers jours.</label>}
        <p>Réduction : {previewReference !== null && price !== null ? `${reductionPercent(price, previewReference)} %` : "-"}</p>
        <p>Aperçu client : {price !== null ? <ProductPrice price={price / 100} originalPrice={previewReference === null ? null : previewReference / 100} /> : "Prix invalide"}</p>
        <button type="button" disabled={pending === product.product_id} onClick={() => void save(product)}>{pending === product.product_id ? "Enregistrement…" : "Enregistrer et publier"}</button>
      </section>;
    })}</div>
  </main>;
}
