# Comparison with Other Libraries

`@formlord/schema-form` is intentionally narrower than a full form framework. It is a headless renderer and model binder for teams that already have Vue controls and want to keep their own design system, validation and form state.

This page compares that core with FormVueLate, FormKit Schema in custom-component mode, Vueform and two Vue 3 form generators. The comparison is based on the official documentation and public APIs available on **1 December 2026**. It is an architecture and developer-experience comparison, not a bundle-size or runtime benchmark.

## Where Schema Form is strongest

### 1. Type safety crosses library boundaries

Exporting TypeScript interfaces is not the same as connecting the types of a model, a schema and a component. Schema Form derives each layer from the actual values supplied by the consumer:

| Contract         | What Schema Form checks                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| Schema fields    | Keys and nested dot-paths exist in the model                                                    |
| `component`      | A direct Vue component or a literal key from the form's `components` map                        |
| Field `props`    | Names and values match the props of that field's direct or registered component                 |
| `meta`           | Keys match the application's `FieldMeta` type when `defineMetaType` or `useDefine<T>()` is used |
| Template slots   | Field slot names and aliases come from the schema; `form:*` slots come from the layout          |
| Normalized paths | `SchemaFieldPaths<TSchema>` types validation maps and other path-keyed maps                     |
| Submission       | `@submit` receives the model type                                                               |

The important practical effect is that refactoring a model or a control can produce a compile error in the schema that uses it. A typo does not have to wait until a form is mounted.

These guarantees have precise limits: the suffix after `:` or `::` is not checked against the target component's declared slots, and runtime JSON still needs runtime validation or a type assertion. See [Type Safety](/guide/type-safety) for the complete contract and its escape hatches.

### 2. Ordinary Vue components need almost no adaptation

A control only needs the standard Vue `v-model` contract: `modelValue` and `update:modelValue`. It does not need a library-specific base class, mixin, composable, context object or global registration.

Components can be supplied in two ways:

```ts
useSchemaForm(model, {
  components: {
    text: TextInput, // a local, typed registry
    select: SelectInput,
  },
});

// Or put the component object directly in schema[field].component.
```

The registry is scoped to a form or reusable adapter, while a direct component reference is scoped to a field. An existing model `ref` is used as-is rather than copied into a separate form-state container. This makes the core convenient for integrating an established component library without introducing a second component ecosystem.

### 3. Layout, wrapper and control are independent extension points

Schema Form separates responsibilities that are often packed into a field component:

- **layout** positions fields and owns `form:*` slots;
- **wrapper** adds labels, errors and field-level decoration;
- **control** owns the actual input and its `v-model` contract.

A default wrapper can be selected from the control type, and an individual field can replace or remove its wrapper. Slots can replace the whole field, forward content to a control, forward content to a wrapper, or reposition the rendered control through `field:default`. Several fields can also share one template slot through schema aliases.

This gives the design system control over markup without turning every visual variation into a new schema node type. See [Slots](/guide/slots) for the full grammar and its limitations.

### 4. Reactivity has explicit update boundaries

The core neither deep-watches nor clones the schema. It reads the consumer's reactive objects through Vue's dependency tracking:

- structural schema changes recompute the normalized field list;
- replacing a field's component, wrapper, props or meta affects that field;
- ordinary model, props and meta mutations rerender only the subscribed field.

Individual schema values — including `component`, `wrapper`, `props`, `meta` and `show` — may also be refs or computed refs. Props, meta, model binding and rendered branches use separate computed values, so unchanged work can stay cached. This is an architectural property of the implementation, not a claim that Schema Form wins an unrun performance benchmark. The exact behavior and static parts of the system are documented in [Reactivity](/guide/reactivity).

### 5. The factory preserves application-specific types

`createUseSchemaForm` is intended for building a project- or package-level adapter, not just for registering a component once. It combines:

- package defaults with per-form component and layout overrides;
- a component registry and custom `FieldMeta` type with the `define*` helpers;
- composable `beforeReturn` plugins with typed, intersected return values;
- `extendMeta`, which injects computed field state such as errors or touched flags into wrappers and controls.

As a result, an adapter can expose validation and form-state utilities without making the rendering core depend on them. See [Composables & Factory](/guide/composables) and [Validation](/guide/validation).

### 6. The runtime has a deliberately small responsibility

