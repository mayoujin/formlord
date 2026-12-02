import type { Component, ComponentInstance, Ref } from 'vue';
import type {
  IFormModel,
  ModelKeysValidation,
  SchemaForModel,
  UnwrapModel,
} from './model';
import type {
  IFormFieldBaseSchema,
  IFormFieldMeta,
  IFormFieldSchema,
  IFormOptionsComponents,
  IFormSchema,
  SchemaValue,
  UnwrapSchemaValue,
} from './schema';

// === UI control type inference =============================================

/**
 * Extracts UI control props from a component type (Component / async component /
 * Ref). For string keys returns any (resolved through the components map
 * separately, see ComponentForField).
 *
 * defineAsyncComponent keeps its props: Vue infers them from the loader
 * (() => import('./InputField.vue') → DefineComponent<Props>), so
 * FormComponent.INPUT and markRaw(FormComponent.INPUT) are fully typed.
 */
export type ComponentPropsOf<C> = C extends string
  ? // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
    any
  : ComponentInstance<UnwrapSchemaValue<C>>['$props'];

/**
 * Resolves a field component (Component / string key / Ref) to a concrete
 * component, taking the components map into account for string keys.
 *
 * A string key must be a literal: `component: 'email'`, not `component: string`.
 * In a plain object the literal widens to string, so declare the schema via
 * defineSchema() (the const generic preserves literals) or with `as const`.
 */
export type ComponentForField<
  TField,
  TComponents extends IFormOptionsComponents = IFormOptionsComponents,
> =
  UnwrapSchemaValue<
    // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
    TField extends { component: infer C } ? C : any
  > extends infer C
    ? C extends string
      ? C extends keyof TComponents
        ? TComponents[C]
        : // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
          any
      : C
    : // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
      any;

/**
 * UI control props matching the field component. This is the "type inferred
 * from the control's Props": for a direct component — its defineProps, for a
 * string key — the component from the components map.
 */
export type PropsForField<
  TField,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
> = ComponentPropsOf<ComponentForField<TField, TComponents>>;

/**
 * Contextual props type of a field when declaring a schema.
 *
 * The component is a separate defineSchema generic, so TS infers props from the
 * adjacent component and the IDE suggests keys right in the object literal
 * (partial: the schema specifies only a subset of control props).
 *
 * `ref` is allowed separately: in the schema it receives the field instance and
 * does not have to match the ref signature from the component Props.
 */
export type FieldPropsInput<
  TComponent,
  TComponents extends IFormOptionsComponents = IFormOptionsComponents,
> = Partial<
  Omit<PropsForField<{ component: TComponent }, TComponents>, 'ref' | 'field'>
> & {
  ref?: unknown;
};

/** props value in the defineSchema result: Ref is preserved (reactive will unwrap it). */
type FieldPropsOutputValue<
  TProps,
  TComponent,
  TComponents extends IFormOptionsComponents,
> =
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TProps extends Ref<any>
    ? Ref<FieldPropsInput<TComponent, TComponents>>
    : FieldPropsInput<TComponent, TComponents>;

/**
 * Field props in the defineSchema result: the type is inferred from the field
 * component, so `schema.<field>.props.` suggests all control props even when
 * only some of them are specified in the schema.
 *
 * Props optionality is preserved (if a field declares props, they stay
 * required); Ref values (ComputedRef) are preserved until reactive().
 */
export type FieldPropsOutput<
  TField,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
> = TField extends { props: infer P }
  ? {
      props: FieldPropsOutputValue<
        P,
        ComponentForField<TField, TComponents>,
        TComponents
      >;
    }
  : TField extends { props?: infer P }
    ? {
        props?: FieldPropsOutputValue<
          P,
          ComponentForField<TField, TComponents>,
          TComponents
        >;
      }
    : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
      {};

/**
 * Schema returned by defineSchema: all fields as in the literal, but props are
 * typed by the real UI control (see FieldPropsOutput).
 *
 * component comes from the separate TComponentMap: in the object literal it is
 * inferred through a reverse mapped type (needed for the contextual props
 * type), so it may be absent from TSchema.
 */
type InferField<
  TField,
  TComponent,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any>,
> = Omit<TField, 'props' | 'component'> & {
  component: TComponent;
} & FieldPropsOutput<TField & { component: TComponent }, TComponents>;

/**
 * Components map of a nested schema, inferred from its own fields: needed to
 * recursively type props at every level (before mapping `component` into the
 * resulting type). Group fields have no component — they get unknown
 * (unused: a group is not rendered).
 */
type ComponentMapOf<TSchema> = {
  [K in keyof TSchema]: TSchema[K] extends { component: infer C } ? C : unknown;
};

