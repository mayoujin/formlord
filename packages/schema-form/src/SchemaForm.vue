<template>
    <component :is="layout ?? DEFAULT_LAYOUT" @submit.prevent="onSubmit">
        <template
            v-for="layoutSlot in layoutSlots"
            :key="layoutSlot"
            #[layoutSlot]>
            <!-- @vue-ignore -->
            <slot :name="layoutSlot"></slot>
        </template>
        <!--
            UiForm rendering subscribes only to the schema structure: field keys
            and `show` (schemaNormalized). Everything inside a field
            (component/wrapper/props/meta/model) is read inside SchemaFormField —
            so changes to those keys do not re-run the field-list render.
        -->
        <template
            v-for="[ fieldPath, fieldSchema ] in schemaNormalized"
            #[fieldPath]
            :key="fieldPath">
            <SchemaFormField
                v-bind="{
                    field: fieldPath,
                    schema: fieldSchema,
                    disabled,
                    readonly,
                    slotFn: (slots as any)[fieldPath] as Slot | undefined,
                }" />
        </template>
    </component>
</template>

<script lang="ts">
const DEFAULT_LAYOUT = 'form';
</script>

<script setup lang="ts" generic="T extends IFormSchema = IFormSchema">
import type { SetupContext, Slot } from 'vue';
import { computed, provide } from 'vue';
import { injectFormConfig, injectFormSchema } from './formContext';
import SchemaFormField from './SchemaFormField.vue';
import { type FormProps, flattenSchema, type IFormSchema } from './schema';
import { FORM_FIELD_SLOTS_KEY, type FormSlots, useFormSlots } from './slots';

const {
    disabled,
    readonly,
    schema: originalSchema = {},
} = defineProps<FormProps<T>>();
const emit = defineEmits<{
    submit: [value: Record<string, unknown>];
    cancel: [];
}>();
const slots = defineSlots<FormSlots<T>>();

const schemaNormalized =
    injectFormSchema() ?? computed(() => flattenSchema(originalSchema));

const { innerSlotsOf, wrapperSlotsOf, layoutSlots } = useFormSlots(
    schemaNormalized,
    slots as unknown as SetupContext['slots'],
);

provide(FORM_FIELD_SLOTS_KEY, { innerSlotsOf, wrapperSlotsOf });

const { layout, wrapSubmit } = injectFormConfig();

const onSubmit = wrapSubmit((model: Record<string, unknown>) => {
    emit('submit', model);
});
</script>
