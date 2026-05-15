<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Bot, GripVertical, History, Plus, Send, Sparkles, StopCircle, Trash2, X } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useAiAssistantStore, type AiAssistantContext } from '@/stores/aiAssistant'
import { useCourseStore } from '@/stores/course'
import { useStudentStore } from '@/stores/student'

const BUTTON_SIZE = 64
const EDGE = 12
const DEFAULT_PANEL_WIDTH = 390
const DEFAULT_PANEL_HEIGHT = 560
const MIN_PANEL_WIDTH = 320
const MIN_PANEL_HEIGHT = 420
const DESKTOP_PANEL_TOP_EDGE = EDGE + 48
const MAX_DOC_CONTEXT = 1600

const route = useRoute()
const auth = useAuthStore()
const assistant = useAiAssistantStore()
const course = useCourseStore()
const student = useStudentStore()

const draft = ref('')
const historyOpen = ref(false)
const viewport = ref({ width: window.innerWidth, height: window.innerHeight })
const messagesEndRef = ref<HTMLDivElement | null>(null)

const visible = computed(() => auth.isAuthed && auth.roles.includes('Student') && !!auth.user?.id)

function isMobileViewport() {
  return viewport.value.width < 640
}

function clampPanelSize(size: { width: number; height: number }) {
  if (isMobileViewport()) return size

  const width = Number.isFinite(size.width) ? size.width : DEFAULT_PANEL_WIDTH
  const height = Number.isFinite(size.height) ? size.height : DEFAULT_PANEL_HEIGHT
  const maxWidth = Math.max(MIN_PANEL_WIDTH, viewport.value.width - EDGE * 2)
  const maxHeight = Math.max(MIN_PANEL_HEIGHT, viewport.value.height - DESKTOP_PANEL_TOP_EDGE - EDGE)
  return {
    width: Math.round(Math.min(Math.max(MIN_PANEL_WIDTH, width), maxWidth)),
    height: Math.round(Math.min(Math.max(MIN_PANEL_HEIGHT, height), maxHeight)),
  }
}

function firstString(value: unknown): string | null {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : null
  return typeof value === 'string' && value ? value : null
}

function trimContextText(value?: string, max = MAX_DOC_CONTEXT) {
  if (!value) return undefined
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (normalized.length <= max) return normalized
  return `${normalized.slice(0, max)}...`
}

function getCurrentCourseId() {
  const fromRoute = firstString(route.params.courseId)
  if (fromRoute) return fromRoute

  const assignmentCourseId = student.currentAssignment?.courseId
  if (assignmentCourseId) return assignmentCourseId

  const assignmentId = firstString(route.params.id)
  if (assignmentId) {
    const hit = student.myAssignments.find((item) => item.assignmentId === assignmentId)
    if (hit) return hit.courseId
  }

  return null
}

function getCurrentLessonId() {
  return firstString(route.query.lessonId)
}

function getCurrentAssignmentId() {
  return firstString(route.params.id)
}

const currentCourseId = computed(() => getCurrentCourseId())
const currentCourse = computed(() => {
  const id = currentCourseId.value
  if (!id) return null
  return course.courseDetailMap[id] ?? course.courses.find((item) => item.id === id) ?? null
})
const currentChapters = computed(() => {
  const id = currentCourseId.value
  return id ? course.chaptersMap[id] ?? [] : []
})
const currentLesson = computed(() => {
  const lessonId = getCurrentLessonId()
  if (!lessonId) return null
  const detail = course.lessonMap[lessonId]
  if (detail) return detail
  for (const chapter of currentChapters.value) {
    const summary = chapter.lessons.find((lesson) => lesson.id === lessonId)
    if (summary) {
      return {
        ...summary,
        courseId: chapter.courseId,
        chapterId: chapter.id,
      }
    }
  }
  return null
})
const currentAssignment = computed(() => {
  const assignmentId = getCurrentAssignmentId()
  if (!assignmentId) return null
  if (student.currentAssignment?.id === assignmentId) return student.currentAssignment
  return null
})

const contextLabel = computed(() => {
  if (currentLesson.value?.title) return `当前课时：${currentLesson.value.title}`
  if (currentAssignment.value?.title) return `当前作业：${currentAssignment.value.title}`
  if (currentCourse.value?.title) return `当前课程：${currentCourse.value.title}`
  return '学生学习界面'
})

