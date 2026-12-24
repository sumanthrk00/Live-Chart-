import fs from "fs/promises";
import path from "path";

export function getDataDir(): string {
  return process.env.CHARTBOT_DATA_DIR
    ? path.resolve(process.env.CHARTBOT_DATA_DIR)
    : path.join(process.cwd(), ".chartbot-data");
}

export async function saveMediaFile(
  filename: string,
  data: Buffer
): Promise<string> {
  const dir = getDataDir();
  await fs.mkdir(dir, { recursive: true });
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const fullPath = path.join(dir, safeName);
  await fs.writeFile(fullPath, data);
  return `/api/media/${safeName}`;
}

export async function readMediaFile(
  filename: string
): Promise<{ data: Buffer; contentType: string } | null> {
  const safeName = path.basename(filename);
  const fullPath = path.join(getDataDir(), safeName);
  try {
    const data = await fs.readFile(fullPath);
    const ext = path.extname(safeName).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".gif": "image/gif",
      ".svg": "image/svg+xml",
      ".mp4": "video/mp4",
      ".webm": "video/webm",
    };
    return {
      data,
      contentType: contentTypeMap[ext] ?? "application/octet-stream",
    };
  } catch {
    return null;
  }
}
