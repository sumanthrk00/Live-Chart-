import type { Attachment, GenerationKind, VideoScenePreset } from "@/types/chartbot";

export function detectIntent(
  prompt: string,
  attachments: Attachment[] = [],
  explicitMode: GenerationKind | "auto" = "auto"
): GenerationKind {
  if (explicitMode !== "auto") return explicitMode;

  const text = prompt.trim().toLowerCase();
  const hasTabular = attachments.some((a) => a.type === "csv" || a.type === "excel");
  const hasImage = attachments.some((a) => a.type === "image");
  const hasVideo = attachments.some((a) => a.type === "video");

  if (hasTabular) return "chart";
  if (hasVideo) return "video";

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
  if (hasImage && !/\b(what is|describe|explain|read|analyze|tell me about)\b/.test(text)) {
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
    /\b(create|make|generate|draw|show|plot|build|visualize)\s+(a|an|me)?\s*(bar|line|pie|donut|doughnut|area|scatter)?\s*(chart|graph|plot|diagram|histogram)\b/.test(
      text
    ) ||
    /\b(bar|line|pie|donut|area|scatter)\s+(chart|graph|plot)\b/.test(text) ||
    /([a-zA-Z]{2,}\s*[:=]?\s*-?\d+(?:\.\d+)?\s*[,;]\s*){2,}/.test(prompt);
  if (explicitChart) {
    return "chart";
  }

  // Explicit image generation request (including shorthand like "image of a lion")
  const explicitImage =
    /\b(generate|create|make|draw|paint|render|design|show)\s+(a|an|me)?\s*(?:new\s+)?(image|picture|photo|photograph|illustration|artwork|drawing|portrait|logo|poster|wallpaper)\b/.test(
      text
    ) ||
    /\b(image|picture|photo|illustration|drawing|wallpaper|logo)\s+(of|about|showing|for)\b/.test(
      text
    );
  if (explicitImage) {
    return "image";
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
