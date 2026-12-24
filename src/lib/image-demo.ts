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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 760 530" role="img" aria-label="Labeled human heart anatomy and blood flow">
  <rect width="760" height="530" fill="#fff"/>
  <text x="380" y="25" text-anchor="middle" font-family="Arial,sans-serif" font-size="19" font-weight="700" fill="#17202a">Human heart · front cutaway view</text>
  <defs><marker id="b" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#1686c5"/></marker><marker id="r" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#d8393e"/></marker></defs>
  <path d="M330 125V80C330 45 352 42 376 42H414C440 42 450 58 450 85V143" fill="none" stroke="#d8393e" stroke-width="22" stroke-linecap="round"/>
  <path d="M240 80V164M240 358V420" stroke="#1686c5" stroke-width="20" stroke-linecap="round"/>
  <path d="M250 158C218 132 184 130 150 125M450 158C482 132 516 130 550 125" fill="none" stroke="#1686c5" stroke-width="19" stroke-linecap="round"/>
  <path d="M150 202H248M452 202H550" stroke="#d8393e" stroke-width="16" stroke-linecap="round"/>
  <path d="M250 148C215 139 190 163 188 197C182 280 236 367 342 439C449 367 503 280 497 197C495 163 470 139 435 148C396 158 371 190 342 210C313 190 289 158 250 148Z" fill="#fff0ed" stroke="#9f2934" stroke-width="5"/>
  <path d="M342 210C308 185 278 157 246 155C218 153 199 171 197 201C193 252 219 298 269 307C299 313 323 299 342 280Z" fill="#bce6f8" stroke="#31576c" stroke-width="3"/>
  <path d="M342 210C376 185 406 157 438 155C466 153 485 171 487 201C491 252 465 298 415 307C385 313 361 299 342 280Z" fill="#ffd3ce" stroke="#753d43" stroke-width="3"/>
  <path d="M269 307C300 307 323 298 342 280V429C282 387 231 340 205 289C221 302 244 308 269 307Z" fill="#82c9e9" stroke="#31576c" stroke-width="3"/>
  <path d="M415 307C384 307 361 298 342 280V429C402 387 453 340 479 289C463 302 440 308 415 307Z" fill="#e88d89" stroke="#753d43" stroke-width="3"/>
  <path d="M342 211V428" stroke="#fff" stroke-width="7"/>
  <path d="M281 291l12 12 12-12M378 291l12 12 12-12M302 156l12 12 12-12M359 156l12 12 12-12M328 123l14 12 14-12" fill="none" stroke="#263746" stroke-width="4"/>
  <path d="M240 100V175M240 220V269Q240 292 267 302V345M303 345V181Q303 151 327 139" fill="none" stroke="#1686c5" stroke-width="5" marker-end="url(#b)"/>
  <path d="M382 139Q414 148 414 177M450 178V219M450 219Q450 246 418 260M383 345V180Q383 151 414 135V75" fill="none" stroke="#d8393e" stroke-width="5" marker-end="url(#r)"/>
  <g font-family="Arial,sans-serif" fill="#17202a" text-anchor="middle"><text x="264" y="235" font-size="14" font-weight="700">RIGHT ATRIUM</text><text x="264" y="253" font-size="11">oxygen-poor</text><text x="420" y="235" font-size="14" font-weight="700">LEFT ATRIUM</text><text x="420" y="253" font-size="11">oxygen-rich</text><text x="270" y="355" font-size="14" font-weight="700">RIGHT VENTRICLE</text><text x="414" y="355" font-size="14" font-weight="700">LEFT VENTRICLE</text></g>
  <g font-family="Arial,sans-serif" fill="#17202a" font-size="12"><text x="18" y="64" font-weight="700">Superior vena cava</text><path d="M150 60H218" stroke="#555"/><text x="22" y="435" font-weight="700">Inferior vena cava</text><path d="M147 431H219" stroke="#555"/><text x="500" y="48" font-weight="700">Aorta</text><path d="M490 53L453 69" stroke="#555"/><text x="553" y="112" font-weight="700">Pulmonary arteries</text><path d="M547 116L488 143" stroke="#555"/><text x="558" y="219" font-weight="700">Pulmonary veins</text><path d="M548 214H461" stroke="#555"/><text x="185" y="286">Tricuspid valve</text><path d="M258 283L290 298" stroke="#555"/><text x="462" y="288">Mitral valve</text><path d="M455 284L396 298" stroke="#555"/><text x="312" y="118">Pulmonary valve</text><text x="370" y="112">Aortic valve</text><text x="342" y="456" text-anchor="middle">Interventricular septum</text></g>
  <rect x="22" y="476" width="14" height="14" rx="3" fill="#1686c5"/><text x="43" y="488" font-family="Arial,sans-serif" font-size="12" fill="#17202a">oxygen-poor blood</text><rect x="195" y="476" width="14" height="14" rx="3" fill="#d8393e"/><text x="216" y="488" font-family="Arial,sans-serif" font-size="12" fill="#17202a">oxygen-rich blood</text>
  <text x="380" y="515" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#475569">Body → right heart → lungs → left heart → body · simplified educational illustration</text>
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
