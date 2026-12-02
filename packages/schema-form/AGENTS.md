# AGENTS.md — packages/schema-form

Local rules for an AI agent working on the **schema-form core**.

## What this is

A standalone npm package `@formlord/schema-form`: a headless core for
schema-driven form rendering. It describes **how** to render fields but knows
nothing about UI controls or validation.

- The **schema** (`IFormSchema` = `Record<string, IFormFieldSchema>`) is the
  source of truth for field composition and rendering.
- **Validation, touch/reset/validate** are the state owner's responsibility.
  The core API has none of these actions; `form.submit()` only emits `submit`.
- **Controls, layout, wrapper** come from the consumer via
  `options.components` / `options.layout` / `options.wrapper`.

Consumers: application adapters (with their own controls and state manager),
tests, and demo views. The core must not depend on them.

## File map

```
packages/schema-form/
├── package.json          # public package contract: exports/types/main, vue peer
├── vite.config.ts        # library build (ES/CJS, external: vue) + .d.ts → dist/
├── tsconfig.json         # package type-check (noEmit), includes src/ and tests/
├── tsconfig.build.json   # emitDeclarationOnly → dist/
├── vitest.config.ts      # package tests (happy-dom + plugin-vue)
├── tests/                # core tests: rendering, composable invariants, formContext
└── src/
    ├── index.ts              # public barrel: component, composables, define helpers, types
    ├── schema.ts             # schema types (IForm*Schema, meta, components map),
    │                         # NormalizedField ([model, fieldSchema]) + flattenSchema,
    │                         # SchemaFieldPaths, FormProps
    ├── model.ts              # IFormModel, UnwrapModel, get/setModelValueByPath,
    │                         # path types (Paths/PathValue/…) and ModelKeysValidation
    ├── slots.ts              # FormSlots/ComponentSlotsOf/SlottedComponent + defineLayout,
    │                         # useFormSlots + FORM_FIELD_SLOTS_KEY
    ├── formContext.ts        # UseSchemaFormOptions, FormApi/FormConfig, inject keys,
    │                         # component/wrapper/meta resolvers, createFormApi, provide/inject
    ├── useSchemaForm.ts      # core facade: useSchemaForm → { model, form, useSchema, useDefine },
    │                         # SchemaFormComponentOf, UseSchemaFormDefaults, applyPlugins
    ├── createUseSchemaForm.ts# factory: createUseSchemaForm, merge defaults,
    │                         # defineMetaType/SchemaFormMetaOf
    ├── defineSchema.ts       # define* factories + createDefiners + props inference and schema validation
    ├── SchemaForm.vue        # field list, layout, form:* slots
    └── SchemaFormField.vue   # one field: wrapper/control/slot, modelBinding, vnode cache
```

The `core/`, `private/`, `public/` folders are gone: the only public boundary
is `index.ts`. Dependency direction is a DAG:

```
schema → model → slots → formContext → SchemaForm* → useSchemaForm → createUseSchemaForm
defineSchema → schema + model
```

Components (`SchemaForm.vue`, `SchemaFormField.vue`) must not import the
factory or `index.ts` — only `schema`/`model`/`slots`/`formContext`.

The package is a workspace member; consumers install it from npm or link it via
the workspace protocol. Tests import sources directly from `../src`, so the
package does not depend on repository-level aliases.

Core tests live in `packages/schema-form/tests/` (relative imports from
`../src`): the package stays self-contained and does not depend on repository
aliases. Type tests for `defineSchema` live in `tests/*.typetest.ts`.

## Public API (index.ts)

- `SchemaForm` — runtime component (generic over the schema); from the
  composable it is typed as `SchemaFormComponentOf<TSchema, TModel, TLayoutSlots>`
  (slots and the `submit: [value: TModel]` emit).
- `useSchemaForm(model, defaults?)` — core facade. Accepts a model (object or
  Ref) and static defaults (`layout`/`components`/`wrapper`), returns
  `{ model, form, useSchema, useDefine }`.
  - `useSchema(schema, beforeReturn?)` — builds the normalized schema, provides
    the context, and returns `{ SchemaForm }` plus the merged results of
    `beforeReturn` (a function or an array of functions).
  - `beforeReturn` context: `{ normalizedSchema, model, form, extendMeta }`;
    `extendMeta(resolver)` spreads its result into wrapper/control props.
  - `useDefine<TFieldSchemaMeta?>()` — returns
    `{ defineSchema, defineField, defineFieldProps, defineMeta }` closed over
    the `defaults.components` map and the model.
