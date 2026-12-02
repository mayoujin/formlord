import type {
  Component,
  DefineComponent,
  InjectionKey,
  Ref,
  SetupContext,
  Slot,
  SlotsType,
} from 'vue';
import { markRaw, unref } from 'vue';
import type {
  IFormFieldSchema,
  IFormSchema,
  NormalizedField,
  UnwrapSchemaValue,
} from './schema';

// === SchemaForm slot types ==================================================

// Strict names of slots forwarded into a field: the name before `::` must be
// a schema key, the suffix after `::` is arbitrary. Format: `key::any`
// (single only). The group syntax `(a|b)::x` was removed: each arity k added
// N^k combinations of string literals (13 fields × arity 5 ≈ 370 000 keys),
// which made vue-tsc fail with "RangeError: Map maximum size exceeded".
// Binding several fields to one template slot is done via IFormFieldSchema.slots
// (aliases, see SchemaAliasSlots).
/**
 * Schema keys that actually render (controls), without groups: a group has a
 * `schema` field, so it is excluded from the slot list.
 */
type SchemaControlKeys<T extends IFormSchema> = {
  [K in keyof T & string]: T[K] extends { schema: unknown } ? never : K;
}[keyof T & string];

/** Reverse union → intersection folding (for merging field aliases). */
type UnionToIntersection<U> = (
  U extends unknown
    ? (arg: U) => void
    : never
) extends (arg: infer I) => void
  ? I
  : never;

/** Unwraps SchemaValue (Ref) of schema.slots to Record<string, string>. */
type SlotsRecordOf<F> = F extends { slots?: infer S }
  ? S extends Ref<Record<string, string>>
    ? Record<string, string>
    : S extends Record<string, string>
      ? S
      : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
        {}
  : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
    {};

/**
 * Alias slots: names of template slots referenced by schema[field].slots
 * values. Inferred from the schema, so `<template #alias>` in the template is
 * checked strictly against this set (a typo is an error). The tree is walked
 * recursively (up to 8 levels): aliases of nested-schema fields must also be
 * declared in the template.
 *
 * The check "the value references a slot actually declared in the template"
 * is unavailable to TS (the type is inferred from schema.slots values
 * themselves — a cycle), so a dangling alias is a silent no-op.
 *
 * Note: branches without slots must yield `{}`, not unknown —
 * `X | unknown` collapses to unknown and kills UnionToIntersection.
 */
type NestedSchemaOfField<F> = F extends { schema?: infer S }
  ? UnwrapSchemaValue<S>
  : never;

type AliasSlotsTree<
  T,
  TDepth extends readonly unknown[] = [],
> = TDepth['length'] extends 8
  ? // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
    {}
  : UnionToIntersection<
      {
        [K in keyof T & string]:
          | (SlotsRecordOf<T[K]> extends Record<string, string>
              ? {
                  [N in keyof SlotsRecordOf<T[K]> as SlotsRecordOf<T[K]>[N] &
                    string]: () => unknown;
                }
              : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
                {})
          // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
          | (NestedSchemaOfField<T[K]> extends Record<string, any>
              ? AliasSlotsTree<NestedSchemaOfField<T[K]>, [...TDepth, unknown]>
              : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
                {});
      }[keyof T & string]
    >;

type SchemaAliasSlots<T extends Record<string, IFormFieldSchema>> =
  AliasSlotsTree<T>;

/** Extracts a component's slot type (SFC with <script setup> and functional). */
export type ComponentSlotsOf<C> = C extends new (
  // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
  ...args: any
) => { $slots: infer S }
  ? NonNullable<S>
  : C extends (
        // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
        props: any,
        // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
        ctx: { slots: infer S; attrs: any; emit: any },
        // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
        ...args: any
        // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
      ) => any
    ? NonNullable<S>
    : // biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
      {};

/**
 * Component with typed slots: used to cast a layout component so that
 * `ComponentSlotsOf` returns exact slot names instead of an index signature.
 */
export type SlottedComponent<TSlots extends Record<string, any>> =
  DefineComponent<
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    string,
    {},
    {},
    {},
    SlotsType<TSlots>
  >;

