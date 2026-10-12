import type { Request, Response } from 'express';

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

export function nestErrorBody(status: number, message?: string): Record<string, unknown> {
  if (status === 500 && !message) return { statusCode: 500, message: 'Internal server error' };
  if (status === 401 && !message) return { message: 'Unauthorized', statusCode: 401 };
  if (status === 429 && !message) return { statusCode: 429, message: 'ThrottlerException: Too Many Requests' };
  const error = STATUS_TEXT[status] ?? 'Error';
  return { message: message ?? error, error, statusCode: status };
}

export function fail(res: Response, status: number, message?: string): void {
  res.status(status).json(nestErrorBody(status, message));
}

export function invalid(res: Response, errors: Record<string, string>): void {
  res.status(422).json({ status: 422, errors });
}

export function bodyOf(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}
