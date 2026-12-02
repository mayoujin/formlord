# Advanced Schema

This page collects patterns that go beyond a static list of inputs.

## Conditional fields

Use `show` for fields that appear and disappear. The field stays in the normalized schema and keeps its layout slot, so toggling it does not reorder the rest of the form.

```ts
const model = ref({ accountType: 'personal' });

const schema = reactive({
  accountType: {
    component: 'select',
    props: { options: ['personal', 'company'] },
  },
  companyName: {
    component: 'text',
    meta: { label: 'Company name' },
    show: computed(() => model.value.accountType === 'company'),
  },
});
```

For whole sections, compute a nested schema instead:

```ts
const companyFields = computed(() =>
  model.value.accountType === 'company'
    ? {
        companyName: { component: 'text' as const },
        vatNumber: { component: 'text' as const },
      }
    : {},
);

const schema = reactive({
  accountType: { component: 'select' },
  company: { schema: companyFields },
});
```

## Computed props and meta

Any schema value can be a ref or computed ref. Use this for placeholders, labels, options and dynamic validation state — and wrap the returned objects in `defineFieldProps` / `defineMeta` so they stay typed:

```ts
const schema = reactive(
  defineSchema({
    password: {
      component: 'text',
      meta: computed(() =>
        defineMeta({
          label: showPassword.value ? 'Password (visible)' : 'Password',
        }),
      ),
      props: computed(() =>
        defineFieldProps<'text'>({
          type: showPassword.value ? 'text' : 'password',
          autocomplete: 'current-password',
        }),
      ),
    },
  }),
);
```

::: warning Do not skip the helpers
A bare object literal inside `computed()` loses contextual typing: `'text'` widens to `string` and the field fails to type-check. `defineFieldProps` / `defineMeta` restore the check. See [Type Safety](/guide/type-safety#rule-2-wrap-computed-props-and-meta).
:::

## Switching the control

Change `component` on a field to swap the control at runtime. The rest of the form is untouched.

```ts
const schema = reactive({
  secret: {
    component: computed(() => (useTextarea.value ? 'textarea' : 'password')),
    meta: { label: 'API key' },
  },
});
```

Both keys must exist in the `components` map. The map itself is static.

## Async controls

`defineAsyncComponent` works like any other component. It is already raw, so `markRaw` is optional:

```ts
import { defineAsyncComponent } from 'vue';

const RichEditor = defineAsyncComponent(() => import('./RichEditor.vue'));

const schema = reactive({
  body: { component: RichEditor, meta: { label: 'Body' } },
});
```

The control's props are still inferred from the async component's loader type.

## Nested groups

A group is a container for another schema. It is not rendered; its leaves become fields with dot-paths.

```ts
const schema = reactive({
  email: { component: 'text' },
  user: {
    schema: {
      name: { component: 'text' },
      address: {
        schema: {
          city: { component: 'text' },
          zip: { component: 'text' },
        },
      },
    },
  },
});
```

Paths:

```
email
user.name
user.address.city
user.address.zip
```

The model mirrors the tree:

```ts
{
  email: '',
  user: {
    name: '',
    address: { city: '', zip: '' },
  },
}
```

Missing intermediate objects are created when a nested field writes. You can also pass the nested schema as a ref:

```ts
const address = ref({
  city: { component: 'text' as const },
});

const schema = shallowReactive({
  user: { schema: { address: { schema: address } } },
});
```

A group is just a way to organize the schema. The same fields can be declared as flat dot-path keys, which is handy for schemas assembled at runtime:

```ts
const schema = reactive({
  'user.name': { component: 'text' },
  'user.address.city': { component: 'text' },
});
```

Both forms normalize to the same paths. Do not declare the same path both ways — see [Dot-path keys](/guide/schema#dot-path-keys).

## Arrays

Arrays are leaf values, not repeated fields. Bind an array to a single control, for example a multi-select:

```ts
const schema = reactive({
  skills: {
    component: 'multiselect',
    props: { options: ['Vue', 'TypeScript', 'Node'] },
  },
});

const model = ref({ skills: [] as string[] });
```

If you need a repeater, build it as a custom control that owns its own list UI and emits the whole array through `update:modelValue`.

## Read-only display fields

A field does not have to be editable. Any component that accepts `modelValue` can render it as text:

```ts
import { defineComponent, h, markRaw } from 'vue';

const ReadonlyText = defineComponent({
  props: { modelValue: {} },
  setup: (props) => () => h('span', String(props.modelValue ?? '')),
});

const schema = reactive({
  total: {
    component: markRaw(ReadonlyText),
    meta: { label: 'Total' },
  },
});
```

Pass `readonly` on the form or field if the control supports it. The core still binds `modelValue`; a display component simply ignores writes.

## Focusing a field

`props.ref` receives the control instance. Use it to call exposed methods such as `focus()`:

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

Use a function ref inside a `reactive` schema — Vue unwraps refs stored there. See [Accessing the control instance](/guide/schema#accessing-the-control-instance).

## Per-field wrappers

The form-level `wrapper` resolver decides the default. A field can override it with `schema.wrapper`:

```ts
const schema = reactive({
  email: { component: 'text', wrapper: markRaw(InlineField) },
  bio: { component: 'textarea', wrapper: markRaw(FullWidthField) },
});
```

The wrapper receives `meta`, `field`, `disabled` and `readonly`. It does not receive `schema.props` — those belong to the control.

## Sharing slot content

Use `schema.slots` aliases when several fields need the same slot content:

```ts
const schema = reactive({
  username: { component: 'text', slots: { prefix: 'atIcon' } },
  email: { component: 'text', slots: { prefix: 'atIcon' } },
});
```

```vue
<SchemaForm :schema="schema">
  <template #atIcon>
    <span class="icon">@</span>
  </template>
</SchemaForm>
```

## Dynamic fields

Add and remove keys on the reactive schema. The field list re-renders and the layout receives the new slots:

```ts
function addExtraField() {
  schema.extra = { component: 'text', meta: { label: 'Extra' } };
}

function removeExtraField() {
  delete schema.extra;
}
```

The model keeps whatever was typed in a removed field. If you need to clean it up, delete the model key yourself — the core does not prune the model.

## Custom control checklist

A control is ready for Schema Form when it:

1. declares a `modelValue` prop;
2. emits `update:modelValue` with the new value;
3. declares any form-level props it consumes (`field`, `disabled`, `readonly`) so they do not fall through as DOM attributes;
4. declares `label`, `required`, `error` and other meta props it reads, if it renders them itself.

```vue
<script setup lang="ts">
defineOptions({ inheritAttrs: false });

defineProps<{
  modelValue?: string;
  field?: string;
  disabled?: boolean;
  readonly?: boolean;
}>();

defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
    <input
        :id="field"
        :value="modelValue"
        :disabled="disabled"
        :readonly="readonly"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)">
</template>
```

## Next

- [Slots](/guide/slots) — replace and decorate fields.
- [Validation](/guide/validation) — inject per-field state.
- [API Reference](/guide/api) — the complete surface.
