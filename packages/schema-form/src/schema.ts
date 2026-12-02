import type { Component, Ref } from 'vue';
import { unref } from 'vue';

/**
 * Schema values may be Refs/ComputedRefs: when read from a deeply reactive
 * schema Vue unwraps them automatically; from shallow schemas they are
 * unwrapped via unref() in SchemaForm/SchemaFormField.
 */
export type SchemaValue<T> = T | Ref<T>;

/**
 * Unwraps Ref/ComputedRef to the inner value (for schema types).
 */
export type UnwrapSchemaValue<T> = T extends { value: infer V } ? V : T;

export type IsAny<T> = 0 extends 1 & T ? true : false;

export interface IFormFieldMeta extends Record<string, unknown> {
  label?: string | null;
  /** Whether to append a required marker to the label. */
  required?: boolean;
}

/**
 * Map of form components by string keys.
 *
 * A string in IFormFieldSchema.component is resolved through this hash
 * (see createComponentResolver in formContext.ts).
 */
export interface IFormOptionsComponents extends Record<string, Component> {}

/**
 * Shared part of a control: meta/props/wrapper/slots/show —
 * everything except `component` and `schema`.
 *
 * Kept separate so type helpers do not run `Omit` over the
 * `IFormFieldSchema` union (Omit is not distributive and would merge the
 * branches).
 */
export interface IFormFieldBaseSchema {
  meta?: SchemaValue<IFormFieldMeta>;
  /**
   * Control props: field validators are the state owner's contract
   * (schema[field].props); the core does not read them.
   */
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  props?: SchemaValue<Record<string, any>>;
  wrapper?: SchemaValue<Component>;
  /**
   * Forwarding slots into the field component via aliases: the key is the
   * slot name of the field component, the value is the SchemaForm slot name
   * in the user's template. Lets several fields share one template slot
   * (replaces the `(a|b)::slot` group syntax removed because of the
   * combinatorial type explosion).
   *
   * Type checking: the template slot name is inferred into FormSlots, so
   * `<template #alias>` is checked strictly (a typo is an error). The reverse
   * check ("the value points to a slot actually declared in the template")
   * is unavailable to TS: the type is inferred from schema.slots values
   * themselves (a cycle), so a dangling alias is a silent no-op.
   */
  slots?: SchemaValue<Record<string, string>>;
  show?: SchemaValue<boolean>;
}

/**
 * Regular control field: rendered by component/wrapper.
 *
 * `schema?: never` — mutually exclusive with a group field: one object cannot
 * declare both `component` and `schema`.
 */
export interface IFormFieldControlSchema extends IFormFieldBaseSchema {
  /**
   * Field component:
   *  - Component — used as is;
   *  - string — a key in the static UseSchemaFormOptions.components hash;
   *    if the key is missing, the string is passed to :is as is (native tag /
   *    global component);
   *  - Ref/ComputedRef of any of the above — unwrapped on read.
   */
  component?: SchemaValue<Component | string>;
  schema?: never;
}

/**
 * Group field: a container for a nested schema, not rendered itself.
 *
 * `schema` is incompatible with the other schema fields (component/meta/props/…):
 * they are all declared as `never`, so an object literal with `schema` and,
 * for example, `meta` will not pass type checking. At runtime, however, extra
 * keys are ignored whenever `schema` is present (protection against any/casts).
 */
export interface IFormFieldGroupSchema {
  /**
   * Nested schema.
   *
   * The core flattens the tree: nested-schema fields become root-level fields
   * with dot paths (`user.address.city`), and the model is bound by the same
   * paths (`model.user.address.city`).
   *
   * Ref/ComputedRef is unwrapped on read; a reactive object is also allowed.
   * Root field names must not contain a dot — it is the path separator.
   */
  schema: SchemaValue<IFormSchema>;
  component?: never;
  meta?: never;
  props?: never;
  wrapper?: never;
  slots?: never;
  show?: never;
}

/**
 * Schema of a single field — a union of two mutually exclusive shapes:
 *  - control (`component`), without `schema`;
 *  - group (`schema`), without the other schema fields.
 *
 * Mutual exclusion is checked on object literals: `schema` is declared
 * `never` in a control, the other fields are `never` in a group.
 */
