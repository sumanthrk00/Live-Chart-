export type GenerationKind = "chat" | "chart" | "image" | "edit" | "video" | "document";

export type StudioKind = "chart" | "image" | "edit" | "video" | "document";

export type ChartType = "bar" | "line" | "area" | "pie" | "doughnut" | "scatter";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
}

export type ChartDatum = Record<string, string | number>;

export interface ChartArtifact {
  kind: "chart";
  id: string;
  title: string;
  subtitle?: string;
  chartType: ChartType;
  xKey: string;
  yKey?: string; // used for scatter Y axis
  series: ChartSeries[];
  data: ChartDatum[];
  insights?: string;
  sourceLabel?: string; // e.g., "CSV upload: sales.csv" or "Prompt data"
  mode: "live" | "demo";
  provider: string;
  createdAt: string;
}

export interface ImageArtifact {
  kind: "image";
  id: string;
  title: string;
  prompt: string;
  imageUrl: string;
  aspectRatio: "16:9" | "1:1" | "4:3" | "3:4" | "9:16";
  width: number;
  height: number;
  styleTag?: string;
  category?: string;
  seed?: number;
  mode: "live" | "demo";
  provider: string;
  note?: string;
  createdAt: string;
}

export type CropAspect = "original" | "1:1" | "16:9" | "4:3" | "9:16";
export type BackdropStyle = "transparent" | "white" | "dark" | "sunset" | "ocean";

export interface ImageEditParams {
  removeBackground: boolean;
  bgThreshold: number; // 0-100
  backdrop: BackdropStyle;
  blueLighting: number; // 0-100
  warmth: number; // -100 to 100
  brightness: number; // 50-150
  contrast: number; // 50-150
  saturation: number; // 0-200
  grayscale: number; // 0-100
  sepia: number; // 0-100
  blur: number; // 0-10
  vignette: number; // 0-100
  invert: boolean;
  neonGlow: boolean;
  flipHorizontal: boolean;
  flipVertical: boolean;
  rotation: 0 | 90 | 180 | 270;
  aspectRatio: CropAspect;
  textOverlay: string;
  textPosition: "top" | "center" | "bottom";
  textColor: string;
}

export interface ImageEditArtifact {
  kind: "edit";
  id: string;
  title: string;
  instruction: string;
  originalUrl: string;
  editedUrl: string;
  params: ImageEditParams;
  mode: "live" | "demo";
  provider: string;
  appliedSummary: string[];
  note?: string;
  createdAt: string;
}

export type VideoScenePreset =
  | "cat-moon"
  | "cyber-city"
  | "ocean-sunset"
  | "forest-mist"
  | "space-nebula"
  | "custom-image"
  | "abstract-flow";

export type VideoFilterPreset =
  | "none"
  | "cinematic"
  | "warm"
  | "teal"
  | "noir"
  | "neon"
  | "vintage";

export interface VideoEditParams {
  trimStart: number; // 0..1 normalized
  trimEnd: number; // 0..1 normalized
  speed: number; // 0.5, 1, 1.5, 2
  filter: VideoFilterPreset;
  brightness: number; // 50-150
  contrast: number; // 50-150
  saturation: number; // 0-200
  blur: number; // 0-8
  vignette: number; // 0-100
  flipHorizontal: boolean;
  rotation: 0 | 90 | 180 | 270;
  fadeInOut: boolean;
  captionText: string;
  captionPosition: "top" | "center" | "bottom";
  captionSize: "sm" | "md" | "lg";
  captionStyle: "pill" | "coral" | "outline";
  muted: boolean;
}

export interface VideoArtifact {
  kind: "video";
  id: string;
  title: string;
  prompt: string;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  videoUrl?: string; // present when a real API returns mp4/webm OR user uploads a video
  sourceImageUrl?: string; // for image-to-video animation / AI keyframe
  scenePreset: VideoScenePreset;
  editParams?: VideoEditParams;
  mode: "live" | "demo";
  provider: string;
  note?: string;
  createdAt: string;
}

export type DocumentFormat = "pdf" | "pptx" | "docx";

export interface DocumentSection {
  heading: string;
  body?: string;
  bullets: string[];
  speakerNotes?: string;
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface DocumentArtifact {
  kind: "document";
  id: string;
  title: string;
  subtitle?: string;
  format: DocumentFormat;
  sourceFormat?: DocumentFormat | "txt" | "md" | "prompt";
  prompt: string;
  fileName: string;
  fileUrl: string;
  sections: DocumentSection[];
  mode: "live" | "demo";
  provider: string;
  note?: string;
  createdAt: string;
}

export type ChartBotArtifact =
  | ChartArtifact
  | ImageArtifact
  | ImageEditArtifact
  | VideoArtifact
  | DocumentArtifact;

export interface Attachment {
  id: string;
  name: string;
  type: "csv" | "excel" | "image" | "pdf" | "video" | "docx" | "pptx" | "txt";
  mimeType: string;
  size: number;
  dataUrl?: string; // for image, pdf, docx, pptx
  objectUrl?: string; // for uploaded video playback & editing
  textContent?: string; // for txt/md files
  rows?: ChartDatum[]; // parsed tabular data
  columns?: string[];
}

export interface HistoryItem {
  id: string;
  kind: StudioKind;
  title: string;
  prompt: string;
  thumbnailUrl?: string;
  mode: "live" | "demo";
  pinned?: boolean;
  createdAt: string;
  artifact: ChartBotArtifact;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  attachments?: Attachment[];
  artifactId?: string;
  artifact?: ChartBotArtifact;
  status?: "loading" | "done" | "error";
  error?: string;
  thinking?: string;
  requestedKind?: GenerationKind | "auto";
  replyMode?: "live" | "demo";
  replyProvider?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProviderConnectionState =
  | "connected"
  | "disconnected"
  | "configuration_required"
  | "request_failed";

export interface ProviderTestResult {
  id: string;
  name: string;
  capabilities: string[];
  configured: boolean;
  status: ProviderConnectionState;
  model: string;
  message: string;
  setupInstructions?: string;
  latencyMs?: number;
  testedAt: string;
}

export interface ProviderStatus {
  geminiConfigured: boolean;
  geminiTextModel: string;
  geminiImageModel: string;
  groqConfigured: boolean;
  groqModel: string;
  openrouterConfigured: boolean;
  openrouterModel: string;
  openaiConfigured: boolean;
  openaiModel: string;
  hfConfigured: boolean;
  hfImageModel: string;
  falConfigured: boolean;
  replicateConfigured: boolean;
  tested?: boolean;
  providers?: ProviderTestResult[];
  capabilities: {
    chat: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    chart: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    image: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    edit: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    video: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    document?: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
  };
}