- `createUseSchemaForm(defaults, beforeReturn | plugins)` — package-adapter
  factory: merges package defaults with per-call options (`components` by key,
  `layout` from the override), passes `TOptions` into `beforeReturn`, and
  returns `{ model, useSchema, defineSchema, defineField, defineFieldProps,
  defineMeta }`. `TFieldSchemaMeta` is inferred from the type-only
  `...defineMetaType<FieldMeta>()` tag in the defaults; without the tag —
  `IFormFieldMeta`.
- `defineLayout<TLayoutSlots>(component)` — casts the layout to
  `SlottedComponent<TLayoutSlots>` and applies `markRaw`: `ComponentSlotsOf`
  returns only declared slots, and `form:*` names are checked strictly.
- `defineMetaType<TFieldMeta>()` — type-only meta tag for factory defaults:
  returns `undefined` at runtime and adds `__fieldMeta: T` to the type.
- Types: `IFormModel`, `IFormFieldMeta`, `IFormFieldBaseSchema`,
  `IFormFieldControlSchema`, `IFormFieldGroupSchema`, `IFormFieldSchema`,
  `IFormSchema`, `IFormOptionsComponents`, `UseSchemaFormOptions`, `FormApi`,
  `FormProps`, `FormSlots`, `NormalizedField`, `SchemaValue`,
  `SchemaFieldPaths`, `UseSchemaFormDefaults`, `SchemaFormComponentOf`,
  `ComponentSlotsOf`, `SlottedComponent`, `UseSchemaBeforeReturn`,
  `UseSchemaBeforeReturnContext`, `SchemaFormMetaOf`.
- Internal (not in `index.ts`): `createDefiners`, `createDefine*`,
  `applyPlugins`/`toPluginList`, `createHook`, resolvers, and inject keys —
  imported directly from sources (by tests, for example).

## Key invariants

1. **Core and consumer separation.** `useSchemaForm` returns the model,
   `form` (submit/onFieldBlur), and `SchemaForm` at once. There is no separate
   binding layer.
2. **The schema must be reactive** (`reactive()` or a Ref). The core does not
   copy it or sync it with a watcher — that would lose point subscriptions.
   Ref schemas are tracked even when `.value` is replaced.
3. **Three reactivity levels:** L1 — schema keys (+ `show`) → re-render the
   field list; L2 — replacing `component/wrapper/meta/props` → re-render one
   field; L3 — mutations inside `props`/`meta`/the model → only that field.
4. **The model is bound by the normalized path:** `SchemaFormField` reads and
   writes the value through `get/setModelValueByPath` (`model.ts`). For a
   top-level field the path is the root key; for a nested one it is a dot path
   (`model.user.address.city`); missing intermediate objects are created on
   write.
5. **Nested schema (`IFormFieldSchema.schema`)** is a group field: the group is
   not rendered. `schema` is **mutually exclusive** with the other schema
   fields at the type level (union `IFormFieldControlSchema |
   IFormFieldGroupSchema`, foreign fields are `never`); at runtime, extra keys
   are ignored when `schema` is present. `flattenSchema` normalizes the tree
   into a flat list of tuples `[dot path, schema object]`; `schema` may be a
   Ref/ComputedRef. Root field names must not contain a dot. `show: false`
   works on leaves, not groups.
6. **Merge order in `controlVnode`:** `commonProps (meta/model)` →
   `schema.props` → `field/disabled/readonly`. So `schema.props.modelValue`
   overrides the binding, and form-level `disabled/readonly` override schema
   props.
7. **Wrapper:** `schema.wrapper ?? options.wrapper`; `null` → the field renders
   without a wrapper. The wrapper resolver receives `schema.component` with
   Refs unwrapped.
8. **Field component:** `Component` is used as is; a string is a key in
   `options.components`, and if the key is missing the string goes to `:is` as
   is. Ref is unwrapped.
9. **`options.components` is static** (not reactive); the resolver is created
   once per form. The hash itself is not provided in the context — only the
   resolvers.
10. **Slots:** `#field::slot` → into the control; `#field:slot` → into the
    wrapper; `#field` → replaces the whole field render (receives `{ props,
    schema }`; the field path is `props.field`, `schema` is the original
    object without `model`); `form:*` → layout slots; `schema[field].slots` →
    aliases for a shared template slot. `field:default` replaces the
    automatically inserted control in the wrapper's default slot; the scoped
    slot receives the `control` prop. For a nested field the slot name is the
    dot path (`user.name::prefix`): that syntax does not work in a template
    (Vue parses the dot as a modifier) — use `schema.slots` aliases or a
    dynamic slot name.
