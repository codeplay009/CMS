import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_TOKEN_KEY = 'cms_access_token';
const REFRESH_TOKEN_KEY = 'cms_refresh_token';

// Production backend URL (Render deployment).
// For local development, this can be overridden at runtime from the Settings screen.
export const DEFAULT_API_URL = 'http://192.168.1.64:5000'; // TODO: replace with Render URL after deploy

let currentApiUrl = DEFAULT_API_URL;

export function setApiBaseUrl(url: string) {
  currentApiUrl = url;
}

export function getApiBaseUrl(): string {
  return currentApiUrl;
}

export async function getAccessToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function getRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function storeTokens(accessToken: string, refreshToken: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

export async function clearTokens(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch (e) {
    console.error('Error clearing tokens', e);
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; message?: string }> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${currentApiUrl}${endpoint}`;

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Check if token expired and refresh
    if (response.status === 401 || response.status === 403) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        // Retry with new token
        const newToken = await getAccessToken();
        headers['Authorization'] = `Bearer ${newToken}`;
        const retryRes = await fetch(url, { ...options, headers });
        return await retryRes.json();
      }
    }

    return await response.json();
  } catch (error: any) {
    return {
      success: false,
      message: error.message || 'Network connection failed (offline mode)',
    };
  }
}

async function attemptTokenRefresh(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${currentApiUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken, deviceId: 'mobile-app' }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.data?.accessToken) {
        await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, data.data.accessToken);
        return true;
      }
    }
  } catch {
    // Refresh failed or network offline
  }
  return false;
}
