import { createHmac, timingSafeEqual } from "node:crypto";

type SignatureValue = string | number | null | undefined;
type SignatureParameters = Record<string, SignatureValue>;

export function signGmpay(parameters: SignatureParameters, secret: string): string {
  if (!secret) throw new Error("GMPay API secret is required");

  const source = Object.entries(parameters)
    .filter(([key, value]) => key !== "signature" && value != null && value !== "")
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => {
      if (
        !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ||
        /&[A-Za-z_][A-Za-z0-9_]*=/.test(String(value))
      ) {
        throw new Error("Ambiguous GMPay signature parameters");
      }
      if (typeof value === "number" && !Number.isFinite(value)) {
        throw new Error("Invalid GMPay signature parameter");
      }
      return `${key}=${value}`;
    })
    .join("&");

  return createHmac("sha256", secret).update(source).digest("hex");
}

export function verifyGmpaySignature(
  parameters: SignatureParameters,
  secret: string,
): boolean {
  const signature = parameters.signature;
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature)) {
    return false;
  }
  const expected = signGmpay(parameters, secret);
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
}

export function gmpayDecimalUnits(value: string, decimals: number): bigint | null {
  if (
    !Number.isSafeInteger(decimals) ||
    decimals < 0 ||
    decimals > 8 ||
    !/^(?:0|[1-9]\d{0,17})(?:\.\d{1,8})?$/.test(value)
  ) {
    return null;
  }
  const [whole, fraction = ""] = value.split(".");
  if (/[1-9]/.test(fraction.slice(decimals))) return null;
  return BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, "0"));
}

export function sameGmpayAmount(left: string, right: string, decimals: number): boolean {
  const first = gmpayDecimalUnits(left, decimals);
  const second = gmpayDecimalUnits(right, decimals);
  return first !== null && second !== null && first === second;
}
