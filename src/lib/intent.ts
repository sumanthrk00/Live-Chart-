import type { Attachment, GenerationKind, VideoScenePreset } from "@/types/chartbot";

function isExplicitImageRequest(text: string): boolean {
  const asksToCreate = /\b(generate|create|make|draw|paint|render|design|show|provide|give)\b/.test(text);
  const namesVisual = /\b(image|picture|photo|photograph|illustration|artwork|drawing|portrait|visual|logo|poster|wallpaper)\b/.test(text);
  const asksForLabeledDiagram = /\b(diagram|anatomy|illustration)\b/.test(text) &&
    /\b(label|labeled|labelled|labels|lable|lables|annotate|annotated|mark|identify|part|parts)\b/.test(text);
  const shorthandImage = namesVisual && /\b(of|showing|about)\b/.test(text);
  return asksForLabeledDiagram || (asksToCreate && namesVisual) || shorthandImage;
}

export function detectIntent(
  prompt: string,
  attachments: Attachment[] = [],
  explicitMode: GenerationKind | "auto" = "auto"
): GenerationKind {
  const text = prompt.trim().toLowerCase();
  const hasTabular = attachments.some((a) => a.type === "csv" || a.type === "excel");
  const hasImage = attachments.some((a) => a.type === "image");
  const hasPdf = attachments.some((a) => a.type === "pdf");
  const hasVideo = attachments.some((a) => a.type === "video");

  const asksAboutAttachment = /\b(what(?:'s| is| does| can you)|describe|explain|read|analy[sz]e|identify|summari[sz]e|tell me|answer|extract|translate|is this|are these|who is|where is|when was|how many|how much|which)\b/i.test(text);
  if (hasPdf || (hasImage && asksAboutAttachment)) return "chat";

  if (explicitMode !== "auto") return explicitMode;

  // Anatomy diagram requests should produce a labeled visual image, never a text-only flowchart/ER diagram.
  if (
    !hasImage &&
    !hasPdf &&
    /\b(heart|cardiac)\b/.test(text) &&
    /\b(diagram|picture|image|illustration|show|draw|provide|give|example|anatomy|structure|label|labeled|labelled|labels|lable|lables|part|parts)\b/.test(text)
  ) {
    return "image";
  }

  const asksForExplanationWithDiagram = /\b(explain|describe|what is|how (?:does|do|is|are)|tell me|teach me)\b/.test(text) &&
    /\b(diagram|visual|illustration)\b/.test(text);
  if (asksForExplanationWithDiagram) return "chat";
  if (!hasImage && !hasPdf && isExplicitImageRequest(text)) return "image";

  if (hasTabular) return "chart";
  if (hasVideo) return "video";

  // Anatomy diagram requests should produce an image, never a data chart/ER diagram.
  if (/\b(heart|cardiac)\b/.test(text) && /\b(diagram|picture|image|illustration|show|draw|example|anatomy|structure|label|labeled|labelled|part)\b/.test(text)) {
    return "image";
  }

  // Explicit video creation or video editing request
  if (
    /\b(generate|create|make|render|show|build|edit|trim|cut|filter|speed up|slow down)\s+(a|an|me|the|this)?\s*(?:\d+[-\s]?(?:s|sec|secs|second|seconds)\s+)?(video|clip|animation|movie|reel|timelapse|time-lapse)\b/.test(
      text
    ) ||
    /\b(animate this|turn .* into a video|video (of|about|showing|edit|editor|editing)|clip of|animation of|slow motion|add (text|caption) to (the )?video)\b/.test(text) ||
    /\b\d+[-\s]?(?:s|sec|secs|second|seconds)\s+video\b/.test(text)
  ) {
    return "video";
  }

  // Image editing request (especially with an attached image)
  const editAction =
    /\b(edit|modify|remove background|remove the background|transparent|cut ?out|relight|recolor|change style|erase|blur|sharpen|grayscale|black and white|sepia|vintage|neon glow|brighten|darken|flip|mirror|vignette|invert|soft blue lighting)\b/;
  if (hasImage && !asksAboutAttachment) {
    return "edit";
  }
  if (/\b(edit this|uploaded image|make the background transparent|remove the background)\b/.test(text)) {
    return "edit";
  }
  if (editAction.test(text) && /\b(image|photo|picture|background)\b/.test(text)) {
    return "edit";
  }

  // Explicit chart / plot creation request
  const explicitChart =
    /\b(create|make|generate|draw|show|plot|build|visualize)\s+(a|an|me)?\s*(bar|line|pie|donut|doughnut|area|scatter)?\s*(chart|graph|plot|histogram)\b/.test(
      text
    ) ||
    /\b(bar|line|pie|donut|area|scatter)\s+(chart|graph|plot)\b/.test(text) ||
    /([a-zA-Z]{2,}\s*[:=]?\s*-?\d+(?:\.\d+)?\s*[,;]\s*){2,}/.test(prompt);
  if (explicitChart) {
    return "chart";
  }

  // Everything else — general questions, Q&A, greetings, math, coding, explanations —
  // goes cleanly to the conversational AI assistant!
  return "chat";
}

export function detectVideoScene(prompt: string, hasImage: boolean): VideoScenePreset {
  if (hasImage) return "custom-image";
  const text = prompt.toLowerCase();
  if (/\b(cat|kitten|feline|astronaut)\b/.test(text) && /\b(moon|lunar|space)\b/.test(text)) {
    return "cat-moon";
  }
  if (/\b(cat|moon|lunar|astronaut)\b/.test(text)) {
    return "cat-moon";
  }
  if (/\b(city|cyber|neon|tokyo|futuristic|skyline|night|street|rain)\b/.test(text)) {
    return "cyber-city";
  }
  if (/\b(ocean|sea|wave|beach|sunset|sunrise|water|horizon)\b/.test(text)) {
    return "ocean-sunset";
  }
  if (/\b(forest|tree|nature|mist|fog|mountain|woods|rainforest)\b/.test(text)) {
    return "forest-mist";
  }
  if (/\b(space|galaxy|nebula|star|planet|cosmos|orbit|universe)\b/.test(text)) {
    return "space-nebula";
  }
  return "abstract-flow";
}

export function parseDurationSeconds(prompt: string): number {
  const match = prompt.match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:s|sec|secs|second|seconds)\b/i);
  if (match) {
    const val = Math.round(parseFloat(match[1]));
    return Math.min(12, Math.max(2, val));
  }
  return 5;
}
