import { NextResponse } from "next/server";

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="cb" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ff6b4a"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="18" fill="url(#cb)"/>
  <circle cx="32" cy="32" r="14" stroke="#ffffff" stroke-width="4.4"/>
  <ellipse cx="32" cy="32" rx="22" ry="8" transform="rotate(-32 32 32)" stroke="#ffffff" stroke-width="3.2" stroke-opacity="0.92"/>
  <circle cx="32" cy="32" r="4.8" fill="#ffffff"/>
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