/**
 * One field of the resulting schema:
 *  - group (`schema` set) — only `schema` gets into the resulting type, the
 *    nested schema is recursively typed by its own components (other group
 *    fields are forbidden by the type and dropped);
 *  - regular field — the usual component/props inference by control.
 */
type InferSchemaEntry<
  TField,
  TComponent,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any>,
> = TField extends { schema: infer TNested }
  ? {
      schema: TNested extends Record<string, unknown>
        ? InferSchema<TNested, ComponentMapOf<TNested>, TComponents>
        : TNested;
    }
  : InferField<TField, TComponent, TComponents>;

export type InferSchema<
  TSchema extends Record<string, unknown>,
  TComponentMap extends Record<string, unknown>,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
> = {
  [K in keyof TSchema]: InferSchemaEntry<
    TSchema[K],
    K extends keyof TComponentMap ? TComponentMap[K] : unknown,
    TComponents
  >;
};

// === Schema validation at declaration ======================================

/**
 * Field props validation: if props is set, its keys and values must be
 * compatible with the props of the resolved UI control. Otherwise props
 * becomes never, which causes a type error where the schema is passed.
 */
export type FieldPropsValidation<
  TField,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
> = TField extends { props: infer Q }
  ? keyof Omit<UnwrapSchemaValue<Q>, 'ref'> extends keyof PropsForField<
      TField,
      TComponents
    >
    ? Omit<UnwrapSchemaValue<Q>, 'ref'> extends Omit<
        PropsForField<TField, TComponents>,
        'ref'
      >
      ? Q
      : never
    : never
  : unknown;

/**
 * Field-level validation: if component/props/meta are set, validates them,
 * otherwise an empty object (does not impose required fields).
 */
export type FieldValidation<
  TField,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
  TFieldSchemaMeta = IFormFieldMeta,
> = (TField extends { component: unknown }
  ? { component: SchemaValue<Component | string> }
  : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
    {}) &
  (TField extends { props: unknown }
    ? { props: FieldPropsValidation<TField, TComponents> }
    : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
      {}) &
  (TField extends { meta: infer M }
    ? {
        meta: {
          [K in keyof UnwrapSchemaValue<M>]: K extends keyof TFieldSchemaMeta
            ? UnwrapSchemaValue<M>[K]
            : never;
        };
      }
    : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
      {});

/**
 * Whole-schema validation: every field is checked against the props of its
 * UI control (taking the components map into account).
 *
 * Group fields (`schema` set) are validated recursively at the next level;
 * Ref/ComputedRef of a nested schema is skipped — its content is invisible to
 * the type.
 */
export type SchemaValidation<
  TSchema,
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
  TFieldSchemaMeta = IFormFieldMeta,
> = {
  [K in keyof TSchema]: TSchema[K] extends { schema: infer TNested }
    ? // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
      TNested extends Ref<any>
      ? // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
        {}
      : TNested extends Record<string, unknown>
        ? {
            schema: SchemaValidation<TNested, TComponents, TFieldSchemaMeta>;
          }
        : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
          {}
    : FieldValidation<TSchema[K], TComponents, TFieldSchemaMeta>;
};

// === defineSchema and define* helpers ======================================

/**
 * defineSchema function type: accepts a schema (with the model inferred from
 * the closed default type) or a model as the first argument (the model type is
 * inferred from it) and a schema as the second, applying schema validations
 * through the inferred model type.
 */
export interface DefineSchemaFn<
  TDefaultComponents extends IFormOptionsComponents = IFormOptionsComponents,
  TFieldSchemaMeta = IFormFieldMeta,
  TModel = any,
