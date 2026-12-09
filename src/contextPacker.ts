export interface PackFile {
  path: string;
  content: string;
}

export interface PackOptions {
  budget: number;
  redact: boolean;
}

export interface PackResult {
  content: string;
  includedPaths: string[];
  trimmedPaths: string[];
  estimatedTokens: number;
  redactionCount: number;
}

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".nuxt",
  ".cache",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
  "target",
  "vendor",
]);
const IGNORED_EXTENSIONS = new Set([
  "7z",
  "avi",
  "bmp",
  "class",
  "dll",
  "docx",
  "exe",
  "gif",
  "gz",
  "ico",
  "jar",
  "jpeg",
  "jpg",
  "mov",
  "mp3",
  "mp4",
  "pdf",
  "png",
  "so",
  "tar",
  "wav",
  "webp",
  "xlsx",
  "zip",
]);
const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  css: "css",
  go: "go",
  html: "html",
  java: "java",
  js: "javascript",
  json: "json",
  jsx: "jsx",
  md: "markdown",
  py: "python",
  rs: "rust",
  sh: "shell",
  ts: "typescript",
  tsx: "tsx",
  yaml: "yaml",
  yml: "yaml",
};
const CONFIG_FILES = new Set([
  "package.json",
  "pyproject.toml",
  "cargo.toml",
  "go.mod",
  "tsconfig.json",
]);

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+/, "");
}

export function isIgnoredPath(path: string): boolean {
  const normalized = normalizePath(path);
  const segments = normalized.toLowerCase().split("/");
  if (segments.some((segment) => IGNORED_DIRECTORIES.has(segment))) return true;
  const name = segments.at(-1) ?? "";
  if (name.startsWith(".env") || /\.(?:pem|key|p12|pfx)$/i.test(name)) return true;
  const extension = name.includes(".") ? name.split(".").pop()?.toLowerCase() : undefined;
  return Boolean(extension && IGNORED_EXTENSIONS.has(extension));
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function redactSensitive(text: string): { text: string; count: number } {
  let count = 0;
  let redacted = text;
  const patterns: Array<[RegExp, string]> = [
    [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "<redacted>"],
    [/\bsk-[A-Za-z0-9_-]{20,}\b/g, "<redacted>"],
    [/\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi, "Bearer <redacted>"],
    [/[A-Za-z]:\\Users\\[^\\\s"']+/g, "<workspace>"],
    [/\/(?:Users|home)\/[^/\s"']+/g, "<workspace>"],
  ];
  for (const [pattern, replacement] of patterns) {
    redacted = redacted.replace(pattern, () => {
      count += 1;
      return replacement;
    });
  }
  return { text: redacted, count };
}

function isDocumentation(path: string): boolean {
  return path.startsWith("docs/") || path.endsWith(".md");
}

function isSource(path: string): boolean {
  return path.startsWith("src/") || path.startsWith("app/");
}

function isTest(path: string): boolean {
  return path.includes("test") || path.includes("spec");
}

function filePriority(path: string): number {
  const normalized = normalizePath(path).toLowerCase();
  if (/(^|\/)readme\.md$/.test(normalized)) return 0;
  if (isDocumentation(normalized)) return 1;
  if (CONFIG_FILES.has(normalized.split("/").at(-1) ?? "")) return 2;
  if (isSource(normalized)) return 3;
  if (isTest(normalized)) return 4;
  return 5;
}

function sortFiles(files: PackFile[]): PackFile[] {
  return [...files].sort(
    (left, right) =>
      filePriority(left.path) - filePriority(right.path) ||
      normalizePath(left.path).localeCompare(normalizePath(right.path)),
  );
}

function languageForPath(path: string): string {
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  return LANGUAGE_BY_EXTENSION[extension] ?? "text";
}

function fileBlock(path: string, content: string): string {
  return (
    `## File: ${normalizePath(path)}\n\n` +
    `\`\`\`${languageForPath(path)}\n${content}\n\`\`\`\n\n`
  );
}

function fitBlock(
  path: string,
  content: string,
  remainingTokens: number,
): { block: string; trimmed: boolean } | undefined {
  const full = fileBlock(path, content);
  if (estimateTokens(full) <= remainingTokens) return { block: full, trimmed: false };
  const availableCharacters = Math.max(0, (remainingTokens - 12) * 4);
  if (availableCharacters < 20) return undefined;
  const prefix = content.slice(0, availableCharacters);
  const suffix = "\n\n[truncated to fit context budget]";
  return { block: fileBlock(path, prefix + suffix), trimmed: true };
}

interface PackState {
  content: string;
  includedPaths: string[];
  trimmedPaths: string[];
  redactionCount: number;
}

function prepareContent(
  file: PackFile,
  redact: boolean,
): { content: string; redactionCount: number } {
  if (!redact) return { content: file.content, redactionCount: 0 };
  const redacted = redactSensitive(file.content);
  return { content: redacted.text, redactionCount: redacted.count };
}

function markTrimmed(state: PackState, path: string): "trimmed" {
  state.trimmedPaths.push(path);
  return "trimmed";
}

function appendFile(
  state: PackState,
  file: PackFile,
  budget: number,
  redact: boolean,
): "full" | "trimmed" | "none" {
  const remaining = budget - estimateTokens(state.content);
  if (remaining <= 0) return "none";
  const prepared = prepareContent(file, redact);
  const fitted = fitBlock(file.path, prepared.content, remaining);
  if (!fitted) return markTrimmed(state, file.path);
  state.content += fitted.block;
  state.includedPaths.push(file.path);
  state.redactionCount += prepared.redactionCount;
  if (fitted.trimmed) return markTrimmed(state, file.path);
  return "full";
}

export function buildContextPack(files: PackFile[], options: PackOptions): PackResult {
  const budget = Math.max(0, Math.floor(options.budget));
  const state: PackState = {
    content: "# Context Pack\n\n",
    includedPaths: [],
    trimmedPaths: [],
    redactionCount: 0,
  };

  for (const file of sortFiles(files.filter((item) => !isIgnoredPath(item.path)))) {
    const outcome = appendFile(state, file, budget, options.redact);
    if (outcome !== "full") break;
  }

  if (estimateTokens(state.content) > budget) {
    state.content = state.content.slice(0, budget * 4);
  }
  return {
    content: state.content,
    includedPaths: state.includedPaths,
    trimmedPaths: state.trimmedPaths,
    estimatedTokens: estimateTokens(state.content),
    redactionCount: state.redactionCount,
  };
}
