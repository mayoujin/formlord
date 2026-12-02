<script lang="ts">
import {
    type Component,
    // biome-ignore lint/correctness/noUnusedImports: used in <script setup>
    Fragment,
    h,
    resolveDynamicComponent,
    type Slot,
} from 'vue';

/**
 * Single render point of a field branch: `:is` resolution (string → component/
 * native tag), slot forwarding with `$field`, and the h() call.
 *
 * Pure function (module scope): everything mutable arrives as parameters —
 * the component and props are already read in the SchemaFormField render
 * effect (via the branch computeds below), so subscriptions do not shift.
 * defaultSlot is the default content of the wrapper (the field control); a
 * control/slot has none.
 */
// biome-ignore lint/correctness/noUnusedVariables: renderProxy is consumed by <script setup> in the same SFC
const renderProxy = (
    field: string,
    component: Component | string | null | undefined,
    props: Record<string, unknown>,
    forwardedSlots: Array<[string, Slot]> = [],
    defaultSlot?: Slot,
) => {
    // Form slots → target component slots: the target slot binds are
    // forwarded into the user's slot plus $field (with schema.slots aliases,
    // one template slot serves several fields).
    // The slot is called directly, as renderSlot does: an h() wrapper around
    // the slot is not needed — the target component already calls it with
    // binds.
    const children: Record<string, Slot> = {};

    for (const [to, fn] of forwardedSlots) {
        children[to] = (binds: Record<string, unknown>) =>
            fn({ ...binds, $field: field });
    }

    if (defaultSlot) children.default = defaultSlot;

    // resolveDynamicComponent narrows to VNodeTypes (Text/Comment/Fragment),
    // while h() with props/children expects Component | string — cast at one point.
    return h(
        resolveDynamicComponent(component) as Component | string,
        props,
        children,
    );
};
</script>

<script setup lang="ts">
import { computed, inject, unref } from 'vue';
import {
    FORM_META_RESOLVER_KEY,
    injectFormConfig,
    injectFormModel,
} from './formContext';
import { getModelValueByPath, setModelValueByPath } from './model';
import type { IFormFieldSchema } from './schema';
import { FORM_FIELD_SLOTS_KEY, type FormFieldSlots } from './slots';

const {
    /** Field name in the schema. */
    field,
    /** Original field schema object (no copies). */
    schema,
    /** Form-level flags — applied to every field (form-level wins). */
    disabled,
    readonly,
    /**
     * User field render slot (`#username`).
     * undefined — render by schema (wrapper + component).
     */
    slotFn,
} = defineProps<{
    /** Field name in the schema. */
    field: string;
    /** Original field schema object (no copies). */
    schema: IFormFieldSchema;
    /** Form-level flags — applied to every field (form-level wins). */
    disabled?: boolean;
    readonly?: boolean;
    /**
     * User field render slot (`#username`).
     * undefined — render by schema (wrapper + component).
     */
    slotFn?: Slot;
}>();

// MODEL
// The form model is injected here (at the field render site), not passed
// through formContext/api: the modelValue/onUpdate:modelValue binding is
// assembled locally in the modelBinding computed below.
const model = injectFormModel();
/** Binding of the field value to the form model. */
type FieldValueBinding = {
    modelValue: unknown;
    'onUpdate:modelValue': (value: unknown) => void;
};
// Model binding (modelValue/onUpdate:modelValue) — assembled here, at the
// field render site, from the injected model. The model value subscription
// lives in its effect (typing in a field re-renders only that field); all use
// sites read one cached object.
//
// Why NOT merged with baseProps, although technically possible: the field is
// re-rendered on input anyway (modelBinding is invalidated → render → fresh
// spread in v-bind), so merging would not change render granularity. The split
// is about hot and cold paths: the model changes on every input (its own
// effect → only the binding recomputes), while props/meta change on
// configuration and validation. A merged computed would make input rebuild the
// merge too (currently served from cache), and if props without binding were
// ever needed (configuration in a slot without modelValue), rolling back would
// become impossible.
const modelBinding = computed<FieldValueBinding>(() => ({
    modelValue: getModelValueByPath(model.value, field),
    'onUpdate:modelValue': (value: unknown) => {
        setModelValueByPath(model.value, field, value);
    },
}));

// FIELD PROPS
const baseProps = computed(() => ({
    field,
    disabled: disabled || Boolean(schemaProps.value.disabled),
    readonly: readonly || Boolean(schemaProps.value.readonly),
}));

// Cached props parts — separate computeds: invalidating each part rebuilds only
// its own branch (merge), not the whole field render.
const schemaProps = computed(() => unref(schema.props) ?? {});

