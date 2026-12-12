import { z } from "zod";
import { formatServicePrice } from "@/lib/paid-service-pricing";
import { gmpayDecimalUnits, sameGmpayAmount, signGmpay } from "@/lib/gmpay-signature";

type GatewayConfig = {
  pid: string;
  secret: string;
  baseUrl: string;
  notifyUrl: string;
  orderName: string;
  /** Empty means the payer selects the network at checkout. */
  network: string;
  allowedNetworks: string[];
};

const DEFAULT_BASE_URL = "https://pay-test.leadsbuysell.ru";
const DEFAULT_ORDER_NAME = "LeadsBuySell";
const DEFAULT_NETWORK = "tron";
const DEFAULT_ALLOWED_NETWORKS = ["tron", "bsc"];

export class GmpayGatewayError extends Error {}

const gatewayOrderSchema = z.object({
  trade_id: z.string().regex(/^\d{20}$/),
  order_id: z.string().min(1).max(128),
  amount: z.string(),
  currency: z.string(),
  actual_amount: z.string(),
  // Empty until the payer selects a network on a selectable order.
  receive_address: z.string().max(128),
  token: z.string(),
  network: z.string(),
  status: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  status_detail: z.enum(["pending", "confirming", "partially_paid", "paid", "overpaid", "expired", "cancelled", "failed", "refunded"]).optional(),
  expiration_time: z.number().int().positive(),
  payment_url: z.string().url(),
});

export type GatewayOrder = z.infer<typeof gatewayOrderSchema>;
type ExpectedOrder = { id: string; currency: string; amountMinor: number };

export function gmpayTestConfig(): GatewayConfig | null {
  if (process.env.GMPAY_TEST_ENABLED !== "true") return null;
  const { GMPAY_TEST_PID: pid, GMPAY_TEST_SECRET: secret } = process.env;
  if (!pid || !/^\d{1,128}$/.test(pid) || !secret) {
    throw new Error("GMPay credentials are not configured");
  }
  const baseUrl = (process.env.GMPAY_TEST_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const notifyUrl = process.env.GMPAY_TEST_NOTIFY_URL || `${baseUrl}/gmpay-test-webhook`;
  const orderName = process.env.GMPAY_TEST_ORDER_NAME || DEFAULT_ORDER_NAME;
  for (const [name, value] of [["GMPAY_TEST_BASE_URL", baseUrl], ["GMPAY_TEST_NOTIFY_URL", notifyUrl]]) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error(`${name} is not a valid URL`);
    }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
      throw new Error(`${name} must be a public HTTPS URL without credentials`);
    }
  }
  if (!orderName.trim() || orderName.length > 100) {
    throw new Error("GMPAY_TEST_ORDER_NAME must be 1 to 100 characters");
  }
  const network = (process.env.GMPAY_TEST_NETWORK ?? DEFAULT_NETWORK).trim().toLowerCase();
  const allowedNetworks = (process.env.GMPAY_TEST_ALLOWED_NETWORKS ?? DEFAULT_ALLOWED_NETWORKS.join(","))
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (allowedNetworks.length === 0 || allowedNetworks.some((value) => !/^[a-z0-9-]{2,20}$/.test(value))) {
    throw new Error("GMPAY_TEST_ALLOWED_NETWORKS must list network codes");
  }
  if (network && !allowedNetworks.includes(network)) {
    throw new Error("GMPAY_TEST_NETWORK must be one of GMPAY_TEST_ALLOWED_NETWORKS");
  }
  return { pid, secret, baseUrl, notifyUrl, orderName, network, allowedNetworks };
}

