"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

type AdminUiState = {
  collapsed: boolean;
  /** ISO time of the newest activity the admin has seen (for the unread dot). */
  lastSeenActivity: string | null;
  toggleCollapsed: () => void;
  markSeen: (iso: string) => void;
};

export const useAdminUi = create<AdminUiState>()(
  persist(
    (set) => ({
      collapsed: false,
      lastSeenActivity: null,
      toggleCollapsed: () => set((s) => ({ collapsed: !s.collapsed })),
      markSeen: (iso) => set({ lastSeenActivity: iso }),
    }),
    { name: "smm-admin-ui", storage: createJSONStorage(() => localStorage), skipHydration: true },
  ),
);
