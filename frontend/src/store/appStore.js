import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { PERSONAS } from '../services/api'

// The three demo personas come straight from the static snapshot.
export const DEMO_USERS = PERSONAS

const useAppStore = create(
  persist(
    (set) => ({
      currentUser: DEMO_USERS[0],
      darkMode: true,
      openExplanationId: null,

      setCurrentUser: (user) =>
        set({ currentUser: user, openExplanationId: null }),

      toggleDarkMode: () =>
        set((s) => ({ darkMode: !s.darkMode })),

      setOpenExplanationId: (id) =>
        set({ openExplanationId: id }),

      closeExplanation: () =>
        set({ openExplanationId: null }),
    }),
    {
      name: 'xai-static-demo',
      partialize: (s) => ({ darkMode: s.darkMode, currentUserId: s.currentUser?.id }),
      merge: (persisted, current) => ({
        ...current,
        darkMode: persisted?.darkMode ?? current.darkMode,
        currentUser:
          DEMO_USERS.find((u) => u.id === persisted?.currentUserId) ?? current.currentUser,
      }),
    }
  )
)

export default useAppStore
