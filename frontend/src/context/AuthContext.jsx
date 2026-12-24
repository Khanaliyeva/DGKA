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

const ROLE_CLAIM_URI = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'

function extractTokenClaims(jwtToken) {
  if (!jwtToken || typeof jwtToken !== 'string') return { roles: [], permissions: [] }
  try {
    const parts = jwtToken.split('.')
    if (parts.length < 2) return { roles: [], permissions: [] }
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join('')
    )
    const payload = JSON.parse(json)
    const rawRoles = payload[ROLE_CLAIM_URI] ?? payload.role ?? []
    const rawPerms = payload.permission ?? payload.permissions ?? []
    return {
      roles: Array.isArray(rawRoles) ? rawRoles : rawRoles ? [rawRoles] : [],
      permissions: Array.isArray(rawPerms) ? rawPerms : rawPerms ? [rawPerms] : [],
    }
  } catch {
    return { roles: [], permissions: [] }
  }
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
      const { data } = await api.post('/auth/refresh')
      if (data?.accessToken && data?.user) {
        saveSession(data.accessToken, data.user)
        return data.user
      }
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        clearSession()
        return null
      }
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
  }, [clearSession, saveSession])

  useEffect(() => {
    const existingToken = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!existingToken) {
      return
    }

    let cancelled = false
    const syncSession = async () => {
      try {
        const { data } = await api.post('/auth/refresh')
        if (!cancelled && data?.accessToken && data?.user) {
          saveSession(data.accessToken, data.user)
          return true
        }
      } catch (err) {
        if (err.response?.status === 401 || err.response?.status === 403) {
          throw err
        }
      }

      const { data } = await api.get('/auth/me')
      if (!cancelled) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data))
        setUser(data)
      }
      return true
    }

    Promise.all([syncSession(), getSecurityPolicy().catch(() => null)])
      .then(([, policy]) => {
        if (!cancelled && policy) {
          setSecurityPolicy(policy)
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
  }, [clearSession, saveSession])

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

  const tokenClaims = extractTokenClaims(token)
  const normalizedRoles = user
    ? [user.role, user.roleName, user.roleDisplayName, ...tokenClaims.roles]
        .filter(Boolean)
        .map((r) => String(r).trim().toLowerCase())
    : []

  const isAdmin = normalizedRoles.some(
    (r) =>
      r === 'admin' ||
      r === 'administrator' ||
      r === 'system administrator' ||
      r === 'sistem administratoru'
  )

  const hasPermission = useCallback(
    (permission) => {
      if (!user) return false
      if (isAdmin) return true

      const claims = extractTokenClaims(token)
      const roleKey = Object.keys(DEFAULT_ROLE_PERMISSIONS).find(
        (k) => k.toLowerCase() === String(user.role || user.roleName || '').trim().toLowerCase()
      )

      const userPerms = Array.isArray(user.permissions) ? user.permissions : []
      const fallbackPerms =
        claims.permissions.length > 0
          ? claims.permissions
          : roleKey
            ? DEFAULT_ROLE_PERMISSIONS[roleKey]
            : ['Read']

      const effectivePerms = userPerms.length > 0 ? userPerms : fallbackPerms
      const target = String(permission || '').trim().toLowerCase()
      return effectivePerms.some((p) => String(p).trim().toLowerCase() === target)
    },
    [user, token, isAdmin]
  )

  const value = {
    token,
    user,
    loading,
    securityPolicy,
    isAuthenticated: Boolean(token && user),
    isAdmin,
    hasPermission,
    login,
    register,
    logout,
    refreshProfile,
    refreshSecurityPolicy,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
