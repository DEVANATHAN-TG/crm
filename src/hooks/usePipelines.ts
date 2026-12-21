'use client';

import { useCallback, useEffect, useState } from 'react';
import { PipelineApiDto, pipelinesApi } from '@/lib/api/pipelines';
import { ApiError } from '@/lib/api/client';

export function usePipelines() {
  const [pipelines, setPipelines] = useState<PipelineApiDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setIsForbidden(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;

    pipelinesApi
      .listPipelines()
      .then((data) => {
        if (!active) return;
        setPipelines(data);
        setError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 403) {
            setIsForbidden(true);
          } else {
            setError(err.message);
          }
        } else {
          setError('Failed to load pipelines.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick]);

  return { pipelines, isLoading, error, isForbidden, reload };
}
