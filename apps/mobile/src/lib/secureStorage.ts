import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const REFRESH_TOKEN_KEY = "velora.auth.refreshToken";

/**
 * Secure credential storage backed by Expo SecureStore on iOS/Android.
 * On Expo web preview, no long-lived refresh token is persisted in browser storage.
 */
export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return null;
  }
  return SecureStore.getItemAsync(key);
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveRefreshToken(token: string): Promise<void> {
  await setSecureItem(REFRESH_TOKEN_KEY, token);
}

export async function readRefreshToken(): Promise<string | null> {
  return getSecureItem(REFRESH_TOKEN_KEY);
}

export async function clearRefreshToken(): Promise<void> {
  await deleteSecureItem(REFRESH_TOKEN_KEY);
}