// Option resolvers — from the form level: components/wrapper are not provided
// in the context, the field receives only functions (see FormResolvers).
// resolveComponent is called in controlVnode, resolveWrapper in wrapperVnode:
// the schema.component subscription lives in the SchemaFormField render effect,
// so replacing component also swaps the wrapper (checkbox → input) precisely.
const { ...renderConfig } = injectFormConfig();
const resolveMeta = inject(FORM_META_RESOLVER_KEY, undefined);

const meta = computed(() => {
    const base = unref(schema.meta) ?? {};
    const resolved = resolveMeta ? resolveMeta(field, base) : base;
    return unref(resolved) ?? {};
});

// Shared field props (without schema props): meta → field name →
// form-level flags (OR with field-level) → model binding. schemaProps is mixed
// in only where the consumer actually needs it (controlVnode/slotVnode), not
// in the base object.
const commonProps = computed(() => ({
    ...meta.value,
    ...modelBinding.value,
}));

// VNODES
const { resolveComponent, resolveWrapper, onFieldBlur } = renderConfig;
const { innerSlotsOf, wrapperSlotsOf } = inject(
    FORM_FIELD_SLOTS_KEY,
) as FormFieldSlots;
// via <component :is> — a vnode in `:is` is the official path (createVNode
// clones it, see the isVNode branch in vnode.ts). All subscriptions live in the
// SchemaFormField render effect; cached computeds return the same vnode object —
// patch compares by type/key and works through props facets.
//
// The cost: `:is` with a vnode sets patchFlag BAIL (block optimization inside
// the branch is disabled — irrelevant for the "wrapper + control" subtree).

const controlVnode = computed(() =>
    renderProxy(
        field,
        resolveComponent(schema.component),
        {
            ...commonProps.value,
            ...schemaProps.value,
            ...baseProps.value,
            onBlur: [() => onFieldBlur(field), schemaProps.value.onBlur].filter(
                Boolean,
            ),
        },
        innerSlotsOf(field),
    ),
);

/**
 * Field wrapper: schema.wrapper ?? UseSchemaFormOptions.wrapper (unref supports
 * a Ref in schema.wrapper). Receives only shared props (schema props are
 * control props, not wrapper props) and wrapper slots; the default slot is the
 * cached control vnode (created in this same render effect — subscriptions do
 * not shift to the wrapper). No wrapper — the transparent case of the former
 * FormFieldWrapper: the control renders directly, without an intermediate
 * component.
 */
const wrapperVnode = computed(() => {
    const wrapper = unref(schema.wrapper) ?? resolveWrapper(schema.component);
    if (!wrapper) return controlVnode.value;

    // `field:default` — the user slot for the wrapper default slot.
    // It replaces the automatically inserted control vnode (controlProxy),
    // so the control is rendered only if the user explicitly outputs it via
    // the `control` scoped prop (otherwise — full control, like `#field`).
    const wrapperSlots = wrapperSlotsOf(field);
    const userDefaultEntry = wrapperSlots.find(
        ([targetSlotName]) => targetSlotName === 'default',
    );
    const otherWrapperSlots = wrapperSlots.filter(
        ([targetSlotName]) => targetSlotName !== 'default',
    );

    const defaultSlot = userDefaultEntry
        ? (binds: Record<string, unknown> = {}) =>
              userDefaultEntry[1]({
                  ...binds,
                  $field: field,
                  control: controlVnode.value,
              })
        : () => [controlVnode.value];

    return renderProxy(
        field,
        wrapper,
        { ...commonProps.value, ...baseProps.value },
        otherWrapperSlots,
        // Array — as a compiled <ControlProxy /> slot returns;
        // the control vnode is cached by a computed, the array is rebuilt.
        defaultSlot,
    );
});

/**
 * User field slot (`#username`): rendered instead of the schema and receives
 * the same props as the control, plus the original schema. Slots are not
 * forwarded inside — slotFn receives data only via props.
 *
 * Called directly (like renderSlot), not through h(slotFn) — otherwise the slot
 * would land in the component tree. The result is VNodeChild, wrapped in a
 * Fragment (as renderSlot does): fragments do not create components.
 */
const slotVnode = computed(() => {
    // slotFn may be undefined here (the prop is optional); the check
    // narrows the type to Slot for the call below. When slotFn === undefined
    // the computed is not read in the template (ternary short-circuit),
    // but the early return protects against direct access and re-eval.
    if (!slotFn) return null;

    return h(
        Fragment,
        null,
        slotFn({
            props: { ...schemaProps.value, ...baseProps.value },
            schema,
        }),
    );
});

// Field visibility: show === false → the field is not rendered (empty slot),
// but the slot itself stays in the layout, preserving field order on toggle.
const isVisible = computed(() => unref(schema.show) !== false);
</script>

<template>
    <component v-if="isVisible" :is="slotFn ? slotVnode : wrapperVnode" />
</template>
