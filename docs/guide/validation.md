# Validation

Schema Form has **no validation engine**. `form.submit()` and the `submit` event only move data; they never check it. This is deliberate: validation libraries, error formats and UX rules vary too much to belong in a headless core.

There are two common ways to add validation.

## Option 1 — validate in the submit handler

For small forms, validate when the user submits:

```vue
<script setup lang="ts">
import { z } from 'zod';
import { useSchemaForm } from '@formlord/schema-form';

const { model, useSchema } = useSchemaForm({ email: '' }, defaults);
const { SchemaForm } = useSchema(schema);

const error = ref<string | null>(null);

function onSubmit() {
  const result = z.string().email().safeParse(model.value.email);
  error.value = result.success ? null : result.error.issues[0]?.message ?? 'Invalid';
  if (!error.value) {
    // send model.value
  }
}
</script>

<template>
    <SchemaForm @submit="onSubmit">
        <template #form:after>
            <button type="submit">Save</button>
        </template>
    </SchemaForm>
</template>
```

This keeps validation entirely outside the form core. The downside is that errors are not available per field while the user types.

## Option 2 — a `beforeReturn` plugin

For field-level state, use the plugin context. `extendMeta` injects per-field data into every wrapper and control, and `form.onFieldBlur` gives you a place to mark fields as touched.

```ts
// useValidation.ts
import { computed, ref } from 'vue';
import type { Ref } from 'vue';
import type { ZodType } from 'zod';

type Validations = Record<string, readonly ZodType[]>;

const get = (source: Record<string, any>, path: string) =>
  path.split('.').reduce<any>((value, key) => value?.[key], source);

export function useValidation(
  model: Ref<Record<string, any>>,
  fields: Ref<string[]>,
  validations: Validations,
) {
  const errors = ref<Record<string, string | null>>({});
  const touched = ref<Record<string, boolean>>({});

  function validateField(name: string) {
    for (const rule of validations[name] ?? []) {
      const result = rule.safeParse(get(model.value, name));
      if (!result.success) {
        return result.error.issues[0]?.message ?? 'Invalid value';
      }
    }
    return null;
  }

  function touch(name: string) {
    touched.value[name] = true;
    errors.value[name] = validateField(name);
  }

  function validate() {
    let valid = true;
    for (const name of fields.value) {
      errors.value[name] = validateField(name);
      if (errors.value[name]) valid = false;
    }
    return valid;
  }

  return { errors, touched, touch, validate, validateField };
}
```

Then wire it into `useSchema`:

```ts
const validations = {
  email: [z.string().email('Enter a valid e-mail')],
  'user.age': [z.number().int().min(18, 'Must be 18 or older')],
};

const { SchemaForm, validation } = useSchema(
  schema,
  ({ normalizedSchema, model, form, extendMeta }) => {
    const fields = computed(() => normalizedSchema.value.map(([path]) => path));
    const validation = useValidation(model, fields, validations);

    form.onFieldBlur((name) => validation.touch(name));

    extendMeta((name, meta) => ({
      ...meta,
      touched: validation.touched.value[name] ?? false,
      error: validation.errors.value[name] ?? null,
    }));

    return { validation };
  },
);

function onSubmit() {
  if (validation.validate()) {
    // send model.value
  }
}
```

Now every wrapper and control receives `error` and `touched` through `meta`. A wrapper can render them:

```vue
<script setup lang="ts">
defineProps<{
  label?: string | null;
  error?: string | null;
  touched?: boolean;
}>();
</script>

<template>
    <label>
        <span v-if="label">{{ label }}</span>
        <slot />
        <small v-if="touched && error">{{ error }}</small>
    </label>
</template>
```

::: tip Validation rules live outside the schema
The core never reads validation rules. If you keep them in `schema[field].props`, that is a contract between you and your control — the core only forwards props. Keeping a separate map keyed by field path (as above) is usually cleaner, and `normalizedSchema` gives you the exact list of paths.
:::

## Building a validation adapter

A typical adapter built on top of the core follows this pattern with
**vee-validate + Zod**:

- a composable owns state and validation, and returns `state`, `field(name)` and `form`;
- `extendMeta` injects `FieldState` (`valid`, `touched`, `dirty`, `error`, `loading`) into every field;
- a wrapper component renders labels, hints and errors;
- `createUseSchemaForm` is configured once with controls, layout, wrapper and a `FieldMeta` type.

Its API can look like this:

```ts
const { model, useSchema } = useSchemaForm({ email: '' });

const { SchemaForm, form, field } = useSchema(schema, {
  validations: {
    email: [z.string().email('Enter a valid e-mail')],
  },
});

form.touch();
await form.validate();
form.reset();
field('email').setError('Already taken');
```

Use this as a reference when building your own adapter. The core does not ship
or depend on any validation library.

## Next

- [Composables & Factory](/guide/composables) — `beforeReturn`, `extendMeta`, `createUseSchemaForm`.
- [API Reference](/guide/api) — exact signatures.
