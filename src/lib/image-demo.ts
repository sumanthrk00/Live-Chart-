/**
 * High-resolution prompt-aware SVG artwork generator for Demo Mode.
 * Returns a data URL (`data:image/svg+xml;base64,...`) that looks crisp at any scale
 * and can also be rasterized straight to PNG for download or Image Editing.
 */

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function svgToDataUrl(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function renderCyberCity(w: number, h: number, rng: () => number, label: string): string {
  const stars = Array.from({ length: 70 }, () => {
    const x = rng() * w;
    const y = rng() * h * 0.55;
    const r = 0.6 + rng() * 1.8;
    const o = 0.35 + rng() * 0.65;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#e0f2fe" opacity="${o.toFixed(2)}"/>`;
  }).join("");

  const backBuildings = Array.from({ length: 24 }, (_, i) => {
    const bw = 38 + rng() * 58;
    const bh = h * (0.25 + rng() * 0.42);
    const bx = (i / 24) * w - 12;
    const by = h * 0.72 - bh;
    const fill = i % 2 === 0 ? "#0f172a" : "#111834";
    return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${fill}"/>`;
  }).join("");

  const frontBuildings: string[] = [];
  const windows: string[] = [];
  const reflections: string[] = [];
  const palette = ["#22d3ee", "#f472b6", "#818cf8", "#38bdf8", "#a855f7"];

  for (let i = 0; i < 16; i++) {
    const bw = 46 + rng() * 68;
    const bh = h * (0.18 + rng() * 0.5);
    const bx = (i / 15) * (w - 40) - 10;
    const by = h * 0.76 - bh;
    const accent = palette[Math.floor(rng() * palette.length)];
    frontBuildings.push(
      `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="#090d1f" stroke="${accent}" stroke-opacity="0.35" stroke-width="1.2"/>`
    );
    // Spire
    if (rng() > 0.55) {
      const sx = bx + bw / 2;
      frontBuildings.push(
        `<line x1="${sx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(by - 28 - rng() * 44).toFixed(1)}" stroke="${accent}" stroke-width="2" opacity="0.8"/>`
      );
      frontBuildings.push(
        `<circle cx="${sx.toFixed(1)}" cy="${(by - 30).toFixed(1)}" r="3" fill="${accent}"/>`
      );
    }
    // Glowing neon windows
    const cols = Math.floor(bw / 11);
    const rows = Math.floor(bh / 14);
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols; c++) {
        if (rng() > 0.52) {
          const wx = bx + c * 10 - 2;
          const wy = by + r * 13;
          const wc = rng() > 0.8 ? "#f472b6" : rng() > 0.45 ? "#38bdf8" : "#fde68a";
          windows.push(
            `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="5" height="6" rx="1" fill="${wc}" opacity="${(0.45 + rng() * 0.5).toFixed(2)}"/>`
          );
        }
      }
    }
    // Neon strip reflection on water
    const rx = bx + bw * 0.15;
    const rw = bw * 0.7;
    reflections.push(
      `<rect x="${rx.toFixed(1)}" y="${(h * 0.77 + rng() * 14).toFixed(1)}" width="${rw.toFixed(1)}" height="${(18 + rng() * 90).toFixed(1)}" fill="${accent}" opacity="${(0.14 + rng() * 0.18).toFixed(2)}" rx="4"/>`
    );
  }

  // Flying vehicle light trails
  const trails = Array.from({ length: 6 }, () => {
    const ty = h * (0.28 + rng() * 0.34);
    const tx = rng() * w * 0.6;
    const len = 80 + rng() * 180;
    const col = rng() > 0.5 ? "#22d3ee" : "#f472b6";
    return `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(tx + len).toFixed(1)}" y2="${(ty + (rng() - 0.5) * 8).toFixed(1)}" stroke="${col}" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#050816"/>
        <stop offset="48%" stop-color="#17153b"/>
        <stop offset="78%" stop-color="#4c1d95"/>
        <stop offset="100%" stop-color="#ec4899" stop-opacity="0.7"/>
      </linearGradient>
      <radialGradient id="moonGlow" cx="76%" cy="24%" r="30%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.5"/>
        <stop offset="50%" stop-color="#818cf8" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#050816" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#050714"/>
      </linearGradient>
      <filter id="glow"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>
    <rect width="${w}" height="${h}" fill="url(#moonGlow)"/>
    ${stars}
    <circle cx="${w * 0.76}" cy="${h * 0.24}" r="48" fill="#e0f2fe" opacity="0.9" filter="url(#glow)"/>
    <circle cx="${w * 0.76}" cy="${h * 0.24}" r="42" fill="#bae6fd" opacity="0.45"/>
    ${backBuildings}
    <g filter="url(#glow)">${trails}</g>
    ${frontBuildings.join("")}
    ${windows.join("")}
    <rect x="0" y="${h * 0.76}" width="${w}" height="${h * 0.24}" fill="url(#water)"/>
    <g filter="url(#glow)">${reflections.join("")}</g>
    <line x1="0" y1="${h * 0.76}" x2="${w}" y2="${h * 0.76}" stroke="#38bdf8" stroke-width="1.5" opacity="0.6"/>
    <rect x="24" y="${h - 48}" width="210" height="28" rx="14" fill="#090d1f" fill-opacity="0.72" stroke="#38bdf8" stroke-opacity="0.45"/>
    <text x="40" y="${h - 30}" fill="#e0f2fe" font-family="system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(label.slice(0, 28))}</text>
  </svg>`;
}

function renderSunsetLandscape(w: number, h: number, rng: () => number, label: string): string {
  const clouds = Array.from({ length: 6 }, () => {
    const cx = rng() * w;
    const cy = h * (0.14 + rng() * 0.24);
    const rw = 80 + rng() * 140;
    const rh = 14 + rng() * 18;
    return `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rw.toFixed(1)}" ry="${rh.toFixed(1)}" fill="#fef3c7" opacity="0.26"/>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e1b4b"/>
        <stop offset="35%" stop-color="#9d174d"/>
        <stop offset="68%" stop-color="#ea580c"/>
        <stop offset="100%" stop-color="#fde047"/>
      </linearGradient>
      <linearGradient id="sSea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fb923c" stop-opacity="0.8"/>
        <stop offset="100%" stop-color="#1e1b4b"/>
      </linearGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#sSky)"/>
    ${clouds}
    <circle cx="${w * 0.52}" cy="${h * 0.56}" r="90" fill="#fef08a" opacity="0.92"/>
    <path d="M0 ${h * 0.64} Q ${w * 0.16} ${h * 0.42}, ${w * 0.34} ${h * 0.6} T ${w * 0.72} ${h * 0.55} T ${w} ${h * 0.62} L ${w} ${h * 0.7} L 0 ${h * 0.7} Z" fill="#312e81" opacity="0.72"/>
    <path d="M0 ${h * 0.68} Q ${w * 0.25} ${h * 0.54}, ${w * 0.52} ${h * 0.65} T ${w} ${h * 0.61} L ${w} ${h * 0.72} L 0 ${h * 0.72} Z" fill="#1e1b4b" opacity="0.92"/>
    <rect x="0" y="${h * 0.68}" width="${w}" height="${h * 0.32}" fill="url(#sSea)"/>
    <ellipse cx="${w * 0.52}" cy="${h * 0.72}" rx="120" ry="6" fill="#fef08a" opacity="0.65"/>
    <ellipse cx="${w * 0.52}" cy="${h * 0.77}" rx="86" ry="5" fill="#fde047" opacity="0.45"/>
    <ellipse cx="${w * 0.52}" cy="${h * 0.83}" rx="54" ry="4" fill="#fdba74" opacity="0.35"/>
    <rect x="24" y="${h - 48}" width="210" height="28" rx="14" fill="#0f172a" fill-opacity="0.62"/>
    <text x="40" y="${h - 30}" fill="#fff7ed" font-family="system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(label.slice(0, 28))}</text>
  </svg>`;
}

function renderSpaceCat(w: number, h: number, rng: () => number, label: string): string {
  const stars = Array.from({ length: 90 }, () => {
    const x = rng() * w;
    const y = rng() * h * 0.75;
    const r = 0.7 + rng() * 1.9;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#ffffff" opacity="${(0.35 + rng() * 0.65).toFixed(2)}"/>`;
  }).join("");

  const cx = w * 0.5;
  const cy = h * 0.58;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <radialGradient id="neb" cx="30%" cy="25%" r="60%">
        <stop offset="0%" stop-color="#312e81"/>
        <stop offset="55%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#020617"/>
      </radialGradient>
      <radialGradient id="earth" cx="35%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#7dd3fc"/>
        <stop offset="50%" stop-color="#2563eb"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </radialGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#neb)"/>
    ${stars}
    <circle cx="${w * 0.78}" cy="${h * 0.24}" r="66" fill="url(#earth)"/>
    <path d="M0 ${h * 0.72} Q ${w * 0.5} ${h * 0.62}, ${w} ${h * 0.75} L ${w} ${h} L 0 ${h} Z" fill="#94a3b8"/>
    <ellipse cx="${w * 0.26}" cy="${h * 0.82}" rx="52" ry="16" fill="#64748b" opacity="0.55"/>
    <ellipse cx="${w * 0.74}" cy="${h * 0.86}" rx="68" ry="20" fill="#64748b" opacity="0.5"/>
    <ellipse cx="${w * 0.5}" cy="${h * 0.8}" rx="42" ry="10" fill="#475569" opacity="0.45"/>
    <!-- Astronaut Cat -->
    <g transform="translate(${cx}, ${cy})">
      <ellipse cx="0" cy="48" rx="34" ry="42" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <rect x="-12" y="34" width="24" height="18" rx="4" fill="#38bdf8" opacity="0.8"/>
      <circle cx="0" cy="-8" r="38" fill="#f1f5f9" fill-opacity="0.35" stroke="#cbd5e1" stroke-width="3"/>
      <polygon points="-24,-22 -14,-44 -2,-26" fill="#f8fafc"/>
      <polygon points="24,-22 14,-44 2,-26" fill="#f8fafc"/>
      <circle cx="0" cy="-8" r="24" fill="#f8fafc"/>
      <circle cx="-9" cy="-10" r="4" fill="#0f172a"/>
      <circle cx="9" cy="-10" r="4" fill="#0f172a"/>
      <circle cx="-7.5" cy="-11.5" r="1.5" fill="#fff"/>
      <circle cx="10.5" cy="-11.5" r="1.5" fill="#fff"/>
      <polygon points="0,-2 -4,3 4,3" fill="#fb7185"/>
    </g>
    <rect x="24" y="${h - 48}" width="210" height="28" rx="14" fill="#0f172a" fill-opacity="0.72"/>
    <text x="40" y="${h - 30}" fill="#e2e8f0" font-family="system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(label.slice(0, 28))}</text>
  </svg>`;
}

function renderAbstractArt(w: number, h: number, rng: () => number, label: string): string {
  const palettes = [
    ["#6366f1", "#ec4899", "#06b6d4", "#f59e0b", "#0f172a"],
    ["#10b981", "#06b6d4", "#3b82f6", "#8b5cf6", "#090d1f"],
    ["#f43f5e", "#fb923c", "#facc15", "#6366f1", "#1e1b4b"],
  ];
  const pal = palettes[Math.floor(rng() * palettes.length)];
  const blobs = Array.from({ length: 9 }, (_, i) => {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = 90 + rng() * 190;
    const col = pal[i % (pal.length - 1)];
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" opacity="${(0.28 + rng() * 0.32).toFixed(2)}"/>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <filter id="soft"><feGaussianBlur stdDeviation="42"/></filter>
    </defs>
    <rect width="${w}" height="${h}" fill="${pal[4]}"/>
    <g filter="url(#soft)">${blobs}</g>
    <circle cx="${w * 0.5}" cy="${h * 0.48}" r="110" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>
    <circle cx="${w * 0.5}" cy="${h * 0.48}" r="158" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1.5"/>
    <rect x="24" y="${h - 48}" width="210" height="28" rx="14" fill="#090d1f" fill-opacity="0.68"/>
    <text x="40" y="${h - 30}" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(label.slice(0, 28))}</text>
  </svg>`;
}

export function generateDemoImageDataUrl(
  prompt: string,
  width = 1024,
  height = 576
): { dataUrl: string; styleTag: string } {
  const rng = mulberry32(hashSeed(prompt));
  const lower = prompt.toLowerCase();
  const shortLabel = prompt.trim().replace(/^generate (an? )?(image|photo|picture) of /i, "");

  if (/\b(heart|cardiac)\b/.test(lower) && /\b(diagram|picture|image|illustration|show|draw|example|anatomy|structure)\b/.test(lower)) {
    return {
      dataUrl: svgToDataUrl(renderHeartAnatomy(width, height)),
      styleTag: "Human Heart Anatomy",
    };
  }

  if (/\b(city|cyber|neon|tokyo|futuristic|night|skyline|street|building)\b/.test(lower)) {
    return {
      dataUrl: svgToDataUrl(renderCyberCity(width, height, rng, shortLabel || "Futuristic City")),
      styleTag: "Cyberpunk Neon",
    };
  }
  if (/\b(cat|moon|lunar|space|astronaut|galaxy|planet|star|cosmos)\b/.test(lower)) {
    return {
      dataUrl: svgToDataUrl(renderSpaceCat(width, height, rng, shortLabel || "Cosmic Scene")),
      styleTag: "Cosmic Illustration",
    };
  }
  if (/\b(sunset|sunrise|ocean|sea|beach|mountain|nature|landscape|forest|lake)\b/.test(lower)) {
    return {
      dataUrl: svgToDataUrl(renderSunsetLandscape(width, height, rng, shortLabel || "Scenic Vista")),
      styleTag: "Atmospheric Landscape",
    };
  }
  return {
    dataUrl: svgToDataUrl(renderAbstractArt(width, height, rng, shortLabel || "Concept Artwork")),
    styleTag: "Generative Abstract",
  };
}

function renderHeartAnatomy(width: number, height: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 840 580" role="img" aria-label="Labeled human heart anatomy and blood flow">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fbfbfd"/>
      <stop offset="100%" stop-color="#f1f5f9"/>
    </linearGradient>
    <radialGradient id="myo" cx="48%" cy="46%" r="58%">
      <stop offset="0%" stop-color="#e4686e"/>
      <stop offset="58%" stop-color="#b93842"/>
      <stop offset="100%" stop-color="#7c1d27"/>
    </radialGradient>
    <linearGradient id="aortaG" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ef4444"/>
      <stop offset="100%" stop-color="#991b1b"/>
    </linearGradient>
    <linearGradient id="venaG" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
    <linearGradient id="raG" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#93c5fd"/>
      <stop offset="100%" stop-color="#3b82f6"/>
    </linearGradient>
    <linearGradient id="laG" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fca5a5"/>
      <stop offset="100%" stop-color="#dc2626"/>
    </linearGradient>
    <filter id="sh" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#0f172a" flood-opacity="0.14"/>
    </filter>
    <marker id="arrB" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#eff6ff"/></marker>
    <marker id="arrR" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#fef2f2"/></marker>
  </defs>
  <rect width="840" height="580" fill="url(#bg)"/>
  <text x="420" y="34" text-anchor="middle" font-family="system-ui,Arial,sans-serif" font-size="21" font-weight="800" fill="#0f172a">Human Heart — Anterior Cutaway Anatomy</text>

  <!-- Superior & Inferior Vena Cava -->
  <path d="M298 84V195" stroke="url(#venaG)" stroke-width="26" stroke-linecap="round"/>
  <path d="M298 395V478" stroke="url(#venaG)" stroke-width="24" stroke-linecap="round"/>

  <!-- Aortic Arch + 3 Superior Branches -->
  <path d="M398 76V52M422 72V44M446 76V52" stroke="url(#aortaG)" stroke-width="11" stroke-linecap="round"/>
  <path d="M384 184V112C384 74 462 72 462 118V192" fill="none" stroke="url(#aortaG)" stroke-width="28" stroke-linecap="round"/>

  <!-- Pulmonary Trunk & Left/Right Pulmonary Arteries -->
  <path d="M392 215C392 165 346 146 270 144" fill="none" stroke="#2563eb" stroke-width="20" stroke-linecap="round"/>
  <path d="M392 170C424 148 478 144 554 144" fill="none" stroke="#2563eb" stroke-width="18" stroke-linecap="round"/>

  <!-- Pulmonary Veins -->
  <path d="M238 214H310M238 242H310" stroke="#dc2626" stroke-width="12" stroke-linecap="round"/>
  <path d="M510 214H580M510 242H580" stroke="#dc2626" stroke-width="12" stroke-linecap="round"/>

  <!-- Outer Myocardium Wall -->
  <path d="M306 168C258 158 228 192 226 244C220 344 294 440 426 502C542 432 590 326 574 232C564 182 526 158 482 172C446 184 422 206 404 222C380 202 346 178 306 168Z" fill="url(#myo)" stroke="#5c131c" stroke-width="4" filter="url(#sh)"/>

  <!-- 4 Chambers -->
  <path d="M342 226C312 198 276 188 256 202C240 214 238 258 258 286C276 310 318 314 352 294Z" fill="url(#raG)" stroke="#1e3a8a" stroke-width="2.5"/>
  <path d="M448 226C476 198 518 194 536 212C550 228 546 270 524 292C502 312 464 310 440 292Z" fill="url(#laG)" stroke="#7f1d1d" stroke-width="2.5"/>
  <path d="M266 316C296 318 346 310 376 294L418 468C346 430 282 374 266 316Z" fill="#2563eb" fill-opacity="0.78" stroke="#1e3a8a" stroke-width="2.5"/>
  <path d="M524 314C494 318 452 312 426 294L432 468C502 424 544 368 524 314Z" fill="#dc2626" fill-opacity="0.82" stroke="#7f1d1d" stroke-width="2.5"/>

  <!-- Interventricular Septum -->
  <path d="M388 292L422 474" stroke="#9f1239" stroke-width="18" stroke-linecap="round"/>

  <!-- Valves -->
  <path d="M294 304L312 318L330 302" fill="none" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
  <path d="M470 304L488 318L506 302" fill="none" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
  <path d="M366 254L382 242L396 254" fill="none" stroke="#f8fafc" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M404 232L420 220L434 232" fill="none" stroke="#f8fafc" stroke-width="3.5" stroke-linecap="round"/>

  <!-- Blood Flow Arrows -->
  <path d="M298 118V238Q298 286 322 342" fill="none" stroke="#eff6ff" stroke-width="3.5" marker-end="url(#arrB)"/>
  <path d="M342 368Q368 310 374 206" fill="none" stroke="#eff6ff" stroke-width="3.5" marker-end="url(#arrB)"/>
  <path d="M500 240Q496 298 482 356" fill="none" stroke="#fef2f2" stroke-width="3.5" marker-end="url(#arrR)"/>
  <path d="M454 374Q432 288 424 134" fill="none" stroke="#fef2f2" stroke-width="3.5" marker-end="url(#arrR)"/>

  <!-- Leader Lines & Labels -->
  <g font-family="system-ui,Arial,sans-serif" font-size="12.5" font-weight="700" fill="#0f172a">
    <text x="184" y="102" text-anchor="end">Superior Vena Cava</text>
    <line x1="192" y1="98" x2="286" y2="108" stroke="#334155" stroke-width="1.6"/>
    <circle cx="286" cy="108" r="3" fill="#0f172a"/>

    <text x="184" y="148" text-anchor="end">Right Pulmonary Artery</text>
    <line x1="192" y1="144" x2="262" y2="144" stroke="#334155" stroke-width="1.6"/>
    <circle cx="262" cy="144" r="3" fill="#0f172a"/>

    <text x="184" y="226" text-anchor="end">Right Pulmonary Veins</text>
    <line x1="192" y1="222" x2="246" y2="222" stroke="#334155" stroke-width="1.6"/>
    <circle cx="246" cy="222" r="3" fill="#0f172a"/>

    <text x="184" y="276" text-anchor="end">Right Atrium</text>
    <line x1="192" y1="272" x2="268" y2="260" stroke="#334155" stroke-width="1.6"/>
    <circle cx="268" cy="260" r="3" fill="#0f172a"/>

    <text x="184" y="324" text-anchor="end">Tricuspid Valve</text>
    <line x1="192" y1="320" x2="296" y2="310" stroke="#334155" stroke-width="1.6"/>
    <circle cx="296" cy="310" r="3" fill="#0f172a"/>

    <text x="184" y="380" text-anchor="end">Right Ventricle</text>
    <line x1="192" y1="376" x2="312" y2="366" stroke="#334155" stroke-width="1.6"/>
    <circle cx="312" cy="366" r="3" fill="#0f172a"/>

    <text x="184" y="458" text-anchor="end">Inferior Vena Cava</text>
    <line x1="192" y1="454" x2="286" y2="454" stroke="#334155" stroke-width="1.6"/>
    <circle cx="286" cy="454" r="3" fill="#0f172a"/>

    <text x="640" y="96" text-anchor="start">Aorta (Aortic Arch)</text>
    <line x1="632" y1="92" x2="462" y2="104" stroke="#334155" stroke-width="1.6"/>
    <circle cx="462" cy="104" r="3" fill="#0f172a"/>

    <text x="640" y="148" text-anchor="start">Left Pulmonary Artery</text>
    <line x1="632" y1="144" x2="546" y2="144" stroke="#334155" stroke-width="1.6"/>
    <circle cx="546" cy="144" r="3" fill="#0f172a"/>

    <text x="640" y="226" text-anchor="start">Left Pulmonary Veins</text>
    <line x1="632" y1="222" x2="574" y2="222" stroke="#334155" stroke-width="1.6"/>
    <circle cx="574" cy="222" r="3" fill="#0f172a"/>

    <text x="640" y="276" text-anchor="start">Left Atrium</text>
    <line x1="632" y1="272" x2="516" y2="262" stroke="#334155" stroke-width="1.6"/>
    <circle cx="516" cy="262" r="3" fill="#0f172a"/>

    <text x="640" y="324" text-anchor="start">Mitral (Bicuspid) Valve</text>
    <line x1="632" y1="320" x2="504" y2="310" stroke="#334155" stroke-width="1.6"/>
    <circle cx="504" cy="310" r="3" fill="#0f172a"/>

    <text x="640" y="380" text-anchor="start">Left Ventricle</text>
    <line x1="632" y1="376" x2="486" y2="372" stroke="#334155" stroke-width="1.6"/>
    <circle cx="486" cy="372" r="3" fill="#0f172a"/>

    <text x="640" y="458" text-anchor="start">Interventricular Septum</text>
    <line x1="632" y1="454" x2="424" y2="436" stroke="#334155" stroke-width="1.6"/>
    <circle cx="424" cy="436" r="3" fill="#0f172a"/>
  </g>

  <!-- Color Key -->
  <rect x="260" y="532" width="14" height="14" rx="3" fill="#2563eb"/>
  <text x="280" y="544" font-family="system-ui,Arial,sans-serif" font-size="12" font-weight="600" fill="#334155">Oxygen-poor blood</text>
  <rect x="440" y="532" width="14" height="14" rx="3" fill="#dc2626"/>
  <text x="460" y="544" font-family="system-ui,Arial,sans-serif" font-size="12" font-weight="600" fill="#334155">Oxygen-rich blood</text>
</svg>`;
}

/**
 * Generates a crisp PNG-friendly sample studio portrait (solid white/light backdrop)
 * so users can test Image Editing with one click even without uploading a file.
 */
export function createSampleEditableImageSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
    <rect width="800" height="600" fill="#f1f5f9"/>
    <defs>
      <linearGradient id="shoeBody" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#312e81"/>
        <stop offset="100%" stop-color="#4f46e5"/>
      </linearGradient>
      <linearGradient id="trim" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#06b6d4"/>
        <stop offset="100%" stop-color="#a855f7"/>
      </linearGradient>
    </defs>
    <!-- Soft ground shadow -->
    <ellipse cx="400" cy="455" rx="220" ry="26" fill="#cbd5e1" opacity="0.7"/>
    <!-- Stylized studio headphones subject -->
    <g transform="translate(400, 290)">
      <path d="M-135 15 C-135 -140, 135 -140, 135 15" fill="none" stroke="#1e293b" stroke-width="34" stroke-linecap="round"/>
      <path d="M-135 15 C-135 -140, 135 -140, 135 15" fill="none" stroke="url(#trim)" stroke-width="12" stroke-linecap="round"/>
      <!-- Left earcup -->
      <rect x="-175" y="0" width="68" height="128" rx="34" fill="url(#shoeBody)"/>
      <rect x="-162" y="18" width="22" height="92" rx="11" fill="#0f172a"/>
      <circle cx="-128" cy="64" r="18" fill="url(#trim)"/>
      <!-- Right earcup -->
      <rect x="107" y="0" width="68" height="128" rx="34" fill="url(#shoeBody)"/>
      <rect x="140" y="18" width="22" height="92" rx="11" fill="#0f172a"/>
      <circle cx="128" cy="64" r="18" fill="url(#trim)"/>
    </g>
  </svg>`;
  return svgToDataUrl(svg);
}
