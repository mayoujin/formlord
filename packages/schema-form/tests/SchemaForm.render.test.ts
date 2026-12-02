import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import {
  defineComponent,
  h,
  markRaw,
  nextTick,
  reactive,
  ref,
  shallowReactive,
} from 'vue';
import { useSchemaForm } from '../src';

const Layout = markRaw((_props: any, { slots }: any) =>
  h(
    'div',
    Object.keys(slots).flatMap((n) => slots[n]?.() ?? []),
  ),
);

const TestInput = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h('input', {
        value: props.modelValue,
        onInput: (e: any) => emit('update:modelValue', e.target.value),
      });
  },
});

/**
 * Mounts SchemaForm through the core composable. useSchema is called in setup —
 * the provide/inject context lives only there.
 */
function mountSchema(params: {
  schema: any;
  model?: any;
  options?: Record<string, unknown>;
  slots?: Record<string, any>;
}) {
  let api: any;
  const Host = defineComponent({
    setup() {
      const { model, form, useSchema } = useSchemaForm(params.model ?? {}, {
        layout: Layout,
        ...params.options,
      } as any);
      const { SchemaForm } = useSchema(params.schema);
      api = { model, form, SchemaForm };
      return () => h(SchemaForm as any, null, params.slots);
    },
  });
  const wrapper = mount(Host);
  return { wrapper, api };
}

describe('SchemaForm rendering', () => {
  it('omits fields with show === false', () => {
    const schema = reactive({
      visible: { component: markRaw(TestInput) },
      hidden: { component: markRaw(TestInput), show: false },
    });

    const { wrapper } = mountSchema({
      schema,
      model: { visible: '', hidden: '' },
    });

    expect(wrapper.findAll('input')).toHaveLength(1);
  });

  it('updates model on input', async () => {
    const schema = reactive({ name: { component: markRaw(TestInput) } });
    const { wrapper, api } = mountSchema({ schema, model: { name: '' } });

    await wrapper.find('input').setValue('hello');

    expect(api.model.value.name).toBe('hello');
  });
});

describe('SchemaForm slot forwarding', () => {
  it('forwards field::slot to the field component', () => {
    const Comp = defineComponent({
      props: ['modelValue'],
      emits: ['update:modelValue'],
      setup(_props, { slots }) {
        return () => h('div', [slots.prefix?.(), h('input')]);
      },
    });

    const schema = reactive({ name: { component: markRaw(Comp) } });
    const { wrapper } = mountSchema({
      schema,
      slots: { 'name::prefix': () => h('span', 'PREFIX-MARKER') },
    });

    expect(wrapper.text()).toContain('PREFIX-MARKER');
  });

  it('forwards field:default to wrapper default slot (replacing control)', () => {
    const Comp = defineComponent({
      props: ['modelValue'],
      emits: ['update:modelValue'],
      setup() {
        return () => h('input');
      },
    });

    const Wrapper = markRaw(
      defineComponent({
        setup(_props, { slots }) {
          return () => h('div', { class: 'wrapper' }, slots.default?.());
        },
      }),
    );

    const schema = reactive({
      name: { component: markRaw(Comp), wrapper: Wrapper },
    });
    const { wrapper } = mountSchema({
      schema,
      slots: {
        'name:default': ({ control }: any) =>
          h('div', [control, h('span', 'DEFAULT-MARKER')]),
      },
    });

    expect(wrapper.text()).toContain('DEFAULT-MARKER');
    expect(wrapper.find('input').exists()).toBe(true);
  });

  it('forwards schema.slots alias to component slot', () => {
    const Comp = defineComponent({
      props: ['modelValue'],
      emits: ['update:modelValue'],
      setup(_props, { slots }) {
        return () => h('div', [slots.prefix?.()]);
      },
    });

    const schema = reactive({
      name: { component: markRaw(Comp), slots: { prefix: 'sharedPrefix' } },
    });
    const { wrapper } = mountSchema({
      schema,
      slots: { sharedPrefix: () => h('span', 'ALIAS-MARKER') },
    });

    expect(wrapper.text()).toContain('ALIAS-MARKER');
  });

  it('renders the whole-field slot instead of the schema component', () => {
    const schema = reactive({ name: { component: markRaw(TestInput) } });
    let received: any;

    const { wrapper } = mountSchema({
      schema,
      model: { name: 'x' },
      slots: {
        name: (payload: any) => {
          received = payload;
          return h('span', 'FIELD-SLOT');
        },
      },
    });

    expect(wrapper.find('input').exists()).toBe(false);
    expect(wrapper.text()).toContain('FIELD-SLOT');
    expect(received.props.field).toBe('name');
    expect(received.schema).toBe(schema.name);
  });
});