const panelStyle = computed(() => {
  if (isMobileViewport()) {
    return {
      left: '12px',
      right: '12px',
      bottom: '88px',
      height: 'min(70vh, 560px)',
    }
  }

  const size = clampPanelSize(assistant.panelSize)
  const preferRight = assistant.position.x + BUTTON_SIZE + 16 + size.width <= viewport.value.width
  const left = preferRight
    ? assistant.position.x + BUTTON_SIZE + 14
    : Math.max(EDGE, assistant.position.x - size.width - 14)
  const top = Math.min(
    Math.max(DESKTOP_PANEL_TOP_EDGE, assistant.position.y - Math.round(size.height * 0.55)),
    viewport.value.height - size.height - EDGE,
  )

  return {
    left: `${left}px`,
    top: `${Math.max(EDGE, top)}px`,
    width: `${size.width}px`,
    height: `${size.height}px`,
  }
})

const buttonStyle = computed(() => ({
  left: `${assistant.position.x}px`,
  top: `${assistant.position.y}px`,
}))

function clampPosition(x: number, y: number) {
  return {
    x: Math.min(Math.max(EDGE, x), Math.max(EDGE, viewport.value.width - BUTTON_SIZE - EDGE)),
    y: Math.min(Math.max(EDGE + 56, y), Math.max(EDGE + 56, viewport.value.height - BUTTON_SIZE - EDGE)),
  }
}

function buildContext(): AiAssistantContext {
  const c = currentCourse.value
  const lesson = currentLesson.value
  const assignment = currentAssignment.value
  const courseId = currentCourseId.value

  const context: AiAssistantContext = {
    route: {
      name: route.name ? String(route.name) : undefined,
      path: route.path,
      fullPath: route.fullPath,
    },
  }

  if (c && courseId) {
    const about = 'about' in c && typeof c.about === 'string' ? c.about : undefined
    const totalLessons = 'totalLessons' in c && typeof c.totalLessons === 'number' ? c.totalLessons : undefined

    context.course = {
      id: courseId,
      title: c.title,
      description: c.description,
      about: trimContextText(about, 1200),
      teacherName: c.teacherName,
      tags: c.tags,
      totalLessons,
      outline: currentChapters.value.map((chapter) => ({
        title: chapter.title,
        lessons: chapter.lessons.map((item) => ({
          id: item.id,
          title: item.title,
          type: item.type,
          docSubType: item.docSubType,
        })),
      })),
    }
  }

  if (lesson) {
    context.lesson = {
      id: lesson.id,
      title: lesson.title,
      type: lesson.type,
      docSubType: lesson.docSubType,
      durationSec: lesson.durationSec,
      docMarkdown: trimContextText(lesson.docMarkdown),
    }
  }

  if (assignment) {
    context.assignment = {
      id: assignment.id,
      title: assignment.title,
      description: trimContextText(assignment.description, 800),
      deadline: assignment.deadline,
      questionCount: assignment.questions.length,
      status: assignment.status,
      questions: assignment.questions.map((question) => ({
        id: question.id,
        type: question.type,
        content: question.content,
        options: question.options,
        order: question.order,
      })),
    }
  }

  return context
}

async function scrollToEnd() {
  await nextTick()
  messagesEndRef.value?.scrollIntoView({ behavior: 'smooth', block: 'end' })
}

async function sendMessage() {
  const user = auth.user
  const content = draft.value.trim()
  if (!user?.id || !content || assistant.sending) return

  draft.value = ''
  await assistant.sendMessage({
    userId: user.id,
    userName: user.name,
    message: content,
    context: buildContext(),
    contextLabel: contextLabel.value,
  })
  await scrollToEnd()
}

function stopGeneration() {
  assistant.stopStreaming()
}

async function createConversation() {
  assistant.createConversation(auth.user?.name, contextLabel.value)
  historyOpen.value = false
  await scrollToEnd()
}

async function switchConversation(conversationId: string) {
  assistant.switchConversation(conversationId)
  historyOpen.value = false
  void scrollToEnd()
}

async function deleteConversation(conversationId: string) {
  assistant.deleteConversation(conversationId, auth.user?.name)
  await scrollToEnd()
}

