<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useTeacherResources } from '@/composables/teacher/useTeacherResources'
import { useTeacherCourseContent } from '@/composables/teacher/useTeacherCourseContent'
import { http } from '@/lib/http'
import type { ResourceItem, ResourceType, CourseDetail } from '@/types/models'
import { ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

const courseId = computed(() => String(route.params.courseId))
const targetLessonId = ref<string | null>(typeof route.query.lessonId === 'string' ? route.query.lessonId : null)

// 课程信息
const courseName = ref('')
const courseLoading = ref(false)

// 获取课程信息
async function fetchCourseInfo() {
  courseLoading.value = true
  try {
    const res = await http.get(`/teacher/courses/${courseId.value}`)
    const data = res.data as { code: number; message: string; data: CourseDetail }
    courseName.value = data.data.title
  } catch (e: any) {
    console.error('获取课程信息失败', e)
    courseName.value = '未知课程'
  } finally {
    courseLoading.value = false
  }
}

const {
  loading: contentLoading,
  chapters,
  refresh: refreshContent,
} = useTeacherCourseContent(() => courseId.value)

const {
  loading: resourcesLoading,
  list: resourceList,
  refresh: refreshResources,
  upload,
  uploadVideoFile,
  remove,
  attachToLesson,
} = useTeacherResources(() => courseId.value)

const lessonOptions = computed(() => {
  return chapters.value.flatMap((ch) =>
    ch.lessons.map((l) => ({
      id: l.id,
      label: `${ch.order}. ${ch.title} / ${l.title} (${l.type})`,
    })),
  )
})

// 章节选项（用于绑定弹窗）
const chapterOptions = computed(() => {
  return chapters.value.map((ch) => ({
    id: ch.id,
    label: `${ch.order}. ${ch.title}`,
  }))
})

// 根据选中的章节和资源类型获取可绑定的课时
const filteredLessonOptions = computed(() => {
  if (!attachDialog.chapterId) return []

  const chapter = chapters.value.find((ch) => ch.id === attachDialog.chapterId)
  if (!chapter) return []

  return chapter.lessons
    .filter((l) => {
      // 如果资源类型已知，只显示匹配类型的课时
      if (attachDialog.resourceType) {
        return l.type === attachDialog.resourceType
      }
      return true
    })
    .map((l, idx) => ({
      id: l.id,
      label: `${idx + 1}. ${l.title}`,
    }))
})

// 搜索和筛选状态
const searchQuery = ref('')
const filterType = ref<'ALL' | 'VIDEO' | 'DOC'>('ALL')
const filterDocSubType = ref<'ALL' | 'MARKDOWN' | 'WORD' | 'PPT' | 'PDF' | 'OTHER'>('ALL')

// 过滤后的资源列表
const filteredResourceList = computed(() => {
  return resourceList.value.filter((resource) => {
    // 按名称搜索
    if (searchQuery.value && !resource.name.toLowerCase().includes(searchQuery.value.toLowerCase())) {
      return false
    }
    // 按类型筛选
    if (filterType.value !== 'ALL' && resource.type !== filterType.value) {
      return false
    }
    // 按文档子类型筛选
    if (resource.type === 'DOC' && filterDocSubType.value !== 'ALL') {
      if (resource.docSubType !== filterDocSubType.value) {
        return false
      }
    }
    return true
  })
})

const uploadForm = reactive({
  tab: 'VIDEO' as ResourceType,
  name: '' as string,
  docMarkdown: '' as string,
  uploading: false,
})

// 文档文件上传状态
const docUpload = reactive({
  file: null as File | null,
  fileExt: '' as string,
  docSubType: 'MARKDOWN' as import('@/types/models').DocSubType,
})

const videoUpload = reactive({
  file: null as File | null,
  progress: 0 as number,
  status: 'idle' as 'idle' | 'uploading' | 'success' | 'exception',
})

const attachDialog = reactive({
  open: false,
  resourceId: '' as string,
  resourceType: '' as 'VIDEO' | 'DOC' | '',
  chapterId: '' as string,
  lessonId: '' as string,
  saving: false,
})

// 预览弹窗状态
const previewDialog = reactive({
  open: false,
  resource: null as ResourceItem | null,
})

// 打开预览
function openPreview(resource: ResourceItem) {
  previewDialog.resource = resource
  previewDialog.open = true
}

// 关闭预览
function closePreview() {
  previewDialog.open = false
  previewDialog.resource = null
}

// 简单的 Markdown 转 HTML（仅支持基础语法）
function simpleMarkdownToHtml(md: string): string {
  if (!md) return ''
  return md
    // 代码块
    .replace(/```([\s\S]*?)```/g, '<pre class="bg-gray-100 dark:bg-gray-800 p-3 rounded overflow-auto"><code>$1</code></pre>')
    // 行内代码
    .replace(/`([^`]+)`/g, '<code class="bg-gray-100 dark:bg-gray-800 px-1 rounded">$1</code>')
    // 标题
    .replace(/^### (.*$)/gim, '<h3 class="text-lg font-semibold mt-4 mb-2">$1</h3>')
    .replace(/^## (.*$)/gim, '<h2 class="text-xl font-bold mt-5 mb-3">$1</h2>')
    .replace(/^# (.*$)/gim, '<h1 class="text-2xl font-bold mt-6 mb-4">$1</h1>')
    // 粗体和斜体
    .replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    // 链接
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-blue-500 hover:underline" target="_blank">$1</a>')
    // 列表
    .replace(/^\* (.*$)/gim, '<li class="ml-4">$1</li>')
    .replace(/(<li.*<\/li>\n?)+/g, '<ul class="list-disc my-2">$&</ul>')
    // 段落
    .replace(/\n\n/g, '</p><p class="my-2">')
    // 换行
    .replace(/\n/g, '<br>')
}

// 格式化文件大小
function formatSize(bytes?: number): string {
  if (!bytes) return '-'
  if (bytes < 1024) return bytes + 'B'
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + 'KB'
  return Math.round(bytes / 1024 / 1024) + 'MB'
}

// 获取资源类型显示标签
function getResourceTypeLabel(resource: ResourceItem): string {
  if (resource.type === 'VIDEO') return '视频'
  if (resource.type === 'DOC') {
    const subTypeMap: Record<string, string> = {
      'MARKDOWN': 'Markdown',
      'WORD': 'Word',
      'PPT': 'PPT',
      'PDF': 'PDF',
      'OTHER': '其他文档'
    }
    return subTypeMap[resource.docSubType || 'OTHER'] || '文档'
  }
  return resource.type
}

function openAttach(resourceId: string) {
  const resource = resourceList.value.find((r) => r.id === resourceId)
  attachDialog.open = true
  attachDialog.resourceId = resourceId
  attachDialog.resourceType = resource?.type || ''
  attachDialog.chapterId = ''
  attachDialog.lessonId = ''
}

// 当章节变化时，清空课时选择
watch(
  () => attachDialog.chapterId,
  () => {
    attachDialog.lessonId = ''
  }
)

async function attach() {
  if (!attachDialog.lessonId) {
    ui.toast('请选择课时', 'warning')
    return
  }
  attachDialog.saving = true
  try {
    await attachToLesson({ lessonId: attachDialog.lessonId, resourceId: attachDialog.resourceId })
    ui.toast('已绑定到课时', 'success')
    attachDialog.open = false
  } catch (e: any) {
    ui.toast((e?.message as string | undefined) ?? '绑定失败', 'error')
  } finally {
    attachDialog.saving = false
  }
}

async function removeResource(id: string) {
  await remove(id).then(() => ui.toast('已删除资源', 'success')).catch(() => ui.toast('删除失败', 'error'))
}

async function submitUpload() {
  if (!uploadForm.name.trim()) {
    ui.toast('请输入资源名称', 'warning')
    return
  }
  if (uploadForm.tab === 'DOC' && !uploadForm.docMarkdown.trim()) {
    ui.toast('请输入或导入文档内容', 'warning')
    return
  }
  uploadForm.uploading = true
  try {
    await upload({
      type: uploadForm.tab,
      name: uploadForm.name.trim(),
      docMarkdown: uploadForm.tab === 'DOC' ? uploadForm.docMarkdown : undefined,
      docSubType: uploadForm.tab === 'DOC' ? 'MARKDOWN' : undefined,
    })
    ui.toast('资源已上传', 'success')
    uploadForm.name = ''
    uploadForm.docMarkdown = ''
  } catch (e: any) {
    ui.toast((e?.message as string | undefined) ?? '上传失败', 'error')
  } finally {
    uploadForm.uploading = false
  }
}

function pickVideoFile(evt: Event) {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  if (!file) return

  const maxBytes = 200 * 1024 * 1024
  const nameLower = file.name.toLowerCase()
  const mimeLower = (file.type || '').toLowerCase()
  const okType =
    mimeLower.startsWith('video/') ||
    nameLower.endsWith('.mp4') ||
    nameLower.endsWith('.webm') ||
    nameLower.endsWith('.ogg')

  if (!okType) {
    ui.toast('不支持的视频格式，请上传 mp4/webm/ogg', 'warning')
    return
  }
  if (file.size > maxBytes) {
    ui.toast('视频文件过大（最大 200MB）', 'warning')
    return
  }

  videoUpload.file = file
  uploadForm.tab = 'VIDEO'
  uploadForm.name = uploadForm.name || file.name.replace(/\.[^/.]+$/, '')
  videoUpload.progress = 0
  videoUpload.status = 'idle'
}

async function submitVideoFile() {
  if (!videoUpload.file) {
    ui.toast('请选择视频文件', 'warning')
    return
  }
  if (!uploadForm.name.trim()) {
    ui.toast('请输入资源名称', 'warning')
    return
  }

  videoUpload.status = 'uploading'
  videoUpload.progress = 0
  uploadForm.uploading = true

  const start = Date.now()
  const timer = window.setInterval(() => {
    if (videoUpload.status !== 'uploading') return
    const elapsed = Date.now() - start
    const next = Math.min(95, Math.round((elapsed / 1200) * 95))
    videoUpload.progress = Math.max(videoUpload.progress, next)
  }, 80)

  try {
    await uploadVideoFile(
      { file: videoUpload.file, name: uploadForm.name.trim() },
      {
        onProgress: (pct) => {
          videoUpload.progress = Math.max(videoUpload.progress, pct)
        },
      },
    )
    videoUpload.progress = 100
    videoUpload.status = 'success'
    ui.toast('视频已上传', 'success')
    videoUpload.file = null
    uploadForm.name = ''
  } catch (e: any) {
    videoUpload.status = 'exception'
    const status = e?.response?.status as number | undefined
    const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined)
    if (status === 403) ui.toast(`无权限上传：请确认使用讲师账号且为该课程讲师${msg ? `（${msg}）` : ''}`, 'error')
    else if (status === 401) ui.toast('请先登录后再上传', 'warning')
    else ui.toast(msg ?? '上传失败，请稍后重试', 'error')
  } finally {
    window.clearInterval(timer)
    uploadForm.uploading = false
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

// 获取文件扩展名
function getFileExt(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() || ''
}

async function importDocFile(evt: Event) {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  const ext = getFileExt(file.name)
  const subType = detectDocSubType(file.name)

  // Markdown 文件直接读取内容
  if (subType === 'MARKDOWN' || ext === 'txt') {
    const text = await file.text().catch(() => '')
    if (!text.trim()) {
      ui.toast('文件内容为空或读取失败', 'warning')
      return
    }
    uploadForm.tab = 'DOC'
    uploadForm.name = uploadForm.name || file.name.replace(/\.[^/.]+$/, '')
    uploadForm.docMarkdown = text
    docUpload.file = null
    docUpload.fileExt = ''
    docUpload.docSubType = 'MARKDOWN'
  } else {
    // Word, PPT, PDF 等文件保存文件信息
    const maxBytes = 50 * 1024 * 1024 // 50MB
    if (file.size > maxBytes) {
      ui.toast('文件过大（最大 50MB）', 'warning')
      return
    }
    uploadForm.tab = 'DOC'
    uploadForm.name = uploadForm.name || file.name.replace(/\.[^/.]+$/, '')
    docUpload.file = file
    docUpload.fileExt = ext
    docUpload.docSubType = subType
    uploadForm.docMarkdown = '' // 清空 Markdown 内容
  }
  input.value = ''
}

// 上传文档文件（Word, PPT, PDF）
async function submitDocFile() {
  if (!docUpload.file) {
    ui.toast('请选择文件', 'warning')
    return
  }
  if (!uploadForm.name.trim()) {
    ui.toast('请输入资源名称', 'warning')
    return
  }

  uploadForm.uploading = true
  try {
    await upload({
      type: 'DOC',
      name: uploadForm.name.trim(),
      file: docUpload.file,
      fileExt: docUpload.fileExt,
      docSubType: docUpload.docSubType,
    })
    ui.toast('文档已上传', 'success')
    docUpload.file = null
    docUpload.fileExt = ''
    docUpload.docSubType = 'MARKDOWN'
    uploadForm.name = ''
  } catch (e: any) {
    ui.toast((e?.message as string | undefined) ?? '上传失败', 'error')
  } finally {
    uploadForm.uploading = false
  }
}

function clearTarget() {
  targetLessonId.value = null
  void router.replace({ query: { ...route.query, lessonId: undefined } })
}

watch(
  () => route.query.lessonId,
  (v) => {
    targetLessonId.value = typeof v === 'string' ? v : null
  },
)

watch(
  () => route.query.upload,
  (v) => {
    if (v === 'video') uploadForm.tab = 'VIDEO'
    if (v === 'doc') uploadForm.tab = 'DOC'
  },
  { immediate: true },
)

function goBack() {
  router.back()
}

onMounted(() => {
  void fetchCourseInfo()
  void refreshContent().catch(() => ui.toast('加载课时失败', 'error'))
  void refreshResources().catch(() => ui.toast('加载资源失败', 'error'))
})
</script>

<template>
  <div class="mx-auto max-w-[980px] space-y-4">
    <div class="app-card px-6 py-6">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">资源管理</div>
          <div class="mt-1 text-sm">
            <span class="text-[color:var(--muted)]">课程：</span>
            <router-link
              :to="`/course/${courseId}`"
              class="text-primary hover:underline cursor-pointer font-medium"
            >
              {{ courseLoading ? '加载中...' : (courseName || '未知课程') }}
            </router-link>
          </div>
        </div>
      </div>
      <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div v-if="targetLessonId" class="text-sm">
          <span class="text-[color:var(--muted)]">当前目标课时：</span>
          <span class="font-semibold">{{ targetLessonId }}</span>
          <ElButton class="app-btn ml-2" size="small" @click="clearTarget">清除</ElButton>
        </div>
        <div class="flex items-center gap-2">
          <ElButton class="app-btn" :disabled="resourcesLoading" @click="refreshResources">刷新资源</ElButton>
          <ElButton class="app-btn" :disabled="contentLoading" @click="refreshContent">刷新课时</ElButton>
        </div>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div class="space-y-4">
        <div v-if="resourcesLoading" class="app-card h-[380px] animate-pulse" />
        <div v-else class="app-card px-4 py-4">
          <div class="px-2 pb-3 flex flex-wrap items-center gap-3">
            <div class="text-sm font-semibold">资源列表</div>
            <div class="flex-1"></div>
            <!-- 搜索框 -->
            <ElInput
              v-model="searchQuery"
              placeholder="搜索资源名称"
              clearable
              style="width: 200px"
            />
            <!-- 类型筛选 -->
            <ElSelect v-model="filterType" placeholder="类型" style="width: 120px">
              <ElOption label="全部" value="ALL" />
              <ElOption label="视频" value="VIDEO" />
              <ElOption label="文档" value="DOC" />
            </ElSelect>
            <!-- 文档子类型筛选（仅当选择文档时显示） -->
            <ElSelect
              v-if="filterType === 'DOC'"
              v-model="filterDocSubType"
              placeholder="文档类型"
              style="width: 140px"
            >
              <ElOption label="全部" value="ALL" />
              <ElOption label="Markdown" value="MARKDOWN" />
              <ElOption label="Word" value="WORD" />
              <ElOption label="PPT" value="PPT" />
              <ElOption label="PDF" value="PDF" />
              <ElOption label="其他" value="OTHER" />
            </ElSelect>
          </div>
          <ElEmpty v-if="!filteredResourceList.length" :description="resourceList.length ? '没有匹配的资源' : '暂无资源'" />
          <ElTable v-else :data="filteredResourceList" stripe style="width: 100%">
            <ElTableColumn prop="name" label="名称" min-width="220">
              <template #default="scope">
                <span class="cursor-pointer hover:text-primary" @click="openPreview(scope.row)">
                  {{ scope.row.name }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn prop="type" label="类型" width="110">
              <template #default="scope">
                <span>{{ getResourceTypeLabel(scope.row) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn prop="createdAt" label="创建时间" width="140">
              <template #default="scope">{{ String(scope.row.createdAt).slice(0, 10) }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="280" fixed="right">
              <template #default="scope">
                <div class="flex items-center gap-2">
                  <ElButton class="app-btn" size="small" @click="openPreview(scope.row)">
                    查看
                  </ElButton>
                  <ElButton class="app-btn" size="small" type="primary" plain @click="openAttach(scope.row.id)">
                    绑定
                  </ElButton>
                  <ElPopconfirm title="确认删除该资源？" @confirm="removeResource(scope.row.id)">
                    <template #reference>
                      <ElButton class="app-btn" size="small" type="danger" plain>删除</ElButton>
                    </template>
                  </ElPopconfirm>
                </div>
              </template>
            </ElTableColumn>
          </ElTable>
        </div>
      </div>

      <aside class="space-y-4">
        <div class="app-card px-6 py-5">
          <div class="text-sm font-semibold">上传资源</div>
          <div class="mt-1 text-xs text-[color:var(--muted)]">视频资源为示例 URL；文档资源支持导入或粘贴内容。</div>

          <div class="mt-4">
            <ElRadioGroup v-model="uploadForm.tab">
              <ElRadioButton label="VIDEO">视频</ElRadioButton>
              <ElRadioButton label="DOC">文档</ElRadioButton>
            </ElRadioGroup>
          </div>

          <div class="mt-4 space-y-3">
            <div>
              <div class="mb-1 text-xs text-[color:var(--muted)]">资源名称</div>
              <ElInput v-model="uploadForm.name" placeholder="例如：第一章示例视频" />
            </div>

            <div v-if="uploadForm.tab === 'VIDEO'" class="space-y-3">
              <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
                <div class="text-xs text-[color:var(--muted)]">选择视频文件（mp4/webm/ogg，最大 200MB）</div>
                <div class="mt-2 flex flex-col gap-2">
                  <label class="app-btn cursor-pointer rounded-[12px] bg-white/70 px-3 py-2 text-sm dark:bg-white/10">
                    选择文件
                    <input class="hidden" type="file" accept="video/*,.mp4,.webm,.ogg" @change="pickVideoFile" />
                  </label>

                  <div v-if="videoUpload.file" class="text-xs text-[color:var(--muted)]">
                    已选择：{{ videoUpload.file.name }} · {{ Math.round(videoUpload.file.size / 1024 / 1024) }}MB
                  </div>

                  <ElProgress
                    v-if="videoUpload.status !== 'idle'"
                    :percentage="videoUpload.progress"
                    :status="videoUpload.status === 'exception' ? 'exception' : videoUpload.status === 'success' ? 'success' : undefined"
                  />
                </div>
              </div>

              <ElButton class="app-btn w-full" type="primary" :loading="uploadForm.uploading" @click="submitVideoFile">
                上传视频
              </ElButton>
            </div>

            <div v-if="uploadForm.tab === 'DOC'" class="space-y-3">
              <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
                <div class="text-xs text-[color:var(--muted)]">
                  选择文档文件（支持 .md, .doc, .docx, .ppt, .pptx, .pdf, .txt，最大 50MB）
                </div>
                <div class="mt-2 flex flex-col gap-2">
                  <label class="app-btn cursor-pointer rounded-[12px] bg-white/70 px-3 py-2 text-sm dark:bg-white/10">
                    选择文件
                    <input
                      class="hidden"
                      type="file"
                      accept=".md,.doc,.docx,.ppt,.pptx,.pdf,.txt"
                      @change="importDocFile"
                    />
                  </label>

                  <!-- 显示已选择的文件 -->
                  <div v-if="docUpload.file" class="text-xs">
                    <div class="font-medium">已选择：{{ docUpload.file.name }}</div>
                    <div class="text-[color:var(--muted)]">
                      类型：{{ docUpload.docSubType }} · {{ Math.round(docUpload.file.size / 1024 / 1024) }}MB
                    </div>
                  </div>
                </div>
              </div>

              <!-- Markdown 编辑器（仅 Markdown 文件显示） -->
              <div v-if="docUpload.docSubType === 'MARKDOWN' || (!docUpload.file && !uploadForm.docMarkdown)">
                <div class="mb-1 text-xs text-[color:var(--muted)]">或输入 Markdown 内容</div>
                <ElInput v-model="uploadForm.docMarkdown" type="textarea" :rows="6" placeholder="请输入 Markdown..." />
              </div>

              <ElButton
                class="app-btn w-full"
                type="primary"
                :loading="uploadForm.uploading"
                @click="docUpload.file ? submitDocFile() : submitUpload()"
              >
                {{ docUpload.file ? '上传文档' : '上传 Markdown' }}
              </ElButton>
            </div>
          </div>
        </div>

        <div class="app-card px-6 py-5">
          <div class="text-sm font-semibold">课时列表</div>
          <div class="mt-1 text-xs text-[color:var(--muted)]">绑定资源时需要选择课时。</div>

        <div v-if="contentLoading" class="mt-4 h-[160px] animate-pulse rounded-[12px] bg-black/5" />
          <div v-else class="mt-4">
            <ElEmpty v-if="!lessonOptions.length" description="暂无课时" />
            <div v-else class="max-h-[260px] space-y-2 overflow-auto pr-1">
              <div
                v-for="l in lessonOptions"
                :key="l.id"
                class="rounded-[12px] bg-[color:var(--surface-2)] px-3 py-2 text-xs"
              >
                <div class="truncate">{{ l.label }}</div>
                <div class="mt-1 flex items-center justify-between">
                  <div class="text-[color:var(--muted)]">{{ l.id }}</div>
                  <ElButton class="app-btn" size="small" @click="router.replace({ query: { ...route.query, lessonId: l.id } })">
                    设为目标
                  </ElButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <ElDialog v-model="attachDialog.open" title="绑定资源到课时" width="560px">
      <div class="space-y-4">
        <div class="text-xs text-[color:var(--muted)]">
          选择章节和课时绑定该资源
          <span v-if="attachDialog.resourceType === 'VIDEO'">（仅显示视频课时）</span>
          <span v-if="attachDialog.resourceType === 'DOC'">（仅显示文档课时）</span>
        </div>

        <!-- 章节选择 -->
        <div>
          <div class="mb-2 text-sm">选择章节</div>
          <ElSelect v-model="attachDialog.chapterId" filterable class="w-full" placeholder="请选择章节">
            <ElOption
              v-for="ch in chapterOptions"
              :key="ch.id"
              :label="ch.label"
              :value="ch.id"
            />
          </ElSelect>
        </div>

        <!-- 课时选择 -->
        <div>
          <div class="mb-2 text-sm">选择课时</div>
          <ElSelect
            v-model="attachDialog.lessonId"
            filterable
            class="w-full"
            placeholder="请先选择章节"
            :disabled="!attachDialog.chapterId"
          >
            <ElOption
              v-for="l in filteredLessonOptions"
              :key="l.id"
              :label="l.label"
              :value="l.id"
            />
          </ElSelect>
          <ElEmpty v-if="attachDialog.chapterId && !filteredLessonOptions.length" description="该章节下没有可绑定的课时" />
        </div>
      </div>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="attachDialog.open = false">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="attachDialog.saving" @click="attach">绑定</ElButton>
        </div>
      </template>
    </ElDialog>

    <!-- 资源预览弹窗 -->
    <ElDialog
      v-model="previewDialog.open"
      :title="previewDialog.resource?.name || '资源预览'"
      width="900px"
      destroy-on-close
      @closed="closePreview"
    >
      <div v-if="previewDialog.resource" class="max-h-[70vh] overflow-auto">
        <!-- 视频预览 -->
        <div v-if="previewDialog.resource.type === 'VIDEO'" class="space-y-4">
          <div class="rounded-[12px] bg-black/5 p-4">
            <video
              v-if="previewDialog.resource.videoUrl"
              :src="previewDialog.resource.videoUrl"
              controls
              class="w-full rounded-[8px]"
              style="max-height: 500px;"
            />
            <div v-else class="py-12 text-center text-[color:var(--muted)]">
              暂无视频地址
            </div>
          </div>
          <div class="flex items-center gap-4 text-sm text-[color:var(--muted)]">
            <span>类型：视频</span>
            <span>大小：{{ previewDialog.resource.size ? Math.round(previewDialog.resource.size / 1024 / 1024) + 'MB' : '-' }}</span>
            <span>创建时间：{{ previewDialog.resource.createdAt }}</span>
          </div>
        </div>

        <!-- 文档预览 -->
        <div v-else-if="previewDialog.resource.type === 'DOC'" class="space-y-4">
          <!-- Markdown 预览 -->
          <div v-if="previewDialog.resource.docSubType === 'MARKDOWN'" class="rounded-[12px] bg-[color:var(--surface-2)] p-4">
            <div
              v-if="previewDialog.resource.docMarkdown"
              class="prose prose-sm max-w-none dark:prose-invert"
              v-html="simpleMarkdownToHtml(previewDialog.resource.docMarkdown)"
            />
            <div v-else class="py-12 text-center text-[color:var(--muted)]">
              暂无文档内容
            </div>
          </div>

          <!-- 其他文档类型：显示下载 -->
          <div v-else class="rounded-[12px] bg-[color:var(--surface-2)] p-8 text-center">
            <div class="mb-2">
              <span class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 text-primary text-2xl">
                📄
              </span>
            </div>
            <div class="text-lg font-medium mb-2">{{ previewDialog.resource.name }}</div>
            <div class="text-sm text-[color:var(--muted)] mb-6">
              类型：{{ previewDialog.resource.docSubType || '文档' }} | 
              大小：{{ formatSize(previewDialog.resource.size) }} | 
              创建时间：{{ new Date(previewDialog.resource.createdAt).toLocaleString() }}
            </div>
            <div v-if="previewDialog.resource.fileUrl">
              <a
                :href="previewDialog.resource.fileUrl"
                target="_blank"
                download
                class="inline-flex items-center gap-3 rounded-[12px] bg-blue-400 px-8 py-4 text-base font-semibold text-white shadow-lg shadow-blue-400/30 hover:shadow-xl hover:shadow-blue-400/40 hover:scale-105 active:scale-95 transition-all"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                下载文件
              </a>
            </div>
            <div v-else class="text-sm text-[color:var(--muted)]">
              暂无文件下载链接
            </div>
          </div>
        </div>

        <!-- 未知类型 -->
        <div v-else class="py-12 text-center text-[color:var(--muted)]">
          暂不支持预览此类型资源
        </div>
      </div>
    </ElDialog>
  </div>
</template>

