"use client";

import { SHIPPING_COUNTRIES } from "@/lib/shippingCountry";
import type { ShippingDestination } from "@/lib/mondialRelayTypes";

type Rate = ShippingDestination["rates"][number];

const emptyDestination = (countryCode: string): ShippingDestination => ({
  countryCode,
  enabled: false,
  contractConfirmed: false,
  relayEnabled: false,
  homeEnabled: false,
  rates: [],
});

const euros = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
const toCents = (value: string) => (value === "" ? null : Math.round(Number(value) * 100));

export function destinationReadyIssue(destination: ShippingDestination): string {
  if (!destination.contractConfirmed) return "Confirmez le contrat Mondial Relay pour ce pays.";
  if (!destination.relayEnabled && !destination.homeEnabled) return "Activez au moins un mode de livraison.";
  if (!destination.rates.length) return "Ajoutez au moins une tranche de poids.";
  if (destination.rates.some((r) => (destination.relayEnabled && r.relayPriceCents === null) || (destination.homeEnabled && r.homePriceCents === null)))
    return "Renseignez le tarif de chaque tranche pour les modes activés.";
  return "";
}

export default function ShippingDestinationsAdmin({
  value,
  onChange,
}: {
  value: ShippingDestination[];
  onChange: (next: ShippingDestination[]) => void;
}) {
  // France keeps using the main settings above; only international countries are listed here.
  const countries = SHIPPING_COUNTRIES.filter((country) => country.code !== "FR");
  const current = (code: string) => value.find((d) => d.countryCode === code) ?? emptyDestination(code);
  function update(code: string, patch: Partial<ShippingDestination>) {
    const next = { ...current(code), ...patch };
    if (patch.contractConfirmed === false || patch.relayEnabled !== undefined || patch.homeEnabled !== undefined || patch.rates)
      if (destinationReadyIssue(next)) next.enabled = false;
    if (patch.contractConfirmed === false) next.enabled = false;
    const others = value.filter((d) => d.countryCode !== code);
    onChange([...others, next].sort((a, b) => a.countryCode.localeCompare(b.countryCode)));
  }
  function updateRate(code: string, index: number, patch: Partial<Rate>) {
    update(code, { rates: current(code).rates.map((rate, i) => (i === index ? { ...rate, ...patch } : rate)) });
  }
  return (
    <section style={{ marginTop: 22 }}>
      <h3>Livraison internationale</h3>
      <p className="admin-muted">
        Un pays n’apparaît au checkout que s’il est activé, que le contrat Mondial Relay
        est confirmé et que les tarifs des modes choisis sont renseignés. Le tarif appliqué
        est celui de la plus petite tranche de poids couvrant le colis. La France utilise
        les paramètres ci-dessus.
      </p>
      <div style={{ display: "grid", gap: 14 }}>
        {countries.map((country) => {
          const destination = current(country.code);
          const issue = destinationReadyIssue(destination);
          return (
            <fieldset key={country.code} style={{ display: "grid", gap: 10 }}>
              <legend>{country.label}</legend>
              <label>
                <input type="checkbox" checked={destination.contractConfirmed}
                  onChange={(event) => update(country.code, { contractConfirmed: event.target.checked })} />{" "}
                Mon contrat Mondial Relay autorise la livraison vers ce pays.
              </label>
              <label>
                <input type="checkbox" checked={destination.relayEnabled}
                  onChange={(event) => update(country.code, { relayEnabled: event.target.checked })} />{" "}
                Point Relais disponible
              </label>
              <label>
                <input type="checkbox" checked={destination.homeEnabled}
                  onChange={(event) => update(country.code, { homeEnabled: event.target.checked })} />{" "}
                Livraison à domicile disponible
              </label>
              <div style={{ display: "grid", gap: 8 }}>
                {destination.rates.map((rate, index) => (
                  <div key={index} className="admin-form-grid" style={{ alignItems: "end" }}>
                    <label>
                      Jusqu’à (g)
                      <input type="number" min="1" max="30000" step="1" value={rate.maxWeightGrams}
                        onChange={(event) => updateRate(country.code, index, { maxWeightGrams: Math.trunc(Number(event.target.value)) })} />
                    </label>
                    <label>
                      Point Relais TTC (€)
                      <input type="number" min="0.01" max="1000" step="0.01" value={euros(rate.relayPriceCents)}
                        disabled={!destination.relayEnabled}
                        onChange={(event) => updateRate(country.code, index, { relayPriceCents: toCents(event.target.value) })} />
                    </label>
                    <label>
                      Domicile TTC (€)
                      <input type="number" min="0.01" max="1000" step="0.01" value={euros(rate.homePriceCents)}
                        disabled={!destination.homeEnabled}
                        onChange={(event) => updateRate(country.code, index, { homePriceCents: toCents(event.target.value) })} />
                    </label>
                    <button type="button"
                      onClick={() => update(country.code, { rates: destination.rates.filter((_, i) => i !== index) })}>
                      Supprimer
                    </button>
                  </div>
                ))}
                <div>
                  <button type="button"
                    onClick={() => update(country.code, {
                      rates: [...destination.rates, { maxWeightGrams: Math.min(30000, Math.max(0, ...destination.rates.map((r) => r.maxWeightGrams)) + 1), relayPriceCents: null, homePriceCents: null }],
                    })}>
                    Ajouter une tranche de poids
                  </button>
                </div>
              </div>
              <label>
                <input type="checkbox" checked={destination.enabled} disabled={Boolean(issue) && !destination.enabled}
                  onChange={(event) => update(country.code, { enabled: event.target.checked })} />{" "}
                Activer ce pays au checkout
              </label>
              {issue && <p className="admin-muted" role="status" style={{ margin: 0 }}>{issue}</p>}
            </fieldset>
          );
        })}
      </div>
    </section>
  );
}