/** Coerces TFormKeys (keys or a ready slot type) to a slot type. */
type CoerceSlots<X> = X extends string
  ? // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
    { [K in X]: (...args: any[]) => unknown }
  : X extends readonly (infer K)[]
    ? // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
      { [P in K & string]: (...args: any[]) => unknown }
    : X;

// biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
type FormSlotsBase<T extends IFormSchema, TFormKeys = {}> =
  // Layout slots come from the layout component itself (via TFormKeys,
  // which is inferred from `options.layout` / `ComponentSlotsOf<layout>`),
  // not hardcoded here: a consumer can override the layout with its own
  // `form:*` slots, and their names must be typed from the component.
  CoerceSlots<TFormKeys> & {
    // slot overriding the render of each schema field (controls only,
    // groups excluded — they are not rendered)
    [K in SchemaControlKeys<T>]: (props: {
      // biome-ignore lint/suspicious/noExplicitAny: library code: loose type required for generic inference over arbitrary user data
      props: Record<string, any>;
      schema: T[K];
    }) => unknown;
  } & {
    // control slots: `field::slotName` (double colon) → slot `slotName`
    [K in SchemaControlKeys<T> as `${K & string}::${string}`]: (
      props?: Record<string, unknown>,
    ) => unknown;
  } & {
    // wrapper slots: `field:slotName` (single colon) → slot `slotName`
    [K in SchemaControlKeys<T> as `${K & string}:${string}`]: (
      props?: Record<string, unknown>,
    ) => unknown;
  } & SchemaAliasSlots<T>;

// Collapse the intersection into a single object type: this improves
// IDE/Volar autocomplete and slot-name checking.
// biome-ignore lint/complexity/noBannedTypes: library code: empty default for an optional generic parameter
export type FormSlots<T extends IFormSchema, TFormKeys = {}> = {
  [K in keyof FormSlotsBase<T, TFormKeys>]: FormSlotsBase<T, TFormKeys>[K];
};

/**
 * Casts a layout component to a type with exact slots.
 *
 * `ComponentSlotsOf<typeof FormLayout>` for an SFC returns
 * `Readonly<InternalSlots> & ...` with an index signature; `SlottedComponent`
 * keeps only declared slots, so `form:*` names are checked strictly.
 */
export const defineLayout = <TSlots extends Record<string, any>>(
  component: Component,
): {
  layout: SlottedComponent<TSlots>;
} => ({ layout: markRaw(component) as unknown as SlottedComponent<TSlots> });

// === Form slot parsing =====================================================

/** Ready slots of one field: `[destination slot name, form slot]`. */
type FieldSlotEntries = Array<[string, Slot]>;

/** Slots grouped by field name. */
type FieldSlots = Record<string, FieldSlotEntries>;

// Shared empty array: a field without slots does not allocate a new one per render.
const EMPTY_SLOTS: FieldSlotEntries = [];

/** Field slots parsed in SchemaForm (provided at the SchemaForm level). */
export type FormFieldSlots = {
  innerSlotsOf: (field: string) => Array<[string, Slot]>;
  wrapperSlotsOf: (field: string) => Array<[string, Slot]>;
};

export const FORM_FIELD_SLOTS_KEY: InjectionKey<FormFieldSlots> =
  Symbol('FormFieldSlots');

/**
 * SchemaForm slot logic: parses form slot names and forwards them into the
 * field component and the wrapper.
 *
 * Slots of the form `field::slotName` (field component slots) and
 * `field:slotName` (wrapper slots), grouped by field name:
 * slots = { 'username::prefix': ... }
 *   → { username: [['prefix', slotFn]], ... }
 * The group syntax `(a|b)::x` was removed (combinatorial type explosion) —
 * multiple binding goes through schema.slots, see innerSlotsOf.
 *
 * Parsing runs once when the composable is created, in a single pass over
 * slots: layoutSlots, fieldSlots and fieldWrapperSlots are filled together.
 * The slots object is not
 * reactive (Vue mutates it on parent re-renders without dependency triggers),
 * so the former reactiveComputed had no dependencies and cached the result
 * forever — same behavior, but without @vueuse/core.
 * The limitation is shared with layoutSlots in SchemaForm: dynamically added
 * slots are picked up only on remount.
 *
 * Slots arrive as a parameter (not via inject): useFormSlots is called from
 * the setup of the same SchemaForm that owns the slots, and inject sees only
 * parent provides — a component's own provide is unavailable to it.
 *
 * The only external dependency is normalizedSchema (read for schema[field].slots
 * aliases); the read stays at the consumption site, so schema subscriptions
 * do not change.
 */
