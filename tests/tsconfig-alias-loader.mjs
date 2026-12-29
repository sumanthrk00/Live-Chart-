import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();

export function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const candidates = [
      path.join(root, "src", `${rel}.ts`),
      path.join(root, "src", `${rel}.tsx`),
      path.join(root, "src", rel, "index.ts"),
      path.join(root, "src", rel),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
  }
  return nextResolve(specifier, context);
}

register(import.meta.url);
