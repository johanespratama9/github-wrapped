import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 25000,
});

export function extractApiError(error, fallbackMessage) {
  if (error?.response?.data?.error?.message) {
    return {
      code: error.response.data.error.code || 'API_ERROR',
      status: error.response.status,
      message: error.response.data.error.message,
      resetAt: error.response.data.error.resetAt || null,
    };
  }
  if (error?.code === 'ECONNABORTED') {
    return {
      code: 'TIMEOUT',
      status: 504,
      message: fallbackMessage || 'Permintaan ke server memakan waktu terlalu lama.',
      resetAt: null,
    };
  }
  return {
    code: 'NETWORK_ERROR',
    status: error?.response?.status || 0,
    message: fallbackMessage || 'Tidak dapat terhubung ke server GitWrap.',
    resetAt: null,
  };
}