11. **`defineSchema`/`defineField`/`defineFieldProps`/`defineMeta` are runtime
    no-ops** (they return the passed object); reactivity is external:
    `reactive(defineSchema({...}))` or `computed(() => defineMeta({...}))`.
    They exist for types only. Do not add runtime behavior to them.
12. **Normalization** skips fields whose value is `null`, a non-object, or an
    array. A field with `show: false` stays in the list (the layout slot is
    preserved so order does not shift) but is not rendered.
13. **Context:** `useSchemaForm` uses `provide()` and must be called
    **synchronously in `setup()`**; otherwise — a warning and a broken context.
14. **Public types must survive the package build.** Everything in public
    signatures must be exported from `index.ts`; deep imports are not part of
    the public contract. Declarations are built by `bun run build` (Vite lib +
    `vite-plugin-dts`, `bundleTypes: true`). After public API changes, verify
    that `dist/schemaForm.d.ts` exists and the tree is self-contained.

## Commands

```bash
# from packages/schema-form
bun run type-check   # vue-tsc -p tsconfig.json --noEmit (src + tests)
bun run test         # vitest run (package tests)
bun run build        # JS (Vite library) + .d.ts → dist/

# from the repository root
bun run build:schema-form   # same as build inside the package
bun run build:types         # package .d.ts only
bun run test:schema-form    # package tests from the root
bun run test                # all tests, including packages/schema-form/tests
```

## Where to make changes

| Change                                         | File                              |
| ---------------------------------------------- | --------------------------------- |
| public export                                  | `src/index.ts`                    |
| schema/meta types, normalization, `FormProps`  | `src/schema.ts`                   |
| model, dot paths, model key validation         | `src/model.ts`                    |
| slot types, `defineLayout`, slot parsing       | `src/slots.ts`                    |
| options, form API, inject/resolvers            | `src/formContext.ts`              |
| composable API, provide/inject, submit         | `src/useSchemaForm.ts`            |
| factory, defaults merge, `defineMetaType`      | `src/createUseSchemaForm.ts`      |
| `defineSchema` and props inference/validation  | `src/defineSchema.ts`             |
| field list render, layout, `form:*`            | `src/SchemaForm.vue`              |
| field render, modelBinding, merge, vnode cache | `src/SchemaFormField.vue`         |
| package JS/exports build                       | `vite.config.ts` + `package.json` |

## Pitfalls

- `useSchemaForm`/`useSchema` must be called **synchronously in `setup()`**
  (they use `provide()`). From a handler or an `async` callback — a warning.
- `form.submit()` does not validate: it only triggers the emit. The state owner
  implements validation in `@submit`.
- A `schema.slots` alias to an undeclared template slot is a silent no-op.
  The reverse type check is impossible (the slot type is inferred from
  `schema.slots` values — a cycle).
- Slots are parsed once when the composable is created: dynamically added slots
  are picked up only on remount.
- In a plain object TS widens a `component` string to `string`, and the
  `components` map stops resolving — declare the schema via `defineSchema()`
  (the const generic preserves literals) or `as const`.
- `SchemaValue<T>` allows Ref/ComputedRef; getters in schema values are not
  supported — the core uses `unref()`.
- A group field (`schema` set) renders only through its leaves;
  `component`/`meta`/`show` on the group do not work.
- `IFormFieldSchema` is a union, not an interface (a public breaking change for
  code that extended it as an interface). For `Omit` over the shared part, use
  `IFormFieldBaseSchema`, not the union.
- `defineMetaType<T>()` is a type-only token: `undefined` at runtime, use it via
  spread. `defineLayout<T>()` is required for an SFC layout, otherwise
  `ComponentSlotsOf` gives an index signature.
- `get/setModelValueByPath` create missing intermediate objects on write;
  reading a missing node yields `undefined`.
- Do not add runtime logic to `defineSchema.ts` (except factories) or to types:
  the type contract is tested by `vue-tsc`/typetest, not by vitest.
- `README.md` is the short public readme; the source of truth for behavior is
  this file and the code.

## Checklist before finishing

- [ ] `bun run type-check` — no errors (including typetest and tests);
- [ ] `bun run lint` — no new errors;
- [ ] `bun run build` — succeeds;
- [ ] `bun run test` — green;
- [ ] the change does not shift the "core knows nothing about controls" boundary;
- [ ] if the public contract/invariant changed — this file is updated.
