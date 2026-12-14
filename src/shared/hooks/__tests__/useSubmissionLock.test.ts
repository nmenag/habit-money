import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { SubmissionLock, useSubmissionLock } from '../useSubmissionLock';

describe('useSubmissionLock', () => {
  const renderHook = () => {
    const result: { current: SubmissionLock | null } = { current: null };
    const Harness = () => {
      result.current = useSubmissionLock();
      return null;
    };
    act(() => {
      TestRenderer.create(React.createElement(Harness));
    });
    return result;
  };

  it('blocks concurrent duplicate executions synchronously via ref', async () => {
    const hook = renderHook();
    const action = jest.fn(() => 'done');

    let firstResult: string | undefined;
    let secondResult: string | undefined;

    await act(async () => {
      const p1 = hook.current!.runLocked(action, true);
      const p2 = hook.current!.runLocked(action, true);
      [firstResult, secondResult] = await Promise.all([p1, p2]);
    });

    expect(action).toHaveBeenCalledTimes(1);
    expect(firstResult).toBe('done');
    expect(secondResult).toBeUndefined();
    expect(hook.current!.isSubmitting).toBe(true);
  });

  it('releases lock on success when keepLockedOnSuccess is false', async () => {
    const hook = renderHook();
    const action = jest.fn(async () => 'ok');

    await act(async () => {
      await hook.current!.runLocked(action, false);
    });

    expect(hook.current!.isSubmitting).toBe(false);

    await act(async () => {
      await hook.current!.runLocked(action, false);
    });

    expect(action).toHaveBeenCalledTimes(2);
  });

  it('releases lock when action throws so user can retry', async () => {
    const hook = renderHook();
    const failingAction = jest.fn(() => {
      throw new Error('DB error');
    });

    await act(async () => {
      await expect(
        hook.current!.runLocked(failingAction, true),
      ).rejects.toThrow('DB error');
    });

    expect(hook.current!.isSubmitting).toBe(false);
  });
});
