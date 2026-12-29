import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionUser,
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { mutateDb, readDb, recordAuditEvent } from "@/lib/server-db";
import { checkRateLimit } from "@/lib/rate-limit";
import { uid } from "@/lib/utils";

const authSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    email: z.string().email(),
    password: z.string().min(6).max(128),
    name: z.string().min(1).max(80),
  }),
  z.object({
    action: z.literal("login"),
    email: z.string().email(),
    password: z.string().min(1).max(128),
  }),
  z.object({
    action: z.literal("logout"),
  }),
]);

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  return NextResponse.json({ user });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`auth:${ip}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many authentication requests. Please wait a moment." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = authSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload. Email and password (min 6 chars) are required." },
        { status: 400 }
      );
    }

    if (parsed.data.action === "logout") {
      const user = await getSessionUser(req);
      if (user) await recordAuditEvent("auth.logout", user.id, user.email);
      const res = NextResponse.json({ user: null });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    if (parsed.data.action === "register") {
      const email = parsed.data.email.trim().toLowerCase();
      const db = await readDb();
      if (db.users.some((u) => u.email === email)) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
      const { hash, salt } = hashPassword(parsed.data.password);
      const regName = parsed.data.name.trim();
      const user = await mutateDb((state) => {
        const created = {
          id: uid("usr"),
          email,
          name: regName,
          role: state.users.length === 0 ? ("owner" as const) : ("member" as const),
          passwordHash: hash,
          salt,
          createdAt: new Date().toISOString(),
        };
        state.users.push(created);
        return created;
      });
      await recordAuditEvent("auth.register", user.id, email);
      const token = signSessionToken(user.id);
      const res = NextResponse.json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.createdAt,
        },
      });
      const isHttps =
        req.nextUrl.protocol === "https:" ||
        req.headers.get("x-forwarded-proto") === "https";
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    // login
    const email = parsed.data.email.trim().toLowerCase();
    const db = await readDb();
    const existing = db.users.find((u) => u.email === email);
    if (!existing || !verifyPassword(parsed.data.password, existing.passwordHash, existing.salt)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await recordAuditEvent("auth.login", existing.id, email);
    const token = signSessionToken(existing.id);
    const res = NextResponse.json({
      user: {
        id: existing.id,
        email: existing.email,
        name: existing.name,
        role: existing.role,
        createdAt: existing.createdAt,
      },
    });
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication error." },
      { status: 500 }
    );
  }
}
