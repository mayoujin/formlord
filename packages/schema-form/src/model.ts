import type { Ref } from 'vue';
import type { IFormFieldControlSchema, IsAny } from './schema';

/**
 * Form model: an arbitrary object with fields.
 */
// biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
export interface IFormModel extends Record<string, any> {}

/**
 * Unwraps a model Ref to the model object: useSchemaForm/useDefine accept
 * `TModel | Ref<TModel>`, while definers and the submit emit are typed by
 * the unwrapped model.
 */
export type UnwrapModel<T extends IFormModel | Ref<IFormModel>> =
  T extends Ref<infer V>
    ? V extends IFormModel
      ? V
      : IFormModel
    : T extends IFormModel
      ? T
      : IFormModel;

/**
 * Model value at a dot path. A missing/non-object intermediate node yields
 * undefined (the model is only read here).
 */
export const getModelValueByPath = (
  model: IFormModel,
  path: string,
): unknown => {
  let current: any = model;

  for (const segment of path.split('.')) {
    if (current == null || typeof current !== 'object') return undefined;
    current = current[segment];
  }

  return current;
};

/**
 * Writes a model value at a dot path. Missing intermediate objects are
 * created on the fly: the model may start empty while a nested-schema field
 * writes `user.address.city`.
 *
 * A path without a dot is a regular root-key write.
 */
export const setModelValueByPath = (
  model: IFormModel,
  path: string,
  value: unknown,
): void => {
  const segments = path.split('.');
  const lastIndex = segments.length - 1;
  let current: Record<string, any> = model;

  for (let index = 0; index < lastIndex; index++) {
    const segment = segments[index] as string;
    const next = current[segment];

    if (next == null || typeof next !== 'object') {
      current[segment] = {};
    }

    current = current[segment];
  }

  current[segments[lastIndex]!] = value;
};

// === Model paths (type-level) ==============================================

/**
 * All model paths (top-level keys and dot paths such as `account.username`)
 * that schema fields can bind to.
 */
export type Paths<T> = T extends (infer _U)[]
  ? never
  : T extends Record<string, unknown>
    ? {
        [K in keyof T & string]: T[K] extends (infer _U)[]
          ? K
          : T[K] extends Record<string, unknown>
            ? K | `${K}.${Paths<T[K]>}`
            : K;
      }[keyof T & string]
    : never;

export type PathExists<
  T,
  P extends string,
> = P extends `${infer Head}.${infer Rest}`
  ? Head extends keyof T
    ? T[Head] extends Record<string, unknown>
      ? PathExists<T[Head], Rest>
      : false
    : false
  : P extends keyof T
    ? true
    : false;

export type PathValue<
  T,
  P extends string,
> = P extends `${infer Head}.${infer Rest}`
  ? Head extends keyof T
    ? PathValue<T[Head], Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never;

/**
 * Schema field type allowed for model value `T`:
 *  - for an object — a control or a group with a nested schema for the model;
 *  - for a primitive — a control.
 */
export type SchemaFieldForModel<T> =
  T extends Record<string, unknown>
    ? IFormFieldControlSchema | { schema: SchemaForModel<T> }
    : IFormFieldControlSchema;

/**
 * Schema structure allowed for the model: schema keys are model paths, and
 * object values may use a nested schema for the model.
 *
 * Used via `satisfies SchemaForModel<Model>` inside `defineSchema` so the IDE
 * suggests model keys and highlights invalid ones.
 */
export type SchemaForModel<TModel> = {
  [P in Paths<TModel>]?: SchemaFieldForModel<PathValue<TModel, P>>;
};

/**
 * Schema keys validation against the model: every key (including group keys
 * and dot paths) must exist in the model. Validation is disabled for
 * any/unknown models.
 */
export type ModelKeysValidation<TSchema, TModel> =
  IsAny<TModel> extends true
    ? TSchema
    : unknown extends TModel
      ? TSchema
      : TModel extends Record<string, unknown>
        ? TSchema extends Record<string, unknown>
          ? {
              [K in keyof TSchema]: K extends string
                ? PathExists<TModel, K> extends true
                  ? TSchema[K] extends { schema: infer TNested }
                    ? TNested extends Ref<any>
                      ? TSchema[K]
                      : TNested extends Record<string, unknown>
                        ? {
                            schema: ModelKeysValidation<
                              TNested,
                              PathValue<TModel, K>
                            >;
                          }
                        : TSchema[K]
                    : TSchema[K]
                  : never
                : TSchema[K];
            }
          : TSchema
        : TSchema;
