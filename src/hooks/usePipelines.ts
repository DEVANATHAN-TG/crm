'use client';

import { useCallback, useEffect, useState } from 'react';
import { PipelineApiDto, pipelinesApi } from '@/lib/api/pipelines';
import { ApiError } from '@/lib/api/client';

let cachedPipelines: PipelineApiDto[] | null = null;
let inFlightPromise: Promise<PipelineApiDto[]> | null = null;

export function clearPipelinesCache(): void {
  cachedPipelines = null;
  inFlightPromise = null;
}

async function fetchPipelines(forceRefresh = false): Promise<PipelineApiDto[]> {
  if (!forceRefresh && cachedPipelines) {
    return cachedPipelines;
  }
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  const promise = pipelinesApi
    .listPipelines()
    .then((data) => {
      cachedPipelines = data;
      return data;
    })
    .finally(() => {
      if (inFlightPromise === promise) {
        inFlightPromise = null;
      }
    });

  inFlightPromise = promise;
  return promise;
}

export function usePipelines() {
  const [pipelines, setPipelines] = useState<PipelineApiDto[]>(
    () => cachedPipelines ?? []
  );
  const [isLoading, setIsLoading] = useState(() => cachedPipelines === null);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    clearPipelinesCache();
    setIsLoading(true);
    setError(null);
    setIsForbidden(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;

    fetchPipelines(reloadTick > 0)
      .then((data) => {
        if (!active) return;
        setPipelines(data);
        setError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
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