> {
  <
    const TComponentMap extends Record<string, unknown>,
    const TSchema extends {
      [K in keyof TComponentMap]: Omit<IFormFieldBaseSchema, 'props'> & {
        component?: unknown;
        schema?: unknown;
        props?: unknown;
      };
    } & Record<string, unknown>,
  >(
    schema: TSchema &
      SchemaValidation<TSchema, TDefaultComponents, TFieldSchemaMeta> &
      SchemaForModel<TModel> &
      ModelKeysValidation<TSchema, TModel> & {
        [K in keyof TComponentMap]:
          | {
              component: TComponentMap[K] &
                SchemaValue<Component | (keyof TDefaultComponents & string)>;
              props?: SchemaValue<
                FieldPropsInput<TComponentMap[K], TDefaultComponents>
              >;
              schema?: never;
            }
          | {
              schema: TComponentMap[K] & SchemaValue<IFormSchema>;
              component?: never;
              meta?: never;
              props?: never;
              wrapper?: never;
              slots?: never;
              show?: never;
            };
      },
  ): InferSchema<TSchema, TComponentMap, TDefaultComponents>;

  <
    const TModelArg extends IFormModel | Ref<IFormModel>,
    const TComponentMap extends Record<string, unknown>,
    const TSchema extends {
      [K in keyof TComponentMap]: Omit<IFormFieldBaseSchema, 'props'> & {
        component?: unknown;
        schema?: unknown;
        props?: unknown;
      };
    } & Record<string, unknown>,
  >(
    model: TModelArg,
    schema: TSchema &
      SchemaValidation<TSchema, TDefaultComponents, TFieldSchemaMeta> &
      SchemaForModel<UnwrapModel<TModelArg>> &
      ModelKeysValidation<TSchema, UnwrapModel<TModelArg>> & {
        [K in keyof TComponentMap]:
          | {
              component: TComponentMap[K] &
                SchemaValue<Component | (keyof TDefaultComponents & string)>;
              props?: SchemaValue<
                FieldPropsInput<TComponentMap[K], TDefaultComponents>
              >;
              schema?: never;
            }
          | {
              schema: TComponentMap[K] & SchemaValue<IFormSchema>;
              component?: never;
              meta?: never;
              props?: never;
              wrapper?: never;
              slots?: never;
              show?: never;
            };
      },
  ): InferSchema<TSchema, TComponentMap, TDefaultComponents>;
}

export type FieldDefinition<
  TComponent,
  TComponents extends Record<string, any> = {},
  TFieldSchemaMeta = IFormFieldMeta,
> = Omit<IFormFieldBaseSchema, 'props' | 'slots' | 'meta'> & {
  props?: SchemaValue<FieldPropsInput<TComponent, TComponents>>;
  meta?: SchemaValue<
    [TFieldSchemaMeta] extends [never] ? IFormFieldMeta : TFieldSchemaMeta
  >;
};

export type FieldSchema<
  TComponent,
  TSlotMap extends IFormFieldSchema['slots'],
  TComponents extends Record<string, any> = {},
> = { component: TComponent; slots?: TSlotMap } & FieldDefinition<
  TComponent,
  TComponents
>;

export const createDefineField = <
  TDefaultComponents extends Record<string, any> = {},
  TFieldSchemaMeta = IFormFieldMeta,
>() => {
  return <
    const C extends SchemaValue<
      Component | (keyof TDefaultComponents & string)
    >,
    const S extends IFormFieldSchema['slots'] = IFormFieldSchema['slots'],
  >(
    component: C,
    definition?: FieldDefinition<C, TDefaultComponents, TFieldSchemaMeta> & {
      slots?: S;
    },
  ): FieldSchema<C, S, TDefaultComponents> => {
    return { component, ...(definition ?? {}) } as FieldSchema<
      C,
      S,
      TDefaultComponents
    >;
  };
};

export const createDefineFieldProps = <
  TDefaultComponents extends IFormOptionsComponents = {},
>() => {
  return <
    const C extends SchemaValue<
      Component | (keyof TDefaultComponents & string)
    > = any,
    TComponents extends IFormOptionsComponents = {},
  >(
    props: FieldPropsInput<C, TDefaultComponents & TComponents>,
  ): FieldPropsInput<C, TDefaultComponents & TComponents> => {
    return props;
  };
};

export const createDefineMeta = <TFieldSchemaMeta = never>() => {
  return <const C = any>(
    meta: [TFieldSchemaMeta] extends [never]
      ? IFormFieldMeta
      : TFieldSchemaMeta,
  ): [TFieldSchemaMeta] extends [never] ? IFormFieldMeta : TFieldSchemaMeta => {
    return meta;
  };
};

export const createDefineSchema = <
  // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
  TDefaultComponents extends IFormOptionsComponents = {},
  TFieldSchemaMeta = IFormFieldMeta,
>() => {
  const defineSchema = (...args: unknown[]) =>
    args.length <= 1 ? args[0] : args[1];
  return defineSchema as unknown as DefineSchemaFn<
    TDefaultComponents,
    TFieldSchemaMeta
  >;
};

/**
 * Assembles the whole set of definers for one pair of types (components map,
 * field meta) and a model. The single assembly point: both the core
 * (useDefine) and the factory (createUseSchemaForm) take the quartet from
 * here instead of building it their own way.
 */
export const createDefiners = <
  // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
  TComponents extends IFormOptionsComponents = {},
  TFieldSchemaMeta = IFormFieldMeta,
  TModel = any,
>() => ({
  defineSchema: createDefineSchema<
    TComponents,
    TFieldSchemaMeta
  >() as unknown as DefineSchemaFn<TComponents, TFieldSchemaMeta, TModel>,
  defineField: createDefineField<TComponents, TFieldSchemaMeta>(),
  defineFieldProps: createDefineFieldProps<TComponents>(),
  defineMeta: createDefineMeta<TFieldSchemaMeta>(),
});
