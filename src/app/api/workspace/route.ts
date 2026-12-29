import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { mutateDb, readDb } from "@/lib/server-db";
import type { ChatSession, CreativeProject, HistoryItem } from "@/shared/types/chartbot";

const syncSchema = z.object({
  sessions: z.array(z.any()).optional(),
  history: z.array(z.any()).optional(),
  projects: z.array(z.any()).optional(),
});

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ user: null, sessions: [], history: [], projects: [] });
  }
  const db = await readDb();
  return NextResponse.json({
    user,
    sessions: db.sessionsByUser[user.id] ?? [],
    history: db.historyByUser[user.id] ?? [],
    projects: db.projectsByUser[user.id] ?? [],
    providerDefaults: db.providerDefaults,
  });
}

export async function PUT(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid workspace payload." }, { status: 400 });
    }
    await mutateDb((db) => {
      if (parsed.data.sessions) {
        db.sessionsByUser[user.id] = (parsed.data.sessions as ChatSession[]).slice(0, 60);
      }
      if (parsed.data.history) {
        db.historyByUser[user.id] = (parsed.data.history as HistoryItem[]).slice(0, 80);
      }
      if (parsed.data.projects) {
        db.projectsByUser[user.id] = (parsed.data.projects as CreativeProject[]).slice(0, 60);
      }
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync workspace." },
      { status: 500 }
    );
  }
}
