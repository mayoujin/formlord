# The SchemaForm Component

`SchemaForm` is the render component. It takes a schema (or reads one from the form context), renders a layout, and fills the layout with one slot per field.

You normally get it from `useSchema`:

```ts
const { SchemaForm } = useSchema(schema);
```

You can also import it directly and pass `:schema`:

```vue
<script setup lang="ts">
import { SchemaForm, useSchemaForm } from '@formlord/schema-form';

useSchemaForm({ name: '' }, { layout: MyLayout });
const schema = reactive({ name: { component: 'text' } });
</script>

<template>
    <SchemaForm :schema="schema" />
</template>
```

The direct import still needs the context created by `useSchemaForm` in the same `setup()`. See [Getting Started](/guide/#using-schemaform-directly).

## Props

| Prop       | Type          | Default | Description                                                            |
| ---------- | ------------- | ------- | ---------------------------------------------------------------------- |
| `schema`   | `IFormSchema` | —       | The schema to render. Optional when the schema comes from `useSchema`. |
| `disabled` | `boolean`     | `false` | Disables every field. Overrides per-field props.                       |
| `readonly` | `boolean`     | `false` | Makes every field read-only. Overrides per-field props.                |

```vue
<SchemaForm :schema="schema" disabled />
```

`disabled` and `readonly` are merged into each field as `disabled || schema.props.disabled` and `readonly || schema.props.readonly`. Because the form-level flag is OR-ed, turning it on wins over a field that sets `false`.

## Events

### `submit`

`SchemaForm` emits `submit` with the current model value.

```vue
<SchemaForm :schema="schema" @submit="onSubmit" />
```

```ts
function onSubmit(value: typeof model.value) {
  // send value to the server
}
```

The layout should render a submit button inside its `<form>`. The default `form:*` slots are a natural place for it:

```vue
<SchemaForm :schema="schema" @submit="onSubmit">
  <template #form:after>
    <button type="submit">Save</button>
  </template>
</SchemaForm>
```

::: warning `submit` does not validate
The core has no validation engine. `SchemaForm` emits `submit` as soon as the form is submitted. If you need validation, do it in the handler or in a plugin — see [Validation](/guide/validation).
:::

### `cancel`

The component type also declares a `cancel` event for symmetry. The core does not emit it itself; a layout or wrapper that renders a cancel button can emit or handle it on its own.

## Triggering submit programmatically

`useSchemaForm` returns `form`, which exposes `submit()`:

```ts
const { form } = useSchemaForm(model, defaults);

// later, e.g. from a toolbar button outside the <form>
form.submit();
```

Calling `form.submit()` triggers the same `submit` emit with the current model. It does not validate.

## Blur handling

`form.onFieldBlur(handler)` registers a callback that receives the field path whenever a control emits `blur`:

```ts
const { form } = useSchemaForm(model, defaults);

form.onFieldBlur((field) => {
  console.log('blurred', field); // "email", "user.address.city", ...
});
```

A control does not have to declare anything special: `SchemaForm` adds an `onBlur` listener to every field and merges it with any `onBlur` supplied in `schema.props`. This is the hook most validation adapters use to mark a field as touched.

## Layouts and `form:*` slots

`SchemaForm` renders `options.layout` (or a layout set in the defaults). The layout receives:

- one named slot per normalized field (the field path is the slot name);
- every `form:*` slot you declared on `SchemaForm`.

```vue
<SchemaForm :schema="schema">
  <template #form:before>
    <h2>Profile</h2>
  </template>
  <template #form:after>
    <button type="submit">Save</button>
  </template>
</SchemaForm>
```

The layout chooses where `form:before` and `form:after` go:

```vue
<template>
    <form>
        <slot name="form:before" />
        <slot v-for="name in fieldSlots" :key="name" :name="name" />
        <slot name="form:after" />
    </form>
</template>
```

`form:*` names are reserved for the layout. Any other slot name that contains `:` or `::` is treated as a field slot; see [Slots](/guide/slots).

::: tip Typed layout slots
Use `defineLayout<FormLayoutSlots>(FormLayout)` when passing the layout to `useSchemaForm`. It marks the component as raw and exposes its exact slot names, so `#form:after` is checked against the layout's declared slots.
:::

## What a field receives

For each field, `SchemaFormField` resolves the component and wrapper and builds the control props in this order:

1. `meta` values, spread as props;
2. the model binding: `modelValue` and `onUpdate:modelValue`;
3. `schema.props`;
4. `field`, `disabled`, `readonly`;
5. an `onBlur` listener that calls the form blur hook and any `schema.props.onBlur`.

So a control sees at least:

| Prop                   | Description                                    |
| ---------------------- | ---------------------------------------------- |
| `modelValue`           | Current value at the field path.               |
| `onUpdate:modelValue`  | Writes a new value back to the model.          |
| `field`                | The field path (`email`, `user.address.city`). |
| `disabled`, `readonly` | Effective flags.                               |
| `label`, `required`, … | Whatever you put in `meta`.                    |

A wrapper receives the same `meta`, `field` and flags, but **not** `schema.props` — those belong to the control. The wrapper's default slot contains the rendered control.

## Requirements for controls

A control is any Vue component that:

1. accepts a `modelValue` prop;
2. emits `update:modelValue` with the new value.

```vue
<script setup lang="ts">
defineProps<{ modelValue?: string }>();
defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
    <input
        :value="modelValue"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)">
</template>
```

That is the same contract as `v-model`, so most existing inputs work without changes. Additional props (`type`, `placeholder`, `options`, …) come from `schema.props` and are forwarded to the control.

## Next

- [Slots](/guide/slots) — the full slot grammar.
- [Composables & Factory](/guide/composables) — `useSchemaForm`, `useSchema` and adapters.
