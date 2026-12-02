# TypeScript

This page is the reference for the type system: what is inferred, what the helpers guarantee, and which types are exported. For the motivation and the rules of thumb, see [Type Safety](/guide/type-safety).

## `defineSchema` inference

`defineSchema` infers the props of every field from its `component`. Pass a component object or a string key from the `components` map, and `props` is checked against that control's real props.

```ts
const { defineSchema } = useDefine();

const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      // type-checked against TextInput's props
      props: { type: 'email', placeholder: 'you@example.com' },
    },
  }),
);
```

A wrong prop is a compile error. The check runs at the field level, so the message can be terse:

```ts
defineSchema({
  email: {
    component: 'text',
    props: { type: 'email', unknownProp: true }, // ✗ not in TextInput
  },
});
```

Declare the object through `defineFieldProps` to get an error that points at the exact prop, plus completion while you type:

```ts
defineSchema({
  email: {
    component: 'text',
    // TS2353: 'unknownProp' does not exist in TextInput's props
    props: defineFieldProps<'text'>({ type: 'email', unknownProp: true }),
  },
});
```

### Computed `props` and `meta`

`props` and `meta` accept a `Ref` or `ComputedRef`. The catch is that `defineSchema` cannot contextually type an object literal returned from `computed()`. Literal types widen and the check stops being useful:

```ts
// ✗ `type` widens to `string`, so the field is rejected
props: computed(() => ({ type: 'email' })),

// ✗ a wrong key produces `not assignable to never` on the whole field
props: computed(() => ({ unknownProp: true })),
```

Wrap the returned object in `defineFieldProps` / `defineMeta`:

```ts
props: computed(() => defineFieldProps<'text'>({ type: 'email' })),

meta: computed(() =>
  defineMeta({ label: 'E-mail', required: isRequired.value }),
),
```

`defineFieldProps` needs the component as a generic because a props object does not carry one: pass the string key (`'text'`) or the component type (`typeof TextInput`). `defineMeta` is checked against the meta type configured with `defineMetaType`.

The same rule applies to `defineField` too:

```ts
defineField('text', {
  props: computed(() => defineFieldProps<'text'>({ type: 'email' })),
  meta: computed(() => defineMeta({ label: 'E-mail' })),
});
```

### String keys must stay literal

TypeScript widens a string in a plain object literal to `string`. When that happens, the `components` map can no longer be resolved and props fall back to `any`.

```ts
// ✗ component: string — no inference
const schema = { email: { component: 'text' } };

// ✓ defineSchema preserves the literal
const schema = reactive(defineSchema({ email: { component: 'text' } }));

// ✓ as const also works
const schema = { email: { component: 'text' } } as const;
```

`defineSchema` uses a `const` generic specifically to keep string keys as literals.

## Model key validation

When `defineSchema` is bound to a model (through `useDefine` or the two-argument form), every schema key must exist in the model.

```ts
const { useDefine } = useSchemaForm({ email: '', profile: { name: '' } });
const { defineSchema } = useDefine();

defineSchema({
  email: { component: 'text' }, // ✓
  profile: {
    schema: {
      name: { component: 'text' }, // ✓ profile.name exists
    },
  },
  missing: { component: 'text' }, // ✗ not in the model
});
```

The relevant types are:

- `Paths<T>` — every valid model path, including dot-paths;
- `SchemaForModel<TModel>` — a schema shape allowed by the model;
- `ModelKeysValidation<TSchema, TModel>` — turns unknown keys into `never`.

These names appear in the public signatures but are not separately re-exported; you normally do not need to import them.

Model key validation is skipped for `any` / `unknown` models.

Keys may also be **dot-paths**. `'profile.name'` at the root is checked with the same `PathExists` logic as a nested group, so both spellings are accepted — but do not use both for the same path:

```ts
defineSchema({
  'profile.name': { component: 'text' }, // ✓ profile.name exists
  'profile.age': { component: 'text' }, // ✗ not in the model
});
```

## `SchemaFieldPaths`

`SchemaFieldPaths<TSchema>` is the flat list of paths produced by normalization. It includes top-level keys and leaf dot-paths, and excludes group keys. A flat `'user.name'` key appears verbatim as `'user.name'`:

```ts
type Paths = SchemaFieldPaths<typeof schema>;
// "email" | "profile.name" | "profile.address.city"
```

Use it to type mirror maps such as validation rules:

```ts
type Validations = Partial<Record<SchemaFieldPaths<typeof schema>, ZodType[]>>;
```

## Helper types

### `defineField`

`defineField(component, definition?)` builds a single field and infers `props` from `component`:

```ts
const email = defineField('text', {
  meta: { label: 'E-mail' },
  props: { type: 'email' },
});
```

The field definition has the same computed caveat as `defineSchema`: wrap a computed `props` object in `defineFieldProps` and a computed `meta` object in `defineMeta`.

### `defineFieldProps`

`defineFieldProps(props)` types a props object against a control. It is the escape hatch you need whenever `props` is computed, and the way to get precise errors and completion everywhere else.

```ts
const props = defineFieldProps<'text'>({ type: 'email' });
```

The component is a generic and must be passed explicitly: a props object has no `component` next to it, so there is nothing to infer from. Use a string key from the `components` map or a component type:

```ts
defineFieldProps<'text'>({ type: 'email' });
defineFieldProps<typeof TextInput>({ type: 'email' });
```

