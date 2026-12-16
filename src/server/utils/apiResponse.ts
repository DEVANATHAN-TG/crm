import { NextResponse } from "next/server";

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponseBody<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiErrorPayload;
}

export function ok<T>(data: T, status = 200): NextResponse<ApiResponseBody<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
    },
    { status }
  );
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
