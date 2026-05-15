import { computed, ref } from 'vue'
import { http } from '@/lib/http'
import type { ResourceItem, ResourceType } from '@/types/models'

export function useTeacherResources(courseId: () => string) {
  const loading = ref(false)
  const list = ref<ResourceItem[]>([])

  const byType = computed(() => {
    const map: Record<ResourceType, ResourceItem[]> = { VIDEO: [], DOC: [] }
    for (const r of list.value) map[r.type].push(r)
    return map
  })

  async function refresh() {
    loading.value = true
    try {
      const res = await http.get(`/teacher/courses/${courseId()}/resources`)
      const data = res.data as { code: number; message: string; data: ResourceItem[] }
      list.value = data.data
    } finally {
      loading.value = false
    }
  }

  async function upload(payload: {
    type: ResourceType
    name: string
    docMarkdown?: string
    file?: File
    fileExt?: string
    docSubType?: import('@/types/models').DocSubType
  }) {
    // 如果有文件，使用 FormData 上传
    if (payload.file) {
      const form = new FormData()
      form.append('file', payload.file)
      form.append('name', payload.name)
      form.append('type', payload.type)
      if (payload.fileExt) form.append('fileExt', payload.fileExt)
      if (payload.docSubType) form.append('docSubType', payload.docSubType)

      const res = await http.post(`/teacher/courses/${courseId()}/resources/upload-file`, form)
      const data = res.data as { code: number; message: string; data: ResourceItem }
      list.value = [data.data, ...list.value]
      return data.data
    }

    // 否则使用 JSON 上传（Markdown 内容）
    const res = await http.post(`/teacher/courses/${courseId()}/resources/upload`, {
      type: payload.type,
      name: payload.name,
      docMarkdown: payload.docMarkdown,
      docSubType: 'MARKDOWN',
    })
    const data = res.data as { code: number; message: string; data: ResourceItem }
    list.value = [data.data, ...list.value]
    return data.data
  }

  async function uploadVideoFile(
    payload: { file: File; name?: string },
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal },
  ) {
    const form = new FormData()
    form.append('file', payload.file)
    form.append('name', payload.name?.trim() || payload.file.name)
    form.append('type', 'VIDEO')  // 添加视频类型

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
    list.value = [data.data, ...list.value]
    return data.data
  }

  async function remove(resourceId: string) {
    await http.delete(`/teacher/resources/${resourceId}`)
    list.value = list.value.filter((r) => r.id !== resourceId)
  }

  async function attachToLesson(payload: { lessonId: string; resourceId: string }) {
    const res = await http.post(`/teacher/lessons/${payload.lessonId}/attach-resource`, {
      resourceId: payload.resourceId,
    })
    const data = res.data as { code: number; message: string; data: boolean }
    return data.data
  }

  return { loading, list, byType, refresh, upload, uploadVideoFile, remove, attachToLesson }
}

