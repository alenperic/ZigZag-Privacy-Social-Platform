import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import api from '@/lib/api'
import toast from 'react-hot-toast'

export interface User {
  id: string
  email: string
  username: string
  displayName: string
  bio?: string
  profileImageUrl?: string
  isVerified: boolean
  subscriptionStatus: 'free' | 'active' | 'cancelled' | 'past_due'
  isEarlyBird: boolean
  createdAt: string
}

interface AuthState {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  
  // Actions
  login: (email: string, password: string) => Promise<boolean>
  signup: (email: string, username: string, password: string, displayName: string) => Promise<boolean>
  logout: () => Promise<void>
  checkAuth: () => Promise<void>
  updateUser: (userData: Partial<User>) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isLoading: true,
      isAuthenticated: false,

      login: async (email: string, password: string) => {
        try {
          set({ isLoading: true })
          
          const response = await api.post('/auth/login', {
            email,
            password
          })
          
          const { user, token } = response.data
          
          // Set authorization header for future requests
          api.defaults.headers.common['Authorization'] = `Bearer ${token}`
          
          set({
            user,
            isAuthenticated: true,
            isLoading: false
          })
          
          toast.success('Welcome back!')
          return true
        } catch (error: any) {
          set({ isLoading: false })
          const message = error.response?.data?.message || 'Login failed'
          toast.error(message)
          return false
        }
      },

      signup: async (email: string, username: string, password: string, displayName: string) => {
        try {
          set({ isLoading: true })
          
          const response = await api.post('/auth/signup', {
            email,
            username,
            password,
            displayName
          })
          
          const { user, token } = response.data
          
          // Set authorization header for future requests
          api.defaults.headers.common['Authorization'] = `Bearer ${token}`
          
          set({
            user,
            isAuthenticated: true,
            isLoading: false
          })
          
          if (user.isEarlyBird) {
            toast.success('Welcome to ZigZag! You qualify for our Early Bird pricing! 🎉')
          } else {
            toast.success('Welcome to ZigZag!')
          }
          
          return true
        } catch (error: any) {
          set({ isLoading: false })
          const message = error.response?.data?.message || 'Signup failed'
          toast.error(message)
          return false
        }
      },

      logout: async () => {
        try {
          await api.post('/auth/logout')
        } catch (error) {
          // Continue with logout even if API call fails
        } finally {
          // Clear auth header
          delete api.defaults.headers.common['Authorization']
          
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false
          })
          
          toast.success('Logged out successfully')
        }
      },

      checkAuth: async () => {
        try {
          set({ isLoading: true })
          
          const response = await api.get('/auth/me')
          const { user } = response.data
          
          set({
            user,
            isAuthenticated: true,
            isLoading: false
          })
        } catch (error) {
          // Clear any stored auth data
          delete api.defaults.headers.common['Authorization']
          
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false
          })
        }
      },

      updateUser: (userData: Partial<User>) => {
        const currentUser = get().user
        if (currentUser) {
          set({
            user: { ...currentUser, ...userData }
          })
        }
      }
    }),
    {
      name: 'zigzag-auth',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated
      })
    }
  )
)