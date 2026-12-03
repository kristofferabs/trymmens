export const SCORE_STEP_VALUES = [
  0, 1, 2, 3, 4, 5, 6, 7,
  ...Array.from({ length: 21 }, (_, index) => (80 + index) / 10),
] as const;

export function isValidScore(value: number): boolean {
  return Number.isFinite(value)
    && value >= 0
    && value <= 10
    && (Number.isInteger(value) || (value >= 8 && Math.abs(value * 10 - Math.round(value * 10)) < Number.EPSILON));
}

export function formatScore(value: number | null): string {
  return value === null ? "—" : value.toFixed(1);
}

export function formatHiddenScore(value: number | null, scoresRevealed: boolean): string {
  return scoresRevealed ? formatScore(value) : "—";
}

export function precisionToSlider(value: number): number {
  return Math.round(value * 10);
}

export function sliderToPrecision(value: number): number {
  return Number((value / 10).toFixed(1));
}
