# Getting Started

Schema Form is a **headless** core for building forms from a schema. It does not ship inputs, labels or validation. Instead, it takes a schema that describes **how** fields render, and binds each field's value to a reactive **model** that holds **what** the user entered.

::: warning Bring your own components
Schema Form provides no base controls. You pass your own components (or a map of string keys to components) and a layout. This is intentional: the core stays small and your design system stays in charge.
:::

## Installation

```bash
bun add @formlord/schema-form
```

The only peer dependency is Vue:

```json
{
  "peerDependencies": {
    "vue": "^3.5.0"
  }
}
```

## The three pieces

Every form is made of three things:

| Piece      | What it is                                                                |
| ---------- | ------------------------------------------------------------------------- |
| **Schema** | A reactive object describing fields: component, label, props, visibility. |
| **Model**  | A reactive object holding field values.                                   |
| **Layout** | A component that renders the field slots produced by `SchemaForm`.        |

The layout is not optional in practice: `SchemaForm` renders fields through named slots, so a layout that forwards those slots must be supplied.

## Your first form

We will build a tiny login form. Start with a control that follows the `v-model` contract.

### 1. A control

```vue
<!-- TextInput.vue -->
<script setup lang="ts">
defineProps<{
  modelValue?: string;
  type?: string;
  placeholder?: string;
}>();

defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
    <input
        :value="modelValue"
        :type="type ?? 'text'"
        :placeholder="placeholder"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)">
</template>
```

Any component works as long as it accepts `modelValue` and emits `update:modelValue`.

### 2. A wrapper (optional but useful)

The wrapper receives the field's `meta`, `field` name and form flags. It renders the label and places the control in its default slot.

```vue
<!-- FormField.vue -->
<script setup lang="ts">
defineOptions({ inheritAttrs: false });

defineProps<{
  field?: string;
  label?: string | null;
  required?: boolean;
}>();
</script>

<template>
    <label class="form-field">
        <span v-if="label" class="form-field__label">
            {{ label }}<b v-if="required"> *</b>
        </span>
        <slot />
    </label>
</template>
```

### 3. A layout

`SchemaForm` provides one named slot per field. The layout decides where those slots go.

```vue
<!-- FormLayout.vue -->
<script setup lang="ts">
import { useSlots } from 'vue';

const customSlots = ['form:before', 'form:after'] as const;
type CustomSlot = (typeof customSlots)[number];

const slots = defineSlots<{ [K in CustomSlot]?: () => unknown }>();
export type FormLayoutSlots = typeof slots;

const allSlots = useSlots();
const fieldSlots = Object.keys(allSlots).filter(
  (name) => !customSlots.includes(name as CustomSlot),
);
</script>

<template>
    <form class="form-layout">
        <slot name="form:before" />
        <slot v-for="name in fieldSlots" :key="name" :name="name" />
        <slot name="form:after" />
    </form>
</template>
```

### 4. The form

```vue
<!-- LoginForm.vue -->
<script setup lang="ts">
import { markRaw, reactive } from 'vue';
import { defineLayout, useSchemaForm } from '@formlord/schema-form';
import FormField from './FormField.vue';
import FormLayout, { type FormLayoutSlots } from './FormLayout.vue';
import TextInput from './TextInput.vue';

const { model, form, useSchema, useDefine } = useSchemaForm(
  { email: '', password: '' },
  {
    components: { text: TextInput },
    wrapper: () => markRaw(FormField),
    ...defineLayout<FormLayoutSlots>(FormLayout),
  },
);

const { defineSchema } = useDefine();

const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      meta: { label: 'E-mail', required: true },
      props: { type: 'email', placeholder: 'you@example.com' },
    },
    password: {
      component: 'text',
      meta: { label: 'Password', required: true },
      props: { type: 'password' },
    },
  }),
);

const { SchemaForm } = useSchema(schema);

form.onFieldBlur((field) => console.log('blurred', field));

function onSubmit(value: typeof model.value) {
  console.log('submitted', value);
}
</script>

<template>
    <SchemaForm @submit="onSubmit">
        <template #form:after>
            <button type="submit">Sign in</button>
        </template>
    </SchemaForm>
</template>
```

That is the whole loop: declare a schema, call `useSchema`, render the returned `SchemaForm`. Typing in an input updates `model.value.email` directly.

## Type safety is the point

The example above deliberately declares the schema with `defineSchema`. Use it everywhere — it is the difference between a schema that merely renders and one that is checked:

- `component: 'text'` stays a literal, so the `components` map resolves and `props` is typed from `TextInput`;
- field keys are checked against `model`, so a typo is caught before runtime;
- the schema type flows into `useSchema`, so `#email::prefix` slot names are checked and `@submit` receives the model type;
- meta keys are checked against your own `FieldMeta` when you configure `defineMetaType`.

When `props` or `meta` is computed, wrap the returned object:

```ts
props: computed(() => defineFieldProps<'text'>({ type: 'email' })),
meta: computed(() => defineMeta({ label: 'E-mail' })),
```

Without the wrappers an object literal inside `computed()` is not contextually typed: literal types widen, union-typed props break, and mistakes surface as an opaque `never` error. See [Type Safety](/guide/type-safety) for the rules and [TypeScript](/guide/typescript) for the reference.

## How it works

1. `useSchemaForm(model, defaults)` creates the model ref, provides the form context and returns the composables.
2. `useSchema(schema)` normalizes the schema into a flat list of `[path, field]` pairs. Nested groups become dot-paths such as `user.address.city`; flat keys like `'user.address.city'` are already paths and pass through unchanged.
3. `SchemaForm` renders the layout and fills one named slot per normalized field.
4. Each field resolves its `component` and `wrapper`, binds `modelValue` from the model by path, and writes back on `update:modelValue`.

The schema is read through reactive proxies, so changing it at runtime updates the form. See [Reactivity](/guide/reactivity) for the exact granularity.

## Using `SchemaForm` directly

`useSchema` is the recommended entry point, but you can also import the `SchemaForm` component and pass `:schema` yourself. The form context still has to exist, so call `useSchemaForm` in the same `setup()`:

```vue
<script setup lang="ts">
import { markRaw, reactive } from 'vue';
import {
  defineLayout,
  SchemaForm,
  useSchemaForm,
} from '@formlord/schema-form';
import FormLayout, { type FormLayoutSlots } from './FormLayout.vue';
import TextInput from './TextInput.vue';

useSchemaForm(
  { name: '' },
  {
    components: { text: TextInput },
    ...defineLayout<FormLayoutSlots>(FormLayout),
  },
);

const schema = reactive({
  name: { component: 'text', meta: { label: 'Name' } },
});
</script>

<template>
    <SchemaForm :schema="schema" />
</template>
```

::: warning No layout, no fields
If you pass neither `layout` in the defaults nor use `useSchema`, `SchemaForm` falls back to a plain `<form>` element. A native element cannot render named slots, so **no fields appear**. Always provide a layout component.
:::

## Next steps

- [The Schema](/guide/schema) — control fields, groups, `meta`, `props`, `show`.
- [Type Safety](/guide/type-safety) — why `defineSchema` and the computed helpers matter.
- [The SchemaForm Component](/guide/schema-form) — props, events and submit handling.
- [Slots](/guide/slots) — replace fields and forward slots into controls.
- [Composables & Factory](/guide/composables) — build a package-level adapter.
