import CollectionProductGrid from "@/components/CollectionProductGrid";
import type { Metadata } from "next";
import { launchCollectionProducts } from "@/lib/products";

export const metadata: Metadata = {
  title: "Tote bags en coton - For Modest Girls | Maison Miroir",
  description:
    "Découvrez deux tote bags femme en toile 100 % coton de 340 GSM, imaginés autour de la modestie et de l'identité. Explorez la collection For Modest Girls.",
  alternates: { canonical: "/catalogue" },
  openGraph: {
    title: "Tote bags en coton - For Modest Girls | Maison Miroir",
    description:
      "Deux tote bags femme en toile 100 % coton de 340 GSM, imaginés autour de la modestie et de l'identité.",
  },
};

export default function CataloguePage() {
  return (
    <div className="storefront">
      <section className="editorial-page">
        <div className="storefront-wrap">
          <p className="storefront-eyebrow">Première collection - For Modest Girls</p>
          <h1>La collection</h1>
          <p className="editorial-intro">
            Deux tote bags imaginés pour accompagner ton quotidien et porter un
            message qui te ressemble.
          </p>
          <CollectionProductGrid products={launchCollectionProducts} />
          <p className="storefront-note">
            Les prix affichés reflètent les tarifs actuels. La disponibilité
            est mise à jour selon le stock de la collection.
          </p>
        </div>
      </section>
    </div>
  );
}
