<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { LessonType, ResourceItem } from '@/types/models'
import { useUiStore } from '@/stores/ui'
import { useTeacherCourseContent } from '@/composables/teacher/useTeacherCourseContent'
import { useTeacherResources } from '@/composables/teacher/useTeacherResources'
import { FileText, Video, Link2, ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

const courseId = computed(() => String(route.params.courseId))

const {
  loading: contentLoading,
  chapters,
  refresh,
  createChapter,
  updateChapter,
  deleteChapter,
  moveChapter,
  createLesson,
  updateLesson,
  deleteLesson,
  moveLesson,
  createLessonWithResource,
} = useTeacherCourseContent(() => courseId.value)

const {
  list: resourceList,
  refresh: refreshResources,
} = useTeacherResources(() => courseId.value)

const chapterDialog = reactive({
  open: false,
  mode: 'create' as 'create' | 'edit',
  chapterId: '' as string,
  title: '' as string,
})

// 课时弹窗状态
const lessonDialog = reactive({
  open: false,
  mode: 'create' as 'create' | 'edit',
  chapterId: '' as string,
  lessonId: '' as string,
  title: '' as string,
  type: 'VIDEO' as LessonType,
  durationSec: 600 as number,
  // 资源相关
  resourceFile: null as File | null,  // 视频文件
  docMarkdown: '' as string,          // 文档内容
  docSubType: 'MARKDOWN' as import('@/types/models').DocSubType,  // 文档子类型
  docFile: null as File | null,       // 文档文件
  uploadProgress: 0 as number,
  uploadStatus: 'idle' as 'idle' | 'uploading' | 'success' | 'error',
})

const saving = ref(false)

function openCreateChapter() {
  chapterDialog.open = true
  chapterDialog.mode = 'create'
  chapterDialog.chapterId = ''
  chapterDialog.title = ''
}

function openEditChapter(chapterId: string, title: string) {
  chapterDialog.open = true
  chapterDialog.mode = 'edit'
  chapterDialog.chapterId = chapterId
  chapterDialog.title = title
}

async function submitChapter() {
  if (!chapterDialog.title.trim()) {
    ui.toast('请输入章节标题', 'warning')
    return
  }
  saving.value = true
  try {
    if (chapterDialog.mode === 'create') {
      await createChapter({ title: chapterDialog.title.trim() })
      ui.toast('章节已创建', 'success')
    } else {
      await updateChapter(chapterDialog.chapterId, { title: chapterDialog.title.trim() })
      ui.toast('章节已更新', 'success')
    }
    chapterDialog.open = false
  } catch (e: any) {
    ui.toast((e?.message as string | undefined) ?? '操作失败', 'error')
  } finally {
    saving.value = false
  }
}

function resetLessonDialog() {
  lessonDialog.open = false
  lessonDialog.chapterId = ''
  lessonDialog.lessonId = ''
  lessonDialog.title = ''
  lessonDialog.type = 'VIDEO'
  lessonDialog.durationSec = 600
  lessonDialog.resourceFile = null
  lessonDialog.docMarkdown = ''
  lessonDialog.docSubType = 'MARKDOWN'
  lessonDialog.docFile = null
  lessonDialog.uploadProgress = 0
  lessonDialog.uploadStatus = 'idle'
}

function openCreateLesson(chapterId: string) {
  lessonDialog.open = true
  lessonDialog.mode = 'create'
  lessonDialog.chapterId = chapterId
  lessonDialog.lessonId = ''
  lessonDialog.title = ''
  lessonDialog.type = 'VIDEO'
  lessonDialog.durationSec = 600
  lessonDialog.resourceFile = null
  lessonDialog.docMarkdown = ''
  lessonDialog.docSubType = 'MARKDOWN'
  lessonDialog.docFile = null
  lessonDialog.uploadProgress = 0
  lessonDialog.uploadStatus = 'idle'
}

function openEditLesson(payload: { chapterId: string; lessonId: string; title: string; type: LessonType; durationSec?: number; resourceId?: string }) {
  lessonDialog.open = true
  lessonDialog.mode = 'edit'
  lessonDialog.chapterId = payload.chapterId
  lessonDialog.lessonId = payload.lessonId
  lessonDialog.title = payload.title
  lessonDialog.type = payload.type
  lessonDialog.durationSec = payload.durationSec ?? 600
  lessonDialog.resourceFile = null
  lessonDialog.docMarkdown = ''
  lessonDialog.docSubType = 'MARKDOWN'
  lessonDialog.docFile = null
  lessonDialog.uploadProgress = 0
  lessonDialog.uploadStatus = 'idle'
}

// 获取视频时长
function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      resolve(Math.round(video.duration))
      URL.revokeObjectURL(video.src)
    }
    video.onerror = () => reject(new Error('无法获取视频时长'))
    video.src = URL.createObjectURL(file)
  })
}

