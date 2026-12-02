import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, markRaw, nextTick, reactive, ref } from 'vue';
import { useSchemaForm } from '../src';

const TextInput = defineComponent({
  name: 'TextInput',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h('input', {
        class: 'text-input',
        value: props.modelValue ?? '',
        onInput: (e: Event) =>
          emit('update:modelValue', (e.target as HTMLInputElement).value),
      });
  },
});

const Layout = markRaw(
  (_: unknown, { slots }: { slots: Record<string, (() => any) | undefined> }) =>
    h(
      'form',
      Object.keys(slots).flatMap((name) => (slots[name]?.() ?? []) as any[]),
    ),
);

function mountCore(params: any, options?: Record<string, unknown>) {
  let api: any;
  const Host = defineComponent({
    setup() {
      const { model, form, useSchema } = useSchemaForm(params.model ?? {}, {
        layout: Layout,
        ...options,
      } as any);
      const { SchemaForm } = useSchema(params.schema);
      api = { model, form, SchemaForm };
      return () => h(api.SchemaForm as any);
    },
  });
  const wrapper = mount(Host);
  return { wrapper, api };
}

describe('schema-form invariants', () => {
  it('keeps provided ref model as the same reactive source', async () => {
    const model = ref({ name: 'a' });
    const schema = reactive({ name: { component: markRaw(TextInput) } });
    const { wrapper, api } = mountCore({ model, schema });

    expect(api.model).toBe(model);

    await wrapper.find('input').setValue('b');
    expect(model.value.name).toBe('b');
  });

  it('programmatic form.submit emits submit with current model value', async () => {
    const schema = reactive({ name: { component: markRaw(TextInput) } });
    let api: any;
    const submits: unknown[] = [];
    const Host = defineComponent({
      setup() {
        const { form, useSchema } = useSchemaForm({ name: 'x' }, {
          layout: Layout,
        } as any);
        const { SchemaForm } = useSchema(schema);
        api = { form, SchemaForm };
        return () =>
          h(api.SchemaForm as any, {
            onSubmit: (value: unknown) => submits.push(value),
          });
      },
    });
    mount(Host);

    api.form.submit();
    await nextTick();

    expect(submits).toEqual([{ name: 'x' }]);
  });

  it('reacts to schema ref replacement for the field list', async () => {
    const schema = ref<Record<string, any>>({
      a: { component: markRaw(TextInput) },
      b: { component: markRaw(TextInput) },
    });
    const { wrapper } = mountCore({
      model: { a: '', b: '' },
      schema,
    });
    expect(wrapper.findAll('input')).toHaveLength(2);

    schema.value = { a: { component: markRaw(TextInput) } };
    await nextTick();

    expect(wrapper.findAll('input')).toHaveLength(1);
  });

  it('exposes normalized schema as [model, fieldSchema] tuples', () => {
    const schema = reactive({ name: { component: markRaw(TextInput) } });
    let normalized: any;

    const Host = defineComponent({
      setup() {
        const { useSchema } = useSchemaForm({ name: '' }, {
          layout: Layout,
        } as any);
        const { SchemaForm } = useSchema(schema, (context) => {
          normalized = context.normalizedSchema;
          return {};
        });
        return () => h(SchemaForm as any);
      },
    });
    mount(Host);

    expect(normalized.value).toHaveLength(1);
    expect(normalized.value[0]![0]).toBe('name');
    expect(normalized.value[0]![1]).toBe(schema.name);
  });
});
