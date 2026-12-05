"use client";

import Link from "next/link";
import ProductImageGallery from "@/components/ProductImageGallery";
import { useCart } from "@/components/CartProvider";
import type { Product } from "@/lib/products";
import ProductPrice from "@/components/ProductPrice";

export default function CollectionProductGrid({
  products,
}: {
  products: Product[];
}) {
  const { getProductPrice, getProductReferencePrice, isProductAvailable, catalogLoaded, hasCatalogProduct } = useCart();
  return (
    <div className="storefront-products">
      {products.map((product) => (
        <article className="storefront-product-card" key={product.id}>
          <ProductImageGallery
            productName={product.name}
            images={product.images}
            mode="card"
          />
          <Link
            className="storefront-product-copy"
            href={`/product/${product.id}`}
          >
            <div>
              <h3>{product.name}</h3>
              <p>{product.description}</p>
              <span className="storefront-status">
                {!catalogLoaded ? "Vérification de la disponibilité…" : isProductAvailable(
                  product.id,
                  product.availableForSale === true,
                )
                  ? "Disponible"
                  : "Temporairement indisponible"}
              </span>
            </div>
            <span className="storefront-product-price">
              {hasCatalogProduct(product.id) ? <ProductPrice price={getProductPrice(product.id, product.price)} originalPrice={getProductReferencePrice(product.id)} /> : catalogLoaded ? "Tarif indisponible" : "Chargement du tarif…"}
            </span>
          </Link>
        </article>
      ))}
    </div>
  );
}
