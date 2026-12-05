"use client";

import { useCart } from "@/components/CartProvider";
import ProductPrice from "@/components/ProductPrice";

export default function PublicCatalogMeta({
  productId,
  fallbackPrice,
  fallbackAvailable,
  className,
}: {
  productId: string;
  fallbackPrice: number;
  fallbackAvailable?: boolean;
  className?: string;
}) {
  const { getProductPrice, getProductReferencePrice, isProductAvailable, catalogLoaded, hasCatalogProduct } = useCart();
  const price = getProductPrice(productId, fallbackPrice);
  const available = isProductAvailable(productId, fallbackAvailable);
  return (
    <div
      className={className}
      style={{ display: "grid", justifyItems: "center", gap: 7 }}
    >
      <span
        style={{
          fontFamily: "var(--font-display, inherit)",
          fontSize: 18,
          color: "#b08d57",
        }}
      >
        {hasCatalogProduct(productId) ? <ProductPrice price={price} originalPrice={getProductReferencePrice(productId)} /> : catalogLoaded ? "Tarif indisponible" : "Chargement du tarif…"}
      </span>
      <span className="storefront-status">
        {!catalogLoaded ? "Vérification de la disponibilité…" : available ? "Disponible" : "Temporairement indisponible"}
      </span>
    </div>
  );
}