export const useFormSlots = (
  normalizedSchema: Ref<NormalizedField[]>,
  slots: SetupContext['slots'] = {},
) => {
  // --- slot name parsing ------------------------------------------------------
  // All three collections are filled in one pass over slots:
  //  - `form:*`    → layoutSlots (layout service slots);
  //  - `field::x`  → fieldSlots (field component slots);
  //  - `field:x`   → fieldWrapperSlots (schema.wrapper slots).
  // The form slot is resolved immediately: intermediate [from, to] pairs are
  // not needed.
  //
  // `form:*` is checked first: such names go to the layout only.
  // `field:default` is supported and goes to the wrapper as the `default`
  // slot (replaces the automatically inserted field control). The list syntax
  // `(a|b):slot` is not supported.
  const layoutSlots: string[] = [];
  const fieldSlots: FieldSlots = {};
  const fieldWrapperSlots: FieldSlots = {};

  const processFieldSlot = (sourceSlotName: string, slotFn: Slot) => {
    for (const delimiter of ['::', ':']) {
      const [fieldName, targetSlotName] = sourceSlotName.split(delimiter);
      if (fieldName && targetSlotName) {
        const target = delimiter === '::' ? fieldSlots : fieldWrapperSlots;
        target[fieldName] ??= [];
        target[fieldName].push([targetSlotName, slotFn]);
        break;
      }
    }
  };

  // for-in: no key array allocation; null/undefined slots are a no-op.
  for (const sourceSlotName in slots) {
    if (sourceSlotName.startsWith('form:')) {
      layoutSlots.push(sourceSlotName);
      continue;
    }

    const slotFn = slots[sourceSlotName];
    if (slotFn == null) continue;

    processFieldSlot(sourceSlotName, slotFn);
  }

  // --- access by field ----------------------------------------------------------
  // Array of [to, slotFn] pairs, where to is the field component slot name
  // (e.g. `prefix`) and slotFn is the form slot (e.g. `username::prefix`).
  // An array, not a record: order and duplicates are preserved, and the
  // consumer builds the slots object in one pass — without an intermediate
  // record.
  //
  // For a field without aliases a pre-built array is returned (read-only!);
  // with aliases, a copy with the added pairs is returned.
  const innerSlotsOf = (field: string): FieldSlotEntries => {
    // Aliases from the schema: schema[field].slots = { componentSlot: templateSlotName }.
    // The field is looked up by dot path: for a nested schema the field name is
    // `user.name`, while the schema object lives inside `schema` groups. Reading
    // slots here subscribes to mapping changes (schema reactivity level 1–2).
    // Several fields may reference one template slot — that is how content is
    // shared.
    const mappedSlots = unref(
      normalizedSchema.value.find(([model]) => model === field)?.[1].slots as
        | Record<string, string>
        | Ref<Record<string, string>>
        | undefined,
    );

    const baseSlots = fieldSlots[field] ?? EMPTY_SLOTS;
    let result: FieldSlotEntries | undefined;

    // for-in: no pair array allocation; null/undefined — no-op.
    for (const to in mappedSlots) {
      const slotFn = slots[mappedSlots[to]];
      if (slotFn == null) continue;
      if (result == null) result = [...baseSlots];
      result.push([to, slotFn]);
    }

    return result ?? baseSlots;
  };

  // Slots forwarded into schema.wrapper: a pre-built array of [to, slotFn]
  // pairs (including `default` — it replaces the field control).
  const wrapperSlotsOf = (field: string): FieldSlotEntries =>
    fieldWrapperSlots[field] ?? EMPTY_SLOTS;

  return {
    layoutSlots,
    /** Field component slots `[to, slotFn][]`: `field::slotName` + schema[field].slots aliases. */
    innerSlotsOf,
    /** schema.wrapper slots `[to, slotFn][]`: `field:slotName` (including `default`). */
    wrapperSlotsOf,
  };
};
