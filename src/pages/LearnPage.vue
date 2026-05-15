<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import simplevideoplay from '@/components/simplevideoplay.vue'
import { useCourseStore } from '@/stores/course'
import { useUiStore } from '@/stores/ui'
import { useHistoryStore } from '@/stores/history'
import type { DocSubType, Lesson } from '@/types/models'
import { ArrowLeft, CheckCircle2, FileDown } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const course = useCourseStore()
const ui = useUiStore()
const history = useHistoryStore()

function goBack() {
  router.back()
}

const courseId = computed(() => String(route.params.courseId))
const detail = computed(() => course.courseDetailMap[courseId.value] ?? null)
const chapters = computed(() => course.chaptersMap[courseId.value] ?? [])
const access = computed(() => course.accessFor(courseId.value))

const initLoading = ref(false)
const lessonLoading = ref(false)
const errorMessage = ref<string | null>(null)

const currentLessonId = ref<string | null>(null)

const currentLesson = computed(() => {
  if (!currentLessonId.value) return null
  return course.lessonMap[currentLessonId.value] ?? null
})

const isCurrentResourceUnavailable = computed(() => Boolean(currentLesson.value?.resourceUnavailable))
const currentResourceUnavailableReason = computed(
  () => currentLesson.value?.resourceUnavailableReason || '该课时资源已下架',
)

const videoUrl = computed(() => {
  const url = currentLesson.value?.videoUrl
  return url ? 'http://localhost:5173' + url : undefined
})

const progressPct = ref(0)
const lastReportAt = ref(0)

function getDocSubType(lesson: Lesson | null): DocSubType | null {
  if (!lesson) return null
  return lesson.docSubType ?? null
}

function getLessonTypeIcon(lesson: { type: string; docSubType?: DocSubType | null } | null): string {
  if (!lesson) return '📋'
  if (lesson.type === 'VIDEO') return '🎬'
  const sub = lesson.docSubType
  if (sub === 'MARKDOWN') return '📝'
  if (sub === 'WORD') return '📄'
  if (sub === 'PPT') return '📊'
  if (sub === 'PDF') return '📕'
  return '📋'
}

function getLessonTypeLabel(lesson: { type: string; docSubType?: DocSubType | null } | null): string {
  if (!lesson) return ''
  if (lesson.type === 'VIDEO') return '视频'
  const sub = lesson.docSubType
  if (sub === 'MARKDOWN') return 'Markdown'
  if (sub === 'WORD') return 'Word'
  if (sub === 'PPT') return 'PPT'
  if (sub === 'PDF') return 'PDF'
  return '文档'
}

function isDownloadableDoc(lesson: Lesson | null): boolean {
  if (!lesson || lesson.type !== 'DOC') return false
  const sub = getDocSubType(lesson)
  return sub === 'WORD' || sub === 'PPT' || sub === 'PDF'
}

function isMarkdownDoc(lesson: Lesson | null): boolean {
  if (!lesson || lesson.type !== 'DOC') return false
  return getDocSubType(lesson) === 'MARKDOWN'
}

function getFileDownloadUrl(lesson: Lesson | null): string {
  if (!lesson) return ''
  if (lesson.fileUrl) {
    return lesson.fileUrl.startsWith('http') ? lesson.fileUrl : 'http://localhost:5173' + lesson.fileUrl
  }
  return ''
}

function formatFileSize(bytes: number | undefined): string {
  if (!bytes) return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}

async function init() {
  initLoading.value = true
  errorMessage.value = null
  try {
    await course.fetchCourseDetail(courseId.value)
    await course.fetchChapters(courseId.value)
    await course.fetchAccess(courseId.value).catch(() => undefined)
    await course.fetchLearningRecords(courseId.value)

    const title = course.courseDetailMap[courseId.value]?.title
    if (title) {
      void history.recordCourseVisit({ courseId: courseId.value, courseTitle: title }).catch(() => undefined)
    }

    if (access.value && !access.value.canLearn) {
      if (access.value.joinStatus === 'NOT_JOINED') {
        ui.openInvite(courseId.value)
        void router.replace(`/course/${courseId.value}?openInvite=1`)
      } else {
        ui.toast('暂不可学习', 'warning')
        void router.replace(`/course/${courseId.value}`)
      }
      return
    }

    const first = chapters.value[0]?.lessons?.[0]?.id
    const qLesson = typeof route.query.lessonId === 'string' ? route.query.lessonId : null
    currentLessonId.value = qLesson ?? first ?? null
  } catch (e: any) {
    errorMessage.value = (e?.response?.data?.message as string | undefined) ?? '加载失败'
  } finally {
    initLoading.value = false
  }
}

onMounted(() => {
  void init()
})

watch(
  () => currentLessonId.value,
  async (id) => {
    if (!id) return
    lessonLoading.value = true
    try {
      await course.fetchLesson(id)
      const lesson = course.lessonMap[id]
      const title = detail.value?.title
      if (lesson && title) {
        void history
          .recordLessonVisit({
            courseId: courseId.value,
            courseTitle: title,
            lessonId: id,
            lessonTitle: lesson.title,
          })
          .catch(() => undefined)
      }
      progressPct.value = 0
      lastReportAt.value = 0
      void router.replace({ query: { ...route.query, lessonId: id } })
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? '加载课时失败'
      ui.toast(msg, 'error')
    } finally {
      lessonLoading.value = false
    }
  },
)