// 格式化时长为 MM:SS 或 HH:MM:SS
function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '00:00'
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const pad = (n: number) => n.toString().padStart(2, '0')
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
  }
  return `${pad(mins)}:${pad(secs)}`
}

// 获取课时类型显示标签
function getLessonTypeLabel(lesson: { type: string; resourceId?: string }): string {
  if (lesson.type === 'VIDEO') return '视频'
  if (lesson.type === 'DOC') {
    // 从资源列表查找对应的资源
    const resource = resourceList.value.find((r: ResourceItem) => r.id === lesson.resourceId)
    const subTypeMap: Record<string, string> = {
      'MARKDOWN': 'Markdown',
      'WORD': 'Word',
      'PPT': 'PPT',
      'PDF': 'PDF',
      'OTHER': '文档'
    }
    return subTypeMap[resource?.docSubType || 'OTHER'] || '文档'
  }
  return lesson.type
}

// 选择视频文件
async function pickVideoFile(evt: Event) {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  if (!file) return

  const maxBytes = 200 * 1024 * 1024
  const nameLower = file.name.toLowerCase()
  const mimeLower = (file.type || '').toLowerCase()
  const allowedTypes = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-msvideo']
  const allowedExtensions = ['mp4', 'webm', 'ogg', 'mov', 'avi']
  const fileExtension = nameLower.split('.').pop() || ''

  const okType = allowedTypes.includes(mimeLower) || allowedExtensions.includes(fileExtension)

  if (!okType) {
    ui.toast('该视频类型不支持，请上传 MP4、WebM、OGG、MOV 或 AVI 格式的视频', 'warning')
    return
  }
  if (file.size > maxBytes) {
    ui.toast('视频文件过大（最大 200MB）', 'warning')
    return
  }

  lessonDialog.resourceFile = file
  lessonDialog.uploadStatus = 'idle'
  // 自动设置资源名称为文件名（如果没有填写）
  if (!lessonDialog.title.trim()) {
    lessonDialog.title = file.name.replace(/\.[^/.]+$/, '')
  }

  // 自动获取视频时长
  try {
    const duration = await getVideoDuration(file)
    lessonDialog.durationSec = duration
  } catch {
    // 如果获取失败，使用默认时长
    lessonDialog.durationSec = 600
  }
}

// 检测文档子类型
function detectDocSubType(fileName: string): import('@/types/models').DocSubType {
  const ext = fileName.toLowerCase().split('.').pop() || ''
  switch (ext) {
    case 'md':
    case 'markdown':
      return 'MARKDOWN'
    case 'doc':
    case 'docx':
      return 'WORD'
    case 'ppt':
    case 'pptx':
      return 'PPT'
    case 'pdf':
      return 'PDF'
    default:
      return 'OTHER'
  }
}

// 导入文档文件
async function importDocFile(evt: Event) {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  const subType = detectDocSubType(file.name)
  lessonDialog.docSubType = subType

  // Markdown 文件直接读取内容
  if (subType === 'MARKDOWN' || file.name.toLowerCase().endsWith('.txt')) {
    const text = await file.text().catch(() => '')
    if (!text.trim()) {
      ui.toast('文件内容为空或读取失败', 'warning')
      return
    }
    lessonDialog.docMarkdown = text
    lessonDialog.docFile = null
  } else {
    // Word, PPT, PDF 等文件保存文件信息
    const maxBytes = 50 * 1024 * 1024 // 50MB
    if (file.size > maxBytes) {
      ui.toast('文件过大（最大 50MB）', 'warning')
      return
    }
    lessonDialog.docFile = file
    lessonDialog.docMarkdown = ''
  }

  // 自动设置资源名称为文件名（如果没有填写）
  if (!lessonDialog.title.trim()) {
    lessonDialog.title = file.name.replace(/\.[^/.]+$/, '')
  }
  input.value = ''
}

