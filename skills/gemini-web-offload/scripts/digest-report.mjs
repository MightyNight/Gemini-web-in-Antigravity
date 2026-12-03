#!/usr/bin/env node
/**
 * digest-report.mjs
 * Verifies a saved Gemini Web Markdown report is non-empty and outputs a compact
 * 0-token digest (frontmatter, stats, heading TOC with exact line ranges,
 * Executive Summary excerpt, and unique citation URLs) for selective read_file.
 *
 * Usage:
 *   node digest-report.mjs <markdown_file> [--max-summary-chars 1500]
 */

import fs from "node:fs";
import path from "node:path";

const DEFAULT_MAX_SUMMARY_CHARS = 1500;

function parseArgs(argv) {
  const args = argv.slice(2);
  let markdownFile = null;
  let maxSummaryChars = DEFAULT_MAX_SUMMARY_CHARS;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--max-summary-chars") {
      const val = Number.parseInt(args[i + 1] ?? "", 10);
      if (!Number.isFinite(val) || val <= 0) {
        console.error("Error: --max-summary-chars requires a positive integer.");
        process.exit(1);
      }
      maxSummaryChars = val;
      i += 1;
    } else if (!arg.startsWith("-")) {
      if (!markdownFile) {
        markdownFile = arg;
      }
    } else {
      console.error(`Error: Unknown option '${arg}'.`);
      process.exit(1);
    }
  }

  if (!markdownFile) {
    console.error("Usage: node digest-report.mjs <markdown_file> [--max-summary-chars 1500]");
    process.exit(1);
  }

  return { markdownFile, maxSummaryChars };
}

function parseFrontmatter(lines) {
  if (lines.length === 0 || lines[0].trim() !== "---") {
    return { frontmatter: null, bodyStartIndex: 0 };
  }
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === "---") {
      const meta = {};
      for (let j = 1; j < i; j += 1) {
        const line = lines[j];
        const sep = line.indexOf(":");
        if (sep > 0) {
          const key = line.slice(0, sep).trim();
          const val = line.slice(sep + 1).trim().replace(/^["']|["']$/g, "");
          if (key) {
            meta[key] = val;
          }
        }
      }
      return { frontmatter: meta, bodyStartIndex: i + 1 };
    }
  }
  return { frontmatter: null, bodyStartIndex: 0 };
}

function extractHeadings(lines, bodyStartIndex) {
  const headings = [];
  let inFence = false;
  let fenceMarker = "";

  for (let i = bodyStartIndex; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      continue;
    }
    if (inFence) {
      continue;
    }

    const headingMatch = lines[i].match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      headings.push({
        level: headingMatch[1].length,
        title: headingMatch[2].trim(),
        startLine: i + 1,
        endLine: lines.length,
      });
    }
  }

  for (let i = 0; i < headings.length - 1; i += 1) {
    headings[i].endLine = Math.max(headings[i].startLine, headings[i + 1].startLine - 1);
  }

  return headings;
}

function extractSummary(lines, headings, bodyStartIndex, maxChars) {
  const summaryPattern = /(executive\s+summary|执行摘要|核心结论|\bsummary\b|摘要)/i;
  let startIdx = bodyStartIndex;
  let endIdx = lines.length - 1;

  const matched = headings.find((h) => summaryPattern.test(h.title));
  if (matched) {
    startIdx = matched.startLine; // 0-based line after heading
    endIdx = matched.endLine - 1;
  } else if (headings.length > 0) {
    startIdx = headings[0].startLine;
    endIdx = headings[0].endLine - 1;
  }

  const rawExcerpt = lines
    .slice(startIdx, endIdx + 1)
    .join("\n")
    .trim();

  if (rawExcerpt.length <= maxChars) {
    return rawExcerpt;
  }
  return `${rawExcerpt.slice(0, maxChars).trimEnd()}\n... [truncated at ${maxChars} chars]`;
}

function extractUniqueUrls(text) {
  const matches = text.match(/https?:\/\/[^\s<>"'`]+/g) ?? [];
  const seen = new Set();
  for (const raw of matches) {
    const cleaned = raw.replace(/[),.;:!?\]}]+$/, "");
    if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
      seen.add(cleaned);
    }
  }
  return Array.from(seen);
}

function countWordsAndCjk(text) {
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? []).length;
  const nonCjkWords = (text.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ").match(/[A-Za-z0-9_'-]+/g) ?? []).length;
  return { cjkChars: cjk, latinWords: nonCjkWords, totalTokensApprox: cjk + nonCjkWords };
}

function main() {
  const { markdownFile, maxSummaryChars } = parseArgs(process.argv);
  const resolved = path.resolve(markdownFile);

  if (!fs.existsSync(resolved)) {
    console.error(`Error: Report file not found: ${resolved}`);
    process.exit(1);
  }

  const rawText = fs.readFileSync(resolved, "utf8");
  const nonWhitespaceCount = rawText.replace(/\s+/g, "").length;
  if (nonWhitespaceCount < 20) {
    console.error(`Error: Report file is empty or too short (${nonWhitespaceCount} non-whitespace chars): ${resolved}`);
    process.exit(1);
  }

  const normalized = rawText.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const byteSize = Buffer.byteLength(rawText, "utf8");
  const { frontmatter, bodyStartIndex } = parseFrontmatter(lines);
  const headings = extractHeadings(lines, bodyStartIndex);
  const summaryExcerpt = extractSummary(lines, headings, bodyStartIndex, maxSummaryChars);
  const urls = extractUniqueUrls(normalized);
  const counts = countWordsAndCjk(normalized);

  console.log(
    JSON.stringify(
      {
        status: "verified",
        file: resolved,
        stats: {
          bytes: byteSize,
          lines: lines.length,
          ...counts,
          headingsCount: headings.length,
          uniqueCitationsCount: urls.length,
        },
        frontmatter,
        toc: headings.map((h) => ({
          level: h.level,
          title: h.title,
          range: `#L${h.startLine}-L${h.endLine}`,
          startLine: h.startLine,
          endLine: h.endLine,
        })),
        summaryExcerpt,
        citationsSample: urls.slice(0, 10),
      },
      null,
      2
    )
  );
  process.exit(0);
}

main();
