import {
  type Component,
  type ComputedRef,
  type InjectionKey,
  inject,
  isRef,
  type MaybeRefOrGetter,
  provide,
  type Ref,
  ref,
  unref,
} from 'vue';
import type { IFormModel } from './model';
import type {
  IFormFieldMeta,
  IFormFieldSchema,
  IFormOptionsComponents,
  NormalizedField,
} from './schema';

/**
 * Form options: static layout/components/wrapper. Passed to
 * useSchemaForm/createUseSchemaForm and turned into context resolvers —
 * functions, not the options themselves, go into provide.
 */
export type UseSchemaFormOptions = {
  layout?: Component;
  /**
   * Static hash of components by string keys: a string in
   * IFormFieldSchema.component is resolved through it. The hash is not
   * reactive; values should be wrapped in markRaw (defineAsyncComponent is
   * already fine).
   *
   * The hash does not go into the context (provide): it is captured by the
   * schema.component resolver (see FormComponentResolver); fields get only
   * the resolution, not the hash itself.
   */
  components?: IFormOptionsComponents;
  /**
   * Default wrapper for fields without schema.wrapper: receives the value of
   * IFormFieldSchema.component (Component or a hash key string; Ref is
   * unwrapped before the call) and returns the wrapper component or null —
   * then the field is rendered with no wrapper at all. For example: checkbox
   * and radio controls that do not need the label layout of other controls.
   */
  wrapper?: (component: IFormFieldSchema['component']) => Component | null;
};

// === Triggers and resolvers =================================================

export type UnknownCallback = (...args: unknown[]) => void;

/**
 * Minimal dependency-free event hook. The only event is submit:
 * SchemaForm subscribes to the trigger and performs the submit (emit).
 * Validation and other actions (touch/untouch/reset/validate) are the state
 * owner's responsibility; the core never calls them.
 */
export type FormTrigger<T extends UnknownCallback = UnknownCallback> = {
  on: (handler: T) => void;
  trigger: (...args: unknown[]) => void;
};

export type FormAction = UnknownCallback;

export const createHook = <T extends UnknownCallback>(): FormTrigger<T> => {
  const handlers: T[] = [];
  return {
    on: (handler: T) => {
      handlers.push(handler);
    },
    trigger: (...args: unknown[]) => {
      for (const handler of handlers) handler(...args);
    },
  };
};

/**
 * IFormFieldSchema.component resolver: the components hash is captured in the closure.
 */
export type FormComponentResolver = (
  value: IFormFieldSchema['component'],
) => Component | string | undefined;

/**
 * Field wrapper resolver: UseSchemaFormOptions.wrapper applied to the
 * schema.component value (Ref is unwrapped before the call); null means the
 * field has no wrapper.
 */
export type FormWrapperResolver = (
  component: IFormFieldSchema['component'],
) => Component | null;

/**
 * Field meta resolver type: receives the field name and the current meta from
 * the schema, returns extended meta (for example, with merged field state).
 */
export type FormMetaResolver = (
  fieldName: string,
  meta: IFormFieldMeta,
) => IFormFieldMeta;

/**
 * schema.component resolver: a string is a key in the static
 * options.components hash; if the key is missing, the string is returned as
 * is (:is resolves a native tag/global component itself). Non-strings
 * (Component / Ref) are returned as is; Ref is unwrapped — reading subscribes
 * the caller's render effect.
 *
 * Pure function: the hash is static (not reactive), so the resolver is created
 * once per form.
 */
export const createComponentResolver =
  (components?: UseSchemaFormOptions['components']): FormComponentResolver =>
  (value) => {
    const resolved = unref(value);
    return typeof resolved === 'string'
      ? (components?.[resolved] ?? resolved)
      : resolved;
  };

export const createWrapperResolver =
  (wrapper?: UseSchemaFormOptions['wrapper']): FormWrapperResolver =>
  (component) =>
    wrapper?.(unref(component)) ?? null;

// === Form and context ======================================================

