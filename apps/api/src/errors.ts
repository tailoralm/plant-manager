import { ZodError } from 'zod';
import type { ErrorRequestHandler } from 'express';
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function ensure(
  value: unknown,
  status = 404,
  message = 'Resource not found.',
): asserts value {
  if (!value)
    throw new HttpError(status, status === 404 ? 'NOT_FOUND' : 'INVALID_REQUEST', message);
}
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION',
        message: 'Please correct the highlighted fields.',
        fields: error.flatten().fieldErrors,
      },
    });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error.code === '23505') {
    res.status(409).json({ error: { code: 'CONFLICT', message: 'This record already exists.' } });
    return;
  }
  if (error.code === '22P02' || error.code === '22007' || error.code === '23503') {
    res.status(400).json({
      error: { code: 'INVALID_REQUEST', message: 'An identifier, date or reference is invalid.' },
    });
    return;
  }
  if (error.code === 'LIMIT_FILE_SIZE' || error.status === 413) {
    res.status(413).json({
      error: { code: 'UPLOAD_TOO_LARGE', message: 'Choose an image smaller than 10 MB.' },
    });
    return;
  }
  if (typeof error.code === 'string' && error.code.startsWith('LIMIT_')) {
    res
      .status(400)
      .json({
        error: {
          code: 'INVALID_UPLOAD',
          message: 'Upload one image with a caption and taken date.',
        },
      });
    return;
  }
  if (error instanceof SyntaxError) {
    res
      .status(400)
      .json({ error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } });
    return;
  }
  console.error(
    JSON.stringify({ level: 'error', message: 'Request failed.', code: error.code ?? 'INTERNAL' }),
  );
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'The request could not be completed. Please try again.' },
  });
};
