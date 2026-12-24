import type { ImageEditParams } from "@/types/chartbot";

export const DEFAULT_EDIT_PARAMS: ImageEditParams = {
  removeBackground: false,
  bgThreshold: 36,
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
    summary.push("Removed background (alpha matting)");
  }

  if (/\b(blue light|blue lighting|cool blue|soft blue|cyan glow|ice blue|moonlight|blue tint|blue glow)\b/.test(t)) {
    params.blueLighting = /\b(soft|subtle|gentle)\b/.test(t) ? 58 : 78;
    params.warmth = -22;
    summary.push("Applied soft blue ambient lighting");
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
    summary.push("Added neon rim glow & boosted contrast");
  }

  if (/\b(black and white|b&w|grayscale|greyscale|monochrome)\b/.test(t)) {
    params.grayscale = 100;
    summary.push("Converted to black & white");
  }

  if (/\b(vintage|sepia|retro|old photo|film)\b/.test(t)) {
    params.sepia = 65;
    params.vignette = 38;
    summary.push("Applied vintage sepia & subtle vignette");
  }

  if (/\b(blur|soft focus|dreamy|bokeh)\b/.test(t)) {
    params.blur = 2.5;
    summary.push("Added soft focus blur");
  }

  if (/\b(bright|brighten|lighter|exposure up)\b/.test(t)) {
    params.brightness = 122;
    summary.push("Increased brightness");
  } else if (/\b(dark|darken|moody|dim)\b/.test(t)) {
    params.brightness = 82;
    params.vignette = Math.max(params.vignette, 35);
    summary.push("Darkened mood & added vignette");
  }

  if (/\b(vibrant|vivid|pop|saturate|colorful)\b/.test(t)) {
    params.saturation = 148;
    params.contrast = Math.max(params.contrast, 112);
    summary.push("Boosted vibrancy and contrast");
  }

  if (/\b(invert|negative)\b/.test(t)) {
    params.invert = true;
    summary.push("Inverted colors");
  }

  if (/\b(flip|mirror|horizontal)\b/.test(t)) {
    params.flipHorizontal = true;
    summary.push("Flipped horizontally");
  }

  if (/\b(vignette|spotlight|focus)\b/.test(t) && params.vignette === 0) {
    params.vignette = 45;
    summary.push("Added edge vignette");
  }

  // Always give a tasteful enhancement if instruction didn't hit a specific keyword
  if (summary.length === 0) {
    params.contrast = 112;
    params.saturation = 115;
    params.blueLighting = 20;
    summary.push("Enhanced contrast, color balance, and subtle lighting");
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

/**
 * Applies real pixel-level edits on an HTML5 Canvas and returns a PNG data URL.
 * Supports true alpha background removal via corner-sampled color-distance matting
 * with soft edge feathering + soft blue rim/ambient lighting overlay.
 */
export async function applyCanvasImageEdits(
  sourceUrl: string,
  params: ImageEditParams
): Promise<string> {
  const img = await loadImage(sourceUrl);
  const maxDim = 1280;
  let width = img.naturalWidth || 800;
  let height = img.naturalHeight || 600;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context is unavailable.");

  ctx.save();
  if (params.flipHorizontal) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }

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
  ctx.drawImage(img, 0, 0, width, height);
  ctx.restore();
  ctx.filter = "none";

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Sample average corner colors for intelligent background removal
  let bgR = 240;
  let bgG = 240;
  let bgB = 240;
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

  const threshold = params.bgThreshold * 2.1; // map 0-100 -> color distance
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

  // Soft blue rim / ambient glow overlay applied only where pixels exist (source-atop)
  if (blueStrength > 0) {
    const outCanvas = document.createElement("canvas");
    outCanvas.width = width;
    outCanvas.height = height;
    const octx = outCanvas.getContext("2d");
    if (octx) {
      octx.shadowColor = `rgba(56, 189, 248, ${(0.75 * blueStrength).toFixed(2)})`;
      octx.shadowBlur = Math.round(28 * blueStrength + 8);
      octx.drawImage(canvas, 0, 0);

      // Subtle radial blue light sheen from top-right
      octx.globalCompositeOperation = "source-atop";
      const grad = octx.createRadialGradient(
        width * 0.78,
        height * 0.22,
        10,
        width * 0.65,
        height * 0.35,
        Math.max(width, height) * 0.85
      );
      grad.addColorStop(0, `rgba(125, 211, 252, ${(0.34 * blueStrength).toFixed(2)})`);
      grad.addColorStop(0.55, `rgba(59, 130, 246, ${(0.12 * blueStrength).toFixed(2)})`);
      grad.addColorStop(1, "rgba(30, 58, 138, 0)");
      octx.fillStyle = grad;
      octx.fillRect(0, 0, width, height);
      octx.globalCompositeOperation = "source-over";

      if (params.neonGlow) {
        octx.shadowColor = "rgba(168, 85, 247, 0.7)";
        octx.shadowBlur = 22;
        octx.drawImage(canvas, 0, 0);
      }

      if (params.vignette > 0 && !params.removeBackground) {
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

      return outCanvas.toDataURL("image/png");
    }
  }

  if (params.neonGlow) {
    const outCanvas = document.createElement("canvas");
    outCanvas.width = width;
    outCanvas.height = height;
    const octx = outCanvas.getContext("2d");
    if (octx) {
      octx.shadowColor = "rgba(236, 72, 153, 0.75)";
      octx.shadowBlur = 26;
      octx.drawImage(canvas, 0, 0);
      return outCanvas.toDataURL("image/png");
    }
  }

  if (params.vignette > 0 && !params.removeBackground) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, `rgba(2,6,23,${(params.vignette / 100) * 0.75})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  return canvas.toDataURL("image/png");
}