export type IFormFieldSchema = IFormFieldControlSchema | IFormFieldGroupSchema;

export type IFormSchema = Record<string, IFormFieldSchema>;

/**
 * Normalized schema field: a pair `[dot path, original schema object]`.
 *
 * `fieldSchema` is the same object stored in the schema (no copies), so
 * L2/L3 point subscriptions (`component`/`meta`/`props` of a specific field)
 * are preserved.
 *
 * TField is the path type: string by default (runtime normalization), but
 * useSchema types normalizedSchema with literal paths of its schema
 * (SchemaFieldPaths<TSchema>) — consumers infer keys of their mirrored maps
 * from them.
 */
export type NormalizedField<TField extends string = string> = [
  /** Field path from the schema root: `user.address.city`. */
  model: TField,
  fieldSchema: IFormFieldSchema,
];

/** A value is a schema object (not null, not an array). */
const isSchemaObject = (value: unknown): value is IFormSchema =>
  value != null && typeof value === 'object' && !Array.isArray(value);

/**
 * Flattens the schema tree into a flat list of fields with dot paths from the root.
 *
 * A field with `schema` is a group: it is not rendered itself, its other
 * fields (component/meta/props/show/slots/…) are ignored, and nested fields
 * are lifted to the root level with the path prefix:
 *
 * ```
 * { user: { schema: { address: { schema: { city: {...} } } } } }
 *   → [['user.address.city', {...}]]
 * ```
 *
 * Only valid fields are returned (object, not array). `show` is not checked
 * here: visibility is not part of normalization; SchemaFormField applies it.
 *
 * The function reads keys at every level and `schema` of every group, so a
 * computed wrapper subscribes to the tree structure (L1).
 */
export const flattenSchema = (
  schema: IFormSchema,
  prefix = '',
  result: NormalizedField[] = [],
): NormalizedField[] => {
  for (const key in schema) {
    const fieldSchema: unknown = schema[key];
    if (!isSchemaObject(fieldSchema)) continue;

    const typedFieldSchema = fieldSchema as IFormFieldSchema;
    const field = prefix ? `${prefix}.${key}` : key;
    const nestedCandidate = unref(typedFieldSchema.schema);
    const nested = isSchemaObject(nestedCandidate)
      ? nestedCandidate
      : undefined;

    if (nested) {
      flattenSchema(nested, field, result);
      continue;
    }

    // A normalized field is a tuple `[dot path, original schema object]`.
    // The schema object is not copied: L2/L3 point subscriptions are preserved.
    result.push([field, typedFieldSchema]);
  }

  return result;
};

/**
 * Type mirror of flattenSchema: a flat list of field paths of the normalized
 * schema (normalizedSchema). Top-level keys and leaf dot paths
 * (`user.address.city`); group fields (`schema`) do not appear themselves —
 * they expand into nested paths. Ref/ComputedRef of a nested schema is
 * unwrapped; if its content is invisible to the type, any path under the group
 * is allowed (`${K}.${string}`).
 *
 * Consumers use this as keys for maps mirrored from the normalized
 * schema (for example, a validation map in a consumer adapter).
 */
export type SchemaFieldPaths<TSchema> =
  IsAny<TSchema> extends true
    ? string
    : TSchema extends Record<string, unknown>
      ? {
          [K in keyof TSchema & string]: TSchema[K] extends {
            schema: infer TNested;
          }
            ? UnwrapSchemaValue<TNested> extends Record<string, unknown>
              ? `${K}.${SchemaFieldPaths<UnwrapSchemaValue<TNested>>}`
              : `${K}.${string}`
            : K;
        }[keyof TSchema & string]
      : never;

export type FormProps<T extends IFormSchema = IFormSchema> = {
  /**
   * Schema — required for a standalone SchemaForm. Omitted in the
   * useSchemaForm facade: the schema comes from the composable context.
   */
  schema?: T;
  disabled?: boolean;
  readonly?: boolean;
};
