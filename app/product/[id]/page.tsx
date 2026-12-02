"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getProductById,
  type OptionChoice,
  type Product,
} from "@/lib/products";
import { useCartPromotion } from "@/components/useCartPromotion";
import PayPalButton from "@/components/PayPalButton";
import ProductImageGallery from "@/components/ProductImageGallery";
import { useCart } from "@/components/CartProvider";
import {
  MONDIAL_RELAY_POINT_RELAIS_ID,
  SHIPPING_METHODS,
  formatEuro,
  relaySearchErrorMessage,
} from "@/lib/shipping";
import type { RelayPoint } from "@/lib/mondialRelayTypes";
import {
  buttonGoldStyle,
  buttonOutlineGoldStyle,
  dividerStyle,
  fonts,
  inputLuxuryStyle,
  pageMaxWidth,
  theme,
} from "@/lib/uiStyles";

const frenchPriceNumber = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default function ProductPage() {
  const params = useParams();
  return (
    <ProductDetails key={String(params.id)} productId={String(params.id)} />
  );
}

function UnavailableProduct({ product }: { product: Product }) {
  return (
    <div className="storefront">
      <section className="storefront-wrap product-coming-soon">
        <ProductImageGallery
          productName={product.name}
          images={product.images}
          mode="detail"
          interactive
          priority
        />
        <div className="product-detail-copy">
          <p className="storefront-eyebrow">{product.categoryLabel}</p>
          <h1>{product.name}</h1>
          <p className="product-availability" role="status">
            Bientôt disponible - les commandes ne sont pas encore ouvertes.
          </p>
          <p className="storefront-lede">{product.description}</p>
          <p className="storefront-product-price">
            {formatEuro(product.price)}
          </p>
          <ul className="product-feature-list">
            {product.features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <p className="storefront-note product-detail-note">
            Le stock et les modalités de vente seront confirmés avant
            l’ouverture. Aucun paiement ne peut être effectué pour ce produit
            pour le moment.
          </p>
          <Link className="storefront-cta" href="/catalogue">
            Retour à la collection
          </Link>
        </div>
      </section>
    </div>
  );
}

function ProductDetails({ productId }: { productId: string }) {
  const product = getProductById(productId);
  const {
    addItem,
    getShippingPriceQuote,
    availableShippingMethodIds,
    getProductPrice,
    isProductAvailable,
    checkoutEnabled,
    shippingConfigurationError,
    shippingConfigurationLoaded,
    retryShippingConfiguration,
    preparationDays,
    catalogLoaded,
  } = useCart();

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, string>
  >({});
  const [quantity, setQuantity] = useState("");
  const [selectedShippingId, setSelectedShippingId] = useState("");
  const [relayPoint, setRelayPoint] = useState<RelayPoint | null>(null);
  const [relayPoints, setRelayPoints] = useState<RelayPoint[]>([]);
  const [relaySearchMessage, setRelaySearchMessage] = useState("");
  const [relaySearchError, setRelaySearchError] = useState("");
  const [relaySearchBusy, setRelaySearchBusy] = useState(false);
  const [artworkFile, setArtworkFile] = useState<{
    filename: string;
    contentType: string;
    base64: string;
    size: number;
  } | null>(null);
  const [address, setAddress] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    street: "",
    city: "",
    zip: "",
    country: "France",
  });
  const [step, setStep] = useState<"customize" | "address" | "payment">(
    "customize",
  );
  const [error, setError] = useState("");

  const {
    promotionInput, setPromotionInput, applyPromotion, promotionBusy,
    promotionMessage, currentPromotionCode, currentPromotionDiscount,
  } = useCartPromotion([{ productId: product?.id || "", quantity: Math.max(1, Math.trunc(Number(quantity) || 1)), unitPrice: product ? getProductPrice(product.id, product.price) : 0 }]);

  if (!product)
    return (
      <div
        style={{
          paddingTop: 128,
          textAlign: "center",
          paddingBottom: 80,
          fontFamily: fonts.body,
        }}
      >
        <p>Produit introuvable.</p>
        <Link
          href="/"
          style={{
            display: "inline-block",
            marginTop: 16,
            color: theme.goldDark,
            textDecoration: "underline",
          }}
        >
          Retour à l’accueil
        </Link>
      </div>
    );
  const inventoryManaged =
    product.id === "modest-era" || product.id === "paradise-way";
  const formatProductAmount = (amount: number) =>
    frenchPriceNumber.format(amount);
  const isAvailable = isProductAvailable(
    product.id,
    product.availableForSale === true,
  );
  const productStructuredData =
    inventoryManaged && catalogLoaded
      ? JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: `${product.name}, tote bag ${product.id === "modest-era" ? "noir" : "marron"} en toile 100 % coton de 340 GSM.`,
          image: product.images.map(
            (image) => new URL(image, "https://maison-miroir.fr").href,
          ),
          brand: { "@type": "Brand", name: "Maison Miroir" },
          category: "Tote bag femme",
          color: product.id === "modest-era" ? "Noir" : "Marron",
          material: "Toile 100 % coton, 340 GSM",
          offers: {
            "@type": "Offer",
            url: `https://maison-miroir.fr/product/${product.id}`,
            priceCurrency: "EUR",
            price: getProductPrice(product.id, product.price).toFixed(2),
            availability: isAvailable
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            itemCondition: "https://schema.org/NewCondition",
            seller: { "@type": "Organization", name: "Maison Miroir" },
          },
        }).replace(/</g, "\\u003c")
      : null;
  if (!inventoryManaged && product.availableForSale !== true)
    return <UnavailableProduct product={product} />;

  const handleCustomChange = (field: string, value: string) => {
    setCustomValues((prev) => ({ ...prev, [field]: value }));
  };

  const handleAddressChange = (field: string, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
    if (field === "zip" || field === "city") {
      setRelayPoint(null);
      setRelayPoints([]);
      setRelaySearchMessage("");
    }
  };

  const clampQuantity = (value: number) => {
    if (!Number.isFinite(value)) return 1;
    return Math.max(1, Math.trunc(value));
  };

  const parseQuantity = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    if (!Number.isFinite(value)) return null;
    return clampQuantity(value);
  };

  const normalizeChoices = (values: OptionChoice[]) =>
    values.map((v) => (typeof v === "string" ? { value: v, label: v } : v));

  const getSelectedChoice = (key: string) => {
    const rawValues = product.options?.[key];
    const selected = selectedOptions[key];
    if (!rawValues || !selected) return null;
    const choices = normalizeChoices(rawValues);
    return choices.find((c) => c.value === selected) ?? null;
  };

  const computeUnitPrice = () => {
    let price = getProductPrice(product.id, product.price);
    const entries = Object.entries(product.options ?? {});
    for (const [key] of entries) {
      if (key === "artworkFile") continue;
      const choice = getSelectedChoice(key);
      if (!choice) continue;
      if (
        typeof choice.priceOverride === "number" &&
        Number.isFinite(choice.priceOverride)
      ) {
        price = choice.priceOverride;
      } else if (
        typeof choice.priceDelta === "number" &&
        Number.isFinite(choice.priceDelta)
      ) {
        price += choice.priceDelta;
      }
    }
    if (!Number.isFinite(price) || price <= 0) price = product.price;
    return price;
  };

  const unitPrice = computeUnitPrice();
  const qty = parseQuantity(quantity);
  const availableShippingMethods = SHIPPING_METHODS.filter((method) => {
    const quote = getShippingPriceQuote(method.id, qty ?? 1);
    return (
      availableShippingMethodIds.includes(method.id) && quote.price !== null
    );
  });
  const effectiveShippingId = availableShippingMethods.some(
    (method) => method.id === selectedShippingId,
  ) ? selectedShippingId : availableShippingMethods[0]?.id || "";
  const selectedShipping =
    availableShippingMethods.find((method) => method.id === effectiveShippingId) ||
    null;
  const subtotal = qty ? unitPrice * qty : 0;
  const shippingQuote = selectedShipping
    ? getShippingPriceQuote(selectedShipping.id, qty ?? 1)
    : { price: null, label: "À calculer" };
  const shippingPrice = shippingQuote.price ?? 0;
  const total = qty ? subtotal + shippingPrice - currentPromotionDiscount / 100 : 0;
  const subtotalDisplayAmount = qty ? formatProductAmount(subtotal) : "-";
  const displayAmount =
    qty && shippingQuote.price !== null ? formatProductAmount(total) : "-";

  const optionLabels: Record<string, string> = {
    boxColor: "Couleur des boîtes",
    roseColor: "Couleur des roses",
    decoration: "Décoration",
    handles: "Poignets",
    ringBoxes: "Boîtes alliances",
    size: "Taille",
    textColor: "Couleur du texte",
    ringHolder: "Support bague",
    style: "Style souhaité",
    model: "Modèle",
    artworkFile: "Logo / design",
  };

  const optionEntries = Object.entries(product.options ?? {}).filter(
    ([, values]) => Array.isArray(values) && values.length > 0,
  );
  const optionsComplete = optionEntries.every(([key]) => {
    if (key === "artworkFile") return Boolean(artworkFile);
    return Boolean(selectedOptions[key]);
  });

  const formattedOptions: Record<string, string> = optionEntries.reduce(
    (acc, [key]) => {
      if (key === "artworkFile") {
        if (artworkFile) acc[optionLabels[key] || key] = artworkFile.filename;
        return acc;
      }
      const choice = getSelectedChoice(key);
      if (choice) acc[optionLabels[key] || key] = choice.label;
      return acc;
    },
    {} as Record<string, string>,
  );

  const mergedCustomValues: Record<string, string> = {
    ...formattedOptions,
    ...customValues,
  };

  async function searchRelayPoints() {
    setRelaySearchBusy(true);
    setRelaySearchError("");
    setRelaySearchMessage("");
    setRelayPoints([]);
    setRelayPoint(null);
    try {
    const query = new URLSearchParams({ quantity: String(qty ?? 1) });
    if (/^[0-9]{5}$/.test(address.zip.trim()))
      query.set("postalCode", address.zip.trim());
    if (address.city.trim().length >= 2)
      query.set("city", address.city.trim());
    if (
      /^[0-9]{5}$/.test(address.zip.trim()) ||
      address.city.trim().length >= 2
    )
      query.set(
        "address",
        [address.street, address.zip, address.city]
          .map((value) => value.trim())
          .filter(Boolean)
          .join(", "),
      );
      const response = await fetch(
        `/api/shipping/mondial-relay/points?${query.toString()}`,
        { cache: "no-store" },
      );
      const data = (await response.json()) as {
        source?: "production";
        points?: RelayPoint[];
        message?: string;
      };
      if (!response.ok) {
        setRelaySearchError(relaySearchErrorMessage(response.status));
        return;
      }
      setRelayPoints(Array.isArray(data.points) ? data.points : []);
      setRelaySearchMessage(
        data.message ||
          "Résultats de la recherche Mondial Relay.",
      );
    } catch {
      setRelaySearchError(relaySearchErrorMessage(0));
    } finally {
      setRelaySearchBusy(false);
    }
  }

  const handleAddToCart = async () => {
    if (!isAvailable) {
      setError("Temporairement indisponible");
      return;
    }
    const q = parseQuantity(quantity);
    if (optionEntries.length > 0 && !optionsComplete) {
      setError("Veuillez sélectionner toutes les options de personnalisation.");
      return;
    }
    if (!q) {
      setError("Veuillez indiquer une quantité valide (minimum 1).");
      return;
    }

    const variantLabel = Object.values(formattedOptions)
      .filter(Boolean)
      .join(" • ");
    const currentImage =
      product.images[
        Math.min(Math.max(selectedImageIndex, 0), product.images.length - 1)
      ];

    const added = await addItem({
      productId: product.id,
      name: product.name,
      category: product.category,
      categoryLabel: product.categoryLabel,
      image: currentImage,
      variantLabel: variantLabel || undefined,
      unitPrice,
      quantity: q,
      customValues: mergedCustomValues,
      attachments: artworkFile
        ? [
            {
              filename: artworkFile.filename,
              contentType: artworkFile.contentType,
              base64: artworkFile.base64,
            },
          ]
        : [],
    });
    setError(
      added ? "" : "Temporairement indisponible. Veuillez réessayer ultérieurement.",
    );
  };

  const validateStep = () => {
    if (!isAvailable) {
      setError("Temporairement indisponible");
      return;
    }
    if (step === "customize") {
      if (optionEntries.length > 0 && !optionsComplete) {
        setError(
          "Veuillez sélectionner toutes les options de personnalisation.",
        );
        return;
      }
      const q = parseQuantity(quantity);
      if (!q) {
        setError("Veuillez indiquer une quantité valide (minimum 1).");
        return;
      }
      setError("");
      setStep("address");
      return;
    }
    if (step === "address") {
      if (
        !address.firstName ||
        !address.lastName ||
        !address.email ||
        !address.phone ||
        !address.street ||
        !address.city ||
        !address.zip
      ) {
        setError("Veuillez remplir tous les champs obligatoires.");
        return;
      }
      if (!selectedShipping) {
        setError("Veuillez choisir un mode de livraison pour continuer.");
        return;
      }
      if (!/^\s*\d+[A-Za-z]?(?:\s*(?:bis|ter|quater))?\s+\S+/i.test(address.street)) {
        setError("Saisissez le numéro avant le nom de la rue.");
        return;
      }
      if (shippingQuote.price === null) {
        setError("Aucune option de livraison n’est disponible pour cette commande.");
        return;
      }
      if (
        selectedShipping.id === MONDIAL_RELAY_POINT_RELAIS_ID &&
        (!relayPoint || relayPoint.source !== "production")
      ) {
        setError("Choisissez un Point Relais parmi les résultats affichés.");
        return;
      }
      setError("");
      setStep("payment");
    }
  };

  const steps = ["customize", "address", "payment"];
  const stepIndex = steps.indexOf(step);

  return (
    <div
      className={inventoryManaged ? "storefront" : undefined}
      style={
        inventoryManaged
          ? undefined
          : { paddingTop: 80, background: theme.marble }
      }
    >
      {productStructuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: productStructuredData }}
        />
      )}
      <div
        className={inventoryManaged ? "storefront-wrap" : undefined}
        style={
          inventoryManaged
            ? undefined
            : {
                maxWidth: pageMaxWidth,
                margin: "0 auto",
                padding: "64px 24px",
              }
        }
      >
        {!inventoryManaged && (
          <nav
            style={{
              fontSize: 12,
              fontFamily: fonts.body,
              letterSpacing: "0.20em",
              textTransform: "uppercase",
              marginBottom: 40,
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              color: theme.textMid,
            }}
          >
            <Link
              href="/"
              style={{ color: theme.textMid, textDecoration: "none" }}
            >
              Accueil
            </Link>
            <span style={{ color: theme.gold }}>◈</span>
            <Link
              href={`/category/${product.category}`}
              style={{ color: theme.textMid, textDecoration: "none" }}
            >
              {product.categoryLabel}
            </Link>
            <span style={{ color: theme.gold }}>◈</span>
            <span style={{ color: theme.textDark }}>{product.name}</span>
          </nav>
        )}

        <div
          className={inventoryManaged ? "product-coming-soon" : undefined}
          style={
            inventoryManaged
              ? undefined
              : {
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                  gap: 56,
                }
          }
        >
          {/* LEFT: Image gallery */}
          <div>
            <ProductImageGallery
              productName={product.name}
              images={product.images}
              mode="detail"
              interactive
              selectedIndex={selectedImageIndex}
              onSelectedIndexChange={setSelectedImageIndex}
              priority
            />

            {!inventoryManaged && (
              <div
                style={{
                  marginTop: 32,
                  padding: 24,
                  background: "white",
                  border: `1px solid ${theme.creamDark}`,
                }}
              >
                <h4
                  style={{
                    fontFamily: fonts.display,
                    fontSize: 14,
                    letterSpacing: "0.25em",
                    textTransform: "uppercase",
                    marginBottom: 16,
                    color: theme.gold,
                  }}
                >
                  Caractéristiques
                </h4>
                <ul
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    padding: 0,
                    margin: 0,
                    listStyle: "none",
                  }}
                >
                  {product.features.map((f) => (
                    <li
                      key={f}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 12,
                        fontSize: 12,
                        fontFamily: fonts.body,
                        letterSpacing: "0.04em",
                        color: theme.textMid,
                      }}
                    >
                      <span style={{ color: theme.gold }}>◇</span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* RIGHT: Form */}
          <div className={inventoryManaged ? "product-detail-copy" : undefined}>
            <p
              className={inventoryManaged ? "storefront-eyebrow" : undefined}
              style={
                inventoryManaged
                  ? undefined
                  : {
                      fontFamily: fonts.display,
                      fontSize: 12,
                      letterSpacing: "0.35em",
                      textTransform: "uppercase",
                      marginBottom: 8,
                      color: theme.gold,
                    }
              }
            >
              {product.categoryLabel}
            </p>
            <h1
              style={
                inventoryManaged
                  ? undefined
                  : {
                      fontFamily: fonts.display,
                      fontSize: "clamp(2rem, 4vw, 2.5rem)",
                      fontWeight: 300,
                      marginBottom: 12,
                      color: theme.textDark,
                    }
              }
            >
              {product.name}
            </h1>
            {inventoryManaged ? (
              <p className="product-availability" role="status">
                {!catalogLoaded ? "Vérification de la disponibilité…" : isAvailable ? "Disponible" : "Temporairement indisponible"}
              </p>
            ) : product.availableForSale !== true ? (
              <p className="product-availability" role="status">
                Bientôt disponible - les commandes ne sont pas encore ouvertes.
              </p>
            ) : null}
            {inventoryManaged ? (
              <>
                <p className="storefront-lede">{product.description}</p>
                <p className="storefront-product-price">
                  {formatProductAmount(unitPrice)} €
                </p>
                <ul
                  className="product-feature-list"
                  aria-label="Caractéristiques du produit"
                >
                  {product.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                {typeof product.originalPrice === "number" &&
                product.originalPrice > unitPrice ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 14,
                      flexWrap: "wrap",
                      marginBottom: 20,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: fonts.body,
                        fontSize: 14,
                        color: theme.textMid,
                        textDecoration: "line-through",
                        letterSpacing: "0.06em",
                      }}
                    >
                      {formatProductAmount(product.originalPrice)} €
                    </span>
                    <span
                      style={{
                        fontFamily: fonts.display,
                        fontSize: 30,
                        color: theme.gold,
                      }}
                    >
                      {formatProductAmount(unitPrice)} €
                    </span>
                    <span
                      style={{
                        fontFamily: fonts.body,
                        fontSize: 11,
                        letterSpacing: "0.18em",
                        textTransform: "uppercase",
                        color: theme.gold,
                        border: `1px solid ${theme.gold}`,
                        padding: "6px 10px",
                      }}
                    >
                      -{Math.round((1 - unitPrice / product.originalPrice) * 100)}%
                    </span>
                  </div>
                ) : (
                  <p
                    style={{
                      fontFamily: fonts.display,
                      fontSize: 26,
                      marginBottom: 12,
                      color: theme.gold,
                    }}
                  >
                    {formatProductAmount(unitPrice)} €
                  </p>
                )}

                {qty && (
                  <p
                    style={{
                      fontFamily: fonts.body,
                      fontSize: 12,
                      letterSpacing: "0.06em",
                      color: theme.textMid,
                      marginBottom: 20,
                    }}
                  >
                    Sous-total produits{" "}
                    <strong style={{ color: theme.textDark }}>
                      {formatProductAmount(subtotal)} €
                    </strong>
                  </p>
                )}
                <div style={{ ...dividerStyle(120), margin: "0 0 24px" }} />
                <p
                  style={{
                    fontSize: 14,
                    lineHeight: 1.9,
                    fontFamily: fonts.body,
                    letterSpacing: "0.04em",
                    marginBottom: 32,
                    color: theme.textMid,
                  }}
                >
                  {product.description}
                </p>
              </>
            )}

            {/* Step progress */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 0,
                marginBottom: 32,
              }}
            >
              {["Personnalisation", "Livraison", "Paiement"].map((label, i) => (
                <div
                  key={label}
                  style={{ display: "flex", alignItems: "center", flex: 1 }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                    }}
                  >
                    <div
                      className="mm-step-circle"
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontFamily: fonts.body,
                        background: i <= stepIndex ? theme.gold : "transparent",
                        border: `1px solid ${i <= stepIndex ? theme.gold : "#d4b896"}`,
                        color: i <= stepIndex ? "white" : theme.textMid,
                      }}
                    >
                      {i < stepIndex ? "✓" : i + 1}
                    </div>
                    <span
                      style={{
                        marginTop: 4,
                        fontFamily: fonts.body,
                        letterSpacing: "0.04em",
                        color: i <= stepIndex ? theme.gold : theme.textMid,
                        fontSize: 11,
                      }}
                    >
                      {label}
                    </span>
                  </div>
                  {i < 2 && (
                    <div
                      style={{
                        flex: 1,
                        height: 1,
                        margin: "0 4px",
                        background:
                          i < stepIndex ? theme.gold : theme.goldLight,
                      }}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* STEP 1: Customize */}
            {step === "customize" && (
              <div
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                <h3
                  style={{
                    fontFamily: fonts.display,
                    fontSize: 20,
                    fontWeight: 300,
                    marginBottom: 8,
                    color: theme.textDark,
                  }}
                >
                  Personnalisez votre création
                </h3>

                {optionEntries.length > 0 && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: 16,
                    }}
                  >
                    {optionEntries.map(([key, values]) => (
                      <div key={key}>
                        <label
                          style={{
                            display: "block",
                            fontSize: 12,
                            letterSpacing: "0.20em",
                            textTransform: "uppercase",
                            marginBottom: 8,
                            fontFamily: fonts.body,
                            color: theme.textMid,
                          }}
                        >
                          {optionLabels[key] || key} *
                        </label>
                        {key === "artworkFile" ? (
                          <div>
                            <input
                              className="mm-input"
                              style={inputLuxuryStyle}
                              type="file"
                              accept=".pdf,.png"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) {
                                  setArtworkFile(null);
                                  return;
                                }
                                const allowed = [
                                  "application/pdf",
                                  "image/png",
                                ];
                                if (!allowed.includes(file.type)) {
                                  setError(
                                    "Format non supporté. Formats acceptés : PDF ou PNG.",
                                  );
                                  setArtworkFile(null);
                                  return;
                                }
                                const maxSize = 2 * 1024 * 1024;
                                if (file.size > maxSize) {
                                  setError(
                                    "Fichier trop volumineux (max 2 Mo).",
                                  );
                                  setArtworkFile(null);
                                  return;
                                }
                                const buf = await file.arrayBuffer();
                                const bytes = new Uint8Array(buf);
                                let binary = "";
                                for (let i = 0; i < bytes.length; i++)
                                  binary += String.fromCharCode(bytes[i]);
                                const base64 = btoa(binary);
                                setArtworkFile({
                                  filename: file.name,
                                  contentType: file.type,
                                  base64,
                                  size: file.size,
                                });
                                setError("");
                              }}
                            />
                            {artworkFile && (
                              <p
                                style={{
                                  marginTop: 8,
                                  fontSize: 12,
                                  fontFamily: fonts.body,
                                  color: theme.textMid,
                                  lineHeight: 1.6,
                                }}
                              >
                                Fichier sélectionné :{" "}
                                <strong>{artworkFile.filename}</strong>
                              </p>
                            )}
                          </div>
                        ) : (
                          <select
                            className="mm-input"
                            style={inputLuxuryStyle}
                            value={selectedOptions[key] || ""}
                            onChange={(e) =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                          >
                            <option value="" disabled>
                              Choisir...
                            </option>
                            {normalizeChoices(values as OptionChoice[]).map(
                              (c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ),
                            )}
                          </select>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: 16,
                  }}
                >
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        letterSpacing: "0.20em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                      }}
                    >
                      Quantité *
                    </label>
                    <input
                      className="mm-input"
                      type="number"
                      min={1}
                      step={1}
                      style={inputLuxuryStyle}
                      value={quantity}
                      placeholder=""
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (!raw) {
                          setQuantity("");
                          setError("");
                          return;
                        }
                        const digitsOnly = raw.replace(/[^0-9]/g, "");
                        setQuantity(digitsOnly);
                        setError("");
                      }}
                      onBlur={() => {
                        const q = parseQuantity(quantity);
                        if (q) setQuantity(String(q));
                      }}
                    />
                    <p
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                        lineHeight: 1.6,
                      }}
                    >
                      Prix unitaire : <strong>{formatProductAmount(unitPrice)} €</strong>{" "}
                      - Total produits :{" "}
                      <strong>{qty ? `${subtotalDisplayAmount} €` : "-"}</strong>
                    </p>
                  </div>
                </div>

                {product.customFields.map((field) => (
                  <div key={field}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        letterSpacing: "0.20em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                      }}
                    >
                      {field}
                    </label>
                    <input
                      type="text"
                      className="mm-input"
                      style={inputLuxuryStyle}
                      placeholder={`Votre ${field.toLowerCase()}...`}
                      value={customValues[field] || ""}
                      onChange={(e) =>
                        handleCustomChange(field, e.target.value)
                      }
                    />
                  </div>
                ))}

                {error && (
                  <p
                    style={{
                      color: "#ef4444",
                      fontSize: 12,
                      fontFamily: fonts.body,
                    }}
                  >
                    {error}
                  </p>
                )}
                <button
                  className="btn-gold"
                  onClick={validateStep}
                  disabled={!isAvailable}
                  style={{
                    ...buttonGoldStyle({ fullWidth: true }),
                    marginTop: 16,
                    opacity: isAvailable ? 1 : 0.55,
                    cursor:
                      isAvailable
                        ? "pointer"
                        : "not-allowed",
                  }}
                >
                  {isAvailable
                    ? "Continuer →"
                    : "Temporairement indisponible"}
                </button>
                <button
                  onClick={handleAddToCart}
                  disabled={!isAvailable}
                  style={{
                    ...buttonOutlineGoldStyle({ fullWidth: true }),
                    marginTop: 4,
                    display: "block",
                    opacity: isAvailable ? 1 : 0.55,
                    cursor:
                      isAvailable
                        ? "pointer"
                        : "not-allowed",
                  }}
                >
                  Ajouter au panier
                </button>
              </div>
            )}

            {/* STEP 2: Address */}
            {step === "address" && (
              <div
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                <h3
                  style={{
                    fontFamily: fonts.display,
                    fontSize: 20,
                    fontWeight: 300,
                    marginBottom: 8,
                    color: theme.textDark,
                  }}
                >
                  Informations de livraison
                </h3>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: 16,
                  }}
                >
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        letterSpacing: "0.20em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                      }}
                    >
                      Prénom *
                    </label>
                    <input
                      className="mm-input"
                      type="text"
                      style={inputLuxuryStyle}
                      value={address.firstName}
                      onChange={(e) =>
                        handleAddressChange("firstName", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        letterSpacing: "0.20em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                      }}
                    >
                      Nom *
                    </label>
                    <input
                      className="mm-input"
                      type="text"
                      style={inputLuxuryStyle}
                      value={address.lastName}
                      onChange={(e) =>
                        handleAddressChange("lastName", e.target.value)
                      }
                    />
                  </div>
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      letterSpacing: "0.20em",
                      textTransform: "uppercase",
                      marginBottom: 8,
                      fontFamily: fonts.body,
                      color: theme.textMid,
                    }}
                  >
                    Email *
                  </label>
                  <input
                    className="mm-input"
                    type="email"
                    style={inputLuxuryStyle}
                    value={address.email}
                    onChange={(e) =>
                      handleAddressChange("email", e.target.value)
                    }
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      letterSpacing: "0.20em",
                      textTransform: "uppercase",
                      marginBottom: 8,
                      fontFamily: fonts.body,
                      color: theme.textMid,
                    }}
                  >
                    Téléphone *
                  </label>
                  <input
                    className="mm-input"
                    type="tel"
                    style={inputLuxuryStyle}
                    value={address.phone}
                    onChange={(e) =>
                      handleAddressChange("phone", e.target.value)
                    }
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      letterSpacing: "0.20em",
                      textTransform: "uppercase",
                      marginBottom: 8,
                      fontFamily: fonts.body,
                      color: theme.textMid,
                    }}
                  >
                    Adresse *
                  </label>
                  <input
                    className="mm-input"
                    type="text"
                    style={inputLuxuryStyle}
                    value={address.street}
                    onChange={(e) =>
                      handleAddressChange("street", e.target.value)
                    }
                  />
                  <p role="note" style={{ margin: "6px 0 0", fontSize: 12 }}>
                    Indiquez le numéro avant le nom de la rue.
                  </p>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: 16,
                  }}
                >
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        letterSpacing: "0.20em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                      }}
                    >
                      Ville *
                    </label>
                    <input
                      className="mm-input"
                      type="text"
                      style={inputLuxuryStyle}
                      value={address.city}
                      onChange={(e) =>
                        handleAddressChange("city", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        letterSpacing: "0.20em",
                        textTransform: "uppercase",
                        marginBottom: 8,
                        fontFamily: fonts.body,
                        color: theme.textMid,
                      }}
                    >
                      Code postal *
                    </label>
                    <input
                      className="mm-input"
                      type="text"
                      style={inputLuxuryStyle}
                      value={address.zip}
                      onChange={(e) =>
                        handleAddressChange("zip", e.target.value)
                      }
                    />
                  </div>
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      letterSpacing: "0.20em",
                      textTransform: "uppercase",
                      marginBottom: 8,
                      fontFamily: fonts.body,
                      color: theme.textMid,
                    }}
                  >
                    Pays
                  </label>
                  <input
                    className="mm-input"
                    type="text"
                    style={inputLuxuryStyle}
                    value={address.country}
                    onChange={(e) =>
                      handleAddressChange("country", e.target.value)
                    }
                  />
                </div>

                <div
                  style={{
                    marginTop: 8,
                    background: "white",
                    border: `1px solid ${theme.creamDark}`,
                    padding: 16,
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      marginBottom: 12,
                      fontFamily: fonts.display,
                      color: theme.textDark,
                      fontSize: 22,
                      fontWeight: 300,
                    }}
                  >
                    Choisissez votre mode de livraison
                  </p>
                  <div style={{ display: "grid", gap: 10 }}>
                    {availableShippingMethods.map((method) => {
                      const checked = effectiveShippingId === method.id;
                      const quote = getShippingPriceQuote(
                        method.id,
                        qty ?? 1,
                      );
                      return (
                        <label
                          key={method.id}
                          style={{
                            border: `1px solid ${checked ? theme.gold : theme.creamDark}`,
                            background: checked ? "#fffaf0" : "white",
                            padding: "12px 14px",
                            cursor: "pointer",
                            display: "grid",
                            gridTemplateColumns: "auto 1fr auto",
                            alignItems: "start",
                            gap: 10,
                          }}
                        >
                          <input
                            type="radio"
                            name="shipping-method"
                            checked={checked}
                            onChange={() => {
                              setSelectedShippingId(method.id);
                              if (method.id !== MONDIAL_RELAY_POINT_RELAIS_ID)
                                setRelayPoint(null);
                              setError("");
                            }}
                            style={{ marginTop: 3 }}
                          />
                          <span
                            style={{
                              fontFamily: fonts.body,
                              fontSize: 13,
                              color: theme.textDark,
                            }}
                          >
                            {method.shortLabel}
                          </span>
                          <div style={{ display: "grid", gap: 4, gridColumn: "2 / 4" }}>
                            <strong style={{ color: theme.textDark }}>
                              {quote.label}
                            </strong>
                            <span
                              style={{
                                fontFamily: fonts.body,
                                fontSize: 11,
                                color: theme.textMid,
                              }}
                            >
                              Délai estimé : {method.estimatedDelay}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  {availableShippingMethods.length === 0 && (
                    <div
                      role="status"
                      style={{
                        display: "grid",
                        gap: 8,
                        marginTop: 10,
                      }}
                    >
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                        {!shippingConfigurationLoaded
                          ? "Chargement des options de livraison…"
                          : shippingConfigurationError
                            ? "Les options de livraison sont momentanément indisponibles. Réessayez dans un instant."
                            : "Aucune option de livraison n’est disponible pour cette quantité. Modifiez la quantité ou réessayez."}
                      </p>
                      <button
                        type="button"
                        onClick={retryShippingConfiguration}
                        disabled={!shippingConfigurationLoaded}
                      >
                        Réessayer
                      </button>
                    </div>
                  )}
                  {effectiveShippingId === MONDIAL_RELAY_POINT_RELAIS_ID && (
                    <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
                      <p role="note" style={{ margin: 0, fontSize: 12 }}>
                        {checkoutEnabled
                          ? "Le paiement sécurisé sera proposé à l’étape suivante."
                          : "Le paiement est momentanément indisponible. Veuillez réessayer."}
                      </p>
                      <p style={{ margin: 0, fontSize: 12 }}>
                        La recherche peut utiliser le code postal, la ville ou
                        les éléments géographiques de l’adresse ci-dessus.
                      </p>
                      <button
                        type="button"
                        onClick={searchRelayPoints}
                        disabled={
                          relaySearchBusy ||
                          (!/^[0-9]{5}$/.test(address.zip.trim()) &&
                            address.city.trim().length < 2)
                        }
                      >
                        {relaySearchBusy
                          ? "Recherche…"
                          : "Rechercher un Point Relais"}
                      </button>
                      {relaySearchMessage && (
                        <p role="status">{relaySearchMessage}</p>
                      )}
                      {relaySearchError && (
                        <p role="alert" style={{ color: "#b42318" }}>
                          {relaySearchError}
                        </p>
                      )}
                      {relayPoints.map((point) => (
                        <label
                          key={`${point.source}:${point.id}`}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "auto 1fr",
                            gap: 10,
                            padding: 12,
                            border: `1px solid ${relayPoint?.id === point.id ? theme.gold : theme.creamDark}`,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="radio"
                            name="product-mondial-relay-point"
                            checked={relayPoint?.id === point.id}
                            onChange={() => setRelayPoint(point)}
                          />
                          <span>
                            <strong>{point.label}</strong>
                            <br />
                            {point.address.join(", ")} - {point.postalCode}{" "}
                            {point.city}
                            {point.openingHours?.length ? (
                              <>
                                <br />
                                Horaires :{" "}
                                {point.openingHours
                                  .map(
                                    (entry) =>
                                      `${entry.day} ${entry.periods.join(", ")}`,
                                  )
                                  .join(" ; ")}
                              </>
                            ) : null}
                          </span>
                        </label>
                      ))}
                      {relayPoint && (
                        <p role="status">
                          Point sélectionné : {relayPoint.location}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <label htmlFor="product-promotion">Code promotionnel</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input id="product-promotion" className="mm-input" value={promotionInput}
                      onChange={event => setPromotionInput(event.target.value)} />
                    <button type="button" onClick={applyPromotion} disabled={promotionBusy || !promotionInput.trim()}>Appliquer</button>
                  </div>
                  {promotionMessage && <p role="status">{promotionMessage}</p>}
                  {currentPromotionDiscount > 0 && <p>R&#233;duction {currentPromotionCode} : -{formatProductAmount(currentPromotionDiscount / 100)} &#8364;</p>}
                  <p>Total TTC : <strong>{displayAmount} &#8364;</strong></p>
                </div>
                {error && (
                  <p
                    style={{
                      color: "#ef4444",
                      fontSize: 12,
                      fontFamily: fonts.body,
                    }}
                  >
                    {error}
                  </p>
                )}
                <div
                  style={{
                    display: "flex",
                    gap: 16,
                    marginTop: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    onClick={() => setStep("customize")}
                    style={{
                      ...buttonOutlineGoldStyle({ fullWidth: true }),
                      flex: 1,
                      minWidth: 220,
                    }}
                  >
                    ← Retour
                  </button>
                  <button
                    className="btn-gold"
                    onClick={validateStep}
                    style={{
                      ...buttonGoldStyle({ fullWidth: true }),
                      flex: 1,
                      minWidth: 220,
                    }}
                  >
                    Continuer →
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Payment */}
            {step === "payment" && (
              <div>
                <h3
                  style={{
                    fontFamily: "'Cormorant Garamond',serif",
                    fontSize: "22px",
                    fontWeight: 300,
                    color: "var(--text)",
                    marginBottom: "24px",
                  }}
                >
                  Récapitulatif & Paiement
                </h3>

                {/* ── ORDER CARD ── */}
                <div
                  style={{
                    background: "white",
                    border: "1px solid #f0e6cc",
                    marginBottom: "20px",
                    overflow: "hidden",
                  }}
                >
                  {/* Header */}
                  <div
                    style={{
                      background: "linear-gradient(135deg, #1a1408, #2c200f)",
                      padding: "16px 22px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Cormorant Garamond',serif",
                        fontSize: "13px",
                        letterSpacing: "0.3em",
                        textTransform: "uppercase",
                        color: "#e8d08a",
                      }}
                    >
                      Votre commande
                    </span>
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "10px",
                        letterSpacing: "0.2em",
                        textTransform: "uppercase",
                        color: "rgba(255,255,255,0.4)",
                      }}
                    >
                      MAISON MIROIR
                    </span>
                  </div>

                  {/* Product line */}
                  <div
                    style={{
                      padding: "18px 22px",
                      borderBottom: "1px solid #f5edd8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <p
                        style={{
                          fontFamily: "'Cormorant Garamond',serif",
                          fontSize: "16px",
                          fontWeight: 400,
                          color: "var(--text)",
                          marginBottom: "4px",
                        }}
                      >
                        {product.name}
                      </p>
                      <p
                        style={{
                          fontFamily: "'Jost',sans-serif",
                          fontSize: "10px",
                          letterSpacing: "0.2em",
                          textTransform: "uppercase",
                          color: "var(--gold)",
                        }}
                      >
                        {product.categoryLabel}
                      </p>
                    </div>
                    <span
                      style={{
                        fontFamily: "'Cormorant Garamond',serif",
                        fontSize: "18px",
                        color: "var(--text)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {subtotalDisplayAmount} €
                    </span>
                  </div>

                  <div
                    style={{
                      padding: "10px 22px",
                      borderBottom: "1px solid #faf4e8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "11px",
                        color: "#a08060",
                        letterSpacing: "0.08em",
                      }}
                    >
                      Quantité
                    </span>
                    <span
                      style={{
                        fontFamily: "'Cormorant Garamond',serif",
                        fontSize: "14px",
                        color: "var(--text)",
                        fontStyle: "italic",
                      }}
                    >
                      {qty ?? "-"}
                    </span>
                  </div>

                  {/* Personalization details */}
                  {Object.entries(customValues)
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div
                        key={k}
                        style={{
                          padding: "10px 22px",
                          borderBottom: "1px solid #faf4e8",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "12px",
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "'Jost',sans-serif",
                            fontSize: "11px",
                            color: "#a08060",
                            letterSpacing: "0.08em",
                          }}
                        >
                          {k}
                        </span>
                        <span
                          style={{
                            fontFamily: "'Cormorant Garamond',serif",
                            fontSize: "14px",
                            color: "var(--text)",
                            fontStyle: "italic",
                          }}
                        >
                          {v}
                        </span>
                      </div>
                    ))}

                  {Object.entries(formattedOptions)
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div
                        key={k}
                        style={{
                          padding: "10px 22px",
                          borderBottom: "1px solid #faf4e8",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "12px",
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "'Jost',sans-serif",
                            fontSize: "11px",
                            color: "#a08060",
                            letterSpacing: "0.08em",
                          }}
                        >
                          {k}
                        </span>
                        <span
                          style={{
                            fontFamily: "'Cormorant Garamond',serif",
                            fontSize: "14px",
                            color: "var(--text)",
                            fontStyle: "italic",
                          }}
                        >
                          {v}
                        </span>
                      </div>
                    ))}

                  {/* Delivery */}
                  <div
                    style={{
                      padding: "12px 22px",
                      borderBottom: "1px solid #f5edd8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "11px",
                        color: "#a08060",
                        letterSpacing: "0.08em",
                      }}
                    >
                      Livraison
                    </span>
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "12px",
                        color: selectedShipping ? "var(--text)" : "#b94e4e",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {selectedShipping ? (
                        <span style={{ display: "grid", textAlign: "right", gap: 3 }}>
                          <span>{selectedShipping.shortLabel}</span>
                          <strong>{formatEuro(shippingQuote.price ?? 0)}</strong>
                        </span>
                      ) : (
                        "Aucun mode disponible"
                      )}
                    </span>
                  </div>

                  {/* Shipping delay */}
                  <div
                    style={{
                      padding: "12px 22px",
                      borderBottom: "1px solid #f5edd8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "11px",
                        color: "#a08060",
                        letterSpacing: "0.08em",
                      }}
                    >
                      Délai estimé
                    </span>
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "12px",
                        color: "var(--mid)",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {selectedShipping?.estimatedDelay || "Non disponible"}
                    </span>
                  </div>

                  <div
                    style={{
                      padding: "12px 22px",
                      borderBottom: "1px solid #f5edd8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "11px",
                        color: "#a08060",
                        letterSpacing: "0.08em",
                      }}
                    >
                      Préparation
                    </span>
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "12px",
                        color: "var(--mid)",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {preparationDays} jours ouvrés
                    </span>
                  </div>

                  {currentPromotionDiscount > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 22px" }}>
                      <span>R&#233;duction {currentPromotionCode}</span>
                      <span>-{formatProductAmount(currentPromotionDiscount / 100)} &#8364;</span>
                    </div>
                  )}
                  {/* Subtotal */}
                  <div
                    style={{
                      padding: "12px 22px",
                      borderBottom: "1px solid #f5edd8",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "11px",
                        color: "#a08060",
                        letterSpacing: "0.08em",
                      }}
                    >
                      Sous-total produits
                    </span>
                    <span
                      style={{
                        fontFamily: "'Jost',sans-serif",
                        fontSize: "12px",
                        color: "var(--text)",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {subtotalDisplayAmount} €
                    </span>
                  </div>

                  {/* Total */}
                  <div
                    style={{
                      padding: "18px 22px",
                      background: "linear-gradient(135deg, #fdf8ee, #faf2e0)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <p
                        style={{
                          fontFamily: "'Jost',sans-serif",
                          fontSize: "10px",
                          letterSpacing: "0.3em",
                          textTransform: "uppercase",
                          color: "var(--mid)",
                          marginBottom: "2px",
                        }}
                      >
                        Total TTC
                      </p>
                      <p
                        style={{
                          fontFamily: "'Jost',sans-serif",
                          fontSize: "10px",
                          color: "#b0966a",
                          letterSpacing: "0.05em",
                        }}
                      >
                        Taxes incluses
                      </p>
                    </div>
                    <span
                      style={{
                        fontFamily: "'Cormorant Garamond',serif",
                        fontSize: "32px",
                        fontWeight: 400,
                        color: "var(--gold)",
                        letterSpacing: "0.02em",
                      }}
                    >
                      {displayAmount} €
                    </span>
                  </div>
                </div>

                {/* ── SECURE BADGE ── */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "10px",
                    padding: "14px 0",
                    marginBottom: "16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontFamily: "'Jost',sans-serif",
                      fontSize: "11px",
                      color: "var(--mid)",
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                    }}
                  >
                    <span style={{ fontSize: "14px" }}>🔒</span>
                    <span>Paiement 100% sécurisé</span>
                  </div>
                  {/* Payment icons */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                      justifyContent: "center",
                    }}
                  >
                    {["Visa", "Mastercard", "PayPal", "Amex"].map((brand) => (
                      <div
                        key={brand}
                        style={{
                          background: "white",
                          border: "1px solid #e8d8b0",
                          borderRadius: "4px",
                          padding: "4px 10px",
                          fontFamily: "'Jost',sans-serif",
                          fontSize: "10px",
                          fontWeight: 500,
                          color: "var(--mid)",
                          letterSpacing: "0.05em",
                        }}
                      >
                        {brand}
                      </div>
                    ))}
                  </div>
                </div>

                {/* ── PAYPAL BUTTON ── */}
                <div
                  style={{
                    border: "1px solid #f0e6cc",
                    padding: "20px",
                    background: "white",
                    marginBottom: "14px",
                  }}
                >
                  <p
                    style={{
                      fontFamily: "'Cormorant Garamond',serif",
                      fontSize: "15px",
                      fontWeight: 300,
                      color: "var(--mid)",
                      textAlign: "center",
                      marginBottom: "16px",
                      letterSpacing: "0.05em",
                    }}
                  >
                    Choisissez votre mode de paiement
                  </p>

                  <PayPalButton
                    amount={total}
                    order={{
                      product: {
                        id: product.id,
                        name: product.name,
                        category: product.category,
                        categoryLabel: product.categoryLabel,
                        unitPrice,
                        quantity: qty ?? 1,
                      },
                      customValues: mergedCustomValues,
                      attachments: artworkFile
                        ? [
                            {
                              filename: artworkFile.filename,
                              contentType: artworkFile.contentType,
                              base64: artworkFile.base64,
                            },
                          ]
                        : [],
                      promotionCode: currentPromotionCode || undefined,
                      customer: address,
                      shipping: {
                        id: selectedShipping?.id || "",
                        label: selectedShipping?.label || "",
                        shortLabel: selectedShipping?.shortLabel || "",
                        carrier: selectedShipping?.carrier || "",
                        price: shippingPrice,
                        estimatedDelay:
                          selectedShipping?.estimatedDelay || "",
                      },
                      ...(relayPoint ? { relayPoint } : {}),
                    }}
                  />
                </div>

                {error && (
                  <p
                    style={{
                      color: "#ef4444",
                      fontSize: 12,
                      fontFamily: fonts.body,
                      marginTop: 10,
                      textAlign: "center",
                    }}
                  >
                    {error}
                  </p>
                )}

                {/* ── BACK BUTTON ── */}
                <button
                  className="btn-outline-gold"
                  style={{ width: "100%", marginTop: "8px" }}
                  onClick={() => setStep("address")}
                >
                  ← Modifier la commande
                </button>

                {/* ── REASSURANCE ── */}
                <div
                  style={{
                    marginTop: "20px",
                    padding: "16px",
                    background: "linear-gradient(135deg, #fdf8ee, #faf2e0)",
                    border: "1px solid #f0e6cc",
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                  }}
                >
                  {[
                    { icon: "✦", text: "Pièce unique fabriquée à la main" },
                    { icon: "◈", text: "Emballage cadeau luxe inclus" },
                    { icon: "◇", text: "Gravure laser haute précision" },
                    { icon: "↩", text: "Service client disponible 7j/7" },
                  ].map(({ icon, text }) => (
                    <div
                      key={text}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          color: "var(--gold)",
                          fontSize: "12px",
                          marginTop: "1px",
                          flexShrink: 0,
                        }}
                      >
                        {icon}
                      </span>
                      <span
                        style={{
                          fontFamily: "'Jost',sans-serif",
                          fontSize: "10px",
                          color: "var(--mid)",
                          lineHeight: "1.6",
                          letterSpacing: "0.04em",
                        }}
                      >
                        {text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
