export function parseEuroCents(value: string): number | null {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 2147483647 ? cents : null;
}

export function reductionPercent(priceCents: number, referenceCents: number): number {
  return Math.round((referenceCents - priceCents) * 100 / referenceCents);
}
