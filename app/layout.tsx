import "./globals.css";
import "./launch-fonts.css";
import "./storefront.css";
import SiteEffects from "@/components/SiteEffects";
import { headers } from "next/headers";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import SiteShell from "@/components/SiteShell";
import { fonts, theme } from "@/lib/uiStyles";
import { brandInfo } from "@/lib/brandInfo";

const siteUrl = "https://maison-miroir.fr";
const siteStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "Maison Miroir",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/email-assets/monogram.png`,
      },
      sameAs: [brandInfo.instagram, brandInfo.tiktok],
    },
    {
      "@type": "OnlineStore",
      "@id": `${siteUrl}/#store`,
      name: "Maison Miroir",
      url: siteUrl,
      logo: `${siteUrl}/email-assets/monogram.png`,
      parentOrganization: { "@id": `${siteUrl}/#organization` },
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "Maison Miroir",
      url: siteUrl,
      inLanguage: "fr-FR",
      publisher: { "@id": `${siteUrl}/#organization` },
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Maison Miroir | Tote Bags & Modest Fashion",
  description:
    "Découvrez Maison Miroir, une marque de tote bags et d'accessoires féminins inspirée par la modestie, l'élégance et l'identité. Explorez notre collection For Modest Girls.",
  icons: {
    icon: "/email-assets/monogram.png",
    apple: "/email-assets/monogram.png",
  },
  openGraph: {
    title: "Maison Miroir | Tote Bags & Modest Fashion",
    description:
      "Des tote bags en coton et des accessoires féminins inspirés par la modestie, l'élégance et l'identité.",
    siteName: "Maison Miroir",
    locale: "fr_FR",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Maison Miroir - tote bags et modest fashion",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Maison Miroir | Tote Bags & Modest Fashion",
    description:
      "Des tote bags en coton et des accessoires féminins inspirés par la modestie, l'élégance et l'identité.",
    images: ["/opengraph-image"],
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  return (
    <html
      lang="fr"
      style={
        {
          scrollBehavior: "smooth",
          ["--gold"]: theme.gold,
          ["--gold-light"]: theme.goldLight,
          ["--gold-dark"]: theme.goldDark,
          ["--cream"]: theme.cream,
          ["--cream-dark"]: theme.creamDark,
          ["--marble"]: theme.marble,
          ["--text-dark"]: theme.textDark,
          ["--text-mid"]: theme.textMid,
          ["--text"]: theme.textDark,
          ["--mid"]: theme.textMid,
        } as CSSProperties
      }
    >
      <head>
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(siteStructuredData).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body
        style={{
          margin: 0,
          backgroundColor: theme.marble,
          color: theme.textDark,
          fontFamily: fonts.body,
          fontWeight: 300,
          letterSpacing: "0.02em",
        }}
      >
        <SiteShell shopOpen={process.env.SHOP_OPEN === "true"}>
          {children}
        </SiteShell>
        <SiteEffects />
      </body>
    </html>
  );
}
