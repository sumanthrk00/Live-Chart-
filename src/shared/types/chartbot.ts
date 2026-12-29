export type GenerationKind =
  | "chat"
  | "chart"
  | "image"
  | "edit"
  | "video"
  | "document"
  | "design"
  | "files";

export type StudioKind =
  | "chart"
  | "image"
  | "edit"
  | "video"
  | "document"
  | "design"
  | "files";

export type ChartType =
  | "bar"
  | "line"
  | "area"
  | "pie"
  | "doughnut"
  | "scatter"
  | "bubble"
  | "radar"
  | "heatmap"
  | "mixed";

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
  heightPx?: number;
  filterText?: string;
  showBrush?: boolean;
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
  outputFormat?: "png" | "jpeg" | "webp";
  background?: "opaque" | "transparent";
  quality?: "low" | "medium" | "high" | "auto";
  modelUsed?: string;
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
  exposure?: number; // -50 to 50
  highlights?: number; // -50 to 50
  shadows?: number; // -50 to 50
  temperature?: number; // -50 to 50
  tint?: number; // -50 to 50
  sharpen?: number; // 0 to 100
  shapeOverlay?: "none" | "rect" | "circle" | "badge";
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
  volume?: number; // 0..1
  splitPoints?: number[]; // normalized 0..1
  transition?: "none" | "fade" | "slide" | "zoom";
  cropAspect?: CropAspect;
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

export interface WordTableData {
  id: string;
  headers: string[];
  rows: string[][];
  colWidths?: number[]; // percentages summing to 100
  rowHeights?: number[]; // px
  wrapText?: boolean;
}

export interface WordBlock {
  id: string;
  type: "heading1" | "heading2" | "paragraph" | "bullet" | "table" | "pageBreak" | "image";
  text?: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
  fontFamily?: string;
  imageUrl?: string;
  table?: WordTableData;
}

export interface PptSlide {
  id: string;
  layout: "title" | "bullets" | "two-column" | "table" | "image-text";
  title: string;
  subtitle?: string;
  bullets: string[];
  speakerNotes?: string;
  imageUrl?: string;
  table?: { headers: string[]; rows: string[][] };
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
  theme?: "classic" | "obsidian" | "ocean" | "emerald" | "sunset";
  pageSize?: "A4" | "Letter";
  margins?: { top: number; right: number; bottom: number; left: number };
  headerText?: string;
  footerText?: string;
  showPageNumbers?: boolean;
  richBlocks?: WordBlock[];
  slides?: PptSlide[];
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

export interface HistoryItemVersion {
  id: string;
  createdAt: string;
  summary: string;
  artifact: ChartBotArtifact;
}

export interface HistoryItem {
  id: string;
  kind: StudioKind;
  title: string;
  prompt: string;
  thumbnailUrl?: string;
  mode: "live" | "demo";
  pinned?: boolean;
  favorite?: boolean;
  tags?: string[];
  projectId?: string;
  versions?: HistoryItemVersion[];
  createdAt: string;
  artifact: ChartBotArtifact;
}

export interface ResearchCitation {
  title: string;
  url: string;
  source: string;
  snippet: string;
  verified: boolean;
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
  researchMode?: boolean;
  citations?: ResearchCitation[];
  modelUsed?: string;
  providerUsed?: string;
  editedAt?: string;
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

export interface BrandKit {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  fontFamily: string;
  tagline?: string;
  updatedAt: string;
}

export interface SavedPrompt {
  id: string;
  title: string;
  prompt: string;
  kind: GenerationKind | "auto";
  favorite?: boolean;
  createdAt: string;
}

export interface CreativeProject {
  id: string;
  name: string;
  folder: string;
  favorite?: boolean;
  assetIds: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type UsageStats = Record<GenerationKind, number>;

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
  anthropicConfigured?: boolean;
  anthropicModel?: string;
  hfConfigured: boolean;
  hfImageModel: string;
  falConfigured: boolean;
  replicateConfigured: boolean;
  tested?: boolean;
  providers?: ProviderTestResult[];
  defaults?: ProviderDefaults;
  usageSummary?: {
    totalRequests: number;
    failedRequests: number;
    byProvider: Record<string, number>;
  };
  capabilities: {
    chat: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    chart: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    image: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    edit: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    video: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    document?: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
    embedding?: { mode: "live" | "demo"; provider: string; status?: ProviderConnectionState };
  };
}

export interface ProviderDefaults {
  textProvider: "auto" | "gemini" | "openai" | "anthropic" | "groq" | "openrouter";
  textModel?: string;
  imageProvider: "auto" | "openai" | "gemini" | "hf" | "pollinations";
  imageModel?: string;
  videoProvider: "auto" | "fal" | "replicate" | "motion-studio";
  videoModel?: string;
  embeddingProvider: "auto" | "openai" | "gemini";
  embeddingModel?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: "owner" | "member";
  createdAt: string;
}

export type JobStatus = "queued" | "processing" | "completed" | "failed";

export interface BackgroundJob {
  id: string;
  type: "video" | "image" | "document";
  status: JobStatus;
  progress: number; // 0-100
  message: string;
  artifact?: ChartBotArtifact;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  action: string;
  userId?: string;
  detail?: string;
  createdAt: string;
}
