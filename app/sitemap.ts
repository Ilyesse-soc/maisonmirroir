import type { MetadataRoute } from "next";

const baseUrl = "https://maison-miroir.fr";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/catalogue",
    "/notre-histoire",
    "/faq",
    "/contact",
    "/product/modest-era",
    "/product/paradise-way",
  ];
  return paths.map((path) => ({
    url: path === "/" ? baseUrl : `${baseUrl}${path}`,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
