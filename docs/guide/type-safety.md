# Type Safety

Schema Form treats the type system as a feature, not a formality. A schema is not a bag of strings and `any`: every field is tied to the component that renders it, to the key that stores its value, and to the slots it exposes.

Most schema-driven form libraries stop at `Record<string, any>`. That is enough to render a form, but it throws away everything TypeScript knows about your controls, your model and your design system. Schema Form threads those types through the whole pipeline.

## What is checked

| Layer                     | Loose schema (`Record<string, any>`) | Schema Form                                          |
| ------------------------- | ------------------------------------ | ---------------------------------------------------- |
| Field names               | any string                           | checked against the model keys                       |
| `component`               | `string`                             | literal key from `components`, or a component object |
| Control `props`           | `any`                                | the control's real props                             |
| `meta`                    | `any`                                | your own `FieldMeta` type                            |
| Slot names                | `string`                             | `#field`, `#field::slot`, `#field:slot`, `form:*`    |
| `@submit` payload         | `any`                                | the model type                                       |
| Computed `props` / `meta` | silently loose                       | checked via `defineFieldProps` / `defineMeta`        |

The result is that a typo in a prop name, a missing model key or a renamed slot is a compile error instead of a runtime surprise.

## Rule 1: always declare schemas with `defineSchema`

`defineSchema` is not cosmetic sugar. It is the switch that turns inference on:

```ts
const { defineSchema } = useDefine();

const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      props: { type: 'email', placeholder: 'you@example.com' },
    },
  }),
);
```

Without it, a bare object literal widens `component: 'text'` to `string`. The `components` map can no longer be resolved, `props` falls back to `any`, and the schema loses the precision `useSchema` needs to check slot names.

```ts
// ✗ component is `string`; props are not checked
const schema = { email: { component: 'text' } };

// ✓ the literal is preserved and props are inferred
const schema = reactive(defineSchema({ email: { component: 'text' } }));
```

`defineSchema` gives you four things at once:

1. **Literal component keys** — `'text'` stays `'text'`, so the map is resolved.
2. **Control props** — `props` is checked against the component's real props.
3. **Model keys** — a field that does not exist in the model is rejected.
4. **A precise schema type** — `useSchema(schema)` uses it to check slot names, and `@submit` receives the typed model.

::: tip `as const` is a fallback, not a replacement
`as const` keeps string literals but does not check props against the control or validate model keys. Use it only for small, throwaway objects.
:::

## Rule 2: wrap computed `props` and `meta`

Schema values may be refs or computed refs. That is a core feature — but an object literal returned from `computed()` is no longer contextually typed by `defineSchema`. Literal types widen (`'email'` becomes `string`), and the field-level check collapses into an opaque error.

```ts
// ✗ inside computed the object literal is not contextually typed
props: computed(() => ({ type: 'email' })),
```

With a union-typed prop this fails even though the code is correct, because `'email'` widens to `string`. With a wrong key you get `not assignable to never` on the whole field, which points nowhere useful.

Wrap the returned object in `defineFieldProps` (for `props`) or `defineMeta` (for `meta`):

```ts
// ✓ checked against TextInput, with completion and precise errors
props: computed(() =>
  defineFieldProps<'text'>({
    type: 'email',
    placeholder: 'you@example.com',
  }),
),

// ✓ checked against your FieldMeta type
meta: computed(() =>
  defineMeta({
    label: 'E-mail',
    required: isRequired.value,
  }),
),
```

::: warning Pass the component to `defineFieldProps`
`defineFieldProps` cannot infer the control from a props object — there is no `component` next to it. Pass the same string key or component object you used in the field:

```ts
defineFieldProps<'text'>({ ... });        // string key
defineFieldProps<typeof TextInput>({ ... }); // component object
```

Without the generic the helper cannot know which control the props belong to: completion is lost, and a mistake surfaces as an opaque `never` error instead of a useful one.
:::

The same rule applies to `defineField`:

```ts
const email = defineField('text', {
  props: computed(() => defineFieldProps<'text'>({ type: 'email' })),
  meta: computed(() => defineMeta({ label: 'E-mail' })),
});
```

## Rule 3: type your meta once

By default `meta` is `IFormFieldMeta`, which extends `Record<string, unknown>`. Any key is allowed. To check meta keys against your own shape, tag the defaults with `defineMetaType`:

```ts
import { createUseSchemaForm, defineMetaType } from '@formlord/schema-form';

const useAppForm = createUseSchemaForm(
  {
    components: { text: TextInput },
    ...defineMetaType<{
      label?: string;
      required?: boolean;
      hint?: string;
      variant?: 'inline' | 'stacked';
    }>(),
  },
  () => ({}),
);
```

Now `defineMeta({ variant: 'zzz' })` is a compile error, and wrappers can declare the same `FieldMeta` type.

## Rule 4: type your layout slots

An SFC layout has an index signature in its slot type, so `#form:*` names are not checked. Wrap it with `defineLayout`:

```ts
import FormLayout, { type FormLayoutSlots } from './FormLayout.vue';

const defaults = {
  ...defineLayout<FormLayoutSlots>(FormLayout),
};
```

`defineLayout` marks the component raw, narrows its slots to `FormLayoutSlots`, and lets `SchemaForm` check every `#form:*` template slot you write.

## Rule 5: let field paths flow

`SchemaFieldPaths<TSchema>` is the flat union of normalized field paths. It is the natural key for validation rules, error maps and analytics:

```ts
type Validations = Partial<Record<SchemaFieldPaths<typeof schema>, ZodType[]>>;
```

A renamed field updates the union, and every mirror map that uses it fails to compile until it is updated too.

## What stays unchecked

TypeScript cannot see runtime data or template internals, so a few things are still your responsibility:

- **Aliases** — `schema[field].slots` is checked in one direction only. A dangling alias that points to a template slot you never declared is a silent no-op.
- **Control / wrapper slot names** — the name after `::` / `:` is an arbitrary string. The core does not check that the control or wrapper actually declares that slot, so a typo there is a silent no-op at runtime.
- **Whole-field slots** — `#field` replaces the control, so its `props` do not include `modelValue` / `onUpdate:modelValue`. Use a control slot or `field:default` to keep the binding.
- **Dynamic slots** — slots added after mount are not part of the type; remount the form to pick them up.
- **Backend schemas** — a schema parsed from JSON at runtime is just data. Cast it to `IFormSchema` (or validate it) before use.
- **Untyped props** — passing `props` as a variable typed `Record<string, any>` erases the check. Prefer `defineFieldProps` at the declaration site.

## Next

- [TypeScript](/guide/typescript) — every helper, generic and exported type.
- [The Schema](/guide/schema) — the runtime shape these types describe.
- [Slots](/guide/slots) — how slot names are derived.
