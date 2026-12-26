import { NextRequest, NextResponse } from "next/server";
import { getProviderStatus, runProviderConnectivityTests } from "@/lib/providers";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const shouldTest = req.nextUrl.searchParams.get("test") === "1";
  if (shouldTest) {
    const tested = await runProviderConnectivityTests();
    return NextResponse.json(tested);
  }
  return NextResponse.json(getProviderStatus());
}
