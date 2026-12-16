import { ZodError } from "zod";
import type { ErrorRequestHandler } from "express";
export function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status, public: true });
}
export const errors: ErrorRequestHandler = (e, req, res, next) => {
  const invalid = e instanceof ZodError;
  const status = invalid
    ? 400
    : e.code === 11000
      ? 409
      : e.name?.startsWith("MongoNetwork") ||
          e.name === "MongooseServerSelectionError"
        ? 503
        : e.public
          ? e.status
          : e.status === 413
            ? 413
            : [400, 415].includes(e.status)
              ? 400
              : 500;
  const codes: Record<number, string> = {
    400: "Invalid request",
    401: "Sign in required",
    403: "Forbidden",
    404: "Not found",
    409: "Email already registered",
    413: "Request too large",
    429: "Too many attempts",
    500: "Internal error",
    503: "Database unavailable",
  };
  res.status(status).json({
    error: {
      code:
        status === 409 && e.public
          ? "STALE_WRITE"
          : codes[status].toUpperCase().replaceAll(" ", "_"),
      message: invalid
        ? e.issues[0].message
        : e.public
          ? e.message
          : codes[status],
      fieldErrors: invalid ? e.flatten().fieldErrors : undefined,
    },
  });
};
