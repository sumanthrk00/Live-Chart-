import type { VideoEditParams, VideoFilterPreset, VideoScenePreset } from "@/shared/types/chartbot";

export const DEFAULT_VIDEO_EDIT_PARAMS: VideoEditParams = {
  trimStart: 0,
  trimEnd: 1,
  speed: 1,
  filter: "none",
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  vignette: 0,
  flipHorizontal: false,
  rotation: 0,
  fadeInOut: false,
  captionText: "",
  captionPosition: "bottom",
  captionSize: "md",
  captionStyle: "pill",
  muted: false,
};

export const VIDEO_FILTER_PRESETS: { id: VideoFilterPreset; label: string; css: string }[] = [
  { id: "none", label: "Original", css: "" },
  { id: "cinematic", label: "Cinematic", css: "contrast(114%) saturate(112%) sepia(12%)" },
  { id: "warm", label: "Warm", css: "sepia(24%) saturate(128%) brightness(104%)" },
  { id: "teal", label: "Cool Teal", css: "hue-rotate(-14deg) saturate(115%) contrast(108%)" },
  { id: "noir", label: "Noir B&W", css: "grayscale(100%) contrast(125%)" },
  { id: "neon", label: "Neon", css: "saturate(175%) contrast(118%) brightness(106%)" },
  { id: "vintage", label: "Vintage", css: "sepia(55%) contrast(96%) brightness(98%)" },
];

