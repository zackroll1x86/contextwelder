import type { WorkspaceFile } from "./App";

export const SAMPLE_FILES: WorkspaceFile[] = [
  {
    path: "README.md",
    content:
      "# Sample service\n\nA small API used to demonstrate focused context packs.\n",
    selected: true,
    ignored: false,
  },
  {
    path: "package.json",
    content:
      '{\n  "name": "sample-service",\n  "scripts": {\n    "test": "vitest"\n  }\n}\n',
    selected: true,
    ignored: false,
  },
  {
    path: "src/context.ts",
    content:
      "export function selectContext(files: string[], budget: number) {\n" +
      "  return files.slice(0, Math.max(1, budget));\n" +
      "}\n",
    selected: true,
    ignored: false,
  },
  {
    path: "src/index.ts",
    content:
      "import { selectContext } from './context';\n\n" +
      "export const initialContext = selectContext(['README.md'], 1);\n",
    selected: true,
    ignored: false,
  },
  {
    path: "tests/context.test.ts",
    content:
      "import { selectContext } from '../src/context';\n\n" +
      "test('returns context', () => {\n" +
      "  expect(selectContext(['a'], 1)).toEqual(['a']);\n" +
      "});\n",
    selected: true,
    ignored: false,
  },
  {
    path: "docs/architecture.md",
    content:
      "# Architecture\n\nThe API receives a request, selects relevant files, and returns a pack.\n",
    selected: true,
    ignored: false,
  },
  {
    path: "node_modules/pkg/index.js",
    content: "",
    selected: false,
    ignored: true,
  },
  {
    path: "assets/logo.png",
    content: "",
    selected: false,
    ignored: true,
  },
];
