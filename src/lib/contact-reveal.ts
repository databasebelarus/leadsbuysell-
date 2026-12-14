import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { lockListing } from "@/lib/paid-service-locking";

const USER_LIMIT = 50;
const IP_LIMIT = 200;
const WINDOW_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = 7 * WINDOW_MS;
const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

let lastCleanupAt = 0;

export class ContactRevealError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

function clientIp(request: Request): string {
  let ip = request.headers.get("x-real-ip")?.trim() ?? "";
  if (!ip && process.env.CONTACT_REVEAL_LOCAL_MODE === "true") {
    const appUrl = process.env.APP_URL;
    if (appUrl) {
      const { hostname } = new URL(appUrl);
      if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) ip = "127.0.0.1";
    }
  }
  const version = isIP(ip);
  if (!version) throw new ContactRevealError("Не удалось определить адрес подключения. Обратитесь в поддержку.", 503);
  if (version === 4) return ip;

  const normalized = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(normalized);
  if (!mapped) return normalized;
  const high = parseInt(mapped[1], 16);
  const low = parseInt(mapped[2], 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

function hashIp(ip: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return createHmac("sha256", secret).update("contact-reveal-ip\0").update(ip).digest("hex");
}

async function cleanupExpired(now: Date) {
  if (now.getTime() - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = now.getTime();
  const cutoff = new Date(now.getTime() - RETENTION_MS);
  try {
    await prisma.$executeRaw`DELETE FROM contact_reveals WHERE revealed_at < ${cutoff} ORDER BY revealed_at LIMIT 1000`;
    await prisma.$executeRaw`DELETE FROM contact_reveal_ips WHERE revealed_at < ${cutoff} ORDER BY revealed_at LIMIT 1000`;
    await prisma.$executeRaw`DELETE FROM contact_reveal_ip_locks WHERE touched_at < ${cutoff} ORDER BY touched_at LIMIT 1000`;
  } catch (error) {
    console.error("Contact reveal cleanup failed", error);
  }
}

export async function revealListingContacts(user: SessionUser, listingId: number, request: Request) {
  const result = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const listing = await transaction.listing.findUnique({
      where: { id: listingId },
      select: {
        userId: true, status: true, isPaused: true,
        contactTelegram: true, contactPhone: true, contactEmail: true, contactMax: true,
      },
    });
    if (!listing) throw new ContactRevealError("Объявление не найдено", 404);
    const exempt = user.role === "admin" || user.id === listing.userId;
    if (!exempt && (listing.status !== "approved" || listing.isPaused)) {
      throw new ContactRevealError("Объявление не найдено", 404);
    }

    if (!exempt) {
      const ipHash = hashIp(clientIp(request));
      await transaction.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const touchedAt = new Date();
      await transaction.$executeRaw`
        INSERT INTO contact_reveal_ip_locks (ip_hash, touched_at)
        VALUES (${ipHash}, ${touchedAt})
        ON DUPLICATE KEY UPDATE touched_at = ${touchedAt}
      `;
      const now = new Date();
      const cutoff = new Date(now.getTime() - WINDOW_MS);
      const [userReveal, ipReveal] = await Promise.all([
        transaction.contactReveal.findUnique({ where: { userId_listingId: { userId: user.id, listingId } } }),
        transaction.contactRevealIp.findUnique({ where: { ipHash_listingId: { ipHash, listingId } } }),
      ]);
      const userIsNew = !userReveal || userReveal.revealedAt <= cutoff;
      const ipIsNew = !ipReveal || ipReveal.revealedAt <= cutoff;
      if (userIsNew) {
        const count = await transaction.contactReveal.count({ where: { userId: user.id, revealedAt: { gt: cutoff } } });
        if (count >= USER_LIMIT) throw new ContactRevealError("Достигнут лимит: 50 разных объявлений за 24 часа. Попробуйте позже.", 429);
      }
      if (ipIsNew) {
        const count = await transaction.contactRevealIp.count({ where: { ipHash, revealedAt: { gt: cutoff } } });
        if (count >= IP_LIMIT) throw new ContactRevealError("Достигнут лимит открытий с этого IP-адреса. Попробуйте позже.", 429);
      }
      if (userIsNew) {
        await transaction.contactReveal.upsert({
          where: { userId_listingId: { userId: user.id, listingId } },
          create: { userId: user.id, listingId, revealedAt: now },
          update: { revealedAt: now },
        });
      }
      if (ipIsNew) {
        await transaction.contactRevealIp.upsert({
          where: { ipHash_listingId: { ipHash, listingId } },
          create: { ipHash, listingId, revealedAt: now },
          update: { revealedAt: now },
        });
      }
    }

    return {
      telegram: listing.contactTelegram,
      phone: listing.contactPhone,
      email: listing.contactEmail,
      max: listing.contactMax,
    };
  }, { isolationLevel: "ReadCommitted" });
  await cleanupExpired(new Date());
  return result;
}
