import { useCallback, useEffect, useState } from 'react'
import { getSecurityPolicy } from '../api/admin'
import api, { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../api/axios'
import { AuthContext } from './useAuth'

const DEFAULT_ROLE_PERMISSIONS = {
  Admin: ['Read', 'Create', 'Edit', 'Approve', 'Delete', 'Archive', 'ManageUsers', 'ManageSystem'],
  Rəhbərlik: ['Read', 'Create', 'Edit', 'Approve', 'Archive'],
  Kargüzar: ['Read', 'Create', 'Edit', 'Archive'],
  İcraçı: ['Read', 'Create', 'Edit'],
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY))
  const [user, setUser] = useState(() => readStoredUser())
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)))
  const [securityPolicy, setSecurityPolicy] = useState({
    restrictPrintCopyExport: false,
    watermarkEnabled: true,
  })

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
    setToken(null)
    setUser(null)
  }, [])

  const saveSession = useCallback((accessToken, userProfile) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, accessToken)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userProfile))
    setToken(accessToken)
    setUser(userProfile)
  }, [])

  const refreshSecurityPolicy = useCallback(async () => {
    try {
      const policy = await getSecurityPolicy()
      setSecurityPolicy(policy)
      return policy
    } catch {
      return null
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    const existingToken = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!existingToken) {
      return null
    }

    try {
      const { data } = await api.get('/auth/me')
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data))
      setUser(data)
      return data
    } catch {
      clearSession()
      return null
    }
  }, [clearSession])

  useEffect(() => {
    const existingToken = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!existingToken) {
      return
    }

    let cancelled = false
    Promise.all([api.get('/auth/me'), getSecurityPolicy().catch(() => null)])
      .then(([{ data }, policy]) => {
        if (!cancelled) {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data))
          setUser(data)
          if (policy) setSecurityPolicy(policy)
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearSession()
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [clearSession])

  useEffect(() => {
    const handleUnauthorized = () => clearSession()
    window.addEventListener('dgk:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('dgk:unauthorized', handleUnauthorized)
  }, [clearSession])

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password })
      saveSession(data.accessToken, data.user)
      refreshSecurityPolicy()
      return data
    },
    [saveSession, refreshSecurityPolicy]
  )

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload)
    return data
  }, [])

  const logout = useCallback(() => {
    clearSession()
  }, [clearSession])

  const hasPermission = useCallback(
    (permission) => {
      if (!user) return false
      if (user.role === 'Admin') return true
      const perms =
        Array.isArray(user.permissions) && user.permissions.length > 0
          ? user.permissions
          : DEFAULT_ROLE_PERMISSIONS[user.role] || ['Read']
      return perms.includes(permission)
    },
    [user]
  )

  const value = {
    token,
    user,
    loading,
    securityPolicy,
    isAuthenticated: Boolean(token && user),
    hasPermission,
    login,
    register,
    logout,
    refreshProfile,
    refreshSecurityPolicy,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
