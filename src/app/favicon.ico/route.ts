import { NextResponse } from "next/server";

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="cb" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ff6b4a"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="18" fill="url(#cb)"/>
  <path d="M32 14 L36.8 27.2 L50 32 L36.8 36.8 L32 50 L27.2 36.8 L14 32 L27.2 27.2 Z" fill="#ffffff"/>
</svg>`;

export async function GET() {
  return new NextResponse(FAVICON_SVG, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
