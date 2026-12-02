# Composables & Factory

The package exposes two levels of API:

- `useSchemaForm` — the core facade, for one form in one component;
- `createUseSchemaForm` — a factory that builds a reusable, package-level adapter with defaults and plugins.

Both are built on the same primitives.

## `useSchemaForm`

```ts
const { model, form, useSchema, useDefine } = useSchemaForm(
  { email: '' },
  {
    layout: FormLayout,
    components: { text: TextInput },
    wrapper: () => FormField,
  },
);
```

### Signature

```ts
useSchemaForm<TModel, TDefaults>(
  model: TModel | Ref<TModel>,
  defaults?: TDefaults,
): {
  model: Ref<TModel>;
  form: FormApi;
  useSchema: UseSchema;
  useDefine: <TFieldSchemaMeta?>() => Definers;
};
```

- **`model`** — an object or a `Ref`. A plain object is wrapped in a ref; a ref is used as-is, so you keep full control of it.
- **`defaults`** — static options applied to the whole form.

### Options

| Option       | Type                               | Description                                            |
| ------------ | ---------------------------------- | ------------------------------------------------------ |
| `layout`     | `Component`                        | Renders the field slots. Required in practice.         |
| `components` | `Record<string, Component>`        | Static map for string `component` values.              |
| `wrapper`    | `(component) => Component \| null` | Default wrapper per control. `null` skips the wrapper. |

`components` is not reactive. The resolver is built once when the form is created.

### `form`

```ts
interface FormApi {
  submit: () => void;
  onFieldBlur: (handler: (field: string) => void) => void;
}
```

- `form.submit()` triggers the `submit` emit with the current model. It does **not** validate.
- `form.onFieldBlur(handler)` registers a callback for control blurs. The field path is passed as a string.

### `useDefine`

```ts
const { defineSchema, defineField, defineFieldProps, defineMeta } = useDefine<{
  label?: string;
  required?: boolean;
}>();
```

Returns the four type helpers, bound to the `components` map and the model type of this form. `useDefine` is a runtime no-op factory: the helpers only affect types. See [TypeScript](/guide/typescript).

## `useSchema`

```ts
const { SchemaForm } = useSchema(schema);
```

`useSchema` normalizes the schema, provides the form context and returns the render component.

```ts
useSchema(schema, beforeReturn?)
```

- `schema` — a non-empty `IFormSchema` or a ref to one. An empty object throws.
- `beforeReturn` — an optional function or array of functions that receive the form context and return extra values.

### The context

```ts
interface UseSchemaBeforeReturnContext<TSchema> {
  normalizedSchema: ComputedRef<NormalizedField<SchemaFieldPaths<TSchema>>[]>;
  model: Ref<IFormModel>;
  form: FormApi;
  extendMeta: <TAdditional>(
    resolver: (
      fieldName: string,
      fieldMeta: IFormFieldMeta,
    ) => IFormFieldMeta & TAdditional,
  ) => void;
}
```

`normalizedSchema` is a flat list of `[path, fieldSchema]` tuples. It is useful for building mirror maps such as validation rules keyed by field path.

```ts
const { SchemaForm, paths } = useSchema(schema, ({ normalizedSchema }) => {
  const paths = computed(() => normalizedSchema.value.map(([path]) => path));
  return { paths };
});
```

The object returned by `beforeReturn` is merged into the result, so `paths` is available next to `SchemaForm`.

Pass an array to compose several plugins. The last one wins on conflicting keys.

### `extendMeta`

`extendMeta` adds computed data to the props that every wrapper and control receives. It is the standard way to inject per-field state such as `error`, `touched` or `loading`.

```ts
const { SchemaForm } = useSchema(schema, ({ extendMeta }) => {
  extendMeta((field, meta) => ({
    ...meta,
    error: errors.value[field] ?? null,
    touched: touched.value[field] ?? false,
  }));
});
```

Multiple `extendMeta` calls are chained: each resolver receives the result of the previous one.

::: tip Where the data lands
The extended meta is spread into both the wrapper and the control, before `schema.props`. A control or wrapper can declare `error` / `touched` and read them directly.
:::

