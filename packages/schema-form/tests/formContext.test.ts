import { describe, expect, it, vi } from 'vitest';
// createHook is an internal core helper, not part of the public API.
import { createHook } from '../src/formContext';

describe('createHook', () => {
  it('invokes handlers in registration order', () => {
    const trigger = createHook();
    const calls: string[] = [];

    trigger.on(() => calls.push('first'));
    trigger.on(() => calls.push('second'));
    trigger.trigger();

    expect(calls).toEqual(['first', 'second']);
  });

  it('does not invoke handlers registered after trigger', () => {
    const trigger = createHook();
    const late = vi.fn();

    trigger.trigger();
    trigger.on(late);
    trigger.trigger();

    expect(late).toHaveBeenCalledTimes(1);
  });

  it('supports multiple triggers reusing the same handler list', () => {
    const trigger = createHook();
    const handler = vi.fn();

    trigger.on(handler);
    trigger.trigger();
    trigger.trigger();

    expect(handler).toHaveBeenCalledTimes(2);
  });
});
