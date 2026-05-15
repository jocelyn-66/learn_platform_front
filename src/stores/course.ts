import { defineStore } from 'pinia'
import { http } from '@/lib/http'
import { readJson, writeJson } from '@/lib/storage'
import type {
  Chapter,
  CourseAccess,
  CourseDetail,
  CourseSummary,
  CourseType,
  LearningRecord,
  Lesson,
} from '@/types/models'

const LS_JOINED = 'lp:joined'
const LS_RECORDS = 'lp:learningRecords'
const LS_SEED_COURSES = 'lp:seed:courses'

export const useCourseStore = defineStore('course', {
  state: () => ({
    courses: [] as CourseSummary[],
    courseDetailMap: {} as Record<string, CourseDetail>,
    chaptersMap: {} as Record<string, Chapter[]>,
    lessonMap: {} as Record<string, Lesson>,
    accessMap: {} as Record<string, CourseAccess>,
    joined: readJson<string[]>(LS_JOINED, []),
    learningRecords: readJson<LearningRecord[]>(LS_RECORDS, []),
  }),
  getters: {
    isJoined: (state) => {
      return (courseId: string) => state.joined.includes(courseId)
    },
    accessFor: (state) => {
      return (courseId: string) => state.accessMap[courseId] ?? null
    },
  },
  actions: {
    peekCourseType(courseId: string): CourseType | null {
      const inList = this.courses.find((c) => c.id === courseId)
      if (inList) return inList.type

      const seeded = readJson<CourseSummary[]>(LS_SEED_COURSES, [])
      const hit = seeded.find((c) => c.id === courseId)
      return hit?.type ?? null
    },
    async fetchCourses(params?: { q?: string; signal?: AbortSignal }) {
      const { signal, ...rest } = params ?? {}
      const res = await http.get('/courses', { params: rest, signal })
      const data = res.data as {
        code: number
        message: string
        data: { list: CourseSummary[]; page: number; pageSize: number; total: number }
      }
      this.courses = data.data.list
    },
    async fetchCourseDetail(courseId: string) {
      const res = await http.get(`/courses/${courseId}`)
      const data = res.data as { code: number; message: string; data: CourseDetail }
      this.courseDetailMap[courseId] = data.data
    },
    async fetchChapters(courseId: string) {
      const res = await http.get(`/courses/${courseId}/chapters`)
      const data = res.data as { code: number; message: string; data: Chapter[] }
      this.chaptersMap[courseId] = data.data
    },
    async fetchAccess(courseId: string) {
      const res = await http.get(`/courses/${courseId}/access`)
      const data = res.data as { code: number; message: string; data: CourseAccess }
      this.accessMap[courseId] = data.data
    },
    async joinWithInvite(courseId: string, inviteCode: string) {
      const res = await http.post(`/courses/${courseId}/join-with-invite`, {
        inviteCode,
      })
      const data = res.data as { code: number; message: string; data: CourseAccess }
      this.accessMap[courseId] = data.data
      if (!this.joined.includes(courseId)) {
        this.joined = [...this.joined, courseId]
        writeJson(LS_JOINED, this.joined)
      }
    },
    async fetchLesson(lessonId: string) {
      const res = await http.get(`/lessons/${lessonId}`)
      const data = res.data as { code: number; message: string; data: Lesson }
      this.lessonMap[lessonId] = data.data
    },
    async reportProgress(payload: { courseId: string; lessonId: string; progressPct: number }) {
      const res = await http.post('/learning/progress', payload)
      const data = res.data as { code: number; message: string; data: LearningRecord }
      const next = data.data
      const idx = this.learningRecords.findIndex((r) => r.id === next.id)
      if (idx >= 0) {
        const copy = [...this.learningRecords]
        copy[idx] = next
        this.learningRecords = copy
      } else {
        this.learningRecords = [next, ...this.learningRecords]
      }
      writeJson(LS_RECORDS, this.learningRecords)
    },
    async fetchLearningRecords(courseId: string) {
      const res = await http.get(`/learning/records?courseId=${courseId}`)
      const data = res.data as { code: number; message: string; data: LearningRecord[] }
      // 合并到现有记录中，避免覆盖其他课程的数据
      const existingOtherCourses = this.learningRecords.filter((r) => r.courseId !== courseId)
      this.learningRecords = [...existingOtherCourses, ...data.data]
      writeJson(LS_RECORDS, this.learningRecords)
    },
    async joinPublicCourse(courseId: string) {
      const res = await http.post(`/courses/${courseId}/join`)
      const data = res.data as { code: number; message: string; data: CourseAccess }
      this.accessMap[courseId] = data.data
      if (!this.joined.includes(courseId)) {
        this.joined = [...this.joined, courseId]
        writeJson(LS_JOINED, this.joined)
      }
    },
  },
})

