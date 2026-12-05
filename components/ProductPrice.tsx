"use client";

import { reductionPercent } from "@/lib/pricing";

export default function ProductPrice({ price, originalPrice }: {
  price: number;
  originalPrice?: number | null;
}) {
  const reduced = typeof originalPrice === "number" && originalPrice > price;
  const format = (amount: number) => `${amount.toFixed(2).replace(".", ",")} €`;
  return <span className="product-pricing">
    <span className={reduced ? "product-pricing-sale" : "product-pricing-normal"}>{format(price)}</span>
    {reduced && <>
      <del className="product-pricing-reference">{format(originalPrice)}</del>
      <span className="product-pricing-badge">-{reductionPercent(Math.round(price * 100), Math.round(originalPrice * 100))} %</span>
    </>}
  </span>;
}