function formatConversationTime(iso: string) {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const diff = Date.now() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 24 * 60 * 60_000) return `${Math.floor(diff / (60 * 60_000))} 小时前`
  return new Date(ts).toLocaleDateString()
}

let dragStartX = 0
let dragStartY = 0
let dragOriginX = 0
let dragOriginY = 0
let dragging = false
let dragged = false

let resizeStartX = 0
let resizeStartY = 0
let resizeOriginWidth = DEFAULT_PANEL_WIDTH
let resizeOriginHeight = DEFAULT_PANEL_HEIGHT
let resizeGrowDirection: 'right' | 'left' = 'right'
let resizingPanel = false

function onPointerDown(event: PointerEvent) {
  if (!visible.value) return
  event.preventDefault()
  dragging = true
  dragged = false
  dragStartX = event.clientX
  dragStartY = event.clientY
  dragOriginX = assistant.position.x
  dragOriginY = assistant.position.y
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!dragging) return
  const dx = event.clientX - dragStartX
  const dy = event.clientY - dragStartY
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragged = true
  assistant.setPosition(clampPosition(dragOriginX + dx, dragOriginY + dy))
}

function onPointerUp(event: PointerEvent) {
  if (!dragging) return
  dragging = false
  ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
  if (!dragged) {
    assistant.toggleOpen()
    void scrollToEnd()
  }
}

function onPanelResizePointerDown(event: PointerEvent) {
  if (isMobileViewport()) return
  event.preventDefault()
  event.stopPropagation()
  resizingPanel = true
  resizeStartX = event.clientX
  resizeStartY = event.clientY
  resizeOriginWidth = assistant.panelSize.width
  resizeOriginHeight = assistant.panelSize.height
  resizeGrowDirection =
    assistant.position.x + BUTTON_SIZE + 16 + assistant.panelSize.width <= viewport.value.width ? 'right' : 'left'
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPanelResizePointerMove(event: PointerEvent) {
  if (!resizingPanel) return
  event.preventDefault()
  event.stopPropagation()
  const dx = event.clientX - resizeStartX
  const dy = event.clientY - resizeStartY
  const widthDelta = resizeGrowDirection === 'right' ? dx : -dx
  assistant.setPanelSize(
    clampPanelSize({
      width: resizeOriginWidth + widthDelta,
      height: resizeOriginHeight + dy,
    }),
  )
}

function onPanelResizePointerUp(event: PointerEvent) {
  if (!resizingPanel) return
  event.preventDefault()
  event.stopPropagation()
  resizingPanel = false
  ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
}

function resetPanelSize() {
  if (isMobileViewport()) return
  assistant.setPanelSize(clampPanelSize({ width: DEFAULT_PANEL_WIDTH, height: DEFAULT_PANEL_HEIGHT }))
}

function onResize() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
  assistant.setPosition(clampPosition(assistant.position.x, assistant.position.y))
  if (!isMobileViewport()) {
    assistant.setPanelSize(clampPanelSize(assistant.panelSize))
  }
}

watch(
  () => [visible.value, auth.user?.id] as const,
  ([isVisible, userId]) => {
    if (isVisible && userId) {
      assistant.initForUser(userId, auth.user?.name)
      assistant.setPosition(clampPosition(assistant.position.x, assistant.position.y))
      if (!isMobileViewport()) {
        assistant.setPanelSize(clampPanelSize(assistant.panelSize))
      }
    } else {
      assistant.setOpen(false)
      historyOpen.value = false
    }
  },
  { immediate: true },
)

watch(
  () => assistant.messages.length,
  () => {
    if (assistant.open) void scrollToEnd()
  },
)

watch(
  () => assistant.messages.map((message) => message.content).join('\n'),
  () => {
    if (assistant.open && assistant.sending) void scrollToEnd()
  },
)