async function report(pct: number) {
  if (!currentLessonId.value) return
  if (currentLesson.value?.resourceUnavailable) return
  const now = Date.now()
  if (now - lastReportAt.value < 2500 && pct < 100) return
  lastReportAt.value = now
  await course
    .reportProgress({
      courseId: courseId.value,
      lessonId: currentLessonId.value,
      progressPct: Math.round(pct),
    })
    .catch(() => undefined)
}

async function onTimeUpdate(payload: { currentTime: number; duration: number }) {
  if (!payload.duration) return
  const pct = Math.max(0, Math.min(100, (payload.currentTime / payload.duration) * 100))
  progressPct.value = pct
  await report(pct)
}

async function onEnded() {
  progressPct.value = 100
  await report(100)
}

function selectLesson(id: string) {
  currentLessonId.value = id
}

async function markDocDone() {
  progressPct.value = 100
  await report(100)
  ui.toast('已标记完成', 'success')
}

function isLessonCompleted(lessonId: string): boolean {
  const record = course.learningRecords.find((r) => r.lessonId === lessonId)
  return record ? record.progressPct >= 100 : false
}

function getLessonProgress(lessonId: string): number {
  const record = course.learningRecords.find((r) => r.lessonId === lessonId)
  return record ? record.progressPct : 0
}

function getCurrentChapterTitle(): string {
  if (!currentLesson.value) return ''
  const ch = chapters.value.find((c) => c.id === currentLesson.value!.chapterId)
  return ch?.title ?? ''
}
</script>

