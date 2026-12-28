'use client';

import { useCallback, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { useToast } from '@/components/ui';

export function extractErrorMessage(
  err: unknown,
  fallback = 'Something went wrong.'
): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useMutationFeedback() {
  const { toast } = useToast();
  const [bannerError, setBannerError] = useState<string | null>(null);

  const clearBannerError = useCallback(() => {
    setBannerError(null);
  }, []);

  const reportError = useCallback(
    (err: unknown, fallback = 'Operation failed.', title = 'Action failed') => {
      const message = extractErrorMessage(err, fallback);
      setBannerError(message);
      toast({
        variant: 'error',
        title,
        description: message,
      });
      return message;
    },
    [toast]
  );

  const reportSuccess = useCallback(
    (title: string, description?: string) => {
      setBannerError(null);
      toast({
        variant: 'success',
        title,
        description,
      });
    },
    [toast]
  );

  return {
    bannerError,
    setBannerError,
    clearBannerError,
    reportError,
    reportSuccess,
  };
}
