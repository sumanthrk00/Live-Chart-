import fs from "fs/promises";
import path from "path";

const CONTENT_TYPE_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".pdf": "application/pdf",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function getDataDir(): string {
  return process.env.CHARTBOT_DATA_DIR
    ? path.resolve(process.env.CHARTBOT_DATA_DIR)
    : path.join(process.cwd(), ".chartbot-data");
}

function toDataUrl(filename: string, data: Buffer): string {
  const ext = path.extname(filename).toLowerCase();
  const mime = CONTENT_TYPE_MAP[ext] ?? "application/octet-stream";
  return `data:${mime};base64,${data.toString("base64")}`;
}

export async function saveMediaFile(
  filename: string,
  data: Buffer
): Promise<string> {
  // Serverless hosts (Vercel, AWS Lambda) have read-only or ephemeral filesystems;
  // return a self-contained data URL so downloads and previews never 404.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return toDataUrl(filename, data);
  }
  try {
    const dir = getDataDir();
    await fs.mkdir(dir, { recursive: true });
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fullPath = path.join(dir, safeName);
    await fs.writeFile(fullPath, data);
    return `/api/media/${safeName}`;
  } catch {
    return toDataUrl(filename, data);
  }
}

export async function readMediaFile(
  filename: string
): Promise<{ data: Buffer; contentType: string } | null> {
  const safeName = path.basename(filename);
  const fullPath = path.join(getDataDir(), safeName);
  try {
    const data = await fs.readFile(fullPath);
    const ext = path.extname(safeName).toLowerCase();
    return {
      data,
      contentType: CONTENT_TYPE_MAP[ext] ?? "application/octet-stream",
    };
  } catch {
    return null;
  }
}