describe('SchemaForm nested schema', () => {
  it('normalizes nested fields to dot paths and binds the nested model', async () => {
    const GroupMarker = defineComponent({
      setup: () => () => h('span', 'GROUP-MARKER'),
    });

    const schema = reactive({
      email: { component: markRaw(TestInput) },
      user: {
        // Mutual exclusion of schema with other fields is checked by types
        // (typetest). The runtime must ignore extra group keys — hence the
        // deliberate any cast here.
        component: markRaw(GroupMarker),
        meta: { label: 'group' },
        schema: {
          name: { component: markRaw(TestInput) },
          address: {
            schema: {
              city: { component: markRaw(TestInput) },
            },
          },
        },
      } as any,
    });

    const { wrapper, api } = mountSchema({
      schema,
      model: { email: '', user: { name: '', address: { city: '' } } },
    });

    expect(wrapper.findAll('input')).toHaveLength(3);
    expect(wrapper.text()).not.toContain('GROUP-MARKER');

    const inputs = wrapper.findAll('input');
    await inputs[1]!.setValue('Ivan');
    await inputs[2]!.setValue('Moscow');

    expect(api.model.value.user.name).toBe('Ivan');
    expect(api.model.value.user.address.city).toBe('Moscow');
    expect(wrapper.findAll('input')[2]!.element.value).toBe('Moscow');
  });

  it('supports ref nested schema and creates missing model nodes', async () => {
    const nested = ref<Record<string, any>>({
      name: { component: markRaw(TestInput) },
    });
    // shallowReactive preserves the nested schema Ref (reactive would unwrap it).
    const schema = shallowReactive({ user: { schema: nested } });

    const { wrapper, api } = mountSchema({ schema, model: {} });

    await wrapper.find('input').setValue('Ivan');
    expect(api.model.value.user.name).toBe('Ivan');

    nested.value = {
      name: { component: markRaw(TestInput) },
      age: { component: markRaw(TestInput) },
    };
    await nextTick();

    expect(wrapper.findAll('input')).toHaveLength(2);
  });

  it('honors show on nested fields', async () => {
    const visible = ref(false);
    const schema = reactive({
      user: {
        schema: {
          name: { component: markRaw(TestInput), show: visible },
        },
      },
    });

    const { wrapper } = mountSchema({ schema, model: { user: { name: '' } } });
    expect(wrapper.findAll('input')).toHaveLength(0);

    visible.value = true;
    await nextTick();
    expect(wrapper.findAll('input')).toHaveLength(1);
  });

  it('forwards dotted slot names and schema.slots aliases of nested fields', () => {
    const Comp = defineComponent({
      props: ['modelValue'],
      emits: ['update:modelValue'],
      setup(_props, { slots }) {
        return () => h('div', [slots.prefix?.(), h('input')]);
      },
    });

    const schema = reactive({
      user: {
        schema: {
          name: {
            component: markRaw(Comp),
            slots: { prefix: 'sharedPrefix' },
          },
          age: { component: markRaw(Comp) },
        },
      },
    });

    const { wrapper } = mountSchema({
      schema,
      model: { user: { name: '', age: '' } },
      slots: {
        'user.age::prefix': () => h('span', 'DOTTED-MARKER'),
        sharedPrefix: () => h('span', 'ALIAS-MARKER'),
      },
    });

    expect(wrapper.text()).toContain('DOTTED-MARKER');
    expect(wrapper.text()).toContain('ALIAS-MARKER');
  });
});
