export function euroInputCents(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized))
    throw new Error("Saisissez un montant en euros avec au maximum deux décimales.");
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > 2147483647)
    throw new Error("Ce montant est trop élevé.");
  return cents;
}

export function promotionLocalDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);
}

export function promotionStatus(promo: {
  active: boolean; starts_at: string | null; ends_at: string | null;
  max_redemptions: number | null; redeemed_count: number; reserved_count: number;
}, now = Date.now()) {
  if (!promo.active) return "Désactivée";
  if (promo.ends_at && Date.parse(promo.ends_at) <= now) return "Expirée";
  if (promo.starts_at && Date.parse(promo.starts_at) > now) return "À venir";
  if (promo.max_redemptions !== null && promo.redeemed_count + promo.reserved_count >= promo.max_redemptions)
    return "Épuisée";
  return "Active";
}
