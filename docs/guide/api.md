# API Reference

Everything below is exported from the package root:

```ts
import { ... } from '@formlord/schema-form';
```

Deep imports are not part of the public contract.

## Runtime exports

| Export                | Signature                             | Description                                                        |
| --------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| `SchemaForm`          | component                             | Renders a schema through a layout. Usually taken from `useSchema`. |
| `useSchemaForm`       | `(model, defaults?) => Facade`        | Core facade: creates the model and form context.                   |
| `createUseSchemaForm` | `(defaults, beforeReturn) => Factory` | Builds a reusable adapter with defaults and plugins.               |
| `defineLayout`        | `<TSlots>(component) => { layout }`   | Types and marks raw a layout component.                            |
| `defineMetaType`      | `<TMeta>() => undefined`              | Type-only meta token for the factory.                              |

`defineSchema`, `defineField`, `defineFieldProps` and `defineMeta` are **not** top-level exports. They are returned by `useDefine()` and by the factory.

::: warning `defineSchema` is not optional
Use `defineSchema` for every schema. Without it, string `component` keys widen to `string`, `props` falls back to `any`, and model keys are not validated. For computed `props` / `meta`, wrap the object in `defineFieldProps<'component'>` / `defineMeta`. See [Type Safety](/guide/type-safety).
:::

## `useSchemaForm`

```ts
const { model, form, useSchema, useDefine } = useSchemaForm(model, defaults?);
```

| Return      | Type                                             | Description                                                     |
| ----------- | ------------------------------------------------ | --------------------------------------------------------------- |
| `model`     | `Ref<TModel>`                                    | The form model. A plain object is wrapped; a ref is used as-is. |
| `form`      | `FormApi`                                        | `submit()` and `onFieldBlur()`.                                 |
| `useSchema` | `(schema, beforeReturn?) => { SchemaForm, ... }` | Normalizes a schema and provides the context.                   |
| `useDefine` | `<TMeta?>() => Definers`                         | Returns the four type helpers.                                  |

Must be called synchronously inside `setup()`.

### `UseSchemaFormDefaults`

```ts
type UseSchemaFormDefaults<
  TComponents extends Record<string, any> = Record<string, any>,
  TLayout extends Component = Component,
> = Omit<UseSchemaFormOptions, 'components' | 'layout'> & {
  components?: TComponents;
  layout?: TLayout;
};
```

### `UseSchemaFormOptions`

```ts
type UseSchemaFormOptions = {
  layout?: Component;
  components?: Record<string, Component>;
  wrapper?: (component: IFormFieldSchema['component']) => Component | null;
};
```

- `layout` renders the field slots. Without it, fields are not rendered.
- `components` is a static map for string `component` values.
- `wrapper` returns a wrapper component or `null` for no wrapper.

## `useSchema`

```ts
const { SchemaForm, ...pluginResults } = useSchema(schema, beforeReturn?);
```

| Argument       | Type                              | Description                              |
| -------------- | --------------------------------- | ---------------------------------------- |
| `schema`       | `IFormSchema \| Ref<IFormSchema>` | A non-empty schema. Empty objects throw. |
| `beforeReturn` | `Function \| Function[]`          | Optional plugins.                        |

Each plugin receives the context and returns an object that is merged into the result.

### `UseSchemaBeforeReturnContext`

```ts
type UseSchemaBeforeReturnContext<TSchema> = {
  normalizedSchema: ComputedRef<NormalizedField<SchemaFieldPaths<TSchema>>[]>;
  model: Ref<IFormModel>;
  form: FormApi;
  extendMeta: <TAdditional>(
    resolver: (
      fieldName: string,
      fieldMeta: IFormFieldMeta,
    ) => IFormFieldMeta & TAdditional,
  ) => void;
};
```

### `UseSchemaBeforeReturn`

```ts
type UseSchemaBeforeReturn<
  TOptions = Record<string, any>,
  TReturn = Record<string, any>,
> = <TSchema extends Record<string, any>>(
  options: TOptions | undefined,
  context: UseSchemaBeforeReturnContext<TSchema>,
) => TReturn;
```

This is the factory plugin signature. The core `useSchema` plugin receives only the context.

## `createUseSchemaForm`

```ts
const useAppForm = createUseSchemaForm(defaults, beforeReturn);
const form = useAppForm(model, overrides?);
```

The returned factory provides:

| Member                              | Description                                                  |
| ----------------------------------- | ------------------------------------------------------------ |
| `model`                             | The model ref.                                               |
| `useSchema(schema, schemaOptions?)` | Normalizes the schema and runs plugins with `schemaOptions`. |
| `defineSchema`                      | Type helper bound to the merged components and model.        |
| `defineField`                       | Type helper for one field.                                   |
| `defineFieldProps`                  | Type helper for a props object.                              |
| `defineMeta`                        | Type helper for a meta object.                               |

Defaults are merged as follows:

- `components`: merged by key, per-call keys win;
- `layout`: per-call value, otherwise the package default;
- other options: per-call value when provided.

## `FormApi`

```ts
type FormApi = {
  submit: () => void;
  onFieldBlur: (handler: (field: string) => void) => void;
};
```

`submit()` triggers the `submit` emit. It does not validate.

## `FormProps`

```ts
type FormProps<TSchema extends IFormSchema = IFormSchema> = {
  schema?: TSchema;
  disabled?: boolean;
  readonly?: boolean;
};
```

The schema prop is optional when the schema comes from `useSchema`.

## Schema types

### `IFormSchema`

```ts
type IFormSchema = Record<string, IFormFieldSchema>;
```

Keys are paths: `'user.name'` is a valid key and binds to `model.user.name`, the same as a nested group. See [Dot-path keys](/guide/schema#dot-path-keys).

### `IFormFieldSchema`

```ts
type IFormFieldSchema = IFormFieldControlSchema | IFormFieldGroupSchema;
```

A union of a control field and a group field. Do not extend it as an interface; use `IFormFieldBaseSchema` for shared keys.

### `IFormFieldBaseSchema`

```ts
interface IFormFieldBaseSchema {
  meta?: SchemaValue<IFormFieldMeta>;
  props?: SchemaValue<Record<string, any>>;
  wrapper?: SchemaValue<Component>;
  slots?: SchemaValue<Record<string, string>>;
  show?: SchemaValue<boolean>;
}
```

### `IFormFieldControlSchema`

```ts
interface IFormFieldControlSchema extends IFormFieldBaseSchema {
  component?: SchemaValue<Component | string>;
  schema?: never;
}
```

### `IFormFieldGroupSchema`

```ts
interface IFormFieldGroupSchema {
  schema: SchemaValue<IFormSchema>;
  component?: never;
  meta?: never;
  props?: never;
  wrapper?: never;
  slots?: never;
  show?: never;
}
```

### `IFormFieldMeta`

```ts
interface IFormFieldMeta extends Record<string, unknown> {
  label?: string | null;
  required?: boolean;
}
```

## Utility types

| Type                        | Definition / meaning                                   |
| --------------------------- | ------------------------------------------------------ |
| `SchemaValue<T>`            | `T \| Ref<T>` — any schema value that may be computed. |
| `NormalizedField<TField>`   | `[model: TField, fieldSchema: IFormFieldSchema]`.      |
| `SchemaFieldPaths<TSchema>` | Flat union of field paths, groups excluded.            |
| `IFormModel`                | `Record<string, any>`.                                 |
| `IFormOptionsComponents`    | `Record<string, Component>`.                           |

## Component and slot types

| Type                                                   | Meaning                                        |
| ------------------------------------------------------ | ---------------------------------------------- |
| `SchemaFormComponentOf<TSchema, TModel, TLayoutSlots>` | The typed `SchemaForm` component.              |
| `FormSlots<TSchema, TFormKeys>`                        | Slot names derived from the schema and layout. |
| `ComponentSlotsOf<C>`                                  | Extracts the slots of a component.             |
| `SlottedComponent<TSlots>`                             | A component narrowed to specific slots.        |
| `SchemaFormMetaOf<TDefaults>`                          | Meta type extracted from `defineMetaType`.     |

## Emits and slots

`SchemaForm` emits:

| Event    | Payload  | Description                                      |
| -------- | -------- | ------------------------------------------------ |
| `submit` | `TModel` | The current model value.                         |
| `cancel` | —        | Declared in the type; the core does not emit it. |

Slot names:

| Pattern         | Target                                  |
| --------------- | --------------------------------------- |
| `field`         | Whole field replacement                 |
| `field::slot`   | Control slot                            |
| `field:slot`    | Wrapper slot                            |
| `field:default` | Wrapper default slot                    |
| `form:slot`     | Layout slot                             |
| alias           | Control slot declared in `schema.slots` |

## Next

- [TypeScript](/guide/typescript) — inference details.
- [Getting Started](/guide/) — a complete example.