async function submitLesson() {
  if (!lessonDialog.title.trim()) {
    ui.toast('请输入课时标题', 'warning')
    return
  }

  // 创建模式：需要上传资源
  if (lessonDialog.mode === 'create') {
    // 视频类型需要文件
    if (lessonDialog.type === 'VIDEO' && !lessonDialog.resourceFile) {
      ui.toast('请选择视频文件', 'warning')
      return
    }
    // 文档类型需要内容或文件
    if (lessonDialog.type === 'DOC') {
      if (lessonDialog.docSubType === 'MARKDOWN' && !lessonDialog.docMarkdown.trim()) {
        ui.toast('请输入文档内容', 'warning')
        return
      }
      if (lessonDialog.docSubType !== 'MARKDOWN' && !lessonDialog.docFile) {
        ui.toast('请选择文档文件', 'warning')
        return
      }
    }
  }

  saving.value = true
  lessonDialog.uploadStatus = 'uploading'

  try {
    if (lessonDialog.mode === 'create') {
      // 使用新的方法创建课时并上传资源
      await createLessonWithResource(
        lessonDialog.chapterId,
        {
          title: lessonDialog.title.trim(),
          type: lessonDialog.type,
          durationSec: lessonDialog.type === 'VIDEO' ? lessonDialog.durationSec : undefined,
          resourceFile: lessonDialog.resourceFile || undefined,
          docMarkdown: lessonDialog.docMarkdown || undefined,
          docFile: lessonDialog.docFile || undefined,
          docSubType: lessonDialog.docSubType,
        },
        {
          onProgress: (pct) => {
            lessonDialog.uploadProgress = pct
          },
        }
      )
      lessonDialog.uploadStatus = 'success'
      ui.toast('课时已创建', 'success')
    } else {
      // 编辑模式：只更新课时基本信息
      await updateLesson(lessonDialog.lessonId, {
        title: lessonDialog.title.trim(),
        type: lessonDialog.type,
        durationSec: lessonDialog.type === 'VIDEO' ? lessonDialog.durationSec : undefined,
      })
      ui.toast('课时已更新', 'success')
    }
    resetLessonDialog()
  } catch (e: any) {
    lessonDialog.uploadStatus = 'error'
    ui.toast((e?.message as string | undefined) ?? '操作失败', 'error')
  } finally {
    saving.value = false
  }
}

function goBack() {
  router.back()
}

onMounted(() => {
  void refresh().catch(() => ui.toast('加载课时失败', 'error'))
  void refreshResources().catch(() => ui.toast('加载资源失败', 'error'))
})
</script>

