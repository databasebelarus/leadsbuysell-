import { z } from "zod";
import { gmpayTestConfig } from "@/lib/gmpay-test-gateway";
import { sameGmpayAmount, verifyGmpaySignature } from "@/lib/gmpay-signature";
import { PaidServiceError, reconcilePaidServiceOrder } from "@/lib/paid-service-orders";
import { formatServicePrice } from "@/lib/paid-service-pricing";
import { prisma } from "@/lib/prisma";
import { reconcileWalletTopup, recordReviewedTopupNotification } from "@/lib/test-wallet";

const notificationSchema = z.record(
  z.string(),
  z.union([z.string(), z.number().finite(), z.null()]),
).and(z.object({
  pid: z.string(),
  trade_id: z.string().regex(/^\d{20}$/),
  order_id: z.string().uuid(),
  amount: z.string(),
  actual_amount: z.string(),
  receive_address: z.string(),
  token: z.string(),
  status: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  signature: z.string(),
}));

async function readBody(request: Request): Promise<string> {
  if (!request.body) throw new PaidServiceError("Пустое уведомление", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 65_536) throw new PaidServiceError("Слишком большое уведомление", 413);
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: Request) {
  try {
    const config = gmpayTestConfig();
    if (!config) return new Response("payments disabled", { status: 503 });
    const text = await readBody(request);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return new Response("invalid JSON", { status: 400 });
    }
    const result = notificationSchema.safeParse(json);
    if (!result.success) return new Response("invalid payload", { status: 400 });
    const payload = result.data;
    let validSignature = false;
    try {
      validSignature = verifyGmpaySignature(payload, config.secret);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "Ambiguous GMPay signature parameters") throw error;
    }
    if (!validSignature || payload.pid !== config.pid) {
      return new Response("invalid signature", { status: 401 });
    }
    const [serviceOrder, topup] = await Promise.all([
      prisma.paidServiceOrder.findUnique({ where: { id: payload.order_id } }),
      prisma.walletTopup.findUnique({ where: { id: payload.order_id } }),
    ]);
    if (serviceOrder && topup) {
      console.error(`Ambiguous GMPay order ID ${payload.order_id}`);
      return new Response("ambiguous order", { status: 500 });
    }
    const order = serviceOrder ?? topup;
    if (!order || !sameGmpayAmount(payload.amount, formatServicePrice(order.amountMinor), 2)) {
      return new Response("order mismatch", { status: 400 });
    }
    // A selectable order reports an empty token until the payer picks a network.
    if (payload.token !== "" && payload.token !== "USDT") {
      return new Response("order mismatch", { status: 400 });
    }
    const matchesSnapshot = (tradeId: string, actualAmount: string, address: string) =>
      payload.trade_id === tradeId &&
      (!actualAmount || sameGmpayAmount(actualAmount, "0", 6) || !payload.actual_amount ||
        sameGmpayAmount(payload.actual_amount, actualAmount, 6)) &&
      (!address || !payload.receive_address || payload.receive_address === address);
    if (order.tradeId && order.actualAmount && order.receiveAddress &&
        !matchesSnapshot(order.tradeId, order.actualAmount, order.receiveAddress)) {
      return new Response("order mismatch", { status: 400 });
    }
    if (topup) {
      const transactionId = payload.block_transaction_id;
      const paymentEvidence = payload.status === 2 ||
        (typeof transactionId === "string" && transactionId.trim().length > 0);
      const paymentSignal = payload.status === 1 || paymentEvidence;
      if (await recordReviewedTopupNotification(order.id, payload.trade_id, paymentSignal, paymentEvidence)) {
        return new Response("ok", { status: 200, headers: { "content-type": "text/plain" } });
      }
    }
    if (order.status !== "review" && (topup || order.status !== "paid")) {
      const validateProvider = (provider: import("@/lib/gmpay-test-gateway").GatewayOrder) =>
        matchesSnapshot(provider.trade_id, provider.actual_amount, provider.receive_address) &&
        (payload.status !== 2 || provider.status === 2);
      if (topup) {
        await reconcileWalletTopup(order.id, validateProvider);
      } else {
        await reconcilePaidServiceOrder(order.id, validateProvider);
      }
    }
    return new Response("ok", { status: 200, headers: { "content-type": "text/plain" } });
  } catch (error) {
    if (error instanceof PaidServiceError && error.status < 500) {
      return new Response(error.message, { status: error.status });
    }
    console.error("GMPay webhook failed", error);
    return new Response("processing error", { status: 500 });
  }
}
