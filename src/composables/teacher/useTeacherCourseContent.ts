import { computed, ref } from 'vue'
import { http } from '@/lib/http'
import type { Chapter, Lesson, LessonType, ResourceItem } from '@/types/models'

export function useTeacherCourseContent(courseId: () => string) {
  const loading = ref(false)
  const chapters = ref<Chapter[]>([])

  const allLessonIds = computed(() => chapters.value.flatMap((c) => c.lessons.map((l) => l.id)))

  async function refresh() {
    loading.value = true
    try {
      const res = await http.get(`/teacher/courses/${courseId()}/chapters`)
      const data = res.data as { code: number; message: string; data: Chapter[] }
      chapters.value = data.data
    } finally {
      loading.value = false
    }
  }

  async function createChapter(payload: { title: string }) {
    const res = await http.post(`/teacher/courses/${courseId()}/chapters`, payload)
    const data = res.data as { code: number; message: string; data: Chapter }
    chapters.value = [...chapters.value, data.data].sort((a, b) => a.order - b.order)
    return data.data
  }

  async function updateChapter(chapterId: string, payload: { title: string }) {
    const res = await http.put(`/teacher/chapters/${chapterId}`, payload)
    const data = res.data as { code: number; message: string; data: Chapter }
    chapters.value = chapters.value.map((c) => (c.id === chapterId ? data.data : c))
    return data.data
  }

  async function deleteChapter(chapterId: string) {
    await http.delete(`/teacher/chapters/${chapterId}`)
    await refresh()
  }

  async function moveChapter(chapterId: string, direction: 'up' | 'down') {
    const list = [...chapters.value].sort((a, b) => a.order - b.order)
    const idx = list.findIndex((c) => c.id === chapterId)
    if (idx < 0) return
    const nextIdx = direction === 'up' ? idx - 1 : idx + 1
    if (nextIdx < 0 || nextIdx >= list.length) return
    const swapped = [...list]
    ;[swapped[idx], swapped[nextIdx]] = [swapped[nextIdx]!, swapped[idx]!]
    const order = swapped.map((c, i) => ({ ...c, order: i + 1 }))
    await http.put(`/teacher/courses/${courseId()}/chapters/reorder`, {
      chapterIds: order.map((c) => c.id),
    })
    chapters.value = order
  }

  async function createLesson(chapterId: string, payload: { title: string; type: LessonType; durationSec?: number }) {
    const res = await http.post(`/teacher/chapters/${chapterId}/lessons`, payload)
    const data = res.data as { code: number; message: string; data: Lesson }
    await refresh()
    return data.data
  }

  async function updateLesson(lessonId: string, payload: { title: string; type: LessonType; durationSec?: number }) {
    const res = await http.put(`/teacher/lessons/${lessonId}`, payload)
    const data = res.data as { code: number; message: string; data: Lesson }
    await refresh()
    return data.data
  }

  async function deleteLesson(lessonId: string) {
    await http.delete(`/teacher/lessons/${lessonId}`)
    await refresh()
  }

  async function moveLesson(chapterId: string, lessonId: string, direction: 'up' | 'down') {
    const ch = chapters.value.find((c) => c.id === chapterId)
    if (!ch) return
    const ids = ch.lessons.map((l) => l.id)
    const idx = ids.indexOf(lessonId)
    const nextIdx = direction === 'up' ? idx - 1 : idx + 1
    if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return
    const copy = [...ids]
    ;[copy[idx], copy[nextIdx]] = [copy[nextIdx]!, copy[idx]!]
    await http.put(`/teacher/chapters/${chapterId}/lessons/reorder`, { lessonIds: copy })
    await refresh()
  }

  // 上传文档资源
  async function uploadDocResource(payload: { name: string; docMarkdown: string }) {
    const res = await http.post(`/teacher/courses/${courseId()}/resources/upload`, {
      type: 'DOC',
      name: payload.name,
      docMarkdown: payload.docMarkdown,
      docSubType: 'MARKDOWN',
    })
    const data = res.data as { code: number; message: string; data: ResourceItem }
    return data.data
  }

  // 上传视频资源
  async function uploadVideoResource(payload: { file: File; name?: string }, opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal }) {
    // 检查视频类型
    const allowedTypes = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-msvideo']
    const allowedExtensions = ['mp4', 'webm', 'ogg', 'mov', 'avi']

    const fileType = payload.file.type
    const fileExtension = payload.file.name.split('.').pop()?.toLowerCase()

    if (!allowedTypes.includes(fileType) && !allowedExtensions.includes(fileExtension || '')) {
      throw new Error('该视频类型不支持，请上传 MP4、WebM、OGG、MOV 或 AVI 格式的视频')
    }

    const form = new FormData()
    form.append('file', payload.file)
    form.append('name', payload.name?.trim() || payload.file.name)
    form.append('type', 'VIDEO')

    const res = await http.post(`/teacher/courses/${courseId()}/resources/upload-file`, form, {
      signal: opts?.signal,
      onUploadProgress: (evt) => {
        const total = evt.total ?? payload.file.size
        if (!total) return
        const pct = Math.max(0, Math.min(100, Math.round((evt.loaded / total) * 100)))
        opts?.onProgress?.(pct)
      },
    })
    const data = res.data as { code: number; message: string; data: ResourceItem }
    return data.data
  }

  // 绑定资源到课时
  async function attachResourceToLesson(lessonId: string, resourceId: string) {
    const res = await http.post(`/teacher/lessons/${lessonId}/attach-resource`, { resourceId })
    const data = res.data as { code: number; message: string; data: boolean }
    return data.data
  }

  // 创建课时并上传资源（一步完成）
  async function createLessonWithResource(
    chapterId: string,
    payload: {
      title: string
      type: LessonType
      durationSec?: number
      resourceFile?: File  // 视频文件
      docMarkdown?: string // 文档内容
      docFile?: File       // 文档文件（Word/PPT/PDF）
      docSubType?: import('@/types/models').DocSubType
    },
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal }
  ) {
    // 1. 先创建课时
    const lessonRes = await http.post(`/teacher/chapters/${chapterId}/lessons`, {
      title: payload.title,
      type: payload.type,
      durationSec: payload.durationSec,
    })
    const lessonData = lessonRes.data as { code: number; message: string; data: Lesson }
    const lesson = lessonData.data

    // 2. 如果有资源，上传并绑定
    if (payload.type === 'VIDEO' && payload.resourceFile) {
      const resource = await uploadVideoResource(
        { file: payload.resourceFile, name: payload.title },
        opts
      )
      await attachResourceToLesson(lesson.id, resource.id)
    } else if (payload.type === 'DOC') {
      // Markdown 内容
      if (payload.docMarkdown?.trim()) {
        const resource = await uploadDocResource({
          name: payload.title,
          docMarkdown: payload.docMarkdown,
        })
        await attachResourceToLesson(lesson.id, resource.id)
      }
      // 文档文件（Word/PPT/PDF）
      else if (payload.docFile) {
        const form = new FormData()
        form.append('file', payload.docFile)
        form.append('name', payload.title)
        form.append('type', 'DOC')
        if (payload.docSubType) form.append('docSubType', payload.docSubType)
        const fileExt = payload.docFile.name.split('.').pop()?.toLowerCase() || ''
        form.append('fileExt', fileExt)

        const res = await http.post(`/teacher/courses/${courseId()}/resources/upload-file`, form, {
          signal: opts?.signal,
          onUploadProgress: (evt) => {
            const total = evt.total ?? payload.docFile!.size
            if (!total) return
            const pct = Math.max(0, Math.min(100, Math.round((evt.loaded / total) * 100)))
            opts?.onProgress?.(pct)
          },
        })
        const data = res.data as { code: number; message: string; data: ResourceItem }
        await attachResourceToLesson(lesson.id, data.data.id)
      }
    }

    await refresh()
    return lesson
  }

  return {
    loading,
    chapters,
    allLessonIds,
    refresh,
    createChapter,
    updateChapter,
    deleteChapter,
    moveChapter,
    createLesson,
    updateLesson,
    deleteLesson,
    moveLesson,
    uploadDocResource,
    uploadVideoResource,
    attachResourceToLesson,
    createLessonWithResource,
  }
}

