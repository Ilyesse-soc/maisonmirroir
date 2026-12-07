"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type CartItem,
  getCartItemCount,
  mergeCartItems,
} from "@/lib/cart";
import {
  getShippingMethodById,
  MONDIAL_RELAY_HOME_ID,
  MONDIAL_RELAY_POINT_RELAIS_ID,
} from "@/lib/shipping";
import {
  getHomeDeliveryPriceCents,
  getMondialRelayQuote,
  type MondialRelaySettings,
  type RelayPoint,
} from "@/lib/mondialRelayTypes";
import {
  readCart,
  serverCart,
  subscribeCart,
  writeCart,
} from "@/lib/cartStorage";
type AddCartItemInput = Omit<CartItem, "key">;
type CartContextValue = {
  items: CartItem[];
  shippingMethodId: string;
  relayPoint: RelayPoint | null;
  itemCount: number;
  isReady: boolean;
  isDrawerOpen: boolean;
  flashMessage: string;
  selectedShippingPrice: number | null;
  selectedShippingPriceLabel: string;
  shippingConfigurationLoaded: boolean;
  shippingConfigurationError: boolean;
  checkoutEnabled: boolean;
  paypalClientId: string;
  promotionCode: string;
  setPromotionCode: (code: string) => void;
  availableShippingMethodIds: string[];
  preparationDays: number;
  cgvVersion: string;
  retryShippingConfiguration: () => void;
  shippingCountry: string;
  setShippingCountry: (country: string) => void;
  shippingCountries: { code: string; label: string }[];
  catalogLoaded: boolean;
  hasCatalogProduct: (id: string) => boolean;
  getProductPrice: (id: string, fallback: number) => number;
  getProductReferencePrice: (id: string) => number | null;
  getProductPromotionEligibility: (id: string) => boolean;
  isProductAvailable: (id: string, fallback?: boolean) => boolean;
  getShippingPriceQuote: (
    methodId: string,
    itemCount: number,
  ) => { price: number | null; label: string };
  addItem: (item: AddCartItemInput) => Promise<boolean>;
  removeItem: (key: string) => void;
  updateItemQuantity: (key: string, quantity: number) => void;
  clearCart: () => void;
  setShippingMethodId: (id: string) => void;
  setRelayPoint: (point: RelayPoint | null) => void;
  openDrawer: () => void;
  closeDrawer: () => void;
};
const CartContext = createContext<CartContextValue | null>(null);
const ready = () => true,
  notReady = () => false;
const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});
type ShippingSettingsView = Pick<
  MondialRelaySettings,
  | "fulfillmentMode"
  | "manualConnectConfirmed"
  | "serviceCode"
  | "shippingTiers"
  | "homeDeliveryEnabled"
  | "homeDeliveryContractConfirmed"
  | "homeShippingTiers"
  | "preparationDays"
