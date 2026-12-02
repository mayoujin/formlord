# Slots

`SchemaForm` exposes a small but expressive slot system. You can replace a whole field, forward content into a control, decorate a wrapper, or add structure around the fields.

## Slot grammar

| Slot             | Goes to | Purpose                                                           |
| ---------------- | ------- | ----------------------------------------------------------------- |
| `#field`         | —       | Replaces the entire field render.                                 |
| `#field::slot`   | Control | Forwards `slot` to the control component.                         |
| `#field:slot`    | Wrapper | Forwards `slot` to the wrapper component.                         |
| `#field:default` | Wrapper | Replaces the default slot of the wrapper (the control).           |
| `#form:slot`     | Layout  | Forwards `slot` to the layout component.                          |
| alias name       | Control | Declared via `schema[field].slots`, see [aliases](#slot-aliases). |

Names are parsed once when `SchemaForm` mounts. Slots added dynamically afterwards are picked up only after a remount.

::: warning Slot names after `::` / `:` are not checked against the component
The name after `::` (control slot) or `:` (wrapper slot) is an arbitrary string. The core does not verify that the control or wrapper actually declares that slot, so a typo there is a silent no-op at runtime. Whole-field `#field` slots replace the control and do **not** receive `modelValue` / `onUpdate:modelValue` — use a control slot or `field:default` to keep the binding.
:::

## Replacing a whole field

A slot named exactly like the field path replaces the field's render. It receives `{ props, schema }`:

- `schema` is the original field object from your schema;
- `props` contains the field's `schema.props` plus `field`, `disabled` and `readonly`.

```vue
<SchemaForm :schema="schema">
  <template #email="{ props, schema }">
    <div class="email-preview">
      <strong>{{ schema.meta?.label }}</strong>
      <span>{{ props.field }}</span>
    </div>
  </template>
</SchemaForm>
```

::: warning No model binding in `#field`
The `props` passed to a whole-field slot do **not** include `modelValue` / `onUpdate:modelValue`. This slot replaces the control, so use it for presentation or for a fully custom render that gets its data elsewhere. If you only need to swap the control while keeping the binding, use a control slot (`#field::slot`) or the wrapper's `default` slot (`#field:default`) instead.
:::

## Slots for controls

A double colon forwards a slot to the control component. The control receives it under the name after `::`.

```vue
<SchemaForm :schema="schema">
  <template #email::prefix>
    <span class="icon">@</span>
  </template>
</SchemaForm>
```

The control declares a `prefix` slot as usual:

```vue
<template>
    <div class="input">
        <slot name="prefix" />
        <input :value="modelValue" @input="...">
    </div>
</template>
```

The forwarded slot also receives `$field` with the field path, and any bindings the control passes to its slot:

```vue
<template #email::prefix="{ $field }">
    <span>{{ $field }}</span>
</template>
```

## Slots for wrappers

A single colon forwards a slot to the wrapper component.

```vue
<SchemaForm :schema="schema">
  <template #email:label>
    Custom label for the e-mail field
  </template>
  <template #email:hint>
    We will never share it.
  </template>
</SchemaForm>
```

`field:default` is special: it replaces the wrapper's default slot, which is normally the automatically rendered control. It receives a `control` prop — the rendered control vnode — so you can place it wherever you want:

```vue
<SchemaForm :schema="schema">
  <template #email:default="{ control }">
    <div class="with-badge">
      <span class="badge">verified</span>
      <component :is="control" />
    </div>
  </template>
</SchemaForm>
```

If you use `field:default` and do not render `control`, the control is not rendered at all. That is intentional: you take full control of the wrapper's content.

## Layout slots

Any slot starting with `form:` is forwarded to the layout component unchanged.

```vue
<SchemaForm :schema="schema">
  <template #form:before>
    <h2>Account</h2>
  </template>
  <template #form:after>
    <button type="submit">Save</button>
  </template>
</SchemaForm>
```

The layout decides where these slots appear. A minimal layout looks like this:

```vue
<template>
    <form>
        <slot name="form:before" />
        <slot v-for="name in fieldSlots" :key="name" :name="name" />
        <slot name="form:after" />
    </form>
</template>
```

## Slot aliases

Sometimes several fields need the same slot content. Instead of duplicating templates, declare an alias in the schema: `schema[field].slots` maps a **control slot name** to a **template slot name**.

```ts
const schema = reactive({
  username: {
    component: 'text',
    slots: { prefix: 'sharedPrefix' },
  },
  email: {
    component: 'text',
    slots: { prefix: 'sharedPrefix' },
  },
});
```

```vue
<SchemaForm :schema="schema">
  <template #sharedPrefix>
    <span class="icon">@</span>
  </template>
</SchemaForm>
```

Both controls receive the same content in their `prefix` slot.

::: tip Type checking
Alias names are inferred from the values of `schema.slots`, so `<template #sharedPrefix>` is checked strictly: a typo is a TypeScript error. The reverse check — that the alias points to a slot you actually declared — is not possible in TypeScript, so a dangling alias is a silent no-op.
:::

## Nested fields and dots

Nested fields — whether they come from a group or from a flat `'user.name'` schema key — use dot-paths as slot names, for example `user.name::prefix`. Vue parses a dot in a static slot name as a modifier, so `#user.name` does not work. Use a dynamic slot name instead:

```vue
<template v-slot:['user.name::prefix']>
    <span>@</span>
</template>
```

Or declare an alias in the schema and use a plain name:

```ts
const schema = reactive({
  user: {
    schema: {
      name: {
        component: 'text',
        slots: { prefix: 'userPrefix' },
      },
    },
  },
});
```

```vue
<template #userPrefix>
    <span>@</span>
</template>
```

## Summary

```vue
<SchemaForm :schema="schema">
  <!-- layout -->
  <template #form:before>...</template>

  <!-- whole field (no model binding) -->
  <template #email="{ props, schema }">...</template>

  <!-- control slot -->
  <template #email::prefix="{ $field }">...</template>

  <!-- wrapper slot -->
  <template #email:label>...</template>

  <!-- wrapper default slot, receives the control -->
  <template #email:default="{ control }">
    <component :is="control" />
  </template>

  <!-- alias declared in schema.slots -->
  <template #sharedPrefix>...</template>
</SchemaForm>
```

## Next

- [Reactivity](/guide/reactivity) — how schema changes propagate.
- [Composables & Factory](/guide/composables) — typed layouts with `defineLayout`.