export function buildVideoFilterString(edit?: VideoEditParams): string {
  if (!edit) return "none";
  const presetCss = VIDEO_FILTER_PRESETS.find((p) => p.id === edit.filter)?.css || "";
  const parts = [
    presetCss,
    `brightness(${edit.brightness}%)`,
    `contrast(${edit.contrast}%)`,
    `saturate(${edit.saturation}%)`,
    edit.blur > 0 ? `blur(${edit.blur}px)` : "",
  ].filter(Boolean);
  return parts.join(" ") || "none";
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  edit: VideoEditParams
) {
  const cap = edit.captionText?.trim();
  if (!cap) return;
  const fontSize = edit.captionSize === "sm" ? 20 : edit.captionSize === "lg" ? 38 : 28;
  const y =
    edit.captionPosition === "top"
      ? 58
      : edit.captionPosition === "center"
        ? height / 2
        : height - 58;

  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText(cap).width;
  const padX = 24;
  const boxH = fontSize + 22;

  if (edit.captionStyle === "coral") {
    const grad = ctx.createLinearGradient(width / 2 - tw / 2, y, width / 2 + tw / 2, y);
    grad.addColorStop(0, "#ff6b4a");
    grad.addColorStop(1, "#f59e0b");
    ctx.fillStyle = grad;
    roundRect(ctx, width / 2 - tw / 2 - padX, y - boxH / 2, tw + padX * 2, boxH, 14);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(cap, width / 2, y + 1);
  } else if (edit.captionStyle === "outline") {
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(0,0,0,0.78)";
    ctx.strokeText(cap, width / 2, y + 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(cap, width / 2, y + 1);
  } else {
    ctx.fillStyle = "rgba(10, 10, 14, 0.72)";
    roundRect(ctx, width / 2 - tw / 2 - padX, y - boxH / 2, tw + padX * 2, boxH, 14);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(cap, width / 2, y + 1);
  }
  ctx.restore();
}

function drawVignetteAndFade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  edit?: VideoEditParams
) {
  if (!edit) return;
  if (edit.vignette > 0) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, `rgba(0,0,0,${(edit.vignette / 100) * 0.78})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }
  if (edit.fadeInOut) {
    const trimStart = edit.trimStart ?? 0;
    const trimEnd = edit.trimEnd ?? 1;
    const span = Math.max(0.1, trimEnd - trimStart);
    const local = (t - trimStart) / span;
    let fade = 0;
    if (local < 0.14) fade = 1 - local / 0.14;
    else if (local > 0.86) fade = (local - 0.86) / 0.14;
    if (fade > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fade).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }
}

export function drawAspectContain(
  ctx: CanvasRenderingContext2D,
  src: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  rotation: number,
  flipH: boolean
) {
  ctx.save();
  ctx.fillStyle = "#09090d";
  ctx.fillRect(0, 0, dstW, dstH);
  ctx.translate(dstW / 2, dstH / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  if (flipH) ctx.scale(-1, 1);

  const swapped = rotation === 90 || rotation === 270;
  const boxW = swapped ? dstH : dstW;
  const boxH = swapped ? dstW : dstH;
  const ratio = (srcW || 16) / (srcH || 9);
  let drawW = boxW;
  let drawH = boxW / ratio;
  if (drawH > boxH) {
    drawH = boxH;
    drawW = boxH * ratio;
  }
  ctx.drawImage(src, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export function parseVideoEditInstruction(instruction: string): Partial<VideoEditParams> {
  const t = instruction.toLowerCase();
  const patch: Partial<VideoEditParams> = {};

  if (/\b(black and white|b&w|noir|grayscale|monochrome)\b/.test(t)) patch.filter = "noir";
  else if (/\b(vintage|retro|old film|sepia)\b/.test(t)) patch.filter = "vintage";
  else if (/\b(warm|sunset|golden)\b/.test(t)) patch.filter = "warm";
  else if (/\b(teal|cool|cold|blue|ocean)\b/.test(t)) patch.filter = "teal";
  else if (/\b(neon|cyber|vivid)\b/.test(t)) patch.filter = "neon";
  else if (/\b(cinematic|movie|film)\b/.test(t)) patch.filter = "cinematic";

  if (/\b(slow motion|slow mo|slow-mo|slower|0\.5x)\b/.test(t)) patch.speed = 0.5;
  else if (/\b(2x|double speed|very fast)\b/.test(t)) patch.speed = 2;
  else if (/\b(faster|speed up|1\.5x)\b/.test(t)) patch.speed = 1.5;

  if (/\b(bright|brighten|lighter)\b/.test(t)) patch.brightness = 122;
  else if (/\b(dark|darken|moody)\b/.test(t)) patch.brightness = 82;

  if (/\b(mute|no sound|silent)\b/.test(t)) patch.muted = true;

  const captionMatch = instruction.match(/(?:text|caption|title)\s*[:=]?\s*["']([^"']{1,60})["']/i);
  if (captionMatch) patch.captionText = captionMatch[1].trim();

  if (/\b(top)\b/.test(t)) patch.captionPosition = "top";
  else if (/\b(center|middle)\b/.test(t)) patch.captionPosition = "center";
  else if (/\b(bottom)\b/.test(t)) patch.captionPosition = "bottom";

  return patch;
}

/**
 * Renders a smooth, prompt-matched animated video frame onto a Canvas 2D context.
 * `t` is normalized progress from 0 to 1 across the clip duration.
 */
export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  preset: VideoScenePreset,
  prompt: string,
  customImg?: HTMLImageElement | null,
  editParams?: VideoEditParams
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.filter = buildVideoFilterString(editParams);

  const needsTransform = Boolean(editParams && (editParams.flipHorizontal || editParams.rotation !== 0));
  if (needsTransform && editParams) {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((editParams.rotation * Math.PI) / 180);
    if (editParams.flipHorizontal) ctx.scale(-1, 1);
    ctx.translate(-width / 2, -height / 2);
  }

  const hasReadyCustomImg = Boolean(
    preset === "custom-image" && customImg && customImg.complete && customImg.naturalWidth > 0
  );

  if (hasReadyCustomImg && customImg) {
    renderCustomImagePan(ctx, width, height, t, customImg);
  } else if (preset === "cat-moon") {
    renderCatOnMoon(ctx, width, height, t);
  } else if (preset === "cyber-city") {
    renderCyberCityMotion(ctx, width, height, t);
  } else if (preset === "ocean-sunset") {
    renderOceanSunsetMotion(ctx, width, height, t);
  } else if (preset === "forest-mist") {
    renderForestMistMotion(ctx, width, height, t);
  } else if (preset === "space-nebula") {
    renderSpaceNebulaMotion(ctx, width, height, t);
  } else {
    renderAbstractFlowMotion(ctx, width, height, t);
  }

  ctx.restore();
  ctx.save();
  ctx.filter = "none";
  drawVignetteAndFade(ctx, width, height, t, editParams);

  if (editParams?.captionText?.trim()) {
    drawCaptionOverlay(ctx, width, height, editParams);
  } else {
    const caption = prompt.trim().slice(0, 52) + (prompt.length > 52 ? "…" : "");
    if (caption) {
      ctx.font = "500 13px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(caption).width;
      const pillW = Math.min(width - 40, textW + 28);
      ctx.fillStyle = "rgba(10, 10, 14, 0.58)";
      roundRect(ctx, 18, height - 42, pillW, 26, 13);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "rgba(246, 245, 242, 0.94)";
      ctx.fillText(caption, 32, height - 24);
    }
  }
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStars(ctx: CanvasRenderingContext2D, width: number, height: number, t: number, count: number) {
  for (let i = 0; i < count; i++) {
    const sx = ((i * 97.3) % 100) * 0.01 * width;
    const sy = ((i * 53.7) % 68) * 0.01 * height;
    const twinkle = 0.4 + 0.6 * Math.sin(t * Math.PI * 2 * (1 + (i % 3)) + i * 1.3);
    const r = (i % 5 === 0 ? 2.0 : 1.1) * (0.7 + 0.3 * twinkle);
    ctx.fillStyle = `rgba(226, 232, 240, ${(0.35 + twinkle * 0.65).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderCatOnMoon(ctx: CanvasRenderingContext2D, width: number, height: number, t: number) {
  // Deep space sky
  const sky = ctx.createRadialGradient(
    width * 0.25,
    height * 0.2,
    10,
    width * 0.5,
    height * 0.5,
    width * 0.85
  );
  sky.addColorStop(0, "#1e1b4b");
  sky.addColorStop(0.55, "#0b1120");
  sky.addColorStop(1, "#020617");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  drawStars(ctx, width, height, t, 85);

  // Shooting star sweeping once around t=0.45
  if (t > 0.3 && t < 0.65) {
    const p = (t - 0.3) / 0.35;
    const sx = width * (0.2 + p * 0.55);
    const sy = height * (0.08 + p * 0.22);
    const sg = ctx.createLinearGradient(sx, sy, sx - 65, sy - 26);
    sg.addColorStop(0, "rgba(255,255,255,0.95)");
    sg.addColorStop(1, "rgba(56,189,248,0)");
    ctx.strokeStyle = sg;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 65, sy - 26);
    ctx.stroke();
  }

  // Earth rising gently
  const ex = width * 0.78;
  const ey = height * 0.24 - Math.sin(t * Math.PI) * 10;
  const er = Math.min(width, height) * 0.12;
  const earthGlow = ctx.createRadialGradient(ex, ey, er * 0.8, ex, ey, er * 1.9);
  earthGlow.addColorStop(0, "rgba(56, 189, 248, 0.36)");
  earthGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = earthGlow;
  ctx.beginPath();
  ctx.arc(ex, ey, er * 1.9, 0, Math.PI * 2);
  ctx.fill();

  const earthGrad = ctx.createRadialGradient(ex - er * 0.35, ey - er * 0.3, 4, ex, ey, er);
  earthGrad.addColorStop(0, "#bae6fd");
  earthGrad.addColorStop(0.42, "#2563eb");
  earthGrad.addColorStop(1, "#0f172a");
  ctx.fillStyle = earthGrad;
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.fill();

  // Rolling lunar surface with parallax shift
  const pan = t * width * 0.28;
  ctx.fillStyle = "#64748b";
  ctx.beginPath();
  ctx.moveTo(0, height * 0.74);
  ctx.quadraticCurveTo(width * 0.35, height * 0.64, width * 0.7, height * 0.72);
  ctx.quadraticCurveTo(width * 0.88, height * 0.76, width, height * 0.71);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  const moonGrad = ctx.createLinearGradient(0, height * 0.68, 0, height);
  moonGrad.addColorStop(0, "#cbd5e1");
  moonGrad.addColorStop(0.45, "#94a3b8");
  moonGrad.addColorStop(1, "#475569");
  ctx.fillStyle = moonGrad;
  ctx.beginPath();
  ctx.moveTo(0, height * 0.78);
  ctx.quadraticCurveTo(width * 0.45, height * 0.67, width, height * 0.79);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Scrolling craters
  const craters = [
    { x: 0.18, y: 0.84, rx: 46, ry: 12 },
    { x: 0.52, y: 0.87, rx: 64, ry: 16 },
    { x: 0.86, y: 0.83, rx: 40, ry: 11 },
    { x: 1.15, y: 0.86, rx: 52, ry: 14 },
  ];
  for (const c of craters) {
    const cx = ((c.x * width - pan) % (width + 180) + (width + 180)) % (width + 180) - 90;
    ctx.fillStyle = "rgba(71, 85, 105, 0.5)";
    ctx.beginPath();
    ctx.ellipse(cx, c.y * height, c.rx, c.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(226, 232, 240, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Footprints left behind the walking cat
  const catX = width * (0.18 + t * 0.62);
  const groundY = height * 0.74 + Math.pow((catX / width) - 0.45, 2) * 32;
  for (let f = 0; f < 9; f++) {
    const fx = width * (0.14 + f * 0.068);
    if (fx < catX - 18) {
      ctx.fillStyle = "rgba(51, 65, 85, 0.45)";
      ctx.beginPath();
      ctx.ellipse(fx, height * 0.78 + (f % 2 === 0 ? 3 : -2), 9, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute astronaut cat walking in low gravity!
  const stepPhase = t * Math.PI * 2 * 5;
  const bounce = Math.abs(Math.sin(stepPhase)) * 16;
  const catY = groundY - 40 - bounce;

  // Ground shadow
  ctx.fillStyle = `rgba(15, 23, 42, ${(0.34 - bounce * 0.008).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(catX, groundY + 18, 36 - bounce * 0.4, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(catX, catY);
  const tilt = Math.sin(stepPhase) * 0.06;
  ctx.rotate(tilt);

  // Tail waving in space
  ctx.strokeStyle = "#f1f5f9";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-26, 22);
  ctx.quadraticCurveTo(-56, 6 + Math.sin(stepPhase * 0.8) * 14, -64, -14 + Math.cos(stepPhase) * 10);
  ctx.stroke();

  // Legs alternating in moonwalk stride
  const legSwing = Math.sin(stepPhase) * 14;
  ctx.fillStyle = "#e2e8f0";
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.5;
  // Back legs
  roundRect(ctx, -20 - legSwing, 26, 13, 28, 6);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, 8 + legSwing, 26, 13, 28, 6);
  ctx.fill();
  ctx.stroke();

  // Torso spacesuit
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.ellipse(0, 18, 28, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#94a3b8";
  ctx.stroke();

  // Blue chest pack
  ctx.fillStyle = "#38bdf8";
  roundRect(ctx, -6, 12, 16, 11, 3);
  ctx.fill();

  // Front legs
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, -14 + legSwing, 28, 13, 28, 6);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, 14 - legSwing, 28, 13, 28, 6);
  ctx.fill();
  ctx.stroke();

  // Ears inside/behind helmet
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.moveTo(4, -22);
  ctx.lineTo(10, -40);
  ctx.lineTo(20, -24);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -22);
  ctx.lineTo(28, -39);
  ctx.lineTo(34, -18);
  ctx.closePath();
  ctx.fill();

  // Cat head
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(20, -10, 19, 0, Math.PI * 2);
  ctx.fill();

  // Face looking forward
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(27, -12, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(17, -11, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fb7185";
  ctx.beginPath();
  ctx.arc(23, -6, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Glass bubble helmet
  ctx.fillStyle = "rgba(186, 230, 253, 0.25)";
  ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(20, -12, 29, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet specular arc
  ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(14, -18, 18, Math.PI * 1.05, Math.PI * 1.5);
  ctx.stroke();

  ctx.restore();

  // Floating lunar dust puffs
  for (let d = 0; d < 4; d++) {
    const dt = (t * 3 + d * 0.25) % 1;
    ctx.fillStyle = `rgba(226, 232, 240, ${((1 - dt) * 0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(catX - 18 - dt * 42, groundY + 12 - dt * 18, 4 + dt * 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderCyberCityMotion(ctx: CanvasRenderingContext2D, width: number, height: number, t: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#030712");
  sky.addColorStop(0.55, "#1e1b4b");
  sky.addColorStop(0.8, "#701a75");
  sky.addColorStop(1, "#0f172a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  drawStars(ctx, width, height, t, 50);

  // Moving neon sun/moon
  ctx.fillStyle = "rgba(56, 189, 248, 0.85)";
  ctx.beginPath();
  ctx.arc(width * 0.72, height * 0.24, 42, 0, Math.PI * 2);
  ctx.fill();

  const colors = ["#22d3ee", "#f472b6", "#818cf8", "#a855f7"];
  const shift = t * 140;
  for (let i = 0; i < 18; i++) {
    const bw = 48 + (i % 4) * 16;
    const bh = height * (0.26 + ((i * 19) % 38) * 0.01);
    const bx = ((i * 74 - shift) % (width + 120) + (width + 120)) % (width + 120) - 60;
    const by = height * 0.76 - bh;
    const col = colors[i % colors.length];
    ctx.fillStyle = "#090d1f";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.globalAlpha = 1;

    // Reflection shimmer on road/water
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.14 + 0.08 * Math.sin(t * Math.PI * 6 + i);
    ctx.fillRect(bx + 8, height * 0.78, bw - 16, 40 + (i % 3) * 18);
    ctx.globalAlpha = 1;
  }

  // Speeding flying car light streaks
  for (let c = 0; c < 6; c++) {
    const speed = 1 + (c % 3) * 0.5;
    const lx = ((t * width * speed + c * 210) % (width + 160)) - 80;
    const ly = height * (0.34 + c * 0.06);
    const col = c % 2 === 0 ? "#22d3ee" : "#f472b6";
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx - 78, ly);
    ctx.stroke();
  }
}

function renderOceanSunsetMotion(ctx: CanvasRenderingContext2D, width: number, height: number, t: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.65);
  sky.addColorStop(0, "#1e1b4b");
  sky.addColorStop(0.45, "#be123c");
  sky.addColorStop(0.85, "#f97316");
  sky.addColorStop(1, "#fde047");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height * 0.65);

  // Sun bobbing toward horizon
  const sunY = height * (0.48 + Math.sin(t * Math.PI) * 0.04);
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(width * 0.5, sunY, 64, 0, Math.PI * 2);
  ctx.fill();

  const sea = ctx.createLinearGradient(0, height * 0.62, 0, height);
  sea.addColorStop(0, "#ea580c");
  sea.addColorStop(0.5, "#312e81");
  sea.addColorStop(1, "#020617");
  ctx.fillStyle = sea;
  ctx.fillRect(0, height * 0.62, width, height * 0.38);

  // Animated wave crests
  for (let w = 0; w < 6; w++) {
    const wy = height * (0.66 + w * 0.055);
    ctx.strokeStyle = `rgba(254, 240, 138, ${(0.55 - w * 0.07).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 24) {
      const y = wy + Math.sin(x * 0.02 + t * Math.PI * 4 + w * 1.4) * (4 + w);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function renderForestMistMotion(ctx: CanvasRenderingContext2D, width: number, height: number, t: number) {
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#064e3b");
  bg.addColorStop(0.5, "#065f46");
  bg.addColorStop(1, "#022c22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Trees scrolling slowly
  for (let i = 0; i < 14; i++) {
    const tx = ((i * 88 - t * 65) % (width + 100) + (width + 100)) % (width + 100) - 50;
    const th = height * (0.45 + (i % 3) * 0.14);
    ctx.fillStyle = i % 2 === 0 ? "#047857" : "#022c22";
    ctx.beginPath();
    ctx.moveTo(tx, height * 0.9 - th);
    ctx.lineTo(tx - 44, height);
    ctx.lineTo(tx + 44, height);
    ctx.closePath();
    ctx.fill();
  }

  // Drifting mist bands
  for (let m = 0; m < 4; m++) {
    const mx = ((t * 110 * (m % 2 === 0 ? 1 : -1) + m * 200) % (width + 300)) - 150;
    ctx.fillStyle = "rgba(209, 250, 229, 0.14)";
    ctx.beginPath();
    ctx.ellipse(mx + width * 0.3, height * (0.58 + m * 0.08), 240, 32, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderSpaceNebulaMotion(ctx: CanvasRenderingContext2D, width: number, height: number, t: number) {
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, width, height);
  const cx = width * 0.5 + Math.cos(t * Math.PI * 2) * 35;
  const cy = height * 0.5 + Math.sin(t * Math.PI * 2) * 20;
  const g1 = ctx.createRadialGradient(cx, cy, 10, cx, cy, width * 0.45);
  g1.addColorStop(0, "rgba(168, 85, 247, 0.55)");
  g1.addColorStop(0.5, "rgba(56, 189, 248, 0.25)");
  g1.addColorStop(1, "rgba(2, 6, 23, 0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, width, height);
  drawStars(ctx, width, height, t, 120);
}

function renderAbstractFlowMotion(ctx: CanvasRenderingContext2D, width: number, height: number, t: number) {
  ctx.fillStyle = "#090d1f";
  ctx.fillRect(0, 0, width, height);
  const colors = ["#6366f1", "#ec4899", "#06b6d4", "#10b981"];
  for (let i = 0; i < 4; i++) {
    const angle = t * Math.PI * 2 + (i * Math.PI) / 2;
    const x = width * 0.5 + Math.cos(angle) * (width * 0.22);
    const y = height * 0.5 + Math.sin(angle * 1.2) * (height * 0.18);
    const g = ctx.createRadialGradient(x, y, 10, x, y, width * 0.36);
    g.addColorStop(0, colors[i]);
    g.addColorStop(1, "rgba(9, 13, 31, 0)");
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalAlpha = 1;
}

function renderCustomImagePan(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  img: HTMLImageElement
) {
  // Smooth ease-in-out cinematic Ken Burns zoom & pan.
  // Starts at 1.14x with gentle top-bias to frame subject cleanly without edge watermarks.
  const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
  const scale = 1.14 + ease * 0.14;
  const imgRatio = (img.naturalWidth || 16) / (img.naturalHeight || 9);
  const canvasRatio = width / height;
  let drawW = width * scale;
  let drawH = height * scale;
  if (imgRatio > canvasRatio) {
    drawH = height * scale;
    drawW = drawH * imgRatio;
  } else {
    drawW = width * scale;
    drawH = drawW / imgRatio;
  }
  const panX = (width - drawW) * (0.22 + ease * 0.56);
  const panY = (height - drawH) * (0.28 + ease * 0.14);
  try {
    ctx.drawImage(img, panX, panY, drawW, drawH);
  } catch {
    ctx.fillStyle = "#0b0b0f";
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle floating cinematic light particles for unmistakable motion
  for (let i = 0; i < 18; i++) {
    const px = ((i * 93.7 + t * 82 * (i % 2 === 0 ? 1 : -0.7)) % width + width) % width;
    const py = ((i * 61.3 - t * 52) % height + height) % height;
    const alpha = 0.22 + 0.18 * Math.sin(t * Math.PI * 3 + i);
    ctx.fillStyle = `rgba(255, 245, 230, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, 1.4 + (i % 3) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft cinematic edge vignette
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.34,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.72
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,4,8,0.44)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Records the animated scene into a real downloadable `.webm` video Blob
 * using HTMLCanvasElement.captureStream() + MediaRecorder.
 */
export async function recordCanvasVideoBlob(options: {
  preset: VideoScenePreset;
  prompt: string;
  durationSec: number;
  fps?: number;
  width?: number;
  height?: number;
  sourceImageUrl?: string;
  videoUrl?: string;
  editParams?: VideoEditParams;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const {
    preset,
    prompt,
    durationSec,
    fps = 30,
    width = 960,
    height = 540,
    sourceImageUrl,
    videoUrl,
    editParams,
    onProgress,
  } = options;

  const edit = editParams ?? DEFAULT_VIDEO_EDIT_PARAMS;
  const trimStart = Math.max(0, Math.min(0.9, edit.trimStart));
  const trimEnd = Math.max(trimStart + 0.08, Math.min(1, edit.trimEnd));
  const speed = Math.max(0.25, Math.min(4, edit.speed || 1));

  let customImg: HTMLImageElement | null = null;
  if (sourceImageUrl && !videoUrl) {
    customImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload = () => resolve(i);
      i.onerror = () => resolve(null);
      i.src = sourceImageUrl;
    });
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for video recording.");

  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
    throw new Error("Your browser does not support MediaRecorder WebM export.");
  }

  const mimeTypes = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const supportedMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

  const stream = canvas.captureStream(fps);
  const recorder = supportedMime
    ? new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: 2_800_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Real uploaded / cloud <video> baking with trim, speed, filters, and caption overlay!
  if (videoUrl) {
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.src = videoUrl;
    vid.muted = true;
    vid.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      vid.onloadedmetadata = () => resolve();
      vid.onerror = () => reject(new Error("Could not load video for editing export."));
    });
    const fullDur = Math.max(0.5, vid.duration || durationSec);
    const startSec = trimStart * fullDur;
    const endSec = trimEnd * fullDur;
    vid.playbackRate = speed;

    return new Promise<Blob>((resolve, reject) => {
      let started = false;
      recorder.onstop = () => resolve(new Blob(chunks, { type: supportedMime || "video/webm" }));
      recorder.onerror = () => reject(new Error("Video export failed."));

      const startRecording = () => {
        if (started) return;
        started = true;
        recorder.start();
        vid.play().catch(() => reject(new Error("Video playback blocked during export.")));

        const drawLoop = () => {
          ctx.save();
          ctx.filter = buildVideoFilterString(edit);
          drawAspectContain(
            ctx,
            vid,
            vid.videoWidth || width,
            vid.videoHeight || height,
            width,
            height,
            edit.rotation || 0,
            Boolean(edit.flipHorizontal)
          );
          ctx.filter = "none";

          const frac = (vid.currentTime || 0) / fullDur;
          drawVignetteAndFade(ctx, width, height, frac, edit);
          drawCaptionOverlay(ctx, width, height, edit);
          ctx.restore();

          const pct = Math.min(100, Math.max(0, Math.round(((vid.currentTime - startSec) / Math.max(0.1, endSec - startSec)) * 100)));
          onProgress?.(pct);

          if (vid.currentTime >= endSec || vid.ended) {
            vid.pause();
            setTimeout(() => recorder.stop(), 120);
          } else {
            requestAnimationFrame(drawLoop);
          }
        };
        requestAnimationFrame(drawLoop);
      };

      // Fix Chrome quirk: setting currentTime = 0 when already at 0 never fires onseeked!
      if (Math.abs(vid.currentTime - startSec) < 0.05) {
        startRecording();
      } else {
        vid.onseeked = startRecording;
        vid.currentTime = startSec;
        setTimeout(startRecording, 700);
      }
    });
  }

  return new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: supportedMime || "video/webm" });
      resolve(blob);
    };
    recorder.onerror = () => reject(new Error("Video recording failed."));

    recorder.start();
    const effectiveSec = Math.max(1.0, (durationSec * (trimEnd - trimStart)) / speed);
    const totalMs = effectiveSec * 1000;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const frac = Math.min(1, elapsed / totalMs);
      const t = trimStart + frac * (trimEnd - trimStart);
      renderVideoFrame(ctx, width, height, t, preset, prompt, customImg, edit);
      onProgress?.(Math.round(frac * 100));
      if (frac < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => recorder.stop(), 120);
      }
    };
    requestAnimationFrame(tick);
  });
}
