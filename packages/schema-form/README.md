# @formlord/schema-form

Headless, schema-driven form core for Vue 3. Describes **how** to render fields
(component, wrapper, meta, props, slots) and **where** their values live in the
model. It does not ship UI controls and knows nothing about validation — those
come from the consumer.

## Install

```bash
bun add @formlord/schema-form
```

Peer dependency: `vue ^3.5`.

## Quick start

```ts
import { useSchemaForm } from '@formlord/schema-form';
import { defineComponent, h, markRaw, reactive } from 'vue';
import TextInput from './TextInput.vue';

export default defineComponent({
  setup() {
    const { model, form, useSchema, useDefine } = useSchemaForm({ email: '' });
    const { defineSchema } = useDefine();

    const schema = reactive(
      defineSchema({
        email: { component: markRaw(TextInput), meta: { label: 'E-mail' } },
      }),
    );

    const { SchemaForm } = useSchema(schema);

    form.onFieldBlur((field) => console.log('blur', field));

    return () => h(SchemaForm);
  },
});
```

Standalone usage (without the composable) is also supported:
`<SchemaForm :schema="schema" />` — the schema prop is optional otherwise.

## Schema

`IFormSchema` is a `Record<string, IFormFieldSchema>`:

- **control field** — `component` (a component or a string key of
  `options.components`), plus optional `meta`, `props`, `wrapper`, `slots`,
  `show`;
- **group field** — `{ schema: { ... } }`, normalised to dot-paths
  (`user.address.city`), bound to the same nested path in the model;
  groups are not rendered themselves.

Schema values may be refs/computed refs; the schema itself must be reactive
(`reactive()` or a `ref`).

## API

| Export                                              | Purpose                                                                            |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `useSchemaForm(model, defaults?)`                   | Core facade → `{ model, form, useSchema, useDefine }`                              |
| `createUseSchemaForm(defaults, beforeReturn)`       | Builds a package-level adapter (merged defaults, per-call options, plugin results) |
| `defineLayout<Slots>(component)`                    | Types a layout component's `form:*` slots strictly                                 |
| `defineMetaType<Meta>()`                            | Type-only meta token for `createUseSchemaForm` defaults                            |
| `defineSchema` / `defineField` / `defineFieldProps` | Type helpers (runtime no-ops) that infer control props from `component`            |
| `SchemaForm`                                        | Render component (also available from `useSchema`)                                 |
| types                                               | `IFormSchema`, `IFormFieldSchema`, `IFormFieldMeta`, `FormApi`, `FormSlots`, …     |

`useSchema(schema, beforeReturn?)` returns `{ SchemaForm }` plus whatever
`beforeReturn` returns. Use `extendMeta(resolver)` to merge computed field state
into wrapper/control props.

## Slots

- `#field` — replace the whole field render;
- `#field::slot` — forward a slot to the control;
- `#field:slot` — forward a slot to the wrapper (`field:default` replaces the
  control inside the default slot and receives `control` in its scope);
- `form:*` — layout slots;
- `schema[field].slots` — aliases to template slots, so several fields can share
  one slot.

Nested fields use dot-paths in slot names (`user.name::prefix`); write such
names via `schema.slots` aliases or dynamic slot names, because `#user.name`
is parsed by Vue as a modifier.

## Documentation

The full guide is written in Markdown and built with VitePress from the
repository root (`docs/`):

```bash
bun run docs:dev     # local docs server
bun run docs:build   # static build → docs/.vitepress/dist
bun run docs:preview # preview the static build
```

## Scripts

```bash
bun run type-check   # vue-tsc --noEmit
bun run build        # JS + bundled .d.ts → dist/
```

See `AGENTS.md` in this directory for architecture and invariants.