## `useDefine` and the helpers

The four helpers are runtime no-ops. They return the object you pass, and exist to give TypeScript enough information to infer types.

```ts
const { defineSchema, defineField, defineFieldProps, defineMeta } = useDefine();

const email = defineField('text', {
  meta: defineMeta({ label: 'E-mail' }),
  props: defineFieldProps<'text'>({ type: 'email' }),
});

const schema = reactive(
  defineSchema({ email, password: defineField('password') }),
);
```

- `defineSchema` — the recommended way to declare a schema: infers control props, keeps string keys literal, checks model keys.
- `defineField(component, definition?)` — one field with inferred props.
- `defineFieldProps<'component'>(props)` — typed props object. The component generic is required; the helper is also what you wrap a computed `props` in.
- `defineMeta(meta)` — typed meta object; required when `meta` is computed.

Wrap the result in `reactive()` yourself.

::: tip Always use the helpers
A schema declared as a bare object, or a `computed(() => ({ ... }))` without `defineFieldProps` / `defineMeta`, loses its checks. See [Type Safety](/guide/type-safety).
:::

## `createUseSchemaForm`

When you want a project-wide form setup, build an adapter once and reuse it:

```ts
import {
  createUseSchemaForm,
  defineLayout,
  defineMetaType,
} from '@formlord/schema-form';

export const useAppForm = createUseSchemaForm(
  {
    components: { text: TextInput, select: SelectInput },
    wrapper: () => FormField,
    ...defineLayout<FormLayoutSlots>(FormLayout),
    ...defineMetaType<{ label?: string; required?: boolean; hint?: string }>(),
  },
  (options, { extendMeta }) => {
    // options are per-call, see below
    return {};
  },
);
```

The returned function has the same shape as the core facade, plus the helpers:

```ts
const {
  model,
  useSchema,
  defineSchema,
  defineField,
  defineFieldProps,
  defineMeta,
} = useAppForm(
  { email: '' },
  {
    /* per-call overrides */
  },
);
```

### Merging defaults

`createUseSchemaForm` merges package defaults with per-call options:

- `components` are merged by key; per-call keys override package keys;
- `layout` is taken from the per-call options when provided, otherwise from the package defaults;
- `wrapper` and other options are taken from the per-call options when provided.

### `beforeReturn` with options

The factory's `beforeReturn` receives the per-call `schemaOptions` first:

```ts
const useAppForm = createUseSchemaForm(defaults, (options, context) => {
  const validations = options?.validations ?? {};
  // use context.model, context.extendMeta, ...
  return { validations };
});
```

Then `useSchema` accepts them as its second argument:

```ts
const { SchemaForm, validations } = useAppForm(model).useSchema(schema, {
  validations: { email: [z.email()] },
});
```

An array of plugins is also supported; their results are intersected.

## `defineLayout`

`defineLayout<TLayoutSlots>(component)` marks a layout component as raw and narrows its slots to the declared ones:

```ts
import FormLayout, { type FormLayoutSlots } from './FormLayout.vue';

const defaults = {
  ...defineLayout<FormLayoutSlots>(FormLayout),
};
```

It returns `{ layout }`, so spread it into the defaults. Without it, an SFC's slots include an index signature and `#form:*` names are not checked strictly.

## `defineMetaType`

`defineMetaType<TFieldMeta>()` is a **type-only token** for `createUseSchemaForm`. It returns `undefined` at runtime, but spread into the defaults it adds the meta type:

```ts
const defaults = {
  ...defineMetaType<{ label?: string; required?: boolean }>(),
};
```

Use it when you want `defineSchema` / `defineMeta` to check meta keys against your own `FieldMeta` type. Without it, the base `IFormFieldMeta` (`label`, `required`) is used.

## Setup rules

::: warning Call synchronously in `setup()`
`useSchemaForm` and `useSchema` use Vue's `provide()`, which only works while a component is being set up. Call them at the top level of `setup()` (or `<script setup>`), never inside a handler, a `watch` callback or after `await`.
:::

## Next

- [TypeScript](/guide/typescript) — what the helpers infer.
- [Validation](/guide/validation) — a real `beforeReturn` plugin.
