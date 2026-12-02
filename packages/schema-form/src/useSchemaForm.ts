import {
  type Component,
  type ComputedRef,
  computed,
  type DefineSetupFnComponent,
  getCurrentInstance,
  isRef,
  provide,
  type Ref,
  ref,
  type SlotsType,
  unref,
} from 'vue';
import { createDefiners, type SchemaValidation } from './defineSchema';
import {
  FORM_META_RESOLVER_KEY,
  FORM_SCHEMA_KEY,
  type FormApi,
  type FormMetaResolver,
  type UseSchemaFormOptions,
  useProvideFormContext,
} from './formContext';
import type {
  IFormModel,
  ModelKeysValidation,
  SchemaForModel,
  UnwrapModel,
} from './model';
import SchemaFormComponent from './SchemaForm.vue';
import {
  type FormProps,
  flattenSchema,
  type IFormFieldMeta,
  type IFormFieldSchema,
  type IFormOptionsComponents,
  type IFormSchema,
  type NormalizedField,
  type SchemaFieldPaths,
  type SchemaValue,
} from './schema';
import type { ComponentSlotsOf, FormSlots } from './slots';

export type SchemaFormComponentOf<
  TSchema extends IFormSchema = IFormSchema,
  TModel extends IFormModel = IFormModel,
  TLayoutSlots = {},
> = DefineSetupFnComponent<
  Omit<FormProps<TSchema>, 'schema'>,
  { submit: [value: TModel]; cancel: [] },
  SlotsType<FormSlots<TSchema, TLayoutSlots>>
>;

export type { FormApi } from './formContext';

export type UseSchemaFormDefaults<
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  TComponents extends Record<string, any> = Record<string, any>,
  TLayout extends Component = Component,
> = Omit<UseSchemaFormOptions, 'components' | 'layout'> & {
  components?: TComponents;
  layout?: TLayout;
};

type LayoutSlotsOf<TDefaults> = TDefaults extends { layout?: infer L }
  ? NonNullable<L> extends Component
    ? ComponentSlotsOf<NonNullable<L>>
    : {}
  : {};

type DefaultComponentsOf<TDefaults> = TDefaults extends { components?: infer C }
  ? NonNullable<C>
  : {};

/**
 * Intersection of plugin (beforeReturn) results: one plugin — its result,
 * an array — the union. Used by both the core and the factory: only the plugin
 * signature differs.
 */
export type IntersectPluginReturns<T extends readonly any[]> =
  T extends readonly [infer Head, ...infer Tail]
    ? (Head extends (...args: any[]) => infer R ? R : {}) &
        IntersectPluginReturns<Tail & readonly any[]>
    : T extends readonly (infer F)[]
      ? F extends (...args: any[]) => infer R
        ? R
        : {}
      : {};

/**
 * Coerces beforeReturn to a plugin array: the factory and the core accept
 * either a single function or an array.
 */
export const toPluginList = <TPlugin>(
  value: TPlugin | readonly TPlugin[] | undefined,
): readonly TPlugin[] =>
  value == null
    ? []
    : Array.isArray(value)
      ? (value as readonly TPlugin[])
      : [value as TPlugin];

/**
 * Runs plugins in order and merges their object results into one object
 * (the last plugin wins per key).
 */
export const applyPlugins = (
  plugins: readonly ((...args: any[]) => any)[],
  ...args: any[]
): Record<string, any> => {
  const merged: Record<string, any> = {};
  for (const plugin of plugins) {
    const result = plugin(...args);
    if (result && typeof result === 'object') Object.assign(merged, result);
  }
  return merged;
};

export const useSchemaForm = <
  TModel extends IFormModel | Ref<IFormModel>,
  TDefaults extends
    UseSchemaFormDefaults<IFormOptionsComponents> = UseSchemaFormDefaults<IFormOptionsComponents>,
