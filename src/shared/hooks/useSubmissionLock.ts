import { useCallback, useRef, useState } from 'react';

export interface SubmissionLock {
  isSubmitting: boolean;
  runLocked: <T>(
    action: () => T | Promise<T>,
    keepLockedOnSuccess?: boolean,
  ) => Promise<T | undefined>;
}

export const useSubmissionLock = (): SubmissionLock => {
  const lockRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const runLocked = useCallback(
    async <T>(
      action: () => T | Promise<T>,
      keepLockedOnSuccess = true,
    ): Promise<T | undefined> => {
      if (lockRef.current) {
        return undefined;
      }
      lockRef.current = true;
      setIsSubmitting(true);
      try {
        const result = await action();
        if (!keepLockedOnSuccess) {
          lockRef.current = false;
          setIsSubmitting(false);
        }
        return result;
      } catch (error) {
        lockRef.current = false;
        setIsSubmitting(false);
        throw error;
      }
    },
    [],
  );

  return { isSubmitting, runLocked };
};
