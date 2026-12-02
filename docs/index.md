---
layout: home

hero:
  name: FormLord
  text: Headless, schema-driven forms for Vue 3
  tagline: Describe how fields render and where their values live. Bring your own controls, layout, and validation.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/
    - theme: alt
      text: API Reference
      link: /guide/api

features:
  - title: Headless by design
    details: No UI controls and no validation rules. Schema Form only decides which component renders for each field and how its value is bound to your model.
  - title: Reactive schema
    details: The schema is the single source of truth. Change a key, a component, or a single prop at runtime and only the affected part of the form re-renders.
  - title: Typed end to end
    details: defineSchema infers each control's props from the component, validates model keys, and keeps string keys literal. Computed props and meta stay checked through defineFieldProps and defineMeta.
  - title: Slots for everything
    details: Replace a whole field, forward slots into a control or its wrapper, and let several fields share one named slot.
  - title: Tiny footprint
    details: The production build is just 5.52 kB minified and 2.41 kB gzipped, with Vue as the only peer dependency.
---

## A form is a schema and a model

```ts
const schema = reactive({
  email: {
    component: 'text',
    meta: { label: 'E-mail', required: true },
    props: { type: 'email' },
  },
  password: {
    component: 'text',
    meta: { label: 'Password', required: true },
    props: { type: 'password' },
  },
});
```

The schema says **how** each field looks. The model holds **what** the user typed. `SchemaForm` connects the two by binding `modelValue` / `update:modelValue` on every control.

Because the schema is just a reactive object, it can come from your backend, be computed from other state, or change while the form is mounted.

## Bring your own everything

Schema Form ships no inputs, no labels, no error messages and no validation engine. A control is any Vue component that accepts `modelValue` and emits `update:modelValue` — the same contract as `v-model`.

That means the core stays small and your design system stays in charge. An adapter layer built on top of it can wire your controls, a label/error wrapper and Zod validation. See [Validation](/guide/validation) for that pattern.

## Typed from the schema down

Most schema-driven form libraries type the schema as a loose `Record<string, any>` and stop there. Schema Form carries the types through every layer:

| What              | Checked against            |
| ----------------- | -------------------------- |
| Field names       | the model keys             |
| Control `props`   | the component's real props |
| `meta`            | your `FieldMeta` type      |
| Slot names        | the schema and the layout  |
| `@submit` payload | the model                  |

Two rules keep it working: declare every schema with `defineSchema`, and wrap computed `props` / `meta` in `defineFieldProps` / `defineMeta`.

```ts
const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      props: computed(() => defineFieldProps<'text'>({ type: 'email' })),
      meta: computed(() => defineMeta({ label: 'E-mail' })),
    },
  }),
);
```

[Type Safety](/guide/type-safety) explains the guarantees; [TypeScript](/guide/typescript) is the reference.
