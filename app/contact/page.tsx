import Link from "next/link";
import type { Metadata } from "next";
import { brandInfo } from "@/lib/brandInfo";

export const metadata: Metadata = {
  title: "Contacter Maison Miroir | Boutique",
  description:
    "Une question sur les tote bags ou la collection For Modest Girls ? Contactez Maison Miroir par e-mail.",
  alternates: { canonical: "/contact" },
  openGraph: {
    title: "Contacter Maison Miroir",
    description:
      "Contactez Maison Miroir pour toute question sur les tote bags et la collection For Modest Girls.",
  },
};

export default function ContactPage() {
  return (
    <div className="editorial-page">
      <div className="storefront-wrap">
        <p className="storefront-eyebrow">MAISON MIROIR</p>
        <h1>Contact</h1>
        <p className="editorial-intro">
          Une question sur la première collection ou notre univers ? Écris-nous,
          nous te répondrons dès que possible.
        </p>
        <div className="contact-card">
          <h2>Nous écrire</h2>
          <p>
            <a href={`mailto:${brandInfo.email}`}>{brandInfo.email}</a>
          </p>
          <p>
            Pour les réponses aux questions courantes, consulte la{" "}
            <Link href="/faq">foire aux questions</Link>. Pour une commande,
            indique son numéro dans ton message.
          </p>
        </div>
      </div>
    </div>
  );
}
