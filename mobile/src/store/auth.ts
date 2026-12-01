import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import type { User } from "@/lib/api";

const TOKEN_KEY = "salyan.token";
const USER_KEY = "salyan.user";

/** SecureStore on iOS/Android; localStorage on web (SecureStore has no web implementation). */
const storage = {
  get: async (key: string) => (Platform.OS === "web" ? globalThis.localStorage?.getItem(key) ?? null : SecureStore.getItemAsync(key)),
  set: async (key: string, value: string) =>
    Platform.OS === "web" ? globalThis.localStorage?.setItem(key, value) : SecureStore.setItemAsync(key, value),
  remove: async (key: string) => (Platform.OS === "web" ? globalThis.localStorage?.removeItem(key) : SecureStore.deleteItemAsync(key)),
};

type AuthState = {
  token: string | null;
  user: User | null;
  /** True once the saved session has been read from storage. */
  hydrated: boolean;
  hydrate: () => Promise<void>;
  login: (token: string, user: User) => Promise<void>;
  setUser: (user: User) => void;
  logout: () => Promise<void>;
};

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  hydrated: false,
  hydrate: async () => {
    try {
      const [token, user] = await Promise.all([storage.get(TOKEN_KEY), storage.get(USER_KEY)]);
      set({ token, user: token && user ? (JSON.parse(user) as User) : null });
    } catch {
      // Corrupt or unavailable storage: start logged out.
    } finally {
      set({ hydrated: true });
    }
  },
  login: async (token, user) => {
    set({ token, user });
    await Promise.all([storage.set(TOKEN_KEY, token), storage.set(USER_KEY, JSON.stringify(user))]);
  },
  setUser: (user) => {
    set({ user });
    void storage.set(USER_KEY, JSON.stringify(user));
  },
  logout: async () => {
    set({ token: null, user: null });
    await Promise.all([storage.remove(TOKEN_KEY), storage.remove(USER_KEY)]);
  },
}));
