# The Schema

A schema is a plain object that maps field names to field definitions. It is the single source of truth for the form: which fields exist, which component renders each one, and what props it receives.

```ts
import type { IFormSchema } from '@formlord/schema-form';

const schema: IFormSchema = {
  email: { component: 'text', meta: { label: 'E-mail' } },
};
```

`IFormSchema` is a `Record<string, IFormFieldSchema>`. Every value is one of two mutually exclusive shapes: a **control field** or a **group field**.

::: tip Type-check the schema
Declare schemas with `defineSchema()` instead of a bare object. It keeps `component` literals, checks `props` against the control, and validates field keys against the model. See [Type Safety](/guide/type-safety).
:::

## Control fields

A control field renders a single component. All of its keys are optional except that `component` is what makes it render something.

| Key         | Type                            | Purpose                                                               |
| ----------- | ------------------------------- | --------------------------------------------------------------------- |
| `component` | `Component \| string \| Ref`    | The control. A string is looked up in the `components` map.           |
| `meta`      | `object \| Ref`                 | Field metadata, spread into the wrapper and control props.            |
| `props`     | `object \| Ref`                 | Props passed to the control.                                          |
| `wrapper`   | `Component \| Ref`              | Per-field wrapper, overrides the form-level `wrapper`.                |
| `slots`     | `Record<string, string> \| Ref` | Aliases from control slot names to template slot names.               |
| `show`      | `boolean \| Ref`                | Set to `false` to hide the field without removing it from the schema. |

```ts
const schema = reactive({
  email: {
    component: 'text',
    meta: { label: 'E-mail', required: true },
    props: { type: 'email', placeholder: 'you@example.com' },
    show: true,
  },
});
```

### `component`

`component` can be:

- a component object — used as-is;
- a **string key** into the `components` map passed to `useSchemaForm`;
- a `Ref` / `ComputedRef` of either, which is unwrapped when read.

If a string is not found in the `components` map, it is passed to Vue's `:is` as-is. That means a globally registered component name or a native tag such as `'input'` also works.

```ts
const schema = reactive({
  email: { component: 'text' }, // resolved from components.text
  age: { component: 'input' }, // native <input>
});
```

::: tip Keep string keys literal
A string in a plain object literal is widened to `string`, and type inference for the component's props is lost. Declare the schema with `defineSchema()` (its `const` generic preserves literals) or add `as const`.
:::

### `meta`

`meta` carries presentation data. The core knows only two optional keys:

```ts
interface IFormFieldMeta {
  label?: string | null;
  required?: boolean;
}
```

Any additional keys are allowed and are spread into the props of both the wrapper and the control, so your own wrappers and controls can declare whatever they need.

```ts
const schema = reactive({
  bio: {
    component: 'textarea',
    meta: { label: 'Bio', required: false, hint: 'Max 500 characters' },
  },
});
```

`meta` can be a computed ref, which is useful for values derived from form state. Wrap the returned object in `defineMeta()` so it stays checked against your meta type:

```ts
const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      meta: computed(() =>
        defineMeta({ label: 'E-mail', required: isRequired.value }),
      ),
    },
  }),
);
```

::: warning Computed literals need the helpers
An object literal inside `computed()` is not contextually typed. `defineMeta` keeps meta keys and literal unions checked; without it, a union-typed value widens and the field fails to type-check. The same applies to `props` and `defineFieldProps`.
:::

### `props`

`props` are passed to the control. Declare the schema with `defineSchema()` and the props type comes from the control component: keys and values are checked against its real props.

For completion and errors that point at the exact prop, declare the object with `defineFieldProps<'component'>()`:

```ts
const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      props: defineFieldProps<'text'>({
        type: 'email',
        placeholder: 'you@example.com',
      }),
    },
  }),
);
```

A computed `props` object must be wrapped, because an object literal loses contextual typing inside `computed()`:

```ts
props: computed(() => defineFieldProps<'text'>({ type: 'email' })),
```

See [Type Safety](/guide/type-safety) for the full explanation.

Merge order matters. A control receives:

1. `meta` and the model binding (`modelValue` / `onUpdate:modelValue`);
2. `props` from the schema;
3. form-level `field`, `disabled` and `readonly`.

So `props.modelValue` overrides the binding, and form-level `disabled` / `readonly` override the schema's props.

::: tip Validators are not special
The core never reads validation rules. If you keep them in `schema[field].props`, that is a contract between you and your control — the core just forwards the props. See [Validation](/guide/validation).
:::

### Accessing the control instance

`props.ref` is special: it is not forwarded to the control as a prop. Vue consumes it as the vnode ref, so it receives the control's public instance.

```ts
import { shallowRef } from 'vue';

const emailInput = shallowRef<{ focus: () => void } | null>(null);

const schema = reactive({
  email: {
    component: 'text',
    props: {
      ref: (instance) => {
        emailInput.value = instance as { focus: () => void } | null;
      },
    },
  },
});

function focusEmail() {
  emailInput.value?.focus();
}
```

Expose the methods you need from the control:

```vue
<script setup lang="ts">
import { ref } from 'vue';

defineProps<{ modelValue?: string }>();

const input = ref<HTMLInputElement | null>(null);
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
    <input
        ref="input"
        :value="modelValue"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)">
</template>
```

::: warning Use a function ref inside `reactive` schemas
Vue unwraps refs stored in reactive objects. If `props` lives in a `reactive()` schema, `props: { ref: someRef }` passes the unwrapped value (usually `null`) instead of the ref itself. Use a **function ref** as above, or put the props in a `computed()` — a computed's returned object is not made reactive, so a `Ref` object survives there:

