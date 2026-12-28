import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { clearSessionCookie } from "@/server/auth/session";
import { connectDB } from "@/server/db/connect";
import { fail } from "@/server/utils/apiResponse";
import { AppError, UnauthorizedError } from "@/server/utils/errors";

interface MongoDuplicateKeyError {
  code: number;
  keyValue?: Record<string, unknown>;
}

function isMongoDuplicateKeyError(error: unknown): error is MongoDuplicateKeyError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === 11000
  );
}

export type RouteContext<TParams = Record<string, string>> = {
  params: Promise<TParams>;
};

export type RouteHandler<TParams = Record<string, string>> = (
  req: NextRequest,
  context: RouteContext<TParams>
) => Promise<NextResponse> | NextResponse;

export function apiHandler<TParams = Record<string, string>>(
  fn: RouteHandler<TParams>
): RouteHandler<TParams> {
  return async (req: NextRequest, context: RouteContext<TParams>): Promise<NextResponse> => {
    try {
      await connectDB();
      return await fn(req, context);
    } catch (error: unknown) {
      if (error instanceof AppError) {
        const res = fail(error.code, error.message, error.status, error.details);
        if (error instanceof UnauthorizedError && error.clearCookie) {
          clearSessionCookie(res);
        }
        return res;
      }

      if (error instanceof ZodError) {
        return fail("VALIDATION_ERROR", "Validation failed", 400, error.issues);
      }

      if (isMongoDuplicateKeyError(error)) {
        return fail("CONFLICT", "Resource already exists", 409, error.keyValue);
      }

      console.error("[API_ERROR]", error);
      return fail("INTERNAL_ERROR", "An unexpected error occurred", 500);
    }
  };
}
