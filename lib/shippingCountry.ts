import type { RelayPoint } from "./mondialRelayTypes";

export const SHIPPING_COUNTRIES = [
  { code: "FR", label: "France", postal: "[0-9]{5}", example: "75001" },
  { code: "BE", label: "Belgique", postal: "[0-9]{4}", example: "1000" },
  { code: "LU", label: "Luxembourg", postal: "[0-9]{4}", example: "1234" },
  { code: "NL", label: "Pays-Bas", postal: "[0-9]{4} ?[A-Z]{2}", example: "1012 AB" },
  { code: "ES", label: "Espagne", postal: "[0-9]{5}", example: "28001" },
  { code: "PT", label: "Portugal", postal: "[0-9]{4}-[0-9]{3}", example: "1000-001" },
  { code: "DE", label: "Allemagne", postal: "[0-9]{5}", example: "10115" },
  { code: "AT", label: "Autriche", postal: "[0-9]{4}", example: "1010" },
  { code: "IT", label: "Italie", postal: "[0-9]{5}", example: "00100" },
  { code: "PL", label: "Pologne", postal: "[0-9]{2}-[0-9]{3}", example: "00-001" },
] as const;
export function shippingCountryCode(country?: string): string {
  const value = (country ?? "France").trim().toUpperCase();
  if (["FR", "FRA", "FRANCE"].includes(value)) return "FR";
  const found = SHIPPING_COUNTRIES.find(c => c.code === value || c.label.toUpperCase() === value);
  if (found) return found.code;
  throw new Error("SHIPPING_COUNTRY_UNAVAILABLE");
}
export function validShippingPostalCode(country: string, value: string) {
  const info = SHIPPING_COUNTRIES.find(c => c.code === country);
  return Boolean(info && new RegExp(`^${info.postal}$`, "i").test(value.trim()));
}
export function splitShippingStreet(country: string, value: string) {
  const prefix = /^\s*(\d+[A-Za-z]?(?:\s*(?:bis|ter|quater))?)\s+(.+?)\s*$/i.exec(value);
  if (prefix) return { houseNo: prefix[1], street: prefix[2] };
  const suffix = country !== "FR" && /^\s*(.+?)\s+(\d+[A-Za-z]?(?:[/-]\d+[A-Za-z]?)?)\s*$/.exec(value);
  return suffix ? { houseNo: suffix[2], street: suffix[1] } : null;
}
// The caller must pass the relay returned by prepareCheckoutOrder (proof verified).
export function paypalShippingCustomer<
  T extends { country?: string; street: string; city: string; zip: string },
>(customer: T, verifiedRelay?: RelayPoint): T {
  const country = shippingCountryCode(customer.country);
  if (!verifiedRelay) return { ...customer, country };
  if (
    verifiedRelay.location.slice(0, 3) !== `${country}-` ||
    !/^[A-Z]{2}-\d{6}$/.test(verifiedRelay.location) ||
    !verifiedRelay.address.some(line => line.trim()) ||
    !verifiedRelay.city.trim() ||
    !validShippingPostalCode(country, verifiedRelay.postalCode)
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
