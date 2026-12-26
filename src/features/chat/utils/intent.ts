import type { Attachment, DocumentFormat, GenerationKind, VideoScenePreset } from "@/shared/types/chartbot";

function isExplicitImageRequest(text: string): boolean {
  const isNonImageTask =
    /\b(pdf|ppt|pptx|powerpoint|slides?|word|docx|chart|graph|plot|histogram|video|clip|animation|code|program|script|function|class|algorithm|essay|story|poem|email|sql|json|explain|what is|how does|why|who|when|where)\b/.test(
      text
    );
  const asksToCreate = /\b(generate|create|make|draw|paint|render|design|show|provide|give|illustrate|sketch|visualize)\b/.test(text);
  const namesVisual = /\b(image|picture|photo|photograph|illustration|artwork|drawing|portrait|visual|logo|poster|wallpaper|scene|painting|sketch|3d render|3d illustration|3d|cartoon|landscape|city|cityscape|futuristic|concept art|abstract art|abstract|car|robot|building|architecture|lion|animal|mountain|forest|ocean|space|galaxy|product|food|character)\b/.test(text);
  const asksForLabeledDiagram = /\b(diagram|anatomy|illustration)\b/.test(text) &&
    /\b(label|labeled|labelled|labels|lable|lables|annotate|annotated|mark|identify|part|parts)\b/.test(text);
  const randomImageRequest = /\b(random|surprise)\b/.test(text) && /\b(image|picture|photo|art|artwork|illustration|landscape|wallpaper|scene)\b/.test(text);
  const visualizeRequest = /\bvisualize\b/.test(text) && !/\b(data|csv|excel|table|chart|graph|plot)\b/.test(text);
  const shorthandImage = namesVisual && /\b(of|showing|about|with)\b/.test(text) && !isNonImageTask;
  const descriptiveScene =
    /\b(cartoon style|photorealistic|watercolor|oil painting|digital art|cinematic lighting|morning light|golden hour|16:9|4:3|3:4|9:16|1:1|gold on black|leaning on|3d illustration|product concept|abstract art)\b/.test(text) &&
    !isNonImageTask;
  return (
    asksForLabeledDiagram ||
    randomImageRequest ||
    visualizeRequest ||
    (asksToCreate && namesVisual && !isNonImageTask) ||
    shorthandImage ||
    descriptiveScene
  );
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
  const hasDocFile = attachments.some((a) => a.type === "docx" || a.type === "pptx" || a.type === "txt");
  const hasVideo = attachments.some((a) => a.type === "video");

  const wantsDocConversion =
    /\b(convert|export|turn|transform|save|change)\b/.test(text) &&
    /\b(pdf|ppt|pptx|powerpoint|slides?|presentation|word|docx|doc)\b/.test(text);
  const asksAboutAttachment = /\b(what(?:'s| is| does| can you)|describe|explain|read|analy[sz]e|identify|summari[sz]e|tell me|answer|extract|translate|is this|are these|who is|where is|when was|how many|how much|which)\b/i.test(text);
  if ((hasPdf && wantsDocConversion) || hasDocFile) return "document";
  if (hasPdf || (hasImage && asksAboutAttachment)) return "chat";

  if (explicitMode !== "auto") return explicitMode;

  const explicitDocument =
    (/\b(generate|create|make|build|write|prepare|export|convert|draft|give|provide|send|download|save|output)\b/.test(text) &&
      /\b(pdf|ppt|pptx|powerpoint|presentation|slides?|word\s*(?:file|doc|document)?|docx)\b/.test(text)) ||
    /\b(pdf|ppt|pptx|powerpoint|word\s*(?:file|doc|document)?|docx)\s+(on|about|for|of|version)\b/.test(text) ||
    /\b(?:in|as|into)\s+(?:a\s+|the\s+)?(pdf|ppt|pptx|powerpoint|word|docx)(?:\s+format|\s+file|\s+document)?\b/.test(text) ||
    wantsDocConversion;
  if (explicitDocument) return "document";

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
    /\b(create|make|generate|draw|show|plot|build|visualize)\s+(a|an|me)?\s*(?:[a-z]+\s+){0,3}(bar|line|pie|donut|doughnut|area|scatter)?\s*(chart|graph|plot|histogram)\b/.test(
      text
    ) ||
    /\b(bar|line|pie|donut|doughnut|area|scatter)\s+(chart|graph|plot)\b/.test(text) ||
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

export function detectDocumentFormat(
  prompt: string,
  attachments: Attachment[] = []
): DocumentFormat {
  const text = prompt.toLowerCase();
  // Check target conversion phrasing first ("to pdf", "into word", "to pptx")
  const toMatch = text.match(/\b(?:to|into|as)\s+(pdf|pptx?|powerpoint|slides?|word|docx)\b/);
  const candidate = toMatch?.[1] || text;
  if (/\b(pptx?|powerpoint|slides?|presentation)\b/.test(candidate)) return "pptx";
  if (/\b(docx|word)\b/.test(candidate)) return "docx";
  if (/\bpdf\b/.test(candidate)) return "pdf";

  const attached = attachments[0]?.type;
  if (attached === "pdf") return "docx";
  if (attached === "docx") return "pdf";
  if (attached === "pptx") return "pdf";
  return "pdf";
}

export function parseAspectRatio(prompt: string): "16:9" | "1:1" | "4:3" | "3:4" | "9:16" {
  const text = prompt.toLowerCase();
  if (/\b16\s*:\s*9\b|\bwidescreen\b|\blandscape\b/.test(text)) return "16:9";
  if (/\b9\s*:\s*16\b|\bvertical\b|\bstory\b/.test(text)) return "9:16";
  if (/\b3\s*:\s*4\b|\bportrait\b/.test(text)) return "3:4";
  if (/\b4\s*:\s*3\b/.test(text)) return "4:3";
  if (/\b1\s*:\s*1\b|\bsquare\b/.test(text)) return "1:1";
  return "16:9";
}
