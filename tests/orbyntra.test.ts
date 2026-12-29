import test from "node:test";
import assert from "node:assert/strict";
import { detectDocumentFormat, detectIntent, parseAspectRatio } from "@/features/chat/utils/intent";
import { detectChartType, recommendChartType, buildLocalChartArtifact } from "@/features/chart/utils/chart-parser";
import { generatePdfBuffer, generatePptxBuffer, generateDocxBuffer } from "@/features/document/utils/document-engine";
import { classifyHttpError, getConfiguredProviderSummary } from "@/lib/ai/provider-manager";
import { hashPassword, verifyPassword, signSessionToken, verifySessionToken } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

test("detectIntent routes chat, chart, image, edit, video, and document prompts", () => {
  assert.equal(detectIntent("What is the capital of France?", []), "chat");
  assert.equal(detectIntent("Create a bar chart of Jan 10, Feb 20", []), "chart");
  assert.equal(detectIntent("Generate an image of a mountain sunrise", []), "image");
  assert.equal(detectIntent("Generate a 5s video of ocean waves", []), "video");
  assert.equal(detectIntent("Create a PowerPoint presentation on AI", []), "document");
});

test("detectDocumentFormat and parseAspectRatio work accurately", () => {
  assert.equal(detectDocumentFormat("Export this as a PowerPoint deck"), "pptx");
  assert.equal(detectDocumentFormat("Write a Word docx report"), "docx");
  assert.equal(detectDocumentFormat("Generate a PDF summary"), "pdf");
  assert.equal(parseAspectRatio("landscape 16:9 banner"), "16:9");
  assert.equal(parseAspectRatio("vertical 9:16 story"), "9:16");
  assert.equal(parseAspectRatio("square icon"), "1:1");
});

test("Chart parser detects all 10 chart types and recommends chart from dataset", () => {
  const types = [
    ["bar chart of sales", "bar"],
    ["line trend over time", "line"],
    ["area chart of growth", "area"],
    ["pie chart of market share", "pie"],
    ["doughnut breakdown", "doughnut"],
    ["scatter plot of height vs weight", "scatter"],
    ["bubble chart of revenue", "bubble"],
    ["radar chart of skills", "radar"],
    ["heatmap of traffic", "heatmap"],
    ["mixed bar and line chart", "mixed"],
  ] as const;

  for (const [prompt, expected] of types) {
    assert.equal(detectChartType(prompt), expected);
  }

  const rec = recommendChartType(
    [
      { Month: "Jan", Revenue: 100 },
      { Month: "Feb", Revenue: 140 },
    ],
    ["Month", "Revenue"]
  );
  assert.equal(rec.recommended, "line");

  const artifact = buildLocalChartArtifact("Sales: Jan 100, Feb 150, Mar 200");
  assert.equal(artifact.kind, "chart");
  assert.equal(artifact.data.length, 3);
});

test("Document engine generates valid PDF, PPTX, and DOCX binary buffers", async () => {
  const sample = {
    title: "Orbyntra 2.0 Report",
    subtitle: "Automated Verification",
    sections: [{ heading: "Summary", body: "All systems operational.", bullets: ["PDF", "PPTX", "DOCX"] }],
  };

  const pdf = await generatePdfBuffer(sample);
  assert.equal(pdf.subarray(0, 5).toString("utf8"), "%PDF-");

  const pptx = await generatePptxBuffer(sample);
  assert.equal(pptx.subarray(0, 2).toString("utf8"), "PK");

  const docx = await generateDocxBuffer(sample);
  assert.equal(docx.subarray(0, 2).toString("utf8"), "PK");
});

test("Provider manager classifies HTTP errors and returns safe status summary", () => {
  assert.equal(classifyHttpError(401, "Invalid API key"), "auth_error");
  assert.equal(classifyHttpError(429, "Quota exceeded"), "rate_limit");
  assert.equal(classifyHttpError(402, "FREE_LIMIT reached"), "rate_limit");
  assert.equal(classifyHttpError(400, "Content safety policy"), "blocked");

  const summary = getConfiguredProviderSummary();
  assert.ok(summary.capabilities.chat);
  assert.ok(summary.capabilities.embedding);
});

test("Auth password hashing and session tokens verify cleanly", () => {
  const { hash, salt } = hashPassword("super-secret-pass");
  assert.equal(verifyPassword("super-secret-pass", hash, salt), true);
  assert.equal(verifyPassword("wrong-pass", hash, salt), false);

  const token = signSessionToken("usr_123");
  const verified = verifySessionToken(token);
  assert.deepEqual(verified, { uid: "usr_123" });
  assert.equal(verifySessionToken(`${token}tampered`), null);
});

test("Rate limiter enforces sliding window limits", () => {
  const key = `test_${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);
});
