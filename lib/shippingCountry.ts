import type { RelayPoint } from "./mondialRelayTypes";

// Only France is served. Never infer a country from a postcode or relay point.
export function shippingCountryCode(country?: string): "FR" {
  const value = (country ?? "France").trim().toUpperCase();
  if (["FR", "FRA", "FRANCE"].includes(value)) return "FR";
  throw new Error("SHIPPING_COUNTRY_UNAVAILABLE");
}
// The caller must pass the relay returned by prepareCheckoutOrder (proof verified).
export function paypalShippingCustomer<
  T extends { country?: string; street: string; city: string; zip: string },
>(customer: T, verifiedRelay?: RelayPoint): T {
  const country = shippingCountryCode(customer.country);
  if (!verifiedRelay) return { ...customer, country };
  if (
    !/^FR-\d{6}$/.test(verifiedRelay.location) ||
    !verifiedRelay.address.some(line => line.trim()) ||
    !verifiedRelay.city.trim() ||
    !/^\d{5}$/.test(verifiedRelay.postalCode)
  )
    throw new Error("RELAY_SHIPPING_ADDRESS_INVALID");
  return {
    ...customer,
    country,
    street: verifiedRelay.address.filter((line) => line.trim()).join(", "),
    city: verifiedRelay.city,
    zip: verifiedRelay.postalCode,
  };
}
