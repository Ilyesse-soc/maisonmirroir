import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/77774555474447777554555/dashboard", "/api"] },
    sitemap: "https://maison-miroir.fr/sitemap.xml",
  };
}
