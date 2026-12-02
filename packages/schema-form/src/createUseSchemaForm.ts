import type { Component, ComputedRef, Ref } from 'vue';
import {
  type createDefineField,
  type createDefineFieldProps,
  type createDefineMeta,
  createDefiners,
  type DefineSchemaFn,
} from './defineSchema';
import type { FormApi } from './formContext';
import type { IFormModel, UnwrapModel } from './model';
import type {
  IFormFieldMeta,
  IFormOptionsComponents,
  NormalizedField,
  SchemaFieldPaths,
} from './schema';
import type { ComponentSlotsOf } from './slots';
import {
  applyPlugins,
  useSchemaForm as coreUseSchemaForm,
  type IntersectPluginReturns,
  type SchemaFormComponentOf,
  toPluginList,
  type UseSchemaFormDefaults,
} from './useSchemaForm';

/**
 * Type-only carrier of field meta for createUseSchemaForm.
 *
 * Returns undefined at runtime: `...defineMetaType<T>()` does not add a key
 * to the defaults object, but adds `__fieldMeta: T` to its type. Use it only
 * via spread in the defaults object.
 */
export const defineMetaType = <TFieldMeta extends IFormFieldMeta>(): {
  readonly __fieldMeta: TFieldMeta;
} => undefined as unknown as { readonly __fieldMeta: TFieldMeta };

/**
 * Meta type from defaults tagged via `...defineMetaType<T>()`.
 * Without the tag — the base IFormFieldMeta.
 */
export type SchemaFormMetaOf<TDefaults> = TDefaults extends {
  readonly __fieldMeta: infer TFieldMeta extends IFormFieldMeta;
}
  ? TFieldMeta
  : IFormFieldMeta;

// === Merging package defaults with user options ============================

/** Layout type from defaults: an optional property, never without layout. */
type LayoutOf<T> = T extends { layout?: infer L } ? L : never;

/**
 * Layout after merge: the user one if set, otherwise the package one.
 * NonNullable removes undefined from the optional property; a missing layout
 * becomes never and falls through to base.
 */
type MergedLayout<TBase, TOverride> = [
  NonNullable<LayoutOf<TOverride>>,
] extends [never]
  ? [NonNullable<LayoutOf<TBase>>] extends [never]
    ? Component
    : NonNullable<LayoutOf<TBase>>
  : NonNullable<LayoutOf<TOverride>>;

/**
 * Slots of the resulting layout after merge. Hoisted to module level so that
 * declaration emit does not inline it into the createUseSchemaForm signature.
 */
export type MergedLayoutSlots<TBase, TOverride> = ComponentSlotsOf<
  MergedLayout<TBase, TOverride>
>;

/** Union of component maps: user components override package ones. */
type MergedComponents<TBase, TOverride> = (TBase extends {
  components: infer BC;
}
  ? BC extends Record<string, any>
    ? BC
    : {}
  : {}) &
  (TOverride extends { components: infer OC }
    ? OC extends Record<string, any>
      ? OC
      : {}
    : {});

/**
 * Defaults after merge: the combined components map and the resulting layout.
 * That is enough for useSchemaForm to infer layout slots itself.
 */
type MergedDefaults<TBase, TOverride> = UseSchemaFormDefaults<
  MergedComponents<TBase, TOverride>,
  MergedLayout<TBase, TOverride>
>;

/**
 * Merges consumer-package defaults with user defaults:
 * components are merged by key (user ones override package ones),
 * layout comes from override, otherwise from base; other fields (wrapper/…)
 * come from override when set.
 */
export const mergeUseSchemaFormOptions = <
  TBase extends UseSchemaFormDefaults<any>,
  TOverride extends UseSchemaFormDefaults<any> = UseSchemaFormDefaults<any>,
>(
  base: TBase,
  override?: TOverride,
): MergedDefaults<TBase, TOverride> => {
  return {
    ...base,
    ...override,
    components: {
      ...base?.components,
      ...override?.components,
    },
  } as unknown as MergedDefaults<TBase, TOverride>;
};

// === Factory ===============================================================

export type UseSchemaBeforeReturnContext<
  TSchema extends Record<string, any> = Record<string, any>,
