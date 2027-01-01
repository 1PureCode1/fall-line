/** Small, deterministic number formatters shared by the interface and notes. */

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

/** A compact loss value with enough precision to watch it change. */
export function formatLoss(value: number): string {
  if (!isFiniteNumber(value)) {
    return "—";
  }
  const magnitude = Math.abs(value);
  if (magnitude === 0) {
    return "0";
  }
  if (magnitude >= 1000 || magnitude < 0.001) {
    return value.toExponential(1).replace("e+", "e");
  }
  if (magnitude >= 100) {
    return value.toFixed(1);
  }
  if (magnitude >= 1) {
    return value.toFixed(2);
  }
  return value.toFixed(4);
}

/** A signed coordinate, rounded to the map's working precision. */
export function formatCoordinate(value: number): string {
  if (!isFiniteNumber(value)) {
    return "—";
  }
  const rounded = value.toFixed(2);
  return rounded === "-0.00" ? "0.00" : rounded;
}

/** A learning rate without noisy trailing zeroes. */
export function formatAlpha(value: number): string {
  if (!isFiniteNumber(value)) {
    return "—";
  }
  if (value === 0) {
    return "0";
  }
  return Number(value.toPrecision(3)).toString();
}

/** Zero-padded step counter used in map and observation readouts. */
export function formatStep(iteration: number): string {
  if (!isFiniteNumber(iteration)) {
    return "—";
  }
  return Math.max(0, Math.trunc(iteration)).toString().padStart(3, "0");
}

/** A compact, URL-friendly number with a controlled significant-digit budget. */
export function compactNumber(value: number, significantDigits = 6): string {
  if (!isFiniteNumber(value)) {
    return "0";
  }
  return Number(value.toPrecision(significantDigits)).toString();
}
