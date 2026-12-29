import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getProviderStatus, runProviderConnectivityTests } from "@/lib/providers";
import { mutateDb, readDb, recordAuditEvent } from "@/lib/server-db";

export const maxDuration = 30;

const defaultsSchema = z.object({
  textProvider: z.enum(["auto", "gemini", "openai", "anthropic", "groq", "openrouter"]).optional(),
  textModel: z.string().max(120).optional(),
  imageProvider: z.enum(["auto", "openai", "gemini", "hf", "pollinations"]).optional(),
  imageModel: z.string().max(120).optional(),
  videoProvider: z.enum(["auto", "fal", "replicate", "motion-studio"]).optional(),
  videoModel: z.string().max(120).optional(),
  embeddingProvider: z.enum(["auto", "openai", "gemini"]).optional(),
  embeddingModel: z.string().max(120).optional(),
});

export async function GET(req: NextRequest) {
  const shouldTest = req.nextUrl.searchParams.get("test") === "1";
  const db = await readDb();
  const base = shouldTest ? await runProviderConnectivityTests() : getProviderStatus();
  return NextResponse.json({
    ...base,
    defaults: db.providerDefaults,
    usageSummary: db.usage,
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = defaultsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid provider defaults." }, { status: 400 });
    }
    const updated = await mutateDb((db) => {
      db.providerDefaults = {
        ...db.providerDefaults,
        ...parsed.data,
      };
      return db.providerDefaults;
    });
    await recordAuditEvent("provider.defaults.updated", undefined, JSON.stringify(updated));
    return NextResponse.json({ defaults: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not save provider defaults." },
      { status: 500 }
    );
  }
}