onMounted(() => {
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="ai-assistant">
      <section
        v-if="assistant.open"
        class="ai-panel app-card fixed z-[59] flex flex-col overflow-hidden"
        :style="panelStyle"
        aria-label="AI 答疑助手对话框"
      >
        <header class="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div class="flex min-w-0 items-center gap-3">
            <div class="grid h-9 w-9 place-items-center rounded-full bg-[color:var(--brand)]/15 text-[color:var(--brand)]">
              <Sparkles class="h-5 w-5" />
            </div>
            <div class="min-w-0">
              <div class="text-sm font-semibold">AI 答疑助手</div>
              <div class="truncate text-xs text-[color:var(--muted)]">{{ contextLabel }}</div>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <ElTooltip content="历史对话" placement="bottom">
              <button
                class="app-btn grid h-8 w-8 place-items-center rounded-full hover:bg-[color:var(--surface-2)]"
                :class="historyOpen ? 'bg-[color:var(--surface-2)]' : ''"
                type="button"
                @click="historyOpen = !historyOpen"
              >
                <History class="h-4 w-4" />
              </button>
            </ElTooltip>
            <ElTooltip content="新建会话" placement="bottom">
              <button class="app-btn grid h-8 w-8 place-items-center rounded-full hover:bg-[color:var(--surface-2)]" type="button" @click="createConversation">
                <Plus class="h-4 w-4" />
              </button>
            </ElTooltip>
            <ElTooltip content="关闭" placement="bottom">
              <button class="app-btn grid h-8 w-8 place-items-center rounded-full hover:bg-[color:var(--surface-2)]" type="button" @click="assistant.setOpen(false)">
                <X class="h-4 w-4" />
              </button>
            </ElTooltip>
          </div>
        </header>

        <div v-if="historyOpen" class="border-b border-white/10 bg-[color:var(--surface-2)]/55">
          <div class="flex items-center justify-between px-4 py-3">
            <div>
              <div class="text-sm font-semibold">历史对话</div>
              <div class="text-xs text-[color:var(--muted)]">
                优先同步服务端历史，本地缓存用于离线兜底
                <ElTag v-if="assistant.historySource === 'local'" class="ml-1" size="small" type="info">本地缓存</ElTag>
              </div>
            </div>
            <ElButton size="small" type="primary" plain @click="createConversation">
              <Plus class="mr-1 h-3.5 w-3.5" />
              新建
            </ElButton>
          </div>
          <ElScrollbar max-height="188px">
            <div class="space-y-2 px-3 pb-3">
              <div
                v-for="conversation in assistant.conversationSummaries"
                :key="conversation.id"
                class="group flex items-start gap-2 rounded-xl border px-3 py-2"
                :class="
                  conversation.id === assistant.activeConversationId
                    ? 'border-[color:var(--brand)] bg-[color:var(--brand)]/10'
                    : 'border-black/5 bg-[color:var(--surface)] hover:border-[color:var(--brand)]/35 dark:border-white/10'
                "
              >
                <button class="app-btn min-w-0 flex-1 text-left" type="button" @click="switchConversation(conversation.id)">
                  <div class="flex items-center justify-between gap-2">
                    <div class="truncate text-sm font-medium">{{ conversation.title }}</div>
                    <div class="shrink-0 text-[11px] text-[color:var(--muted)]">
                      {{ formatConversationTime(conversation.updatedAt) }}
                    </div>
                  </div>
                  <div class="mt-1 truncate text-xs text-[color:var(--muted)]">
                    {{ conversation.lastMessagePreview }}
                  </div>
                  <div v-if="conversation.contextLabel" class="mt-1 truncate text-[11px] text-[color:var(--muted)]">
                    {{ conversation.contextLabel }}
                  </div>
                </button>
                <ElTooltip content="删除该会话" placement="left">
                  <button
                    class="app-btn grid h-7 w-7 shrink-0 place-items-center rounded-full text-[color:var(--muted)] opacity-70 hover:bg-red-500/10 hover:text-red-500 group-hover:opacity-100"
                    type="button"
                    @click.stop="deleteConversation(conversation.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </ElTooltip>
              </div>
            </div>
          </ElScrollbar>
        </div>

        <ElScrollbar class="min-h-0 flex-1">
          <div class="space-y-3 px-4 py-4">
            <div
              v-for="message in assistant.messages"
              :key="message.id"
              class="flex"
              :class="message.role === 'user' ? 'justify-end' : 'justify-start'"
            >
              <div
                class="max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-relaxed shadow-sm"
                :class="
                  message.role === 'user'
                    ? 'rounded-br-md bg-[color:var(--brand)] text-white'
                    : 'rounded-bl-md bg-[color:var(--surface-2)] text-[color:var(--text)]'
                "
              >
                <div class="whitespace-pre-wrap break-words">
                  <span v-if="message.status === 'streaming' && !message.content" class="text-[color:var(--muted)]">
                    正在生成...
                  </span>
                  <span v-else>{{ message.content }}</span>
                </div>
                <div
                  v-if="message.status === 'fallback'"
                  class="mt-2 rounded-lg bg-black/5 px-2 py-1 text-xs text-[color:var(--muted)] dark:bg-white/10"
                >
                  已预留后端流式接口：/api/ai/assistant/chat/stream
                </div>
                <div
                  v-if="message.status === 'stopped'"
                  class="mt-2 rounded-lg bg-black/5 px-2 py-1 text-xs text-[color:var(--muted)] dark:bg-white/10"
                >
                  本次生成已停止
                </div>
              </div>
            </div>
            <div ref="messagesEndRef" />
          </div>
        </ElScrollbar>

        <footer class="border-t border-white/10 p-3">
          <div class="rounded-2xl bg-[color:var(--surface-2)] p-2">
            <ElInput
              v-model="draft"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
              resize="none"
              placeholder="输入你的问题，Shift + Enter 换行"
              :disabled="assistant.sending"
              @keydown.enter.exact.prevent="sendMessage"
            />
            <div class="mt-2 flex items-center justify-between gap-2">
              <div class="truncate text-xs text-[color:var(--muted)]">
                会结合当前学习上下文回答
              </div>
              <ElButton v-if="assistant.sending" type="warning" plain @click="stopGeneration">
                <StopCircle class="mr-1 h-4 w-4" />
                停止生成
              </ElButton>
              <ElButton v-else type="primary" :disabled="!draft.trim()" @click="sendMessage">
                <Send class="mr-1 h-4 w-4" />
                发送
              </ElButton>
            </div>
          </div>
        </footer>

        <button
          class="ai-resize-handle app-btn absolute bottom-1 right-1 hidden h-7 w-7 place-items-center rounded-lg text-[color:var(--muted)] hover:bg-[color:var(--surface-2)] sm:grid"
          type="button"
          title="拖动缩放，双击恢复默认大小"
          aria-label="缩放 AI 答疑助手窗口"
          @pointerdown="onPanelResizePointerDown"
          @pointermove="onPanelResizePointerMove"
          @pointerup="onPanelResizePointerUp"
          @pointercancel="onPanelResizePointerUp"
          @dblclick.stop.prevent="resetPanelSize"
        >
          <span class="ai-resize-mark" aria-hidden="true" />
        </button>
      </section>

      <ElTooltip content="AI 答疑助手，拖动可移动" placement="left">
        <button
          class="ai-float-button app-btn fixed z-[60] grid h-16 w-16 place-items-center rounded-full bg-[color:var(--brand)] text-white shadow-lg shadow-blue-500/25"
          :class="{ 'ai-float-button-open': assistant.open }"
          :style="buttonStyle"
          type="button"
          aria-label="打开 AI 答疑助手"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <Bot class="h-7 w-7" />
          <span class="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-white px-1 text-[11px] font-semibold text-[color:var(--brand)]">
            AI
          </span>
          <GripVertical class="absolute bottom-1 right-1 h-3.5 w-3.5 opacity-70" />
        </button>
      </ElTooltip>
    </div>
  </Teleport>
</template>

<style scoped>
.ai-panel {
  background: var(--surface);
}

.ai-float-button {
  touch-action: none;
}

.ai-float-button:hover,
.ai-float-button-open {
  transform: translateY(-2px) scale(1.03);
}

.ai-resize-handle {
  cursor: se-resize;
  touch-action: none;
}

.ai-resize-mark {
  display: block;
  height: 14px;
  width: 14px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  opacity: 0.75;
  box-shadow: 4px 4px 0 -2px currentColor;
}

:deep(.el-textarea__inner) {
  border: 0;
  box-shadow: none;
  background: transparent;
  color: var(--text);
  padding: 6px 8px;
}

:deep(.el-textarea__inner:focus) {
  box-shadow: none;
}
</style>
