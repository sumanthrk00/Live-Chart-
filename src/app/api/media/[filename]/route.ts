import { NextRequest, NextResponse } from "next/server";
import { readMediaFile } from "@/lib/server-storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const file = await readMediaFile(filename);
  if (!file) {
    return NextResponse.json({ error: "Media file not found" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(file.data), {
    status: 200,
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