function validateOrder(value: unknown, order: ExpectedOrder, config: GatewayConfig): GatewayOrder {
  const result = gatewayOrderSchema.safeParse(value);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))].join(", ");
    throw new GmpayGatewayError(`GMPay РІРµСЂРЅСѓР» РЅРµРєРѕСЂСЂРµРєС‚РЅС‹Рµ РїРѕР»СЏ СЃС‡С‘С‚Р°: ${fields}`);
  }
  const parsed = result.data;
  const paymentUrl = new URL(parsed.payment_url);
  const assetAmount = gmpayDecimalUnits(parsed.actual_amount, 6);
  // A selectable order keeps token, network and address empty until the payer
  // picks a network; a closed or expired one may never have been selected.
  const unselected = parsed.token === "" && parsed.network === "" && parsed.receive_address === "";
  if (parsed.order_id !== order.id || parsed.currency !== order.currency ||
      !sameGmpayAmount(parsed.amount, formatServicePrice(order.amountMinor), 2) ||
      (unselected
        ? parsed.status !== 3 && parsed.status !== 4
        : parsed.token !== "USDT" || !config.allowedNetworks.includes(parsed.network)) ||
      (unselected ? assetAmount !== null && assetAmount !== BigInt(0) : assetAmount === null || assetAmount <= BigInt(0)) ||
      paymentUrl.origin !== config.baseUrl || paymentUrl.username || paymentUrl.password ||
      !Number.isSafeInteger(parsed.expiration_time * 1000)) {
    throw new GmpayGatewayError("GMPay РІРµСЂРЅСѓР» РЅРµРѕР¶РёРґР°РЅРЅС‹Рµ РїР°СЂР°РјРµС‚СЂС‹ СЃС‡С‘С‚Р°");
  }
  return parsed;
}

async function requestGateway(url: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    console.error("GMPay connection failed:", error instanceof Error ? error.name : "unknown error");
    throw new GmpayGatewayError("РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕРµРґРёРЅРёС‚СЊСЃСЏ СЃ С‚РµСЃС‚РѕРІС‹Рј GMPay");
  }
  const body: unknown = await response.json().catch(() => null);
  const envelopeResult = z.object({ status_code: z.number(), data: z.unknown().nullable() }).safeParse(body);
  if (!envelopeResult.success) throw new GmpayGatewayError("GMPay РІРµСЂРЅСѓР» РЅРµРєРѕСЂСЂРµРєС‚РЅС‹Р№ РѕС‚РІРµС‚");
  const envelope = envelopeResult.data;
  return { ok: response.ok, httpStatus: response.status, ...envelope };
}

export async function queryGmpayOrder(config: GatewayConfig, order: ExpectedOrder): Promise<GatewayOrder | null> {
  const parameters = { pid: config.pid, order_id: order.id };
  const query = new URLSearchParams({ ...parameters, signature: signGmpay(parameters, config.secret) });
  const response = await requestGateway(`${config.baseUrl}/payments/gmpay/v1/order/query?${query}`);
  if (response.httpStatus === 404 && response.status_code === 10001) return null;
  if (!response.ok || response.status_code !== 200 || !response.data) {
    throw new GmpayGatewayError(`Р—Р°РїСЂРѕСЃ GMPay РѕС‚РєР»РѕРЅС‘РЅ: HTTP ${response.httpStatus}, РєРѕРґ ${response.status_code}`);
  }
  return validateOrder(response.data, order, config);
}

export async function createGmpayOrder(config: GatewayConfig, order: ExpectedOrder): Promise<GatewayOrder> {
  const parameters: Record<string, string> = {
    pid: config.pid,
    order_id: order.id,
    currency: order.currency,
    amount: formatServicePrice(order.amountMinor),
    notify_url: config.notifyUrl,
    name: config.orderName,
  };
  if (config.network) {
    parameters.token = "USDT";
    parameters.network = config.network;
  }
  const response = await requestGateway(`${config.baseUrl}/payments/gmpay/v1/order/create-transaction`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...parameters, signature: signGmpay(parameters, config.secret) }),
  });
  if (response.status_code === 10002) {
    const existing = await queryGmpayOrder(config, order);
    if (!existing) throw new Error("GMPay reported a duplicate order but it was not found");
    return existing;
  }
  if (!response.ok || response.status_code !== 200 || !response.data) {
    throw new GmpayGatewayError(`РЎРѕР·РґР°РЅРёРµ СЃС‡С‘С‚Р° РѕС‚РєР»РѕРЅРµРЅРѕ: HTTP ${response.httpStatus}, РєРѕРґ ${response.status_code}`);
  }
  return validateOrder(response.data, order, config);
}
