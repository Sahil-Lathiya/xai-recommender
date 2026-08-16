import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const DEMO_USERS = [
  {
    id: '22222222-2222-2222-2222-222222222201',
    persona: 'tech',
    name: 'Tech Enthusiast',
    email: 'tech@demo.xai',
    emoji: '💻',
    tagline: 'Electronics lover, gadget researcher',
  },
  {
    id: '22222222-2222-2222-2222-222222222202',
    persona: 'books',
    name: 'Book Lover',
    email: 'books@demo.xai',
    emoji: '📚',
    tagline: 'Voracious reader, non-fiction fan',
  },
  {
    id: '22222222-2222-2222-2222-222222222203',
    persona: 'fashion',
    name: 'Fashion Fan',
    email: 'fashion@demo.xai',
    emoji: '👗',
    tagline: 'Style-conscious, quality-first shopper',
  },
]

const useAppStore = create(
  persist(
    (set) => ({
      currentUser: DEMO_USERS[0],
      darkMode: true,
      openExplanationId: null,
      demoUsers: DEMO_USERS,
      loggedInUser: null,
      accessToken: null,

      setCurrentUser: (user) =>
        set({ currentUser: user, openExplanationId: null }),

      toggleDarkMode: () =>
        set((s) => ({ darkMode: !s.darkMode })),

      setOpenExplanationId: (id) =>
        set({ openExplanationId: id }),

      closeExplanation: () =>
        set({ openExplanationId: null }),

      login: (user, token) => {
        const demoUser = DEMO_USERS.find((candidate) => candidate.id === user.user_id)
        set({
          loggedInUser: { ...user },
          accessToken: token,
          ...(demoUser ? { currentUser: demoUser } : {}),
        })
      },

      switchDemoUser: (user, loggedInUser, token) =>
        set({
          currentUser: user,
          loggedInUser: { ...loggedInUser },
          accessToken: token,
          openExplanationId: null,
        }),

      logout: () =>
        set({ loggedInUser: null, accessToken: null }),
    }),
    {
      name: 'xai-app-store',
      partialize: (s) => ({
        darkMode: s.darkMode,
        loggedInUser: s.loggedInUser,
        accessToken: s.accessToken,
      }),
    }
  )
)

export default useAppStore