>(
  modelInitial: TModel,
  defaults?: TDefaults,
) => {
  type Unwrapped = UnwrapModel<TModel>;

  if (!getCurrentInstance()) {
    console.warn(
      '[schema-form]: useSchemaForm() must be called inside setup().',
    );
  }

  const modelRef = (
    isRef(modelInitial)
      ? (modelInitial as Ref<Unwrapped>)
      : ref((modelInitial ?? {}) as Unwrapped)
  ) as Ref<Unwrapped>;

  const _defaults = (defaults ?? {}) as UseSchemaFormDefaults<
    DefaultComponentsOf<TDefaults>
  >;

  const { form } = useProvideFormContext({
    model: modelRef,
    options: _defaults as UseSchemaFormOptions,
  });

  type CoreContext<TSchema> = {
    normalizedSchema: ComputedRef<NormalizedField<SchemaFieldPaths<TSchema>>[]>;
    model: Ref<Unwrapped>;
    form: FormApi;
    extendMeta: <TAdditional>(
      resolver: (
        fieldName: string,
        fieldMeta: IFormFieldMeta,
      ) => IFormFieldMeta & TAdditional,
    ) => void;
  };

  type UseSchemaOverloads = {
    <
      TSchema extends IFormSchema &
        SchemaForModel<Unwrapped> &
        Partial<Record<keyof Unwrapped & string, IFormFieldSchema>> = any,
      TReturn extends Record<string, any> = {},
    >(
      schema:
        | TSchema
        | SchemaValue<
            TSchema &
              SchemaValidation<TSchema, DefaultComponentsOf<TDefaults>> &
              SchemaForModel<Unwrapped> &
              ModelKeysValidation<TSchema, Unwrapped>
          >,
      beforeReturn?: (context: CoreContext<TSchema>) => TReturn,
    ): {
      SchemaForm: SchemaFormComponentOf<
        TSchema,
        Unwrapped,
        LayoutSlotsOf<TDefaults>
      >;
    } & TReturn;
    <
      TSchema extends IFormSchema &
        SchemaForModel<Unwrapped> &
        Partial<Record<keyof Unwrapped & string, IFormFieldSchema>> = any,
      TPlugins extends readonly ((
        context: CoreContext<TSchema>,
      ) => any)[] = readonly ((context: CoreContext<TSchema>) => any)[],
    >(
      schema:
        | TSchema
        | SchemaValue<
            TSchema &
              SchemaValidation<TSchema, DefaultComponentsOf<TDefaults>> &
              SchemaForModel<Unwrapped> &
              ModelKeysValidation<TSchema, Unwrapped>
          >,
      beforeReturn: TPlugins,
    ): {
      SchemaForm: SchemaFormComponentOf<
        TSchema,
        Unwrapped,
        LayoutSlotsOf<TDefaults>
      >;
    } & IntersectPluginReturns<TPlugins>;
  };

  const useSchemaImpl = (schema: any, beforeReturn?: any): any => {
    if (!getCurrentInstance()) {
      console.warn('[schema-form]: useSchema() must be called inside setup().');
    }

    const resolvedSchema = unref(schema);
    if (
      resolvedSchema == null ||
      typeof resolvedSchema !== 'object' ||
      Array.isArray(resolvedSchema) ||
      Object.keys(resolvedSchema as Record<string, unknown>).length === 0
    ) {
      throw new Error(
        '[schema-form]: useSchema schema must be a non-empty object',
      );
    }

    const normalizedSchema = computed(
      () =>
        flattenSchema(unref(schema) as IFormSchema) as NormalizedField<
          SchemaFieldPaths<any>
        >[],
    );

    let metaResolver: FormMetaResolver | undefined;
    const extendMeta = <TAdditional>(
      resolver: (
        fieldName: string,
        fieldMeta: IFormFieldMeta,
      ) => IFormFieldMeta & TAdditional,
    ): void => {
      const previous = metaResolver;
      metaResolver = ((fieldName: string, fieldMeta: IFormFieldMeta) => {
        const baseMeta = previous ? previous(fieldName, fieldMeta) : fieldMeta;
        return resolver(fieldName, baseMeta) as unknown as IFormFieldMeta;
      }) as FormMetaResolver;
    };

    const rest = applyPlugins(toPluginList(beforeReturn), {
      normalizedSchema,
      model: modelRef,
      form,
      extendMeta,
    });

    provide(FORM_META_RESOLVER_KEY, metaResolver);
    provide(FORM_SCHEMA_KEY, normalizedSchema);

    return {
      ...rest,
      SchemaForm: SchemaFormComponent as unknown as SchemaFormComponentOf<
        any,
        Unwrapped,
        LayoutSlotsOf<TDefaults>
      >,
    } as any;
  };

  const useSchema = useSchemaImpl as unknown as UseSchemaOverloads;

  const useDefine = <TFieldSchemaMeta = IFormFieldMeta>() =>
    createDefiners<
      DefaultComponentsOf<TDefaults>,
      TFieldSchemaMeta,
      Unwrapped
    >();

  return {
    model: modelRef,
    form,
    useSchema,
    useDefine,
  };
};
