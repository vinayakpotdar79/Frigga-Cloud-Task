import axios from 'axios';

const TOKEN_KEY = 'buildpulse_token';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const client = axios.create({ baseURL: import.meta.env.VITE_API_URL || '' });

// Attach the JWT to every request.
client.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Turn API errors into one readable message.
export function getErrorMessage(err) {
  const apiError = err?.response?.data?.error;
  if (apiError?.details?.length) {
    return apiError.details.map((d) => d.message).join('. ');
  }
  if (apiError?.message) return apiError.message;
  if (err?.code === 'ERR_NETWORK') return 'Cannot reach the server. Is the API running?';
  return err?.message || 'Something went wrong';
}

export default client;
