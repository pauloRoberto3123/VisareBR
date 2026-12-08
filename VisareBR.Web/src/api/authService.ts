import api from './blogService';

export interface LoginResponse {
  tokenType: string;
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

const TOKEN_KEY = 'token';
const REFRESH_TOKEN_KEY = 'refreshToken';
const REMEMBER_ME_KEY = 'rememberMe';

export const login = (credentials: { email: string; password: string }) =>
  api.post<LoginResponse>('/identity/login', credentials);

export const refreshSession = (refreshToken: string) =>
  api.post<LoginResponse>('/identity/refresh', { refreshToken });

export const register = (userData: unknown) =>
  api.post('/identity/register', userData);

export const getStoredToken = (): string | null =>
  localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);

export const getStoredRefreshToken = (): string | null =>
  localStorage.getItem(REFRESH_TOKEN_KEY) || sessionStorage.getItem(REFRESH_TOKEN_KEY);

export const getRememberMe = (): boolean =>
  localStorage.getItem(REMEMBER_ME_KEY) === 'true';

export const setAuthSession = (
  accessToken: string,
  refreshToken?: string | null,
  rememberMe = true
) => {
  api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
  const targetStorage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;

  otherStorage.removeItem(TOKEN_KEY);
  otherStorage.removeItem(REFRESH_TOKEN_KEY);

  targetStorage.setItem(TOKEN_KEY, accessToken);
  if (refreshToken) {
    targetStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
  if (rememberMe) {
    localStorage.setItem(REMEMBER_ME_KEY, 'true');
  } else {
    localStorage.removeItem(REMEMBER_ME_KEY);
  }
};

export const clearAuthSession = () => {
  delete api.defaults.headers.common['Authorization'];
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(REMEMBER_ME_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
};

export const setAuthToken = (token: string | null) => {
  if (token) {
    setAuthSession(token, getStoredRefreshToken(), getRememberMe());
  } else {
    clearAuthSession();
  }
};

// Initialize token from storage if exists
const savedToken = getStoredToken();
if (savedToken) {
  api.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
}
