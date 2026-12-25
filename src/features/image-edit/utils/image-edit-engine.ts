import type { BackdropStyle, CropAspect, ImageEditParams } from "@/shared/types/chartbot";

export const DEFAULT_EDIT_PARAMS: ImageEditParams = {
  removeBackground: false,
  bgThreshold: 36,
  backdrop: "transparent",
  blueLighting: 0,
  warmth: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  grayscale: 0,
  sepia: 0,
  blur: 0,
  vignette: 0,
  invert: false,
  neonGlow: false,
  flipHorizontal: false,
  flipVertical: false,
  rotation: 0,
  aspectRatio: "original",
  textOverlay: "",
  textPosition: "bottom",
  textColor: "#ffffff",
};

export function parseEditInstruction(instruction: string): {
  params: ImageEditParams;
  summary: string[];
} {
  const t = instruction.toLowerCase();
  const params: ImageEditParams = { ...DEFAULT_EDIT_PARAMS };
  const summary: string[] = [];

  if (/\b(transparent|remove (the )?background|remove bg|cut ?out|isolate|no background|clear background)\b/.test(t)) {
    params.removeBackground = true;
    params.bgThreshold = 38;
    params.backdrop = "transparent";
    summary.push("Removed background");
  }

  if (/\b(white background|white backdrop)\b/.test(t)) {
    params.removeBackground = true;
    params.backdrop = "white";
    summary.push("Replaced background with white");
  } else if (/\b(dark background|black background)\b/.test(t)) {
    params.removeBackground = true;
    params.backdrop = "dark";
    summary.push("Replaced background with dark studio");
  } else if (/\b(sunset background)\b/.test(t)) {
    params.removeBackground = true;
    params.backdrop = "sunset";
    summary.push("Applied sunset gradient backdrop");
  }

  if (/\b(blue light|blue lighting|cool blue|soft blue|cyan glow|ice blue|moonlight|blue tint|blue glow)\b/.test(t)) {
    params.blueLighting = /\b(soft|subtle|gentle)\b/.test(t) ? 58 : 78;
    params.warmth = -22;
    summary.push("Applied soft blue lighting");
  } else if (/\b(warm|sunset|golden|amber|orange glow)\b/.test(t)) {
    params.warmth = 42;
    summary.push("Warmed color temperature");
  } else if (/\b(cool|cold|frosty)\b/.test(t)) {
    params.warmth = -32;
    summary.push("Shifted to cooler tones");
  }

  if (/\b(neon|cyberpunk|glow|synthwave)\b/.test(t)) {
    params.neonGlow = true;
    params.contrast = 118;
    params.saturation = 135;
    summary.push("Added neon rim glow");
  }

  if (/\b(black and white|b&w|grayscale|greyscale|monochrome)\b/.test(t)) {
    params.grayscale = 100;
    summary.push("Converted to B&W");
  }

  if (/\b(vintage|sepia|retro|old photo|film)\b/.test(t)) {
    params.sepia = 65;
    params.vignette = 38;
    summary.push("Applied vintage sepia");
  }

  if (/\b(blur|soft focus|dreamy|bokeh)\b/.test(t)) {
    params.blur = 2.5;
    summary.push("Added soft blur");
  }

  if (/\b(bright|brighten|lighter|exposure up)\b/.test(t)) {
    params.brightness = 122;
    summary.push("Increased brightness");
  } else if (/\b(dark|darken|moody|dim)\b/.test(t)) {
    params.brightness = 82;
    params.vignette = Math.max(params.vignette, 35);
    summary.push("Darkened mood");
  }

  if (/\b(vibrant|vivid|pop|saturate|colorful)\b/.test(t)) {
    params.saturation = 148;
    params.contrast = Math.max(params.contrast, 112);
    summary.push("Boosted vibrancy");
  }

  if (/\b(invert|negative)\b/.test(t)) {
    params.invert = true;
    summary.push("Inverted colors");
  }

  if (/\b(flip vertical|upside down)\b/.test(t)) {
    params.flipVertical = true;
    summary.push("Flipped vertically");
  } else if (/\b(flip|mirror|horizontal)\b/.test(t)) {
    params.flipHorizontal = true;
    summary.push("Flipped horizontally");
  }

  if (/\b(rotate\s*180)\b/.test(t)) {
    params.rotation = 180;
    summary.push("Rotated 180°");
  } else if (/\b(rotate\s*270|rotate left)\b/.test(t)) {
    params.rotation = 270;
    summary.push("Rotated 270°");
  } else if (/\b(rotate|rotate\s*90|rotate right)\b/.test(t)) {
    params.rotation = 90;
    summary.push("Rotated 90°");
  }

  if (/\b(square|1:1)\b/.test(t)) {
    params.aspectRatio = "1:1";
    summary.push("Cropped to 1:1");
  } else if (/\b(16:9|widescreen|youtube)\b/.test(t)) {
    params.aspectRatio = "16:9";
    summary.push("Cropped to 16:9");
  } else if (/\b(9:16|story|reel|vertical)\b/.test(t)) {
    params.aspectRatio = "9:16";
    summary.push("Cropped to 9:16");
  }

  const textMatch = instruction.match(/(?:text|caption|watermark|title)\s*[:=]?\s*["']([^"']{1,60})["']/i);
  if (textMatch) {
    params.textOverlay = textMatch[1].trim();
    summary.push(`Added text "${params.textOverlay}"`);
  }

  if (/\b(vignette|spotlight|focus)\b/.test(t) && params.vignette === 0) {
    params.vignette = 45;
    summary.push("Added vignette");
  }

  if (summary.length === 0) {
    params.contrast = 112;
    params.saturation = 115;
    params.blueLighting = 16;
    summary.push("Enhanced contrast & balance");
  }

  return { params, summary };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for editing."));
    img.src = src;
  });
}

