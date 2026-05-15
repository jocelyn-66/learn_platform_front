import { defineStore } from 'pinia'
import { http } from '@/lib/http'
import type { BrowsingHistoryRecord, BrowsingHistorySettings, HistoryTargetType } from '@/types/models'

export type FetchHistoryParams = {
  page: number
  pageSize: number
  type?: HistoryTargetType | 'all'
  courseId?: string | 'all'
  q?: string
  since?: string | null
  until?: string | null
}

export const useHistoryStore = defineStore('history', {
  state: () => ({
    items: [] as BrowsingHistoryRecord[],
    total: 0,
    courseOptions: [] as Array<{ id: string; title: string }>,
    settings: null as BrowsingHistorySettings | null,
  }),
  actions: {
    async fetchSettings() {
      const res = await http.get('/history/settings')
      const data = res.data as { code: number; message: string; data: BrowsingHistorySettings }
      this.settings = data.data
    },
    async updateSettings(payload: BrowsingHistorySettings) {
      await http.put('/history/settings', payload)
      this.settings = payload
    },
    async fetchHistory(params: FetchHistoryParams) {
      const res = await http.get('/history', { params })
      const data = res.data as {
        code: number
        message: string
        data: { items: BrowsingHistoryRecord[]; total: number; courseOptions: Array<{ id: string; title: string }> }
      }
      this.items = data.data.items
      this.total = data.data.total
      this.courseOptions = data.data.courseOptions
    },
    async deleteRecord(id: string) {
      await http.delete(`/history/${id}`)
    },
    async clearAll() {
      await http.post('/history/clear')
    },
    async recordCourseVisit(payload: { courseId: string; courseTitle: string }) {
      await http.post('/history/record', { targetType: 'course', ...payload })
    },
    async recordLessonVisit(payload: {
      courseId: string
      courseTitle: string
      lessonId: string
      lessonTitle: string
    }) {
      await http.post('/history/record', { targetType: 'lesson', ...payload })
    },
  },
})

