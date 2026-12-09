import { describe, expect, it } from "vitest";
import {
  buildContextPack,
  estimateTokens,
  isIgnoredPath,
  redactSensitive,
  type PackFile,
} from "./contextPacker";

const FILES: PackFile[] = [
  {
    path: "README.md",
    content: "# Example\n\nThis project exposes context tools.",
  },
  {
    path: "src/index.ts",
    content: "export function run() { return 'ready'; }",
  },
  {
    path: "tests/index.test.ts",
    content: "import { run } from '../src/index'; run();",
  },
];

describe("file classification", () => {
  it("ignores dependency, build, binary, and secret files", () => {
    expect(isIgnoredPath("node_modules/pkg/index.js")).toBe(true);
    expect(isIgnoredPath("dist/app.js")).toBe(true);
    expect(isIgnoredPath("assets/logo.png")).toBe(true);
    expect(isIgnoredPath(".env.production")).toBe(true);
    expect(isIgnoredPath("src/index.ts")).toBe(false);
  });

  it("estimates tokens at four characters per token", () => {
    expect(estimateTokens("12345678")).toBe(2);
    expect(estimateTokens("")).toBe(0);
  });
});

describe("pack construction", () => {
  it("orders README and source files before tests", () => {
    const result = buildContextPack(FILES, { budget: 1000, redact: true });

    expect(result.content.indexOf("README.md")).toBeLessThan(
      result.content.indexOf("src/index.ts"),
    );
    expect(result.content.indexOf("src/index.ts")).toBeLessThan(
      result.content.indexOf("tests/index.test.ts"),
    );
  });

  it("keeps the pack within the requested token budget", () => {
    const files = [
      { path: "README.md", content: "a".repeat(200) },
      { path: "src/index.ts", content: "b".repeat(200) },
    ];
    const result = buildContextPack(files, { budget: 70, redact: false });

    expect(result.estimatedTokens).toBeLessThanOrEqual(70);
    expect(result.trimmedPaths).toContain("src/index.ts");
    expect(result.content).not.toContain("b".repeat(200));
  });

  it("skips ignored paths passed directly to the builder", () => {
    const result = buildContextPack(
      [...FILES, { path: "node_modules/pkg/index.js", content: "ignored" }],
      { budget: 1000, redact: false },
    );

    expect(result.content).not.toContain("node_modules");
    expect(result.includedPaths).not.toContain("node_modules/pkg/index.js");
  });
});

describe("sensitive data handling", () => {
  it("redacts token signatures and local home paths", () => {
    const githubToken = ["ghp", "_", "x".repeat(24)].join("");
    const homePath = ["C:", "Users", "sample-user", "project"].join("\\");
    const result = redactSensitive(
      `token=${githubToken}\npath=${homePath}\nheader=Bearer abcdefghijklmnop`,
    );

    expect(result.text).not.toContain(githubToken);
    expect(result.text).not.toContain("sample-user");
    expect(result.text).toContain("<redacted>");
    expect(result.text).toContain("<workspace>");
    expect(result.count).toBe(3);
  });

  it("redacts content inside the generated pack", () => {
    const apiKey = ["sk", "-", "y".repeat(24)].join("");
    const result = buildContextPack(
      [{ path: "config.txt", content: `api_key=${apiKey}` }],
      { budget: 1000, redact: true },
    );

    expect(result.content).not.toContain(apiKey);
    expect(result.redactionCount).toBe(1);
  });
});
