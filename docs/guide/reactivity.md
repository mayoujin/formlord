# Reactivity

Schema Form is built for forms that change while they are mounted. The schema is not copied and it is not deep-watched: the core reads through the reactive object you pass and relies on Vue's fine-grained tracking. This gives you three distinct levels of updates.

## Level 1 — structure

Adding or removing a key, or toggling `show`, re-renders the **field list**. The form re-normalizes the schema and the layout receives a different set of slots.

```ts
const schema = reactive({
  email: { component: 'text' },
});

// add a field
schema.phone = { component: 'text' };

// remove a field
delete schema.phone;

// hide without removing (the slot is preserved to keep order)
schema.email.show = false;
```

Use this for conditional sections, multi-step forms and fields loaded from an API.

## Level 2 — field configuration

Replacing `component`, `wrapper`, `meta` or `props` on a single field re-renders **only that field**. The rest of the list is untouched.

```ts
const schema = reactive({
  secret: { component: 'text' },
});

// swap the control for a single field
schema.secret.component = 'password';

// replace the whole props object
schema.secret.props = { placeholder: 'New placeholder' };

// replace the wrapper
schema.secret.wrapper = PasswordFieldWrapper;
```

This is why string keys and component objects both work: the resolver runs inside the field's render effect.

## Level 3 — values

Mutating inside `props`, `meta` or the model re-renders only the affected field. Typing in an input, for example, updates the model and re-renders that one field, not the whole form.

```ts
// only the field bound to `email` updates
model.value.email = 'user@example.com';

// only the field using this props object updates
schema.email.props.placeholder = 'Work e-mail';

// only the field using this meta updates
schema.email.meta.label = 'Primary e-mail';
```

## The schema must be reactive

Pass `reactive(...)` or a `ref(...)`. A plain object is read once and will not update.

```ts
// good
const schema = reactive(defineSchema({ ... }));

// good — replacing schema.value is tracked
const schema = ref({ ... });

// bad — no reactivity
const schema = { ... };
```

When the schema is a `ref`, the core unwraps it and tracks replacement of `.value`. Nested group schemas can also be refs:

```ts
const contact = ref({
  email: { component: 'text' },
});

const schema = shallowReactive({
  contact: { schema: contact },
});

// replace the whole nested schema
contact.value = {
  email: { component: 'text' },
  phone: { component: 'text' },
};
```

::: tip `shallowReactive` for ref groups
`reactive()` unwraps refs, including a ref stored as a group's `schema`. If you want to keep the ref and replace it later, use `shallowReactive()` for the outer object.
:::

## Components and `markRaw`

A component object inside a reactive schema would itself become reactive. Vue warns about this and it is unnecessary work. Mark components as raw:

```ts
import { markRaw } from 'vue';
import TextInput from './TextInput.vue';

const schema = reactive({
  email: { component: markRaw(TextInput) },
});
```

`markRaw` is not needed for string keys resolved through the `components` map, because the map is captured outside the reactive schema.

## The `components` map is static

The `components` option is **not reactive**. It is captured once when the form is created, and the resolver is built once per form. To change a control at runtime, change the field's `component` value instead of mutating the map.

```ts
const { useSchema } = useSchemaForm(model, {
  components: { text: TextInput, password: PasswordInput }, // static
});

const schema = reactive({
  secret: { component: 'text' },
});

// switch the control for this field
schema.secret.component = 'password'; // resolved from the same map
```

## Values may be refs

`SchemaValue<T>` accepts `T | Ref<T>`, so individual parts of a field can be computed:

```ts
const label = computed(() => (isRequired.value ? 'E-mail *' : 'E-mail'));
const type = computed<'text' | 'password'>(() =>
  showPassword.value ? 'text' : 'password',
);

const schema = reactive(
  defineSchema({
    email: {
      component: 'text',
      meta: computed(() => defineMeta({ label: label.value })),
      props: computed(() => defineFieldProps<'text'>({ type: type.value })),
    },
  }),
);
```

::: warning Wrap computed objects
`defineFieldProps` and `defineMeta` are not optional here: an object literal returned from `computed()` is not contextually typed, so literal types widen, union-typed props break, and mistakes surface as an opaque `never` error. See [Type Safety](/guide/type-safety#rule-2-wrap-computed-props-and-meta).
:::

Getters are not supported — the core unwraps values with `unref()`.

## What is _not_ reactive

- the `components` map (static per form);
- slot names (parsed once at mount; new slots need a remount);
- the schema object itself if you pass a plain object;
- values inside the model that are not wrapped in a reactive object.

## Next

- [The Schema](/guide/schema) — every field option.
- [Composables & Factory](/guide/composables) — defaults and adapters.
