import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    },
  });
}

export function errorHandler(err, req, res, _next) {
  if (err?.name === 'ZodError') {
    const firstIssue = err.issues?.[0];
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: firstIssue?.message || 'Parameter permintaan tidak valid.',
      },
    });
  }

  const status = Number.isInteger(err?.status) && err.status >= 400 ? err.status : 500;
  const code = err?.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message =
    status === 500 && env.isProd
      ? 'Terjadi kesalahan internal pada server.'
      : err?.message || 'Terjadi kesalahan saat memproses permintaan.';

  if (status >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err?.message || err);
  }

  return res.status(status).json({
    error: {
      code,
      message,
      ...(err?.resetAt ? { resetAt: err.resetAt } : {}),
    },
  });
}
