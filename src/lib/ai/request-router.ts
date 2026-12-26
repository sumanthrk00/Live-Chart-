import type { Attachment, DocumentFormat, GenerationKind } from "@/shared/types/chartbot";
import {
  detectDocumentFormat,
  detectIntent,
  parseAspectRatio,
} from "@/features/chat/utils/intent";

export interface RouteDecision {
  kind: GenerationKind;
  documentFormat?: DocumentFormat;
  aspectRatio?: "16:9" | "1:1" | "4:3" | "3:4" | "9:16";
}

export function routeUserRequest(
  prompt: string,
  attachments: Attachment[] = [],
  explicitMode: GenerationKind | "auto" = "auto"
): RouteDecision {
  const kind = detectIntent(prompt, attachments, explicitMode);
  return {
    kind,
    documentFormat: kind === "document" ? detectDocumentFormat(prompt, attachments) : undefined,
    aspectRatio: kind === "image" ? parseAspectRatio(prompt) : undefined,
  };
}
