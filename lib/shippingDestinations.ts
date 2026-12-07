import type { MondialRelaySettings, ShippingTier } from "./mondialRelayTypes";
import { SHIPPING_COUNTRIES } from "./shippingCountry";

// Countries are supported technically; only an explicitly confirmed contract enables sales.
export function settingsForShippingCountry(settings: MondialRelaySettings, country: string): MondialRelaySettings | null {
  const destination = settings.destinations?.find(d => d.countryCode === country);
  if (!destination) return country === "FR" ? settings : null;
  if (!destination.enabled || !destination.contractConfirmed) return null;
  const tiers = (source: ShippingTier[], mode: "relay" | "home") => source.map(tier => {
    const rate = destination.rates.filter(r => tier.weightGrams && r.maxWeightGrams >= tier.weightGrams)
      .sort((a,b) => a.maxWeightGrams-b.maxWeightGrams)[0];
    const price = rate?.[mode === "relay" ? "relayPriceCents" : "homePriceCents"];
    const enabled = mode === "relay" ? destination.relayEnabled : destination.homeEnabled;
    return { ...tier, customerPriceCents: enabled ? price ?? null : null, confirmed: tier.confirmed && enabled && typeof price === "number" && price > 0 };
  });
  return { ...settings, shippingTiers: tiers(settings.shippingTiers, "relay"),
    homeShippingTiers: tiers(settings.homeShippingTiers, "home"),
    homeDeliveryEnabled: destination.homeEnabled, homeDeliveryContractConfirmed: destination.homeEnabled };
}

export function configuredShippingCountries(settings: MondialRelaySettings) {
  return SHIPPING_COUNTRIES.flatMap(country => {
    const resolved = settingsForShippingCountry(settings, country.code);
    return resolved ? [{ countryCode: country.code, label: country.label, settings: resolved }] : [];
  });
}