function getTargetRatio(aspect: CropAspect): number | null {
  if (aspect === "1:1") return 1;
  if (aspect === "16:9") return 16 / 9;
  if (aspect === "4:3") return 4 / 3;
  if (aspect === "9:16") return 9 / 16;
  return null;
}

function paintBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  backdrop: BackdropStyle
) {
  if (backdrop === "transparent") return;
  if (backdrop === "white") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  } else if (backdrop === "dark") {
    const g = ctx.createRadialGradient(width / 2, height * 0.4, 20, width / 2, height / 2, Math.max(width, height) * 0.7);
    g.addColorStop(0, "#1f1f2b");
    g.addColorStop(1, "#09090d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  } else if (backdrop === "sunset") {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, "#ff6b4a");
    g.addColorStop(0.55, "#f59e0b");
    g.addColorStop(1, "#be123c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  } else if (backdrop === "ocean") {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, "#0ea5e9");
    g.addColorStop(0.5, "#1d4ed8");
    g.addColorStop(1, "#0f172a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
}

/**
 * Full client-side Canvas image processing engine:
 * - Crop / Aspect Ratio (original, 1:1, 16:9, 4:3, 9:16)
 * - Rotate (0/90/180/270) & Flip H/V
 * - Corner-sampled alpha background removal + optional solid/gradient backdrop replacement
 * - Soft blue lighting, warmth, brightness, contrast, saturation, grayscale, sepia, blur, invert, neon glow, vignette
 * - Custom positioned text overlay / watermark
 * - Multi-format export (PNG / JPEG / WebP)
 */
export async function applyCanvasImageEdits(
  sourceUrl: string,
  params: ImageEditParams,
  format: "image/png" | "image/jpeg" | "image/webp" = "image/png"
): Promise<string> {
  const img = await loadImage(sourceUrl);
  const srcW = img.naturalWidth || 800;
  const srcH = img.naturalHeight || 600;

  // Step 1: Center crop to target aspect ratio
  const ratio = getTargetRatio(params.aspectRatio);
  let sx = 0,
    sy = 0,
    sw = srcW,
    sh = srcH;
  if (ratio) {
    const currentRatio = srcW / srcH;
    if (currentRatio > ratio) {
      sw = Math.round(srcH * ratio);
      sx = Math.round((srcW - sw) / 2);
    } else {
      sh = Math.round(srcW / ratio);
      sy = Math.round((srcH - sh) / 2);
    }
  }

  // Step 2: Scale cleanly to <= 1280px
  const maxDim = 1280;
  let drawW = sw;
  let drawH = sh;
  if (drawW > maxDim || drawH > maxDim) {
    const scale = maxDim / Math.max(drawW, drawH);
    drawW = Math.round(drawW * scale);
    drawH = Math.round(drawH * scale);
  }

  const swapDims = params.rotation === 90 || params.rotation === 270;
  const width = swapDims ? drawH : drawW;
  const height = swapDims ? drawW : drawH;

  // Step 3: Draw transformed & filtered subject on offscreen canvas
  const fgCanvas = document.createElement("canvas");
  fgCanvas.width = width;
  fgCanvas.height = height;
  const ctx = fgCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context is unavailable.");

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((params.rotation * Math.PI) / 180);
  ctx.scale(params.flipHorizontal ? -1 : 1, params.flipVertical ? -1 : 1);

  const filterParts = [
    `brightness(${params.brightness}%)`,
    `contrast(${params.contrast}%)`,
    `saturate(${params.saturation}%)`,
    params.grayscale > 0 ? `grayscale(${params.grayscale}%)` : "",
    params.sepia > 0 ? `sepia(${params.sepia}%)` : "",
    params.blur > 0 ? `blur(${params.blur}px)` : "",
    params.invert ? `invert(100%)` : "",
  ].filter(Boolean);

  ctx.filter = filterParts.length ? filterParts.join(" ") : "none";
  ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
  ctx.filter = "none";

  // Step 4: Pixel-level background removal, warmth, and soft blue lighting
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let bgR = 240,
    bgG = 240,
    bgB = 240;
  if (params.removeBackground) {
    const corners = [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1],
      [Math.floor(width / 2), 0],
      [Math.floor(width / 2), height - 1],
    ];
    let sr = 0,
      sg = 0,
      sb = 0,
      count = 0;
    for (const [cx, cy] of corners) {
      const idx = (cy * width + cx) * 4;
      if (data[idx + 3] > 20) {
        sr += data[idx];
        sg += data[idx + 1];
        sb += data[idx + 2];
        count++;
      }
    }
    if (count > 0) {
      bgR = sr / count;
      bgG = sg / count;
      bgB = sb / count;
    }
  }

  const threshold = params.bgThreshold * 2.1;
  const feather = 28;
  const blueStrength = params.blueLighting / 100;
  const warmthShift = (params.warmth / 100) * 32;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    let a = data[i + 3];

    if (params.removeBackground && a > 0) {
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < threshold) {
        a = 0;
      } else if (dist < threshold + feather) {
        const factor = (dist - threshold) / feather;
        a = Math.round(a * factor * factor);
      }
    }

    if (warmthShift !== 0) {
      r = Math.min(255, Math.max(0, r + warmthShift));
      b = Math.min(255, Math.max(0, b - warmthShift));
    }

    if (blueStrength > 0 && a > 0) {
      r = Math.min(255, Math.max(0, r * (1 - blueStrength * 0.14) + 12 * blueStrength));
      g = Math.min(255, Math.max(0, g * (1 - blueStrength * 0.04) + 32 * blueStrength));
      b = Math.min(255, Math.max(0, b + 68 * blueStrength));
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }

  ctx.putImageData(imageData, 0, 0);

  // Step 5: Composite backdrop + glow effects + vignette + text overlay
  const outCanvas = document.createElement("canvas");
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext("2d");
  if (!octx) return fgCanvas.toDataURL(format, 0.92);

  if (format === "image/jpeg" && (!params.removeBackground || params.backdrop === "transparent")) {
    paintBackdrop(octx, width, height, params.backdrop === "transparent" ? "white" : params.backdrop);
  } else if (params.removeBackground && params.backdrop !== "transparent") {
    paintBackdrop(octx, width, height, params.backdrop);
  }

  if (blueStrength > 0) {
    octx.save();
    octx.shadowColor = `rgba(56, 189, 248, ${(0.75 * blueStrength).toFixed(2)})`;
    octx.shadowBlur = Math.round(28 * blueStrength + 8);
    octx.drawImage(fgCanvas, 0, 0);
    octx.restore();
  } else if (params.neonGlow) {
    octx.save();
    octx.shadowColor = "rgba(236, 72, 153, 0.78)";
    octx.shadowBlur = 26;
    octx.drawImage(fgCanvas, 0, 0);
    octx.restore();
  } else {
    octx.drawImage(fgCanvas, 0, 0);
  }

  if (params.vignette > 0 && (!params.removeBackground || params.backdrop !== "transparent")) {
    const vig = octx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, `rgba(2,6,23,${(params.vignette / 100) * 0.75})`);
    octx.fillStyle = vig;
    octx.fillRect(0, 0, width, height);
  }

  // Step 6: Optional Text Overlay / Watermark
  const label = params.textOverlay?.trim();
  if (label) {
    const fontSize = Math.max(20, Math.round(Math.min(width, height) * 0.06));
    octx.save();
    octx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    const y =
      params.textPosition === "top"
        ? fontSize * 1.4
        : params.textPosition === "center"
          ? height / 2
          : height - fontSize * 1.4;
    octx.shadowColor = "rgba(0,0,0,0.55)";
    octx.shadowBlur = 12;
    octx.fillStyle = params.textColor || "#ffffff";
    octx.fillText(label, width / 2, y);
    octx.restore();
  }

  return outCanvas.toDataURL(format, 0.92);
}