<template>
  <div class="mx-auto max-w-[980px] space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">内容编排</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">课程ID：{{ courseId }}</div>
        </div>
      </div>
      <div class="mt-4 flex flex-wrap justify-end gap-2">
        <ElButton class="app-btn" :disabled="contentLoading" @click="refresh">刷新</ElButton>
        <ElButton class="app-btn" type="primary" @click="openCreateChapter">新增章节</ElButton>
      </div>
    </div>

    <div v-if="contentLoading" class="app-card h-[320px] animate-pulse" />
    <div v-else class="app-card px-6 py-5">
      <ElEmpty v-if="!chapters.length" description="暂无章节" />
      <div v-else class="space-y-3">
        <div
          v-for="ch in chapters"
          :key="ch.id"
          class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-4"
        >
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <div class="truncate text-sm font-semibold">{{ ch.order+1 }}. {{ ch.title }}</div>
              <div class="mt-1 text-xs text-[color:var(--muted)]">{{ ch.lessons?.length || 0 }} 节课时</div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <ElButton class="app-btn" size="small" @click="moveChapter(ch.id, 'up')">上移</ElButton>
              <ElButton class="app-btn" size="small" @click="moveChapter(ch.id, 'down')">下移</ElButton>
              <ElButton class="app-btn" size="small" @click="openEditChapter(ch.id, ch.title)">编辑</ElButton>
              <ElPopconfirm title="确认删除该章节及其课时？" @confirm="deleteChapter(ch.id)">
                <template #reference>
                  <ElButton class="app-btn" size="small" type="danger" plain>删除</ElButton>
                </template>
              </ElPopconfirm>
              <ElButton class="app-btn" size="small" type="primary" plain @click="openCreateLesson(ch.id)">
                新增课时
              </ElButton>
            </div>
          </div>

          <div v-if="!(ch.lessons?.length)" class="mt-3">
            <ElEmpty description="暂无课时" />
          </div>
          <div v-else class="mt-3 space-y-2">
            <div
              v-for="(l, idx) in ch.lessons"
              :key="l.id"
              class="app-card-hover flex flex-col gap-2 rounded-[12px] bg-white/55 px-4 py-3 text-sm dark:bg-white/5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0">
                <div class="truncate font-medium">{{ idx + 1 }} · {{ l.title }}</div>
                <div class="mt-1 flex items-center gap-2 text-xs text-[color:var(--muted)]">
                  <span>{{ getLessonTypeLabel(l) }}</span>
                  <span v-if="l.type === 'VIDEO' && l.durationSec">· {{ formatDuration(l.durationSec) }}</span>
                  <span v-if="l.resourceId" class="flex items-center gap-1 text-green-600">
                    <Link2 class="h-3 w-3" />
                    已绑定资源
                  </span>
                  <span v-else class="flex items-center gap-1 text-orange-500">
                    未绑定资源
                  </span>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <ElButton class="app-btn" size="small" @click="moveLesson(ch.id, l.id, 'up')">上移</ElButton>
                <ElButton class="app-btn" size="small" @click="moveLesson(ch.id, l.id, 'down')">下移</ElButton>
                <ElButton
                  class="app-btn"
                  size="small"
                  @click="openEditLesson({ chapterId: ch.id, lessonId: l.id, title: l.title, type: l.type, durationSec: l.durationSec, resourceId: l.resourceId })"
                >
                  编辑
                </ElButton>
                <ElPopconfirm title="确认删除该课时？" @confirm="deleteLesson(l.id)">
                  <template #reference>
                    <ElButton class="app-btn" size="small" type="danger" plain>删除</ElButton>
                  </template>
                </ElPopconfirm>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <ElDialog v-model="chapterDialog.open" :title="chapterDialog.mode === 'create' ? '新增章节' : '编辑章节'" width="520px">
      <ElForm label-position="top">
        <ElFormItem label="章节标题">
          <ElInput v-model="chapterDialog.title" placeholder="请输入章节标题" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="chapterDialog.open = false">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="saving" @click="submitChapter">保存</ElButton>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="lessonDialog.open" :title="lessonDialog.mode === 'create' ? '新增课时' : '编辑课时'" width="600px" destroy-on-close>
      <ElForm label-position="top">
        <ElFormItem label="课时标题">
          <ElInput v-model="lessonDialog.title" placeholder="请输入课时标题" />
        </ElFormItem>

        <ElFormItem label="课时类型">
          <ElRadioGroup v-model="lessonDialog.type" :disabled="lessonDialog.mode === 'edit'">
            <ElRadioButton label="VIDEO">
              <span class="flex items-center gap-1">
                <Video class="h-4 w-4" />
                视频
              </span>
            </ElRadioButton>
            <ElRadioButton label="DOC">
              <span class="flex items-center gap-1">
                <FileText class="h-4 w-4" />
                文档
              </span>
            </ElRadioButton>
          </ElRadioGroup>
        </ElFormItem>

        <!-- 视频类型：文件上传 -->
        <template v-if="lessonDialog.type === 'VIDEO'">
          <template v-if="lessonDialog.mode === 'create'">
            <ElFormItem label="视频文件" required>
              <div class="space-y-3">
                <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
                  <div class="text-xs text-[color:var(--muted)]">选择视频文件（mp4/webm/ogg，最大 200MB）</div>
                  <div class="mt-2 flex flex-col gap-2">
                    <label class="app-btn cursor-pointer rounded-[12px] bg-white/70 px-3 py-2 text-sm dark:bg-white/10 inline-flex items-center justify-center w-fit">
                      <Video class="h-4 w-4 mr-2" />
                      选择文件
                      <input class="hidden" type="file" accept="video/*,.mp4,.webm,.ogg" @change="pickVideoFile" />
                    </label>

                    <div v-if="lessonDialog.resourceFile" class="text-sm">
                      <div class="font-medium">已选择：{{ lessonDialog.resourceFile.name }}</div>
                      <div class="text-xs text-[color:var(--muted)]">
                        {{ Math.round(lessonDialog.resourceFile.size / 1024 / 1024) }}MB
                      </div>
                    </div>

                    <ElProgress
                      v-if="lessonDialog.uploadStatus !== 'idle' && lessonDialog.uploadStatus !== 'error'"
                      :percentage="lessonDialog.uploadProgress"
                      :status="lessonDialog.uploadStatus === 'success' ? 'success' : undefined"
                    />
                  </div>
                </div>

                <!-- 显示自动获取的视频时长 -->
                <div v-if="lessonDialog.resourceFile && lessonDialog.durationSec > 0" class="rounded-[12px] bg-green-50 dark:bg-green-900/20 px-4 py-3">
                  <div class="text-xs text-green-600 dark:text-green-400">视频时长（自动获取）</div>
                  <div class="mt-1 text-lg font-semibold text-green-700 dark:text-green-300">
                    {{ formatDuration(lessonDialog.durationSec) }}
                  </div>
                </div>
              </div>
            </ElFormItem>
          </template>

          <!-- 编辑模式：只显示时长 -->
          <div v-else class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
            <div class="text-xs text-[color:var(--muted)]">视频时长</div>
            <div class="mt-1 text-lg font-semibold">{{ formatDuration(lessonDialog.durationSec) }}</div>
          </div>
        </template>

        <!-- 文档类型 -->
        <template v-if="lessonDialog.type === 'DOC'">
          <template v-if="lessonDialog.mode === 'create'">
            <!-- 文档格式选择 -->
            <ElFormItem label="文档格式">
              <ElRadioGroup v-model="lessonDialog.docSubType">
                <ElRadioButton label="MARKDOWN">Markdown</ElRadioButton>
                <ElRadioButton label="WORD">Word</ElRadioButton>
                <ElRadioButton label="PPT">PPT</ElRadioButton>
                <ElRadioButton label="PDF">PDF</ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>

            <!-- Markdown 编辑器 -->
            <template v-if="lessonDialog.docSubType === 'MARKDOWN'">
              <ElFormItem label="文档内容" required>
                <div class="space-y-3">
                  <div class="flex items-center justify-between">
                    <div class="text-xs text-[color:var(--muted)]">支持 Markdown 格式</div>
                    <label class="app-btn cursor-pointer rounded-[12px] bg-[color:var(--surface-2)] px-3 py-2 text-xs inline-flex items-center">
                      <FileText class="h-3 w-3 mr-1" />
                      导入 .md/.txt 文件
                      <input class="hidden" type="file" accept=".md,.txt" @change="importDocFile" />
                    </label>
                  </div>
                  <ElInput
                    v-model="lessonDialog.docMarkdown"
                    type="textarea"
                    :rows="10"
                    placeholder="请输入 Markdown 文档内容..."
                  />
                </div>
              </ElFormItem>
            </template>

            <!-- 文件上传（Word/PPT/PDF） -->
            <template v-else>
              <ElFormItem label="文档文件" required>
                <div class="space-y-3">
                  <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
                    <div class="text-xs text-[color:var(--muted)]">
                      选择 {{ lessonDialog.docSubType === 'WORD' ? 'Word' : lessonDialog.docSubType === 'PPT' ? 'PPT' : 'PDF' }} 文件（最大 50MB）
                    </div>
                    <div class="mt-2 flex flex-col gap-2">
                      <label class="app-btn cursor-pointer rounded-[12px] bg-white/70 px-3 py-2 text-sm dark:bg-white/10 inline-flex items-center justify-center w-fit">
                        <FileText class="h-4 w-4 mr-2" />
                        选择文件
                        <input
                          class="hidden"
                          type="file"
                          :accept="lessonDialog.docSubType === 'WORD' ? '.doc,.docx' : lessonDialog.docSubType === 'PPT' ? '.ppt,.pptx' : '.pdf'"
                          @change="importDocFile"
                        />
                      </label>

                      <div v-if="lessonDialog.docFile" class="text-sm">
                        <div class="font-medium">已选择：{{ lessonDialog.docFile.name }}</div>
                        <div class="text-xs text-[color:var(--muted)]">
                          {{ Math.round(lessonDialog.docFile.size / 1024 / 1024) }}MB
                        </div>
                      </div>

                      <ElProgress
                        v-if="lessonDialog.uploadStatus !== 'idle' && lessonDialog.uploadStatus !== 'error'"
                        :percentage="lessonDialog.uploadProgress"
                        :status="lessonDialog.uploadStatus === 'success' ? 'success' : undefined"
                      />
                    </div>
                  </div>
                </div>
              </ElFormItem>
            </template>
          </template>
          <div v-else class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 text-sm text-[color:var(--muted)]">
            编辑模式下暂不支持修改文档内容，如需修改请删除后重新创建。
          </div>
        </template>
      </ElForm>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="resetLessonDialog">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="saving" @click="submitLesson">
            {{ lessonDialog.mode === 'create' ? '创建并上传' : '保存' }}
          </ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>

