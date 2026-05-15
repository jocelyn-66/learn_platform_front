import { onBeforeUnmount, ref } from 'vue'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'

const AI_COVER_TIMEOUT_MS = 180_000
const AI_COVER_POLL_INTERVAL_MS = 1_500
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

type ApiEnvelope<T> = {
  code: number
  message: string
  data: T
}

type AiCoverTask = {
  taskId: string
  status: 'PENDING' | 'STARTED' | 'SUCCESS' | 'FAILURE' | 'RETRY' | string
  imageUrl?: string
  contentType?: string
  fileName?: string
  message?: string
}

function imageExtensionFromType(type: string) {
  if (type === 'image/jpeg') return 'jpg'
  if (type === 'image/webp') return 'webp'
  return 'png'
}

function unwrapData<T>(value: ApiEnvelope<T> | T): T {
  if (value && typeof value === 'object' && 'data' in value) {
    return (value as ApiEnvelope<T>).data
  }
  return value as T
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function readErrorMessage(error: unknown) {
  const responseData = (error as { response?: { data?: { message?: string } } })?.response?.data
  const message = responseData?.message || (error as { message?: string })?.message
  return message || ''
}

async function fetchImageBlob(imageUrl: string) {
  const response = await fetch(imageUrl)
  if (!response.ok) {
    throw new Error(`图片下载失败：${response.status}`)
  }
  return response.blob()
}

export function useAiCoverGenerator() {
  const ui = useUiStore()
  const aiCoverLoading = ref(false)
  const coverObjectUrl = ref('')

  function clearCoverObjectUrl() {
    if (!coverObjectUrl.value) return
    URL.revokeObjectURL(coverObjectUrl.value)
    coverObjectUrl.value = ''
  }

  async function pollAiCoverTask(taskId: string) {
    const startedAt = Date.now()

    while (Date.now() - startedAt <= AI_COVER_TIMEOUT_MS) {
      const res = await http.get(`/teacher/course-covers/generate/${encodeURIComponent(taskId)}`, {
        timeout: 15_000,
      })
      const task = unwrapData<AiCoverTask>(res.data)
      const status = String(task.status || '').toUpperCase()

      if (status === 'SUCCESS') {
        if (!task.imageUrl) {
          throw new Error('AI 封面生成成功，但没有返回图片地址')
        }
        return task
      }

      if (status === 'FAILURE') {
        throw new Error(task.message || 'AI 封面生成失败，请稍后重试')
      }

      await sleep(AI_COVER_POLL_INTERVAL_MS)
    }

    throw new Error('AI 封面生成超时，请稍后重试')
  }

  async function generateAiCover(payload: { title: string; description?: string }) {
    const title = payload.title.trim()
    if (!title) {
      ui.toast('请先填写课程标题', 'warning')
      return null
    }

    aiCoverLoading.value = true
    try {
      const createRes = await http.post('/teacher/course-covers/generate', {
        title,
        description: payload.description?.trim() ?? '',
      })
      const createdTask = unwrapData<AiCoverTask>(createRes.data)
      if (!createdTask.taskId) {
        throw new Error('AI 封面任务创建失败')
      }

      const task = await pollAiCoverTask(createdTask.taskId)
      const blob = await fetchImageBlob(task.imageUrl!)
      const imageType = blob.type || task.contentType || 'image/png'

      if (!imageType.startsWith('image/')) {
        throw new Error('Invalid image response')
      }
      if (blob.size > MAX_IMAGE_BYTES) {
        ui.toast('AI 生成的图片超过 5MB，请稍后重试', 'warning')
        return null
      }

      clearCoverObjectUrl()
      const normalizedBlob = blob.type ? blob : blob.slice(0, blob.size, imageType)
      const ext = imageExtensionFromType(imageType)
      const file = new File([normalizedBlob], task.fileName || `ai-course-cover.${ext}`, {
        type: imageType,
      })
      coverObjectUrl.value = URL.createObjectURL(normalizedBlob)

      return {
        file,
        previewUrl: coverObjectUrl.value,
        source: 'ai' as const,
      }
    } catch (error) {
      ui.toast(readErrorMessage(error) || 'AI 封面生成失败，请稍后重试', 'error')
      return null
    } finally {
      aiCoverLoading.value = false
    }
  }

  onBeforeUnmount(() => {
    clearCoverObjectUrl()
  })

  return {
    aiCoverLoading,
    coverObjectUrl,
    clearCoverObjectUrl,
    generateAiCover,
  }
}
