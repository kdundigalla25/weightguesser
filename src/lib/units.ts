export const UNITS = {
  g: { label: "g", toGrams: 1 },
  kg: { label: "kg", toGrams: 1000 },
  oz: { label: "oz", toGrams: 28.349523125 },
  lb: { label: "lb", toGrams: 453.59237 },
} as const;
export type Unit = keyof typeof UNITS;

export function toGrams(value: number, unit: Unit) {
  return value * UNITS[unit].toGrams;
}

/** "450 g" or "2.25 kg", plus the pound equivalent. */
export function formatWeight(grams: number, withImperial = true) {
  const metric =
    grams >= 1000
      ? `${(grams / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`
      : `${grams.toLocaleString(undefined, { maximumFractionDigits: 1 })} g`;
  if (!withImperial) return metric;
  const lb = grams / UNITS.lb.toGrams;
  const imperial =
    lb >= 1
      ? `${lb.toLocaleString(undefined, { maximumFractionDigits: 2 })} lb`
      : `${(grams / UNITS.oz.toGrams).toLocaleString(undefined, { maximumFractionDigits: 1 })} oz`;
  return `${metric} (${imperial})`;
}

/** Scores are grams off; shown with thousands separators. */
export function formatScore(score: number) {
  return `${score.toLocaleString(undefined, { maximumFractionDigits: 1 })} g`;
}
