export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", details?: unknown, code = "VALIDATION_ERROR") {
    super(code, message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  public readonly clearCookie: boolean;

  constructor(
    message = "Authentication required",
    code = "UNAUTHORIZED",
    clearCookie = false
  ) {
    super(code, message, 401);
    this.clearCookie = clearCookie;
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action", code = "FORBIDDEN") {
    super(code, message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", code = "NOT_FOUND") {
    super(code, message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", details?: unknown, code = "CONFLICT") {
    super(code, message, 409, details);
  }
}
