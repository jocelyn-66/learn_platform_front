import axios from 'axios'
import type { ApiResponse } from '@/types/models'
import { ElMessage } from 'element-plus'
import { readJson, removeKey, writeJson } from '@/lib/storage'
import { emitAuthInvalid, emitForbidden, emitInviteRequired } from '@/lib/appEvents'

const LS_TOKEN = 'lp:token'
const LS_REFRESH_TOKEN = 'lp:refresh-token'
const LS_USER = 'lp:user'

type RetryableConfig = NonNullable<Parameters<typeof http.request>[0]> & {
  _retry?: boolean
}

type RefreshTokenResponse = {
  access?: string
  refresh?: string
  data?: {
    access?: string
    refresh?: string
  }
}

let refreshPromise: Promise<string | null> | null = null

export const http = axios.create({
  baseURL: '/api',
  timeout: 20_000,
})

function clearAuthStorage() {
  removeKey(LS_TOKEN)
  removeKey(LS_REFRESH_TOKEN)
  removeKey(LS_USER)
}

function isAuthEndpoint(url: string) {
  return /\/auth\/login$/i.test(url) || /\/auth\/refresh$/i.test(url)
}

function readRefreshPayload(data: RefreshTokenResponse) {
  const payload = data.data && typeof data.data === 'object' ? data.data : data
  return {
    access: payload.access,
    refresh: payload.refresh,
  }
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const refreshToken = readJson<string | null>(LS_REFRESH_TOKEN, null)
    if (!refreshToken) return null

    const res = await axios.post<RefreshTokenResponse>('/api/auth/refresh', {
      refresh: refreshToken,
    })
    const tokens = readRefreshPayload(res.data)
    if (!tokens.access) return null

    writeJson(LS_TOKEN, tokens.access)
    if (tokens.refresh) {
      writeJson(LS_REFRESH_TOKEN, tokens.refresh)
    }
    return tokens.access
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

http.interceptors.request.use((config) => {
  const token = readJson<string | null>(LS_TOKEN, null)
  if (token) {
    if (!config.headers) {
      config.headers = {} as any
    }
    const headers = config.headers as any
    headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (res) => {
    const data = res.data as ApiResponse<unknown> | undefined
    if (data && typeof data.code === 'number' && typeof data.message === 'string' && 'data' in data) {
      if (data.code !== 0) {
        const apiErr = new Error(data.message) as Error & {
          status?: number
          code?: number
          traceId?: string
          response?: unknown
        }
        apiErr.status = res.status
        apiErr.code = data.code
        apiErr.traceId = data.traceId
        apiErr.response = res
        return Promise.reject(apiErr)
      }
    }
    return res
  },
  async (err) => {
    const status = err?.response?.status as number | undefined
    const data = err?.response?.data as ApiResponse<unknown> | undefined

    const url = String(err?.config?.url ?? '')
    const token = readJson<string | null>(LS_TOKEN, null)
    const config = err?.config as RetryableConfig | undefined

    if (status === 401 && !isAuthEndpoint(url)) {
      if (config && !config._retry) {
        config._retry = true
        try {
          const nextToken = await refreshAccessToken()
          if (nextToken) {
            config.headers = config.headers ?? {}
            ;(config.headers as Record<string, string>).Authorization = `Bearer ${nextToken}`
            return http.request(config)
          }
        } catch {
          // Fall through to the normal invalid-auth flow.
        }
      }

      clearAuthStorage()
      emitAuthInvalid({
        reason: token ? 'expired' : 'unauthorized',
        message: data?.message,
      })
      return Promise.reject(err)
    }

    if (status === 403 && data && typeof data.code === 'number') {
      if (data.code === 40301) {
        const m = url.match(/\/courses\/([^/]+)/)
        emitInviteRequired({ courseId: m?.[1], message: data.message })
      } else {
        emitForbidden({ message: data.message })
      }
      return Promise.reject(err)
    }

    if (!status) {
      ElMessage({ message: '网络异常，请稍后重试', type: 'error', showClose: true, duration: 2500 })
    } else if (status >= 500) {
      ElMessage({ message: '服务繁忙，请稍后重试', type: 'error', showClose: true, duration: 2500 })
    }

    return Promise.reject(err)
  },
)


