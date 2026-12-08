import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { Role } from "@/generated/prisma/enums";
import { prisma } from "./prisma";

const COOKIE_NAME = "lbs_token";
const TOKEN_TTL = "7d";

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  role: Role;
};

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createToken(user: SessionUser) {
  return new SignJWT({
    sub: String(user.id),
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TOKEN_TTL)
    .sign(getSecret());
}

export async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (!payload.sub) return null;
    return {
      id: Number(payload.sub),
      email: String(payload.email),
      name: String(payload.name),
      role: payload.role as Role,
    };
  } catch {
    return null;
  }
}

export function setAuthCookie(response: NextResponse, token: string) {
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearAuthCookie(response: NextResponse) {
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

async function getSessionFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const session = await verifyToken(token);
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: {
      id: session.id,
      emailVerifiedAt: { not: null },
      isBlocked: false,
    },
    select: { id: true, email: true, name: true, role: true },
  });
  return user;
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  return getSessionFromToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function getRequestSession(request: NextRequest): Promise<SessionUser | null> {
  return getSessionFromToken(request.cookies.get(COOKIE_NAME)?.value);
}

export async function requireUser() {
  const user = await getSession();
  if (!user) {
    return { user: null as SessionUser | null, error: unauthorized("Требуется авторизация") };
  }
  return { user, error: null as NextResponse | null };
}

export async function requireAdmin() {
  const { user, error } = await requireUser();
  if (error) return { user: null as SessionUser | null, error };
  if (!user || user.role !== "admin") {
    return { user: null as SessionUser | null, error: forbidden("Доступ только для администратора") };
  }
  return { user, error: null as NextResponse | null };
}

export function unauthorized(message = "Unauthorized") {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbidden(message = "Forbidden") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function badRequest(message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status: 400 });
}