>;
type ShippingDestinationView = {
  countryCode: string;
  label: string;
  shopOpen: boolean;
  availableShippingMethodIds: string[];
  settings: ShippingSettingsView;
};
export function CartProvider({
  children,
  syncEnabled = true,
}: {
  children: React.ReactNode;
  syncEnabled?: boolean;
}) {
  const { items, shippingMethodId, relayPoint, promotionCode } = useSyncExternalStore(
    subscribeCart,
    readCart,
    serverCart,
  );
  const isReady = useSyncExternalStore(subscribeCart, ready, notReady);
  useEffect(() => {
    if (!isReady || !syncEnabled) return;
    const controller = new AbortController();
    void fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({
          id: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
      }),
      signal: controller.signal,
    }).catch(() => {});
    return () => controller.abort();
  }, [items, isReady, syncEnabled]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false),
    [flashMessage, setFlashMessage] = useState("");
  const [publicCatalog, setPublicCatalog] = useState<
    Record<string, { price: number; originalPrice: number | null; promotionEligible: boolean; available: boolean }>
  >({});
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const fetchPublicCatalog = async () => {
    const response = await fetch("/api/commerce/catalog", {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
    const data = (await response.json()) as {
      products?: Array<{ id?: string; price?: number; originalPrice?: number | null; promotionEligible?: boolean; available?: boolean }>;
    };
    const catalog: Record<string, { price: number; originalPrice: number | null; promotionEligible: boolean; available: boolean }> = {};
    for (const product of data.products || []) {
      if (
        typeof product.id === "string" &&
        Number.isSafeInteger(Math.round(Number(product.price) * 100)) &&
        Number(product.price) > 0 &&
        typeof product.available === "boolean"
      )
        catalog[product.id] = {
          price: Number(product.price),
          originalPrice: typeof product.originalPrice === "number" && product.originalPrice > Number(product.price) ? product.originalPrice : null,
          promotionEligible: product.promotionEligible === true,
          available: product.available,
        };
    }
    setPublicCatalog(catalog);
    setCatalogLoaded(true);
    return catalog;
  };
  useEffect(() => {
    let active = true;
    const refresh = () => fetch("/api/commerce/catalog", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
        const data = (await response.json()) as {
          products?: Array<{
            id?: string;
            price?: number;
            originalPrice?: number | null;
            promotionEligible?: boolean;
            available?: boolean;
          }>;
        };
        if (!active) return;
        const catalog: Record<string, { price: number; originalPrice: number | null; promotionEligible: boolean; available: boolean }> =
          {};
        for (const product of data.products || []) {
          if (
            typeof product.id === "string" &&
            Number.isSafeInteger(Math.round(Number(product.price) * 100)) &&
            Number(product.price) > 0 &&
            typeof product.available === "boolean"
          )
            catalog[product.id] = {
              price: Number(product.price),
              originalPrice: typeof product.originalPrice === "number" && product.originalPrice > Number(product.price) ? product.originalPrice : null,
              promotionEligible: product.promotionEligible === true,
              available: product.available,
            };
        }
        setPublicCatalog(catalog);
      })
      .catch(() => {
        if (active) setPublicCatalog({});
      })
      .finally(() => {
        if (active) setCatalogLoaded(true);
      });
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(onFocus, 30000);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    if (!catalogLoaded) return;
    const nextItems = items.map((item) => {
      const current = publicCatalog[item.productId];
      return current ? { ...item, unitPrice: current.price } : item;
    });
    if (
      nextItems.some((item, index) => item.unitPrice !== items[index]?.unitPrice)
    )
      writeCart({
        ...readCart(),
        items: nextItems,
      });
  }, [catalogLoaded, publicCatalog, items]);
  const [shippingCountry, setShippingCountryState] = useState("FR");
  const [shippingConfig, setShippingConfig] = useState<{
    destinations?: ShippingDestinationView[];
    settings: ShippingSettingsView;
    availableShippingMethodIds: string[];
    cgvVersion: string;
    shopOpen: boolean;
    paymentsEnabled: boolean;
    realShippingEnabled: boolean;
    paypalClientId: string;
  } | null>(null);
  const [shippingConfigurationLoaded, setShippingConfigurationLoaded] =
    useState(false);
  const [shippingConfigurationError, setShippingConfigurationError] =
    useState(false);
  const [shippingConfigReload, setShippingConfigReload] = useState(0);
  useEffect(() => {
    let active = true;
    const loadConfiguration = () => fetch("/api/shipping/config", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "SHIPPING_CONFIG_FAILED");
        if (active) {
          setShippingConfig(data);
          setShippingConfigurationError(false);
        }
      })
      .catch(() => {
        if (active) {
          setShippingConfig(null);
          setShippingConfigurationError(true);
        }
      })
      .finally(() => {
        if (active) setShippingConfigurationLoaded(true);
      });
    void loadConfiguration();
    const refresh = () => { void loadConfiguration(); };
    window.addEventListener("focus", refresh);
    const interval = window.setInterval(refresh, 30000);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      clearInterval(interval);
    };
  }, [shippingConfigReload]);
  function retryShippingConfiguration() {
    setShippingConfigurationLoaded(false);
    setShippingConfigurationError(false);
    setShippingConfig(null);
    setShippingConfigReload((current) => current + 1);
  }
  useEffect(() => {
    if (!flashMessage) return;
    const timer = setTimeout(() => setFlashMessage(""), 2200);
    return () => clearTimeout(timer);
  }, [flashMessage]);
  const countryView = (code: string) => {
    if (!shippingConfig) return null;
    if (shippingConfig.destinations)
      return shippingConfig.destinations.find((d) => d.countryCode === code) ?? null;
    return code === "FR"
      ? {
          countryCode: "FR",
          label: "France",
          shopOpen: shippingConfig.shopOpen,
          settings: shippingConfig.settings,
          availableShippingMethodIds: shippingConfig.availableShippingMethodIds,
        }
      : null;
  };
  const shippingCountries = shippingConfig
    ? shippingConfig.destinations
      ? shippingConfig.destinations.map((d) => ({ code: d.countryCode, label: d.label }))
      : [{ code: "FR", label: "France" }]
    : [];
  const activeView = countryView(shippingCountry);
  const priceCentsFor = (
    view: NonNullable<typeof activeView>,
    methodId: string,
    quantity: number,
  ) =>
    methodId === MONDIAL_RELAY_POINT_RELAIS_ID
      ? getMondialRelayQuote(view.settings, quantity)?.priceCents
      : methodId === MONDIAL_RELAY_HOME_ID
        ? getHomeDeliveryPriceCents(view.settings, quantity)
        : null;
  const getShippingPriceQuote = (methodId: string, quantity: number) => {
    const method = getShippingMethodById(methodId);
    if (!method) return { price: null, label: "Indisponible" };
    if (!shippingConfig) return { price: null, label: "Chargement de la livraison…" };
    if (!activeView || !activeView.availableShippingMethodIds.includes(methodId))
      return { price: null, label: "Indisponible" };
    const priceCents = priceCentsFor(activeView, methodId, quantity);
    if (!priceCents) return { price: null, label: "Indisponible pour cette quantité" };
    const price = priceCents / 100;
    return {
      price,
      label: euro.format(price),
    };
  };
  useEffect(() => {
    if (!shippingConfig) return;
    const quantity = getCartItemCount(items);
    const allowed = (activeView?.availableShippingMethodIds ?? []).filter(id => {
      const cents = activeView ? priceCentsFor(activeView, id, quantity) : null;
      return typeof cents === "number" && cents > 0;
    });
    const cart = readCart();
    if (allowed.includes(cart.shippingMethodId)) return;
    const nextMethod = allowed[0] || "";
    if (cart.shippingMethodId !== nextMethod || cart.relayPoint)
      writeCart({ ...cart, shippingMethodId: nextMethod, relayPoint: null });
  }, [shippingConfig, shippingMethodId, items, shippingCountry]);
  const selectedQuote = getShippingPriceQuote(
    shippingMethodId,
    getCartItemCount(items),
  );
  const selectedShippingPrice = selectedQuote.price;
  const selectedShippingPriceLabel = selectedQuote.label;
  const value: CartContextValue = {
    items,
    shippingMethodId,
    relayPoint,
    itemCount: getCartItemCount(items),
    isReady,
    isDrawerOpen,
    flashMessage,
    selectedShippingPrice,
    selectedShippingPriceLabel,
    shippingConfigurationLoaded,
    shippingConfigurationError,
    getShippingPriceQuote,
    availableShippingMethodIds: activeView?.availableShippingMethodIds || [],
    preparationDays: shippingConfig?.settings.preparationDays || 3,
    cgvVersion: shippingConfig?.cgvVersion || "",
    retryShippingConfiguration,
    shippingCountry,
    shippingCountries,
    setShippingCountry(country) {
      if (country === shippingCountry) return;
      // Relay points are country specific.
      writeCart({ ...readCart(), relayPoint: null });
      setShippingCountryState(country);
    },
    checkoutEnabled:
      shippingConfigurationLoaded &&
      Boolean(activeView?.shopOpen) &&
      Boolean(shippingConfig?.paymentsEnabled),
    paypalClientId: shippingConfig?.paypalClientId || "",
    promotionCode: promotionCode || "",
    setPromotionCode(code) {
      writeCart({ ...readCart(), promotionCode: code.trim().slice(0, 80) });
    },
    catalogLoaded,
    hasCatalogProduct(id) {
      return Boolean(publicCatalog[id]);
    },
    getProductPrice(id, fallback) {
      return publicCatalog[id]?.price ?? fallback;
    },
    getProductReferencePrice(id) {
      return publicCatalog[id]?.originalPrice ?? null;
    },
    getProductPromotionEligibility(id) {
      return publicCatalog[id]?.promotionEligible === true;
    },
    isProductAvailable(id, fallback = false) {
      if (id === "modest-era" || id === "paradise-way")
        return publicCatalog[id]?.available === true;
      return publicCatalog[id]?.available ?? fallback;
    },
    async addItem(item) {
      let accepted = item;
      if (item.productId === "modest-era" || item.productId === "paradise-way") {
        try {
          const catalog = await fetchPublicCatalog();
          const entry = catalog[item.productId];
          if (!entry?.available) {
            setFlashMessage("Temporairement indisponible");
            return false;
          }
          accepted = { ...item, unitPrice: entry.price };
        } catch {
          setFlashMessage("Disponibilité momentanément indisponible");
          return false;
        }
      }
      const cart = readCart();
      writeCart({ ...cart, items: mergeCartItems(cart.items, accepted) });
      setFlashMessage("Produit ajout? au panier");
      setIsDrawerOpen(true);
      return true;
    },
    removeItem(key) {
      const cart = readCart();
      writeCart({
        ...cart,
        items: cart.items.filter((item) => item.key !== key),
      });
    },
    updateItemQuantity(key, quantity) {
      if (!Number.isFinite(quantity)) return;
      const cart = readCart();
      writeCart({
        ...cart,
        items: cart.items.map((item) =>
          item.key === key
            ? { ...item, quantity: Math.max(1, Math.trunc(quantity)) }
            : item,
        ),
      });
    },
    clearCart() {
      writeCart({ ...readCart(), items: [], relayPoint: null, promotionCode: "" });
    },
    setShippingMethodId(id) {
      if (getShippingMethodById(id)) {
        const cart = readCart();
        writeCart({
          ...cart,
          shippingMethodId: id,
          relayPoint:
            id === MONDIAL_RELAY_POINT_RELAIS_ID
              ? cart.relayPoint
              : null,
        });
      }
    },
    setRelayPoint(point) {
      if (point && shippingMethodId !== MONDIAL_RELAY_POINT_RELAIS_ID) return;
      writeCart({ ...readCart(), relayPoint: point });
    },
    openDrawer() {
      setIsDrawerOpen(true);
    },
    closeDrawer() {
      setIsDrawerOpen(false);
    },
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw Error("useCart must be used within CartProvider");
  return value;
}
