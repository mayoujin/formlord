import { describe, expect, it } from 'vitest';
import { ref, shallowReactive } from 'vue';
import { flattenSchema } from '../src/schema';

describe('flattenSchema', () => {
  it('returns [model, fieldSchema] tuples and keeps original objects', () => {
    const email = { component: 'input' };
    const city = { component: 'input' };
    const schema = {
      email,
      user: { schema: { address: { schema: { city } } } },
    };

    const result = flattenSchema(schema as any);

    expect(result.map(([model]) => model)).toEqual([
      'email',
      'user.address.city',
    ]);
    expect(result[0]![1]).toBe(email);
    expect(result[1]![1]).toBe(city);
    expect('model' in email).toBe(false);
  });

  it('unwraps ref nested schema', () => {
    const nested = ref<Record<string, any>>({
      name: { component: 'input' },
    });
    const schema = shallowReactive({ user: { schema: nested } });

    expect(flattenSchema(schema as any).map(([model]) => model)).toEqual([
      'user.name',
    ]);
  });

  it('skips non-object values', () => {
    const schema = {
      a: null,
      b: [],
      c: 'x',
      ok: { component: 'input' },
    };

    expect(flattenSchema(schema as any).map(([model]) => model)).toEqual([
      'ok',
    ]);
  });
});
