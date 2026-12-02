import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProductById } from "@/lib/products";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = getProductById(id);
  if (!product) {
    return {
      title: "Produit introuvable | Maison Miroir",
      robots: { index: false, follow: false },
    };
  }

  const color = product.id === "modest-era" ? "noir" : "marron";
  const title = `${product.name}, tote bag ${color} en coton | Maison Miroir`;
  const description = `${product.name} : tote bag ${color} en toile 100 % coton de 340 GSM, format 38 × 42 × 15 cm. Découvrez la collection For Modest Girls.`;
  const image = product.images[0];
  return {
    title,
    description,
    alternates: { canonical: `/product/${product.id}` },
    openGraph: {
      title,
      description,
      type: "website",
      images: [{ url: image, alt: `${product.name}, tote bag ${color}` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function ProductLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}>) {
  const { id } = await params;
  if (!getProductById(id)) notFound();
  return children;
}
