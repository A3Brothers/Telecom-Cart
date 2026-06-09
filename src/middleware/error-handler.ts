import type { Request, Response, NextFunction } from 'express';

interface DomainError extends Error {
  statusCode?: number;
  code?: string;
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (isDomainError(error)) {
    const statusCode = error.statusCode ?? 500;
    const code = error.code ?? 'INTERNAL_ERROR';
    res.status(statusCode).json({
      error: {
        code,
        message: error.message,
      },
    });
    return;
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Unexpected server error',
    },
  });
}

function isDomainError(error: unknown): error is DomainError {
  return error instanceof Error;
}
