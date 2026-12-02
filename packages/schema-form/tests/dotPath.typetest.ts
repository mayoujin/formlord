import { defineComponent, h, markRaw } from 'vue';
import {
  createUseSchemaForm,
  defineMetaType,
  type SchemaFieldPaths,
} from '../src';

const TextInput = defineComponent({
  props: {
    modelValue: { type: String },
    type: { type: String as () => 'text' | 'email' },
  },
  emits: ['update:modelValue'],
  setup: (p) => () => h('input', { value: p.modelValue }),
});

const useAppForm = createUseSchemaForm(
  {
    components: { text: markRaw(TextInput) },
    ...defineMetaType<{ label?: string }>(),
  },
  () => ({}),
);

const { defineSchema } = useAppForm({ user: { name: '', age: 0 } });

// flat dot-path key at the root
export const s = defineSchema({
  'user.name': { component: 'text', props: { type: 'email' } },
});

// unknown path must fail
defineSchema({
  // @ts-expect-error user.missing does not exist in the model
  'user.missing': { component: 'text' },
});

// wrong prop type must fail
defineSchema({
  'user.age': {
    component: 'text',
    // @ts-expect-error type must be 'text' | 'email'
    props: { type: 'nope' },
  },
});

// paths include the dotted key verbatim
export type P = SchemaFieldPaths<typeof s>;
export const p: P = 'user.name';
