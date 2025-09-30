import axios from 'axios'
import toast from 'react-hot-toast'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

const api = axios.create({
  baseURL: `${API_URL}/api`,
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Add timestamp to prevent caching
    if (config.method === 'get') {
      config.params = {
        ...config.params,
        _t: Date.now()
      }
    }
    
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor
api.interceptors.response.use(
  (response) => {
    return response
  },
  (error) => {
    if (error.response) {
      const { status, data } = error.response
      
      switch (status) {
        case 401:
          // Unauthorized - redirect to login
          if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
            toast.error('Session expired. Please log in again.')
            window.location.href = '/login'
          }
          break
          
        case 402:
          // Payment required
          toast.error('Subscription required to access this feature')
          break
          
        case 403:
          // Forbidden
          toast.error('You do not have permission to perform this action')
          break
          
        case 404:
          // Not found
          if (!data?.message?.includes('not found')) {
            toast.error('Resource not found')
          }
          break
          
        case 429:
          // Rate limited
          toast.error('Too many requests. Please slow down.')
          break
          
        case 500:
          // Server error
          toast.error('Server error. Please try again later.')
          break
          
        default:
          // Other errors
          if (data?.message) {
            toast.error(data.message)
          } else {
            toast.error('Something went wrong. Please try again.')
          }
      }
    } else if (error.request) {
      // Network error
      toast.error('Network error. Please check your connection.')
    } else {
      // Other error
      toast.error('An unexpected error occurred')
    }
    
    return Promise.reject(error)
  }
)

export default api

// Specific API functions
export const authAPI = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
    
  signup: (email: string, username: string, password: string, displayName: string) =>
    api.post('/auth/signup', { email, username, password, displayName }),
    
  logout: () => api.post('/auth/logout'),
  
  me: () => api.get('/auth/me'),
  
  refresh: () => api.post('/auth/refresh'),
}

export const postsAPI = {
  // Get posts with optional filters
  getPosts: (params?: {
    page?: number
    limit?: number
    postType?: string
  }) => api.get('/posts', { params }),
  
  // Get single post
  getPost: (postId: string) => api.get(`/posts/${postId}`),
  
  // Create different types of posts
  createZigZag: (content: string) =>
    api.post('/posts/zigzag', { content, postType: 'zigzag' }),
    
  createImagePost: (formData: FormData) =>
    api.post('/posts/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    
  createVideoPost: (formData: FormData) =>
    api.post('/posts/video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    
  createBlogPost: (content: string) =>
    api.post('/posts/blog', { content, postType: 'blog' }),
    
  createLongVideo: (formData: FormData) =>
    api.post('/posts/long-video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  
  // Update post
  updatePost: (postId: string, content: string) =>
    api.put(`/posts/${postId}`, { content }),
  
  // Delete post
  deletePost: (postId: string) => api.delete(`/posts/${postId}`),
  
  // Like/unlike post
  toggleLike: (postId: string) => api.post(`/posts/${postId}/like`),
  
  // Get comments
  getComments: (postId: string, params?: { page?: number; limit?: number }) =>
    api.get(`/posts/${postId}/comments`, { params }),
  
  // Add comment
  addComment: (postId: string, content: string) =>
    api.post(`/posts/${postId}/comments`, { content }),
}

export const feedAPI = {
  // Get personalized feed
  getFeed: (params?: { page?: number; limit?: number }) =>
    api.get('/feed', { params }),
  
  // Get trending posts
  getTrending: (params?: {
    page?: number
    limit?: number
    timeframe?: '24h' | '7d' | '30d'
  }) => api.get('/feed/trending', { params }),
  
  // Get top posts by AI scores
  getTopScores: (params?: {
    page?: number
    limit?: number
    scoreType?: 'overall' | 'credibility' | 'empathy' | 'logic' | 'conciseness'
  }) => api.get('/feed/top-scores', { params }),
  
  // Search posts
  searchPosts: (query: string, params?: { page?: number; limit?: number }) =>
    api.get('/feed/search', { params: { q: query, ...params } }),
  
  // Get feed stats
  getStats: () => api.get('/feed/stats'),
}

export const userAPI = {
  // Get user profile
  getProfile: (username: string) => api.get(`/users/${username}`),
  
  // Update profile
  updateProfile: (data: {
    displayName?: string
    bio?: string
    username?: string
  }) => api.put('/users/profile', data),
  
  // Upload profile image
  uploadProfileImage: (formData: FormData) =>
    api.post('/users/profile/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  
  // Follow/unfollow user
  toggleFollow: (userId: string) => api.post(`/users/${userId}/follow`),
  
  // Get user's posts
  getUserPosts: (username: string, params?: { page?: number; limit?: number }) =>
    api.get(`/users/${username}/posts`, { params }),
  
  // Get followers
  getFollowers: (username: string, params?: { page?: number; limit?: number }) =>
    api.get(`/users/${username}/followers`, { params }),
  
  // Get following
  getFollowing: (username: string, params?: { page?: number; limit?: number }) =>
    api.get(`/users/${username}/following`, { params }),
}

export const subscriptionAPI = {
  // Get subscription status
  getStatus: () => api.get('/subscription/status'),
  
  // Create checkout session
  createCheckout: (paymentMethodId: string) =>
    api.post('/subscription/checkout', { paymentMethodId }),
  
  // Cancel subscription
  cancel: () => api.post('/subscription/cancel'),
  
  // Reactivate subscription
  reactivate: () => api.post('/subscription/reactivate'),
}

export const reportsAPI = {
  // Create report
  createReport: (data: {
    reportedUserId?: string
    reportedPostId?: string
    reportType: 'scam' | 'impersonation' | 'harassment' | 'spam' | 'other'
    description: string
  }) => api.post('/reports', data),
  
  // Get user's reports
  getMyReports: (params?: { page?: number; limit?: number }) =>
    api.get('/reports/my-reports', { params }),
  
  // Get report details
  getReport: (reportId: string) => api.get(`/reports/${reportId}`),
  
  // Get report stats
  getStats: () => api.get('/reports/stats'),
}

export const identityAPI = {
  // Check identity fingerprint
  checkIdentity: (username: string, imageHash?: string) =>
    api.post('/identity/check', { username, imageHash }),
  
  // Get identity duplicates
  getDuplicates: () => api.get('/identity/duplicates'),
  
  // Mark duplicate as false positive
  markFalsePositive: (duplicateId: string) =>
    api.put(`/identity/duplicates/${duplicateId}/false-positive`),
  
  // Get verification status
  getVerificationStatus: () => api.get('/identity/verification-status'),
}