> = {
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

export type UseSchemaBeforeReturn<
  TOptions = Record<string, any>,
  TReturn extends Record<string, any> = Record<string, any>,
> = <TSchema extends Record<string, any>>(
  options: TOptions | undefined,
  context: UseSchemaBeforeReturnContext<TSchema>,
) => TReturn;

type FactoryResult<TDefaults, TFieldSchemaMeta, TOptions, TReturn> = <
  TModel extends IFormModel | Ref<IFormModel> = IFormModel,
  TOverride extends
    UseSchemaFormDefaults<IFormOptionsComponents> = UseSchemaFormDefaults<
    IFormOptionsComponents,
    never
  >,
>(
  model: TModel,
  options?: TOverride,
) => {
  model: ReturnType<typeof coreUseSchemaForm<TModel, any>>['model'];
  useSchema: <TSchema extends Record<string, any> = Record<string, any>>(
    schema: TSchema,
    schemaOptions?: TOptions,
  ) => {
    SchemaForm: SchemaFormComponentOf<
      TSchema,
      UnwrapModel<TModel>,
      MergedLayoutSlots<TDefaults, TOverride>
    >;
  } & TReturn;
  defineSchema: DefineSchemaFn<
    MergedComponents<TDefaults, TOverride>,
    TFieldSchemaMeta,
    UnwrapModel<TModel>
  >;
  defineField: ReturnType<
    typeof createDefineField<
      MergedComponents<TDefaults, TOverride>,
      TFieldSchemaMeta
    >
  >;
  defineFieldProps: ReturnType<
    typeof createDefineFieldProps<MergedComponents<TDefaults, TOverride>>
  >;
  defineMeta: ReturnType<typeof createDefineMeta<TFieldSchemaMeta>>;
};

// Overloads for contextual typing of single plugin vs array of plugins.
export function createUseSchemaForm<
  TDefaults extends UseSchemaFormDefaults<IFormOptionsComponents>,
  TFieldSchemaMeta = SchemaFormMetaOf<TDefaults>,
  TOptions = Record<string, any>,
  TReturn extends Record<string, any> = Record<string, any>,
>(
  defaults: TDefaults,
  beforeReturn: UseSchemaBeforeReturn<TOptions, TReturn>,
): FactoryResult<TDefaults, TFieldSchemaMeta, TOptions, TReturn>;

export function createUseSchemaForm<
  TDefaults extends UseSchemaFormDefaults<IFormOptionsComponents>,
  TFieldSchemaMeta = SchemaFormMetaOf<TDefaults>,
  TOptions = Record<string, any>,
  TPlugins extends readonly UseSchemaBeforeReturn<
    TOptions,
    any
  >[] = readonly UseSchemaBeforeReturn<TOptions, any>[],
>(
  defaults: TDefaults,
  beforeReturn: TPlugins,
): FactoryResult<
  TDefaults,
  TFieldSchemaMeta,
  TOptions,
  IntersectPluginReturns<TPlugins>
>;

export function createUseSchemaForm<
  TDefaults extends UseSchemaFormDefaults<IFormOptionsComponents>,
  TFieldSchemaMeta = SchemaFormMetaOf<TDefaults>,
  TOptions = Record<string, any>,
  TBeforeReturn = any,
>(defaults: TDefaults, beforeReturn: TBeforeReturn): any {
  return function useSchemaForm<
    TModel extends IFormModel | Ref<IFormModel> = IFormModel,
    TOverride extends
      UseSchemaFormDefaults<IFormOptionsComponents> = UseSchemaFormDefaults<
      IFormOptionsComponents,
      never
    >,
  >(model: TModel, options?: TOverride) {
    const mergedDefaults = mergeUseSchemaFormOptions(defaults, options);

    const core = coreUseSchemaForm<
      TModel,
      ReturnType<typeof mergeUseSchemaFormOptions<TDefaults, TOverride>>
    >(model, mergedDefaults);
    const { model: baseModel, useSchema: baseUseSchema } = core;

    const { defineSchema, defineField, defineFieldProps, defineMeta } =
      createDefiners<
        MergedComponents<TDefaults, TOverride>,
        TFieldSchemaMeta,
        UnwrapModel<TModel>
      >();

    const plugins = toPluginList(beforeReturn) as readonly ((
      ...args: any[]
    ) => any)[];

    const useSchema = <
      TSchema extends Record<string, any> = Record<string, any>,
    >(
      schema: TSchema,
      schemaOptions?: TOptions,
    ): any => {
      const result = baseUseSchema(
        schema,
        ({ extendMeta, normalizedSchema, model, form }) =>
          applyPlugins(plugins, schemaOptions, {
            extendMeta,
            normalizedSchema,
            model,
            form,
          }),
      );
      return result;
    };

    return {
      model: baseModel,
      useSchema,
      defineSchema,
      defineField,
      defineFieldProps,
      defineMeta,
    };
  };
}
