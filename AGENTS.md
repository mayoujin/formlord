# AGENTS.md — FormLord

Repository-wide rules for an AI agent working in this monorepo.

## What this repository is

`formlord` is the home of **`@formlord/schema-form`** — a headless,
schema-driven form core for Vue 3. The repository contains the package and its
documentation; it does not contain a demo application.

```
.
├── packages/schema-form/   # the published npm package
├── docs/                   # VitePress documentation (GitHub Pages)
├── .github/workflows/      # CI, npm release, docs deployment
├── package.json            # private workspace root
└── biome.json              # lint/format config
```

Stack: Vue 3.5+, TypeScript (strict), Vite 8, Vitest 5, VitePress, Biome, Bun.

The core does not ship controls, layout, or validation. Anything UI-related
belongs to consumers. See `packages/schema-form/AGENTS.md` for the package
architecture and invariants — it is the source of truth for the core.

## Package manager

Use **Bun**, not npm/yarn/pnpm, for development and scripts. npm is used only
to publish.

```bash
bun install
```

## Commands

```bash
# from the repository root
bun run lint              # biome check .
bun run lint:fix          # biome check . --write
bun run type-check        # vue-tsc for packages/schema-form
bun run test              # package tests (vitest)
bun run test:watch        # vitest in watch mode
bun run build             # build @formlord/schema-form → packages/schema-form/dist
bun run build:types       # .d.ts only
bun run docs:dev          # local VitePress server
bun run docs:build        # static docs → docs/.vitepress/dist
bun run docs:preview      # preview the static docs build
```

Run `lint`, `type-check`, `test`, and `build` before committing.

## Documentation

- The public docs live in `docs/` (VitePress, English).
- Docs are built and deployed to GitHub Pages on every push to `main`.
- The site is served from `https://mayoujin.github.io/formlord/`, so
  `base: '/formlord/'` in `docs/.vitepress/config.ts` is intentional.
- Do not reference repository directories that no longer exist (for example a
  `custom-form` adapter). Describe patterns in a consumer-agnostic way.

## Package publishing

- Package: `@formlord/schema-form`, published publicly to npm.
- Version bumps are manual in `packages/schema-form/package.json`.
- A GitHub Release with a tag such as `v0.1.0` triggers
  `.github/workflows/publish.yml`, which builds the package and runs
  `npm publish --access public --provenance`.
- The workflow requires the `NPM_TOKEN` repository secret.
- `prepack` builds `dist/`, so publishing always ships fresh artifacts.
- Only `dist/`, `README.md`, `LICENSE`, and `package.json` are included in the
  tarball (`files` field). Verify with `npm pack --dry-run`.

## Code conventions

- Vue: Composition API with `<script setup lang="ts">` only.
- TypeScript: `strict` is on; import types with `import type`
  (`verbatimModuleSyntax`).
- Comments and documentation are written in **English**.
- Formatting and linting: Biome (`bun run lint:fix`). Single quotes, 2-space
  indent in TS; SFC templates use 4 spaces as configured.
- Naming: components PascalCase (`SchemaForm.vue`), composables `useX`,
  types/interfaces `IForm*` where the public API already does so.
- Do not add runtime behavior to type-only helpers (`defineSchema`,
  `defineField`, `defineFieldProps`, `defineMeta`, `defineMetaType`).
- Keep public types exported from `packages/schema-form/src/index.ts`; deep
  imports are not public API.

## Git and releases

- The default branch is `main`.
- Do not rewrite published history.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`,
  `chore:`, `test:`, `refactor:`).
- Release flow: bump the version, update the changelog if present, push to
  `main`, then create a GitHub Release with the matching `v*` tag.
