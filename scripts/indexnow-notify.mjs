import { execFileSync } from "node:child_process";

const site = "https://maison-miroir.fr";
const key = "e8f9e5b56ae50bbff59576af04663152";
const keyLocation = `${site}/${key}.txt`;
const allIndexableUrls = [
  "/",
  "/catalogue",
  "/notre-histoire",
  "/faq",
  "/contact",
  "/product/modest-era",
  "/product/paradise-way",
];

const changedFiles = execFileSync(
  "git",
  ["diff", "--name-only", "--diff-filter=ACMRTD", "HEAD^", "HEAD"],
  { encoding: "utf8" },
)
  .split(/\r?\n/)
  .filter(Boolean);
const affectedUrls = new Set();

for (const file of changedFiles) {
  if (
    [
      "app/layout.tsx",
      "app/sitemap.ts",
      "app/opengraph-image.tsx",
      "lib/brandInfo.ts",
      "public/email-assets/monogram.png",
    ].includes(file)
  ) {
    allIndexableUrls.forEach((url) => affectedUrls.add(url));
  } else if (file === "app/page.tsx") {
    affectedUrls.add("/");
  } else if (file === "app/catalogue/page.tsx") {
    affectedUrls.add("/catalogue");
  } else if (file === "app/category/[slug]/page.tsx") {
    affectedUrls.add("/category/sacs");
    affectedUrls.add("/catalogue");
  } else if (file === "app/notre-histoire/page.tsx") {
    affectedUrls.add("/notre-histoire");
  } else if (file === "app/faq/page.tsx") {
    affectedUrls.add("/faq");
  } else if (file === "app/contact/page.tsx") {
    affectedUrls.add("/contact");
  } else if (
    file === "lib/products.ts" ||
    file === "components/CollectionProductGrid.tsx" ||
    file === "components/ProductImageGallery.tsx" ||
    file === "app/product/[id]/page.tsx" ||
    file === "app/product/[id]/layout.tsx" ||
    /^public\/collection\/(modest-era|paradise-way)-/.test(file)
  ) {
    affectedUrls.add("/");
    affectedUrls.add("/catalogue");
    affectedUrls.add("/product/modest-era");
    affectedUrls.add("/product/paradise-way");
  }
}

if (affectedUrls.size === 0) {
  console.log("No indexable content changes; IndexNow notification skipped.");
  process.exit(0);
}

const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: "maison-miroir.fr",
    key,
    keyLocation,
    urlList: [...affectedUrls].map((path) => `${site}${path}`),
  }),
  signal: AbortSignal.timeout(20000),
});

if (![200, 202].includes(response.status)) {
  const details = (await response.text()).slice(0, 1000);
  throw new Error(`IndexNow returned HTTP ${response.status}: ${details}`);
}

if (response.status === 202) {
  console.warn("IndexNow accepted the URLs; key validation is pending.");
} else {
  console.log(`IndexNow accepted ${affectedUrls.size} changed URL(s).`);
}
