# ContextWelder

ContextWelder is a local-first tool for turning a collection of source and
documentation files into a focused, token-bounded Markdown context pack.

![ContextWelder interface](docs/screenshot.png)

## Features

- Load individual text files or drag in a set of files.
- Ignore dependency, build, binary, key, certificate, and `.env` files.
- Prioritize README, documentation, configuration, source, and test files.
- Estimate context size with a four-characters-per-token heuristic.
- Enforce a configurable token budget and mark truncated files.
- Redact common token signatures and local home-directory paths.
- Copy or download the generated Markdown pack.

All file processing happens in the browser. Source files are not uploaded.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite and select the files for the pack.

## Develop

```bash
npm run lint
npm test
npm run build
```

The ignore, budgeting, and redaction rules live in `src/contextPacker.ts`.
Core behavior is covered by `src/contextPacker.test.ts`.

## Scope

Token counts are estimates, not provider-exact tokenizer output. Redaction
covers common signatures, but users should review generated packs before sharing
them.

## License

MIT
