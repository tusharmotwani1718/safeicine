const units = [
  ["tablet", /^(?:tablets?|tabs?\.?)$/i],
  ["capsule", /^(?:capsules?|caps?\.?)$/i],
  ["ml", /^ml$/i],
  ["drop", /^drops?$/i],
  ["puff", /^puffs?$/i],
  ["unit", /^units?$/i],
  ["mg", /^mg$/i],
] as const;

export const hindiQuantityUnits: Record<(typeof units)[number][0], string> = {
  tablet: "गोली",
  capsule: "कैप्सूल",
  ml: "मिलीलीटर",
  drop: "बूँद",
  puff: "पफ़",
  unit: "यूनिट",
  mg: "मिलीग्राम",
};

export function parseMedicationQuantity(written: string) {
  // Match the written amount before normalizing fractions, so 1½ cannot become 11/2.
  const match = /^(\d+(?:\.\d+|\s*[/⁄]\s*\d+)?|[¼½¾])\s*([a-z.]+)$/i.exec(
    written.trim(),
  );
  if (!match?.[1] || !match[2]) return null;

  const unit = units.find(([, pattern]) => pattern.test(match[2]!))?.[0];
  if (!unit) return null;
  const [numerator = 0, denominator = 1] = match[1]
    .normalize("NFKC")
    .split(/[/⁄]/)
    .map(Number);
  const amount = numerator / denominator;
  return Number.isFinite(amount) && amount > 0
    ? { amount, writtenAmount: match[1], unit }
    : null;
}