::: warning Always pass the component
`defineFieldProps` defaults the component generic to `any`. Called as `defineFieldProps({ ... })`, it cannot resolve the control: completion is lost and errors degrade to an opaque `never`. Always pass the component.
:::

`props` may also contain `ref` for a template ref. It is typed as `unknown` and excluded from the control's declared props, because a template ref is not a prop:

```ts
import { shallowRef } from 'vue';

const input = shallowRef<{ focus: () => void } | null>(null);

const props = defineFieldProps<'text'>({
  type: 'email',
  ref: (instance) => {
    input.value = instance as { focus: () => void } | null;
  },
});
```

See [Accessing the control instance](/guide/schema#accessing-the-control-instance) for the `reactive` unwrapping caveat.

### `defineMeta`

`defineMeta(meta)` types a meta object against the form's meta type:

```ts
const meta = defineMeta({ label: 'E-mail', required: true });
```

Like `defineFieldProps`, it is required when `meta` is computed. Without `defineMetaType`, the base `IFormFieldMeta` is used, which allows any extra key — configure a strict meta type (see below) to make `defineMeta` meaningful.

## Custom meta types

By default, `meta` is `IFormFieldMeta`:

```ts
interface IFormFieldMeta extends Record<string, unknown> {
  label?: string | null;
  required?: boolean;
}
```

To get strict checking for your own meta keys, tag the defaults with `defineMetaType`:

```ts
import { createUseSchemaForm, defineMetaType } from '@formlord/schema-form';

const useAppForm = createUseSchemaForm({
  ...defineMetaType<{
    label?: string;
    required?: boolean;
    hint?: string;
    tooltip?: { icon: string; text: string };
  }>(),
});
```

`defineMetaType` is a type-only token: it returns `undefined` at runtime. It is meant to be spread into the defaults. The resulting meta type is exposed as `SchemaFormMetaOf<TDefaults>`.

## Typed layout slots

An SFC layout has an index signature in its slot type, so `#form:*` names are not checked. Wrap it in `defineLayout`:

```ts
import { defineLayout } from '@formlord/schema-form';
import FormLayout, { type FormLayoutSlots } from './FormLayout.vue';

const defaults = {
  ...defineLayout<FormLayoutSlots>(FormLayout),
};
```

`defineLayout<TLayoutSlots>(component)`:

- marks the component as `markRaw`;
- narrows its slots to `TLayoutSlots`;
- returns `{ layout }`.

Now `<SchemaForm>` knows the exact `form:*` slots the layout declares.

## `SchemaFormComponentOf`

The `SchemaForm` returned by `useSchema` is typed as:

```ts
SchemaFormComponentOf<TSchema, TModel, TLayoutSlots>;
```

which is a component with:

- props `Omit<FormProps<TSchema>, 'schema'>` (`disabled`, `readonly`);
- emits `submit: [value: TModel]` and `cancel: []`;
- slots `FormSlots<TSchema, TLayoutSlots>`.

That is why `@submit` receives the typed model and `#field::slot` names are checked.

## Limits

- Object literals returned from `computed` are not contextually typed — use `defineFieldProps` / `defineMeta`.
- A props object typed as `Record<string, any>` erases the check even when wrapped.
- Slot alias names are checked; the slot they point to is not.
- A schema parsed at runtime is plain data — cast it to `IFormSchema` or validate it before passing it to `useSchema`.

## Public types

All of these are exported from `@formlord/schema-form`:

| Type                           | Description                                  |
| ------------------------------ | -------------------------------------------- |
| `IFormSchema`                  | `Record<string, IFormFieldSchema>`           |
| `IFormFieldSchema`             | Union of control and group fields            |
| `IFormFieldBaseSchema`         | Shared keys of a field (use this for `Omit`) |
| `IFormFieldControlSchema`      | A control field                              |
| `IFormFieldGroupSchema`        | A group field                                |
| `IFormFieldMeta`               | Base meta shape                              |
| `IFormOptionsComponents`       | Map of string keys to components             |
| `FormProps`                    | `schema`, `disabled`, `readonly`             |
| `FormApi`                      | `submit`, `onFieldBlur`                      |
| `FormSlots`                    | Slot names for a schema and layout           |
| `NormalizedField`              | `[path, fieldSchema]` tuple                  |
| `SchemaValue`                  | `T \| Ref<T>`                                |
| `SchemaFieldPaths`             | Flat list of field paths                     |
| `UseSchemaFormOptions`         | `layout`, `components`, `wrapper`            |
| `UseSchemaFormDefaults`        | Defaults accepted by `useSchemaForm`         |
| `SchemaFormComponentOf`        | Typed `SchemaForm` component                 |
| `ComponentSlotsOf`             | Slots of a component                         |
| `SlottedComponent`             | A component with narrowed slots              |
| `UseSchemaBeforeReturn`        | Plugin signature for the factory             |
| `UseSchemaBeforeReturnContext` | Plugin context                               |
| `SchemaFormMetaOf`             | Meta type from `defineMetaType`              |

::: warning `IFormFieldSchema` is a union
Do not extend it as an interface. To omit shared keys, use `IFormFieldBaseSchema`; `Omit` over a union is not distributive and would mix the two branches.
:::

## Next

- [API Reference](/guide/api) — runtime exports and options.
- [Advanced Schema](/guide/advanced-schema) — patterns that combine these types.
