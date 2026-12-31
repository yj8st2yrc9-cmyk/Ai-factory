interface Scaled {
  n: bigint;
  scale: number;
}

function scaled(value: string): Scaled {
  if (!/^-?\d+(\.\d+)?$/.test(value)) throw new Error(`Invalid decimal: ${value}`);
  const negative = value.startsWith("-");
  const raw = negative ? value.slice(1) : value;
  const [whole, fraction = ""] = raw.split(".");
  const n = BigInt(whole + fraction);
  return { n: negative ? -n : n, scale: fraction.length };
}

function align(left: Scaled, right: Scaled): { a: bigint; b: bigint; scale: number } {
  const scale = Math.max(left.scale, right.scale);
  return {
    a: left.n * 10n ** BigInt(scale - left.scale),
    b: right.n * 10n ** BigInt(scale - right.scale),
    scale
  };
}

function formatScaled(n: bigint, scale: number, places: number): string {
  const negative = n < 0n;
  const abs = negative ? -n : n;
  const paddedPlaces = Math.max(places, 0);
  const text = abs.toString().padStart(scale + 1, "0");
  if (scale <= paddedPlaces) {
    const whole = scale === 0 ? text : text.slice(0, text.length - scale) || "0";
    const fraction = (scale === 0 ? "" : text.slice(text.length - scale)).padEnd(paddedPlaces, "0");
    return `${negative ? "-" : ""}${whole}${paddedPlaces > 0 ? `.${fraction}` : ""}`;
  }
  const cut = text.length - scale;
  const whole = text.slice(0, cut) || "0";
  const fractionFull = text.slice(cut);
  const roundDigit = Number(fractionFull[paddedPlaces] ?? "0");
  let fraction = fractionFull.slice(0, paddedPlaces);
  let wholeValue = BigInt(whole);
  if (roundDigit >= 5) {
    const bumped = BigInt(fraction || "0") + 1n;
    const limit = 10n ** BigInt(paddedPlaces);
    if (bumped >= limit) {
      wholeValue += 1n;
      fraction = "0".repeat(paddedPlaces);
    } else {
      fraction = bumped.toString().padStart(paddedPlaces, "0");
    }
  }
  return `${negative ? "-" : ""}${wholeValue.toString()}${paddedPlaces > 0 ? `.${fraction}` : ""}`;
}

export function compareDecimal(left: string, right: string): number {
  const aligned = align(scaled(left), scaled(right));
  if (aligned.a > aligned.b) return 1;
  if (aligned.a < aligned.b) return -1;
  return 0;
}

export function addDecimal(left: string, right: string, places: number): string {
  const aligned = align(scaled(left), scaled(right));
  return formatScaled(aligned.a + aligned.b, aligned.scale, places);
}

export function subtractDecimal(left: string, right: string, places: number): string {
  const aligned = align(scaled(left), scaled(right));
  return formatScaled(aligned.a - aligned.b, aligned.scale, places);
}

export function multiplyDecimal(left: string, right: string, places: number): string {
  const a = scaled(left);
  const b = scaled(right);
  return formatScaled(a.n * b.n, a.scale + b.scale, places);
}

export function divideDecimal(numerator: string, denominator: string, places: number): string | null {
  const num = scaled(numerator);
  const den = scaled(denominator);
  if (den.n === 0n) return null;
  const factor = 10n ** BigInt(places);
  const scaledNum = num.n * factor * 10n ** BigInt(den.scale);
  const scaledDen = den.n * 10n ** BigInt(num.scale);
  const quotient = scaledDen < 0n
    ? (scaledNum - (-scaledDen) / 2n) / scaledDen
    : (scaledNum + scaledDen / 2n) / scaledDen;
  return formatScaled(quotient, places, places);
}

export function absDecimal(value: string): string {
  return value.startsWith("-") ? value.slice(1) : value;
}

export function isPositiveDecimal(value: string): boolean {
  try {
    return compareDecimal(value, "0") > 0;
  } catch {
    return false;
  }
}

export function maxDecimal(left: string, right: string): string {
  return compareDecimal(left, right) >= 0 ? left : right;
}

export function minDecimal(left: string, right: string): string {
  return compareDecimal(left, right) <= 0 ? left : right;
}