<template>
  <div class="learn-page">
    <!-- 加载中 -->
    <div v-if="initLoading && !detail" class="flex items-center justify-center py-20">
      <ElIcon class="is-loading" :size="32"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg></ElIcon>
    </div>

    <!-- 错误 -->
    <div v-else-if="errorMessage" class="app-card px-6 py-10 mx-auto max-w-lg mt-10">
      <ElEmpty :description="errorMessage">
        <ElButton class="app-btn" type="primary" @click="init">重试</ElButton>
      </ElEmpty>
    </div>

    <!-- 主内容 -->
    <div v-else class="learn-layout">
      <!-- 左侧：课程资源区 -->
      <div class="learn-content">
        <!-- 顶部导航 -->
        <div class="app-card px-5 py-3 flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-semibold">{{ detail?.title ?? '' }}</div>
            <div class="text-xs text-[color:var(--muted)]">{{ getCurrentChapterTitle() }}</div>
          </div>
        </div>

        <!-- 课时加载中 -->
        <div v-if="lessonLoading" class="app-card flex items-center justify-center py-20">
          <ElIcon class="is-loading" :size="28"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg></ElIcon>
        </div>

        <template v-else-if="currentLesson">
          <div v-if="isCurrentResourceUnavailable" class="app-card px-6 py-12 text-center">
            <ElEmpty :description="currentResourceUnavailableReason" />
          </div>

          <!-- 视频课时 -->
          <div v-else-if="currentLesson.type === 'VIDEO'" class="app-card overflow-hidden">
            <simplevideoplay
              :title="currentLesson.title"
              :src="videoUrl || ''"
              @time-update="onTimeUpdate"
              @ended="onEnded"
            />
            <div class="px-5 py-4 flex items-center justify-between">
              <div>
                <div class="text-sm font-semibold">{{ currentLesson.title }}</div>
                <div class="mt-1 text-xs text-[color:var(--muted)]">🎬 视频课时</div>
              </div>
              <div v-if="isLessonCompleted(currentLesson.id)" class="flex items-center gap-1 text-green-500 text-xs">
                <CheckCircle2 class="h-4 w-4" />
                已完成
              </div>
            </div>
          </div>

          <!-- Markdown 文档课时 -->
          <div v-else-if="isMarkdownDoc(currentLesson)" class="app-card px-5 py-4">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="truncate text-sm font-semibold">{{ currentLesson.title }}</div>
                <div class="mt-1 text-xs text-[color:var(--muted)]">📝 Markdown 课时</div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <div v-if="isLessonCompleted(currentLesson.id)" class="flex items-center gap-1 text-green-500 text-xs">
                  <CheckCircle2 class="h-4 w-4" />
                  已完成
                </div>
                <ElButton v-else class="app-btn" type="primary" plain size="small" @click="markDocDone">
                  标记已完成
                </ElButton>
              </div>
            </div>
            <div class="mt-4 whitespace-pre-wrap rounded-[12px] bg-[color:var(--surface-2)] p-5 text-sm leading-relaxed">
              {{ currentLesson.docMarkdown || '暂无内容' }}
            </div>
          </div>

          <!-- Word/PPT/PDF 下载课时 -->
          <div v-else-if="isDownloadableDoc(currentLesson)" class="app-card px-5 py-4">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="truncate text-sm font-semibold">{{ currentLesson.title }}</div>
                <div class="mt-1 text-xs text-[color:var(--muted)]">{{ getLessonTypeIcon(currentLesson) }} {{ getLessonTypeLabel(currentLesson) }} 文件</div>
              </div>
              <div v-if="isLessonCompleted(currentLesson.id)" class="flex items-center gap-1 text-green-500 text-xs shrink-0">
                <CheckCircle2 class="h-4 w-4" />
                已完成
              </div>
            </div>

            <div class="mt-6 rounded-[12px] bg-[color:var(--surface-2)] p-8 text-center">
              <div class="mb-4">
                <span class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 text-primary text-2xl">
                  {{ getLessonTypeIcon(currentLesson) }}
                </span>
              </div>
              <div class="text-sm font-medium mb-1">{{ currentLesson.title }}</div>
              <div class="text-xs text-[color:var(--muted)] mb-6">
                {{ getLessonTypeLabel(currentLesson) }} 文件 · 该文件需下载后查看
              </div>
              <a
                v-if="getFileDownloadUrl(currentLesson)"
                :href="getFileDownloadUrl(currentLesson)"
                target="_blank"
                download
                class="inline-flex items-center gap-2 rounded-[12px] bg-blue-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/30 hover:bg-blue-600 hover:shadow-xl hover:shadow-blue-500/40 hover:scale-105 active:scale-95 transition-all"
              >
                <FileDown class="h-4 w-4" />
                下载文件
              </a>
              <div v-else class="text-xs text-[color:var(--muted)]">暂无文件下载链接</div>
            </div>

            <div class="mt-4 flex justify-end">
              <ElButton v-if="!isLessonCompleted(currentLesson.id)" class="app-btn" type="primary" plain size="small" @click="markDocDone">
                标记已完成
              </ElButton>
            </div>
          </div>

          <!-- 其他文档类型 -->
          <div v-else class="app-card px-5 py-4">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="truncate text-sm font-semibold">{{ currentLesson.title }}</div>
                <div class="mt-1 text-xs text-[color:var(--muted)]">{{ getLessonTypeIcon(currentLesson) }} {{ getLessonTypeLabel(currentLesson) }} 课时</div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <div v-if="isLessonCompleted(currentLesson.id)" class="flex items-center gap-1 text-green-500 text-xs">
                  <CheckCircle2 class="h-4 w-4" />
                  已完成
                </div>
                <ElButton v-else class="app-btn" type="primary" plain size="small" @click="markDocDone">
                  标记已完成
                </ElButton>
              </div>
            </div>
            <div class="mt-4 whitespace-pre-wrap rounded-[12px] bg-[color:var(--surface-2)] p-5 text-sm leading-relaxed">
              {{ currentLesson.docMarkdown || '暂无内容' }}
            </div>
          </div>
        </template>

        <!-- 无课时 -->
        <div v-else class="app-card px-6 py-10 text-center">
          <ElEmpty description="暂无课时" />
        </div>
      </div>

      <!-- 右侧：课程目录 -->
      <aside class="learn-sidebar">
        <div class="app-card px-4 py-4 sticky top-4">
          <div class="text-sm font-semibold mb-3">课程目录</div>
          <div v-if="!chapters.length" class="text-xs text-[color:var(--muted)] py-4 text-center">暂无章节</div>
          <div v-else class="space-y-2 max-h-[calc(100vh-120px)] overflow-y-auto">
            <div
              v-for="ch in chapters"
              :key="ch.id"
              class="rounded-[12px] bg-[color:var(--surface-2)] px-3 py-3"
            >
              <div class="text-xs font-semibold text-[color:var(--muted)] mb-2">
                {{ ch.order }}. {{ ch.title }}
              </div>
              <div class="space-y-1">
                <button
                  v-for="l in ch.lessons"
                  :key="l.id"
                  class="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs transition-colors"
                  :class="
                    l.id === currentLessonId
                      ? 'bg-[color:var(--brand)] text-white'
                      : l.resourceUnavailable
                        ? 'bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-300'
                        : isLessonCompleted(l.id)
                          ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                          : 'bg-white/60 hover:bg-white/90 dark:bg-white/5 dark:hover:bg-white/10'
                  "
                  type="button"
                  @click="selectLesson(l.id)"
                >
                  <span class="shrink-0 text-sm">{{ getLessonTypeIcon(l) }}</span>
                  <span class="flex-1 truncate">{{ l.title }}</span>
                  <span
                    v-if="l.resourceUnavailable"
                    class="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] text-red-600 dark:bg-red-900/40 dark:text-red-200"
                  >
                    已下架
                  </span>
                  <span
                    v-else-if="l.id !== currentLessonId && isLessonCompleted(l.id)"
                    class="shrink-0 text-green-500"
                  >
                    <CheckCircle2 class="h-3.5 w-3.5" />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.learn-page {
  min-height: 100%;
}

.learn-layout {
  display: grid;
  gap: 1rem;
  grid-template-columns: 1fr 340px;
}

@media (max-width: 1024px) {
  .learn-layout {
    grid-template-columns: 1fr;
  }

  .learn-sidebar {
    order: -1;
  }
}
</style>