```ts
const props = computed(() => defineFieldProps<'text'>({ ref: emailInput }));
```
:::

`props.ref` is typed as `unknown`: the control's own `ref` prop type is omitted from the inferred props, because a template ref does not have to match a declared prop.

### `wrapper`

A wrapper is a component that receives the field's `meta`, name and form flags and renders the control in its default slot. `schema.wrapper` overrides the form-level `wrapper` option for that field.

The form-level `wrapper` option is a resolver:

```ts
useSchemaForm(model, {
  wrapper: (component) =>
    component === 'checkbox' || component === 'radio' ? null : MyFieldWrapper,
});
```

Returning `null` means "render this field without a wrapper". This is how a checkbox can skip the label markup that text inputs need.

### `show`

`show: false` hides a field. The field is still part of the normalized schema and its layout slot is preserved, so toggling visibility does not reorder the remaining fields.

```ts
const schema = reactive({
  email: { component: 'text', show: showEmail },
  phone: { component: 'text' },
});
```

`show` works on leaf fields. It does not hide a group as a whole — set it on each leaf inside the group.

## Group fields

A group field nests another schema under `schema`. The group itself is **not rendered**: its leaves are lifted to the root level with dot-paths, and the model is bound at the same path.

```ts
const schema = reactive({
  email: { component: 'text' },
  user: {
    schema: {
      name: { component: 'text' },
      address: {
        schema: {
          city: { component: 'text' },
        },
      },
    },
  },
});
```

This produces three fields with the paths:

```
email
user.name
user.address.city
```

Typing into `city` writes `model.user.address.city`. Missing intermediate objects are created on write, so the model can start as `{}`.

::: warning Groups are exclusive
`schema` cannot be combined with `component`, `meta`, `props`, `wrapper`, `slots` or `show` on the same object. The TypeScript types enforce this; the runtime ignores the extra keys if they appear through an `any` cast.
:::

### Dot-path keys

A schema key is a **path**, not just a name: the dot is the path separator. A flat key and a nested group are two spellings of the same field:

```ts
// nested
const nested = {
  user: { schema: { name: { component: 'text' } } },
};

// flat
const flat = {
  'user.name': { component: 'text' },
};
```

Both normalize to `user.name` and bind to `model.user.name`. Missing intermediate objects are created on write, so the model can start as `{}`.

Flat keys are useful when a schema is assembled dynamically or comes from an API. You can mix them with groups as long as no path is declared twice:

```ts
const schema = reactive({
  'profile.bio': { component: 'textarea' },
  profile: {
    schema: {
      gender: { component: 'radio' },
    },
  },
});
// paths: profile.bio, profile.gender
```

`defineSchema` checks a dotted key against the model path, so `'user.missing'` is a compile error when the model has no such path.

::: warning A dot is always a separator
A key `'user.name'` does **not** read `model['user.name']`. It reads `model.user.name`. If your model really has a literal key containing a dot, the core cannot address it — rename the key or nest it under an object.

Do not declare the same path twice (for example both `'user.name'` and a `user` group containing `name`). Normalization produces two fields with the same name, and the duplicate slot name collapses into one — one of the fields silently disappears.
:::

::: tip Slot names
The normalized path is the slot name. Vue parses a dot in a static slot name as a modifier, so a dotted field needs a dynamic slot or a `schema.slots` alias — see [Slots](/guide/slots#nested-fields-and-dots).
:::

## Values may be refs

Most schema values accept `SchemaValue<T>`, which is `T | Ref<T>`. This lets any part of a field be computed:

```ts
const component = computed<'text' | 'password'>(() =>
  isPassword.value ? 'password' : 'text',
);

const schema = reactive(
  defineSchema({
    secret: {
      component,
      meta: computed(() =>
        defineMeta({ label: isPassword.value ? 'Password' : 'Secret' }),
      ),
    },
  }),
);
```

`getters` are not supported — the core unwraps values with `unref()`, so use a `ref` or `computed`.

## The schema must be reactive

The core does not copy the schema and does not deep-watch it. It reads through the object you pass, relying on Vue's proxies for fine-grained updates. Pass `reactive(...)` or a `ref(...)`:

```ts
// good
const schema = reactive(defineSchema({ ... }));

// also good — replacing schema.value is tracked
const schema = ref({ ... });

// bad — mutations will not update the form
const schema = { ... };
```

## `defineSchema` and friends

`defineSchema`, `defineField`, `defineFieldProps` and `defineMeta` are **runtime no-ops**. They return the object you pass and exist only for type inference.

```ts
const { defineSchema, defineField, defineFieldProps, defineMeta } = useDefine();

const email = defineField('text', {
  meta: defineMeta({ label: 'E-mail' }),
  props: defineFieldProps<'text'>({ type: 'email' }),
});

const schema = reactive(defineSchema({ email }));
```

`defineSchema` infers the props of each field from its `component`, keeps string keys as literals, and checks that field names exist in the model. Wrap the result in `reactive()` yourself — the helpers add no reactivity. When `props` or `meta` is computed, wrap the returned object in `defineFieldProps` / `defineMeta`; see [Type Safety](/guide/type-safety).

## Next

- [The SchemaForm Component](/guide/schema-form) — render the schema.
- [TypeScript](/guide/typescript) — what exactly is inferred.
- [Advanced Schema](/guide/advanced-schema) — computed props, async controls, conditional fields.
