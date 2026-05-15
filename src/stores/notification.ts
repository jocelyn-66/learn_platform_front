import { defineStore } from 'pinia'
import { http } from '@/lib/http'
import type { NotificationItem } from '@/types/models'
import { readJson, writeJson } from '@/lib/storage'

const LS_NOTIFICATIONS_CACHE = 'lp:notificationsCache'
const LS_USER = 'lp:user'

let poller: number | null = null

function currentUserId() {
  const u = readJson<{ id?: string } | null>(LS_USER, null)
  return u?.id ?? 'guest'
}

export const useNotificationStore = defineStore('notification', {
  state: () => ({
    list: [] as NotificationItem[],
  }),
  getters: {
    unreadCount: (state) => state.list.filter((n) => !n.read).length,
  },
  actions: {
    async fetchNotifications() {
      const isStorybook = typeof window !== 'undefined' && window.location.port === '6006'
      const uid = currentUserId()
      if (isStorybook) {
        const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
        this.list = cache[uid] ?? readJson<NotificationItem[]>('lp:notifications', [])
        return
      }
      try {
        const res = await http.get('/notifications')
        const data = res.data as {
          code: number
          message: string
          data: { list: NotificationItem[]; page: number; pageSize: number; total: number }
        }
        this.list = data.data.list
        const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
        writeJson(LS_NOTIFICATIONS_CACHE, { ...cache, [uid]: this.list })
      } catch {
        const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
        this.list = cache[uid] ?? []
      }
    },
    async markRead(id: string) {
      const uid = currentUserId()
      const res = await http.post(`/notifications/${id}/read`)
      const data = res.data as { code: number; message: string; data: boolean }
      if (!data.data) return
      this.list = this.list.map((n) => (n.id === id ? { ...n, read: true } : n))
      const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
      writeJson(LS_NOTIFICATIONS_CACHE, { ...cache, [uid]: this.list })
    },
    async markAllRead() {
      const uid = currentUserId()
      const res = await http.post('/notifications/read-all')
      const data = res.data as { code: number; message: string; data: boolean }
      if (!data.data) return
      this.list = this.list.map((n) => ({ ...n, read: true }))
      const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
      writeJson(LS_NOTIFICATIONS_CACHE, { ...cache, [uid]: this.list })
    },
    async deleteNotification(id: string) {
      const uid = currentUserId()
      const res = await http.delete(`/notifications/${id}`)
      const data = res.data as { code: number; message: string; data: boolean }
      if (!data.data) return
      this.list = this.list.filter((n) => n.id !== id)
      const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
      writeJson(LS_NOTIFICATIONS_CACHE, { ...cache, [uid]: this.list })
    },
    async deleteNotifications(ids: string[]) {
      if (ids.length === 0) return
      const uid = currentUserId()
      const res = await http.post('/notifications/delete-batch', { ids })
      const data = res.data as { code: number; message: string; data: boolean }
      if (!data.data) return
      this.list = this.list.filter((n) => !ids.includes(n.id))
      const cache = readJson<Record<string, NotificationItem[]>>(LS_NOTIFICATIONS_CACHE, {})
      writeJson(LS_NOTIFICATIONS_CACHE, { ...cache, [uid]: this.list })
    },
    startPolling(opts?: { intervalMs?: number }) {
      if (poller) return
      const ms = opts?.intervalMs ?? 8000
      poller = window.setInterval(() => {
        void this.fetchNotifications().catch(() => undefined)
      }, ms)
    },
    stopPolling() {
      if (!poller) return
      window.clearInterval(poller)
      poller = null
    },
  },
})

