# FormLord

Headless, schema-driven forms for Vue 3.

[![npm version](https://img.shields.io/npm/v/@formlord/schema-form.svg)](https://www.npmjs.com/package/@formlord/schema-form)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Docs](https://img.shields.io/badge/docs-GitHub%20Pages-42b883)](https://mayoujin.github.io/formlord/)

**Documentation:** [mayoujin.github.io/formlord](https://mayoujin.github.io/formlord/) · **GitHub:** [mayoujin/formlord](https://github.com/mayoujin/formlord)

`@formlord/schema-form` describes **how** each field is rendered and **where**
its value lives in the model. It ships no inputs, labels, layout, or validation
engine — those come from your application, so your design system and state
management stay in charge.

- **Headless by design** — a field is any Vue component with `modelValue` /
  `update:modelValue`.
- **Reactive schema** — change a key, component, or prop at runtime and only the
  affected field re-renders.
- **Typed end to end** — model keys, control props, `meta`, slot names, and the
  `submit` payload are checked.
- **Nested schemas** — groups are flattened to dot paths and bound to nested
  model values.
- **Flexible slots** — replace a field, forward slots into a control or its
  wrapper, or share one slot between several fields.

## Install

```bash
bun add @formlord/schema-form
# or
npm install @formlord/schema-form
```

Peer dependency: `vue ^3.5`.

## Quick start

```ts
import { useSchemaForm } from '@formlord/schema-form';
import { defineComponent, h, markRaw, reactive } from 'vue';
import TextInput from './TextInput.vue';

export default defineComponent({
  setup() {
    const { useSchema, useDefine } = useSchemaForm({ email: '' });
    const { defineSchema } = useDefine();

    const schema = reactive(
      defineSchema({
        email: { component: markRaw(TextInput), meta: { label: 'E-mail' } },
      }),
    );

    const { SchemaForm } = useSchema(schema);
    return () => h(SchemaForm);
  },
});
```

See the [documentation](https://mayoujin.github.io/formlord/) for the schema
format, slots, reactivity, type safety, and validation patterns.

## Repository layout

```
formlord/
├── packages/schema-form/   # the published npm package
├── docs/                   # VitePress documentation (GitHub Pages)
└── .github/workflows/      # CI, npm release, docs deployment
```

The package architecture and invariants are documented in
[`packages/schema-form/AGENTS.md`](./packages/schema-form/AGENTS.md).

## Development

The project uses [Bun](https://bun.sh) for development and [Biome](https://biomejs.dev)
for linting/formatting.

```bash
bun install

bun run lint          # biome check .
bun run type-check    # vue-tsc for the package
bun run test          # vitest
bun run build         # build the package → packages/schema-form/dist

bun run docs:dev      # local documentation server
bun run docs:build    # static documentation build
```

## Publishing

Releases are published to npm from GitHub Actions. Create a GitHub Release with
a `v*` tag (for example `v0.1.0`); the workflow builds the package and runs
`npm publish --provenance --access public`.

## License

[MIT](./LICENSE) © Sergei Frolov
