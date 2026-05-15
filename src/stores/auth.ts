import { defineStore } from 'pinia'
import type { Role, UserInfo } from '@/types/models'
import { http } from '@/lib/http'
import { readJson, removeKey, writeJson } from '@/lib/storage'

type LoginPayload = {
  username: string
  password: string
}

type RegisterPayload = {
  username: string
  email: string
  password: string
  verificationCode: string
  role: Role
}

type LoginResult = {
  token: string
  refreshToken: string
  user: UserInfo
}

const LS_TOKEN = 'lp:token'
const LS_REFRESH_TOKEN = 'lp:refresh-token'
const LS_USER = 'lp:user'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: readJson<string | null>(LS_TOKEN, null),
    refreshToken: readJson<string | null>(LS_REFRESH_TOKEN, null),
    user: readJson<UserInfo | null>(LS_USER, null),
  }),
  getters: {
    roles(state): Role[] {
      return state.user?.roles ?? ['Guest']
    },
    isAuthed(state): boolean {
      return !!state.token
    },
  },
  actions: {
    async login(payload: LoginPayload) {
      let res
      try {
        res = await http.post('/auth/login', payload)
      } catch (e: any) {
        const status = e?.response?.status as number | undefined
        const canTrySeedEmail = status === 400 && payload.username && !payload.username.includes('@')
        if (!canTrySeedEmail) throw e
        res = await http.post('/auth/login', {
          ...payload,
          username: `${payload.username}@example.com`,
        })
      }
      const data = res.data as { code: number; message: string; data: LoginResult }
      this.token = data.data.token
      this.refreshToken = data.data.refreshToken
      this.user = data.data.user
      writeJson(LS_TOKEN, this.token)
      writeJson(LS_REFRESH_TOKEN, this.refreshToken)
      writeJson(LS_USER, this.user)
    },
    async register(payload: RegisterPayload) {
      const res = await http.post('/auth/register', payload)
      const data = res.data as { code: number; message: string; data: LoginResult }
      this.token = data.data.token
      this.refreshToken = data.data.refreshToken
      this.user = data.data.user
      writeJson(LS_TOKEN, this.token)
      writeJson(LS_REFRESH_TOKEN, this.refreshToken)
      writeJson(LS_USER, this.user)
      return data.data
    },
    async refreshMe() {
      if (!this.token) return
      const res = await http.get('/auth/me')
      const data = res.data as { code: number; message: string; data: UserInfo }
      this.token = readJson<string | null>(LS_TOKEN, this.token)
      this.refreshToken = readJson<string | null>(LS_REFRESH_TOKEN, this.refreshToken)
      this.user = data.data
      writeJson(LS_USER, this.user)
    },
    async updateProfile(payload: { name: string }) {
      const res = await http.put('/auth/me', payload)
      const data = res.data as { code: number; message: string; data: UserInfo }
      this.user = data.data
      writeJson(LS_USER, this.user)
    },
    async updateEmail(payload: { email: string; verificationCode: string }) {
      const res = await http.put('/auth/email', payload)
      const data = res.data as { code: number; message: string; data: UserInfo }
      this.user = data.data
      writeJson(LS_USER, this.user)
    },
    logout(opts?: { silent?: boolean }) {
      this.token = null
      this.refreshToken = null
      this.user = null
      removeKey(LS_TOKEN)
      removeKey(LS_REFRESH_TOKEN)
      removeKey(LS_USER)

      if (!opts?.silent) {
        void http.post('/auth/logout').catch(() => undefined)
      }
    },
  },
})