The package has no runtime dependency other than its Vue peer dependency, and Vue is external to the library build. It ships no controls, CSS, validation engine, expression language or submission client.

This is useful when those choices already exist elsewhere in the application. It also means Schema Form should not be evaluated as a drop-in replacement for an all-in-one framework: its advantage is a narrow integration layer with strong types, not the largest built-in feature list.

## How the alternatives differ

### FormVueLate

[FormVueLate](https://formvuelate.js.org/) is the closest conceptual comparison. Both libraries are headless, accept consumer components, bind those components to a reactive model and support reactive schemas and extension through factories/plugins.

FormVueLate's current 4.x line offers both object and array schemas, local component registration through `SchemaFormFactory`, official lookup and vee-validate plugins, and higher-level pieces such as `SchemaWizard` and `SchemaArray`. Its [SchemaArray](https://formvuelate.js.org/guide/arrays) is particularly relevant if repeatable array rows are required out of the box.

Schema Form's distinguishing strengths are the depth of its **cross-value TypeScript inference**, its built-in wrapper/layout slot model, and its normalization of nested groups into typed dot-paths. Those paths can directly key validation and error maps. FormVueLate also publishes TypeScript types and documents avoiding whole-form updates through its shared model; the difference is not “typed versus untyped” or “reactive versus non-reactive”, but which contracts are derived automatically from the consumer's model and components.

Sources: [SchemaForm](https://formvuelate.js.org/guide/schema-form), [SchemaFormFactory and local components](https://formvuelate.js.org/guide/plugins), [TypeScript support](https://formvuelate.js.org/guide/typescript), [published 4.3.0 declarations](https://unpkg.com/formvuelate@4.3.0/dist/formvuelate.d.ts).

### FormKit Schema (`@formkit/vue`, custom components)

[FormKit Schema](https://formkit.com/essentials/schema) solves a broader problem. Its JSON-serializable nodes can describe HTML, FormKit inputs and arbitrary components, with data references, conditional logic, loops and schema-defined slots. FormKit also provides a substantial input, validation, accessibility and theming ecosystem.

In the custom-component mode compared here, a `$cmp` node names a globally registered component or a component supplied through the `library` prop. Its `props`, `children`, `slots` and event listeners are supplied explicitly as schema data. A plain `$cmp` does not by itself acquire FormKit's form-model aggregation or validation; those features belong to FormKit nodes and inputs. Creating a full FormKit input definition is a different integration mode, where the component is integrated with FormKit's node `context`.

Schema Form is more specialized: a field is associated with a model path, the `v-model` binding is generated automatically, and component props and template slot names can be checked against the actual Vue components and layout. Its schema is a typed Vue-oriented object rather than a portable UI description. Choose FormKit when serialization, schema expressions and the FormKit ecosystem are primary; choose Schema Form when direct Vue component integration and compile-time coupling are primary.

Sources: [Schema components and slots](https://formkit.com/essentials/schema), [current schema types](https://github.com/formkit/formkit/blob/master/packages/core/src/schema.ts), [`FormKitComponentLibrary`](https://formkit.com/api-reference/formkit-vue), [custom inputs](https://formkit.com/essentials/custom-inputs).

### Vueform (`@vueform/vueform`)

[Vueform](https://vueform.com/docs/rendering-forms) is a comprehensive form framework: rendering, built-in elements, nested objects and repeatable lists, validation, conditional behavior, data handling, layouts and theming are part of the product. That can remove much more application code than a headless renderer when those conventions fit the project.

A custom Vueform element is defined with `defineElement` and registered in `vueform.config.js`. Vueform's element API provides integration with its model, validation, classes and `ElementLayout`; custom elements can also expose and forward Vueform slots.

Compared with Vueform 1, Schema Form requires less framework-specific adaptation for an existing `v-model` control and allows a typed registry to be supplied per form or per adapter. Its model ref is used directly, without internal element state plus opt-in synchronization. The model, schema, component props, custom meta and layout slots are inferred as one application-level contract. Vueform is the stronger candidate when its built-in elements and form lifecycle are desired; Schema Form is the smaller alternative when the application already owns those concerns.

::: info Scope: `@vueform/vueform` 1.x
This section compares the current `@vueform/vueform` 1.x package. The separate Vueform 2 alpha (`@vueform/core`) also has a headless architecture, an attachable external model and advanced schema/path typing. It is a different package whose published API is explicitly still subject to change, so it should not be used to generalize either the limitations or the advantages of Vueform 1.
:::

Sources: [rendering forms](https://vueform.com/docs/rendering-forms), [creating and registering elements](https://vueform.com/docs/creating-elements), [configuration](https://vueform.com/docs/configuration), [handling and synchronizing form data](https://vueform.com/docs/handling-form-data), [Vueform 2 announcement](https://vueform.com/news/20260108-announcing-vueform-2-0), [Vueform 2 alpha package notice](https://unpkg.com/@vueform/core@2.0.0-0.15/README.md).

### `@kevinkosterr/vue3-form-generator`

[`@kevinkosterr/vue3-form-generator`](https://kevinkosterr.github.io/vue3-form-generator/) follows the classic form-generator approach: a `fields`/`groups` schema, included field components, validators and optional themes. It also supports nested object fields.

Its documented Composition API integration for a custom field uses library composables such as `useFieldProps`, `useFieldEmits` and `useFormModel`. Custom field components are registered globally and their names must start with `Field`. This is a reasonable way to join that generator's validation and field ecosystem, but it is a different integration contract from dropping an ordinary component into a local map.

Schema Form's advantages here are local registration, the standard `v-model`-only control contract, independent layout/wrapper components and inference of props from each concrete control. The generator is more batteries-included when its built-in fields and validation are what the application needs.

Sources: [getting started](https://kevinkosterr.github.io/vue3-form-generator/guide/introduction/getting-started.html), [custom components](https://kevinkosterr.github.io/vue3-form-generator/guide/customization/custom-components.html), [object fields](https://kevinkosterr.github.io/vue3-form-generator/guide/fields/FieldObject.html).

### `@alekstar79/vue3-form-generator`

[`@alekstar79/vue3-form-generator`](https://github.com/alekstar79/vue3-form-generator) uses a `config` object and a top-level Vue `v-model`. The published 1.1.3 API provides four schema field kinds — `input`, `select`, `checkbox` and `textarea` — together with built-in required/length/pattern validation, conditional fields and scoped styles.

Unlike the Kevin Kosterr generator, version 1.1.3 has no schema-dispatched custom field renderer registry: `FormField` selects among its four built-in rendering branches. Customization is primarily slot-based, including `fields-wrapper`, `header`, `actions` and per-field label/hint/error slots. The package already ships TypeScript declarations, generated slot-name patterns and a `v-model` API, so those features alone are not Schema Form differentiators.

Schema Form's advantage is open field-renderer extensibility: arbitrary direct or locally registered components, props inferred from those components, nested typed model paths and independent layout/wrapper layers. It also requires only Vue, whereas the published Alekstar package declares both Vue and Pinia as peer dependencies. The Alekstar generator is the more immediate choice when its fixed field set, styling and validation already match the desired form.

Sources: [README and demo](https://github.com/alekstar79/vue3-form-generator), [public field types](https://github.com/alekstar79/vue3-form-generator/blob/929a2c1d7f2153cd1494c186afa499de5f0b4c45/src/types/index.ts), [`FormGenerator`](https://github.com/alekstar79/vue3-form-generator/blob/929a2c1d7f2153cd1494c186afa499de5f0b4c45/src/components/FormGenerator.vue), [`FormField`](https://github.com/alekstar79/vue3-form-generator/blob/929a2c1d7f2153cd1494c186afa499de5f0b4c45/src/components/FormField.vue), [published package manifest](https://registry.npmjs.org/@alekstar79/vue3-form-generator/1.1.3).

## Choosing by project constraint

| If the main requirement is…                                                                          | The most natural candidate is…   |
| ---------------------------------------------------------------------------------------------------- | -------------------------------- |
| An existing Vue design system, strict cross-layer TypeScript and explicit rendering extension points | `@formlord/schema-form`          |
| A headless library with object/array schemas, repeatable arrays and wizard support                   | FormVueLate                      |
| Serializable UI schemas, expressions and a large integrated input ecosystem                          | FormKit Schema                   |
| Built-in elements, validation, theming and a complete form lifecycle                                 | Vueform                          |
| A classic `fields` schema with included fields and validators                                        | One of the Vue 3 form generators |

No single row is a universal recommendation. The important distinction is whether the library should **provide the form system** or **connect a form system the application already owns**.