/**
 * Form context: submit triggers + option resolvers. The options themselves
 * (components/layout/wrapper) are not part of the context.
 */
export type FormConfig = {
  layout: MaybeRefOrGetter<string | Component> | undefined;
  resolveComponent: FormComponentResolver;
  resolveWrapper: FormWrapperResolver;
  resolveMeta?: FormMetaResolver;
  wrapSubmit: (fn: (model: Record<string, unknown>) => void) => () => void;
  onFieldBlur: (field: string) => void;
};

/** Form-level API (useSchemaForm().form). */
export type FormApi = {
  /**
   * Triggers the SchemaForm submit: the component emits "submit" with the
   * model value. Validation is the state owner's responsibility (the @submit
   * handler).
   */
  submit: FormAction;
  onFieldBlur: (fn: (field: string) => void) => void;
};

export const FORM_META_RESOLVER_KEY: InjectionKey<
  FormMetaResolver | undefined
> = Symbol('FormMetaResolver');
export const FORM_MODEL_KEY: InjectionKey<IFormModel> = Symbol('FormModel');

/** Form option resolvers: components/layout/wrapper are not exposed in the context. */
export const FORM_CONFIG_KEY: InjectionKey<FormConfig> = Symbol('FormConfig');
/** Schema source: the normalized field list (NormalizedField[]). */
export const FORM_SCHEMA_KEY: InjectionKey<ComputedRef<NormalizedField[]>> =
  Symbol('FormSchema');

/**
 * Creates the submit hook, the form API and the blur trigger for the state owner.
 */
export const createFormApi = <TModel extends IFormModel>(
  model: Ref<TModel>,
): {
  form: FormApi;
  wrapSubmit: (fn: (model: TModel) => void) => FormAction;
  onFieldBlur: FormTrigger['trigger'];
} => {
  const submitHook = createHook();
  const wrapSubmit = (fn: (model: TModel) => void) => {
    const onSubmit = () => {
      fn(model.value);
    };
    submitHook.on(onSubmit);
    return onSubmit;
  };

  const fieldBlurHook = createHook();
  const form: FormApi = {
    submit: submitHook.trigger,
    onFieldBlur: fieldBlurHook.on as FormApi['onFieldBlur'],
  };

  return {
    form,
    wrapSubmit,
    onFieldBlur: fieldBlurHook.trigger,
  };
};

/**
 * Sets up the form: provides the context (model + option resolvers),
 * creates submit triggers and returns the form API.
 */
export const useProvideFormContext = <
  TModel extends IFormModel = IFormModel,
>(params: {
  model: TModel | Ref<TModel>;
  options?: UseSchemaFormOptions;
}): {
  form: FormApi;
  model: Ref<TModel>;
} => {
  const { model, options } = params;

  const modelRef = (
    isRef(model) ? (model as Ref<TModel>) : ref((model ?? {}) as TModel)
  ) as Ref<TModel>;

  provide(FORM_MODEL_KEY, modelRef as Ref<IFormModel>);

  const { form, wrapSubmit, onFieldBlur } = createFormApi(modelRef);
  const { components, wrapper, layout } = options ?? {};

  provide(FORM_CONFIG_KEY, {
    layout,
    resolveComponent: createComponentResolver(components),
    resolveWrapper: createWrapperResolver(wrapper),
    wrapSubmit,
    onFieldBlur,
  });

  return { form, model: modelRef };
};

export const injectFormModel = <T extends Ref<IFormModel>>(): T =>
  inject(FORM_MODEL_KEY as InjectionKey<T>, ref({}) as T);

/**
 * Form schema source: injected from useSchemaForm (a computed over the option);
 * null means SchemaForm is used standalone (the schema comes from the prop).
 */
export const injectFormSchema = (): ComputedRef<NormalizedField[]> | null =>
  inject(FORM_SCHEMA_KEY) ?? null;

export const injectFormConfig = (): FormConfig =>
  inject(FORM_CONFIG_KEY, {} as FormConfig);
