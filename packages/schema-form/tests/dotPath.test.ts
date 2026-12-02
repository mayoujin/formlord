import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { defineComponent, h, markRaw, reactive } from 'vue';
import { useSchemaForm } from '../src';

const Input = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit }) =>
    () =>
      h('input', {
        value: p.modelValue,
        onInput: (e: Event) =>
          emit('update:modelValue', (e.target as HTMLInputElement).value),
      }),
});

const Layout = markRaw(
  defineComponent({
    setup:
      (_p, { slots }) =>
      () =>
        h(
          'form',
          Object.keys(slots).map((n) =>
            h('div', { 'data-slot': n }, slots[n]?.() ?? []),
          ),
        ),
  }),
);

it('supports flat dot-path keys in the schema', async () => {
  const model = reactive({ user: { name: 'Ada' } });
  let api: any;

  const Host = defineComponent({
    setup() {
      const { model: m, useSchema } = useSchemaForm(model, {
        layout: Layout,
      } as any);
      const { SchemaForm } = useSchema(
        reactive({ 'user.name': { component: markRaw(Input) } }),
      );
      api = { m, SchemaForm };
      return () => h(SchemaForm);
    },
  });

  const wrapper = mount(Host);
  const input = wrapper.find('input');
  expect(input.exists()).toBe(true);
  expect((input.element as HTMLInputElement).value).toBe('Ada');
  expect(wrapper.find('[data-slot="user.name"]').exists()).toBe(true);

  await input.setValue('Grace');
  expect(model.user.name).toBe('Grace');
  expect(api.m.value.user.name).toBe('Grace');
});
