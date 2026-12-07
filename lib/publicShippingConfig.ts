import "server-only";
import {
  getMondialRelayProductionReadiness,
} from "@/lib/mondialRelaySettings";
import type { MondialRelaySettings } from "@/lib/mondialRelayTypes";
import { configuredShippingCountries } from "@/lib/shippingDestinations";
import {
  MONDIAL_RELAY_HOME_ID,
  MONDIAL_RELAY_POINT_RELAIS_ID,
} from "@/lib/shipping";

type Tier = MondialRelaySettings["shippingTiers"][number];

const completePublicTier = (tier: Tier) =>
  tier.confirmed &&
  typeof tier.weightGrams === "number" &&
  tier.weightGrams > 0 &&
  typeof tier.lengthCm === "number" &&
  tier.lengthCm > 0 &&
  typeof tier.widthCm === "number" &&
  tier.widthCm > 0 &&
  typeof tier.depthCm === "number" &&
  tier.depthCm > 0 &&
  typeof tier.customerPriceCents === "number" &&
  tier.customerPriceCents > 0;

const manualPublicTier = (tier: Tier) =>
  tier.confirmed &&
  Number.isInteger(tier.weightGrams) &&
  Boolean(tier.weightGrams) &&
  tier.weightGrams! > 0 &&
  Number.isInteger(tier.customerPriceCents) &&
  Boolean(tier.customerPriceCents) &&
  tier.customerPriceCents! > 0;

export function publicShippingView(
  settings: MondialRelaySettings,
  paymentsEnabled: boolean,
  env: Record<string, string | undefined> = process.env,
) {
  const relay = getMondialRelayProductionReadiness(settings);
  const homeModeReady =
    relay.homeDeliveryReady && env.REAL_SHIPPING_ENABLED === "true";
  const realShippingEnabled = relay.checkoutShippingReady || homeModeReady;
  const realShipmentCreationEnabled =
    relay.shipmentCreationEnabled ||
    (homeModeReady && env.REAL_SHIPMENT_CREATION_ENABLED === "true");
  const manualShippingReady = relay.manualShippingReady && realShippingEnabled;
  const fulfillmentReady =
    settings.fulfillmentMode === "manual_connect"
      ? manualShippingReady
      : realShipmentCreationEnabled;
  const shopOpen =
    env.SHOP_OPEN === "true" &&
    paymentsEnabled &&
    realShippingEnabled &&
    fulfillmentReady;
  const publicShippingTiers = settings.shippingTiers.filter(
    settings.fulfillmentMode === "manual_connect"
      ? manualPublicTier
      : completePublicTier,
  );
  const publicHomeShippingTiers =
    settings.homeDeliveryEnabled &&
    (settings.homeDeliveryContractConfirmed ||
      (settings.fulfillmentMode === "manual_connect" &&
        settings.manualConnectConfirmed))
      ? settings.homeShippingTiers.filter(completePublicTier)
      : [];
  const availableShippingMethodIds = [
    ...(relay.checkoutShippingReady ? [MONDIAL_RELAY_POINT_RELAIS_ID] : []),
    ...(homeModeReady ? [MONDIAL_RELAY_HOME_ID] : []),
  ];
  return {
    settings: {
      serviceCode: settings.serviceCode,
      shippingTiers: publicShippingTiers,
      homeShippingTiers: publicHomeShippingTiers,
      homeDeliveryEnabled: homeModeReady,
      homeDeliveryContractConfirmed: settings.homeDeliveryContractConfirmed,
      manualConnectConfirmed: settings.manualConnectConfirmed,
      preparationDays: settings.preparationDays,
      fulfillmentMode: settings.fulfillmentMode,
    },
    availableShippingMethodIds,
    shopOpen,
    realShippingEnabled,
    realShipmentCreationEnabled,
    manualShippingReady,
    fulfillmentReady,
  };
}

// Only countries that can actually be sold (at least one usable mode) are exposed.
export function publicShippingDestinations(
  settings: MondialRelaySettings,
  paymentsEnabled: boolean,
  env: Record<string, string | undefined> = process.env,
) {
  return configuredShippingCountries(settings).flatMap((country) => {
    const view = publicShippingView(country.settings, paymentsEnabled, env);
    return view.shopOpen && view.availableShippingMethodIds.length
      ? [{ countryCode: country.countryCode, label: country.label, ...view }]
      : [];
  });
}
