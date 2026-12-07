import { NextResponse } from "next/server";
import { getMondialRelaySettings } from "@/lib/mondialRelaySettings";
import { getPayPalProductionStatus } from "@/lib/commerceSecurity";
import { securityEvent } from "@/lib/observability";
import { getCgvVersion } from "@/lib/legalVersion";
import {
  publicShippingDestinations,
  publicShippingView,
} from "@/lib/publicShippingConfig";
import { settingsForShippingCountry } from "@/lib/shippingDestinations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getMondialRelaySettings();
    const paypal = getPayPalProductionStatus();
    const paymentsEnabled =
      process.env.REAL_PAYMENTS_ENABLED === "true" && paypal.configured;
    const destinations = publicShippingDestinations(settings, paymentsEnabled);
    // Top-level fields keep describing France (or the base settings) for legacy callers.
    const base = publicShippingView(
      settingsForShippingCountry(settings, "FR") ?? {
        ...settings,
        shippingTiers: [],
        homeShippingTiers: [],
        homeDeliveryEnabled: false,
      },
      paymentsEnabled,
    );
    return NextResponse.json(
      {
        ...base,
        cgvVersion: getCgvVersion(settings.preparationDays),
        shopOpen: base.shopOpen || destinations.length > 0,
        paymentsEnabled,
        destinations,
        paypalClientId: paymentsEnabled ? paypal.clientId : "",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    securityEvent("MONDIAL_RELAY_PUBLIC_SETTINGS_READ_FAILED");
    return NextResponse.json(
      { error: "Configuration de livraison momentanément indisponible." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
