import { NextResponse } from "next/server";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount?: number;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponseBody<T = unknown> {
  success: boolean;
  data?: T;
  meta?: PaginationMeta;
  error?: ApiErrorPayload;
}

export function ok<T>(
  data: T,
  status = 200,
  meta?: PaginationMeta
): NextResponse<ApiResponseBody<T>> {
  const body: ApiResponseBody<T> = {
    success: true,
    data,
  };
  if (meta !== undefined) {
    body.meta = meta;
  }

  return NextResponse.json(body, { status });
}

export function fail(
  code: string,
  message: string,
  status: number,
  details?: unknown
): NextResponse<ApiResponseBody<never>> {
  const error: ApiErrorPayload = { code, message };
  if (details !== undefined) {
    error.details = details;
  }

  return NextResponse.json(
    {
      success: false,
      error,
    },
    { status }
  );
}
