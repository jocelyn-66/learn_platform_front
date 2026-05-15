<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import InviteDialog from '@/components/InviteDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useCourseStore } from '@/stores/course'
import { useUiStore } from '@/stores/ui'
import { useHistoryStore } from '@/stores/history'
import { formatCourseStatus } from '@/lib/courseStatus'
import { http } from '@/lib/http'
import type { ResourceItem, StudentAssignmentItem, NotificationItem } from '@/types/models'
import { Clock, FileText, CheckCircle, AlertCircle, XCircle, ArrowLeft } from 'lucide-vue-next'
import defaultCourseCover from '@/assets/default-course-cover.webp'

// 默认课程封面（base64 SVG）
const DEFAULT_COVER = defaultCourseCover

// 格式化日期
function formatDate(dateStr?: string) {
  if (!dateStr) return '无截止日期'
  const now = new Date()
  const diff = new Date(dateStr).getTime() - now.getTime()
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))

  if (days < 0) return '已截止'
  if (days === 0) return '今天截止'
  if (days === 1) return '明天截止'
  if (days < 7) return `${days}天后截止`
  return `${Math.floor(days / 7)}周后截止`
}

// 获取状态标签配置
function getStatusConfig(status: string) {
  switch (status) {
    case 'PENDING':
      return { label: '待完成', type: 'warning', icon: FileText }
    case 'SUBMITTED':
      return { label: '已提交', type: 'info', icon: CheckCircle }
    case 'GRADED':
      return { label: '已批改', type: 'success', icon: CheckCircle }
    case 'OVERDUE':
      return { label: '已截止', type: 'danger', icon: XCircle }
    default:
      return { label: '未知', type: 'info', icon: AlertCircle }
  }
}

function formatQuestionCount(assignment: StudentAssignmentItem) {
  return assignment.questionCount === undefined ? '共 - 题' : `共 ${assignment.questionCount} 题`
}

function formatCorrectCount(assignment: StudentAssignmentItem) {
  return `正确 ${assignment.correctCount ?? 0} / ${assignment.questionCount ?? 0} 题`
}

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const course = useCourseStore()
const ui = useUiStore()
const history = useHistoryStore()

const courseId = computed(() => String(route.params.courseId))

const loading = ref(false)
const errorMessage = ref<string | null>(null)
const expanded = ref<Record<string, boolean>>({})

// 资源列表
const resources = ref<ResourceItem[]>([])

// 当前标签页
const activeTab = ref<'catalog' | 'assignments' | 'notifications'>('catalog')

// 课程作业数据
const courseAssignments = ref<StudentAssignmentItem[]>([])
const assignmentsLoading = ref(false)

// 课程通知数据
const courseNotifications = ref<NotificationItem[]>([])
const notificationsLoading = ref(false)

// 通知弹窗
const notificationDialogVisible = ref(false)
const selectedNotification = ref<NotificationItem | null>(null)

// 打开通知详情
function openNotificationDetail(notification: NotificationItem) {
  selectedNotification.value = notification
  notificationDialogVisible.value = true
  // 标记为已读（如果未读）
  if (!notification.read) {
    notification.read = true
  }
}

// 跳转到通知相关页面
function navigateToNotificationLink(notification: NotificationItem) {
  notificationDialogVisible.value = false
  if (notification.link) {
    router.push(notification.link)
  } else if (notification.assignmentId) {
    router.push(`/student/assignments/${notification.assignmentId}`)
  } else if (notification.courseId) {
    router.push(`/course/${notification.courseId}`)
  }
}

async function fetchResources() {
  try {
    const res = await http.get(`/courses/${courseId.value}/resources`)
    const data = res.data as { code: number; message: string; data: ResourceItem[] }
    resources.value = data.data
  } catch (e) {
    console.error('获取资源列表失败', e)
  }
}

function getLessonTypeLabel(lesson: { type: string; resourceId?: string }): string {
  if (lesson.type === 'VIDEO') return '视频'
  if (lesson.type === 'DOC') {
    const resource = resources.value.find((r: ResourceItem) => r.id === lesson.resourceId)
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

const detail = computed(() => course.courseDetailMap[courseId.value] ?? null)
const chapters = computed(() => course.chaptersMap[courseId.value] ?? [])
const access = computed(() => course.accessFor(courseId.value))

const inviteOpen = computed(() => {
  const byQuery = route.query.openInvite === '1'
  const byStore = ui.inviteOpen && ui.inviteCourseId === courseId.value
  return byQuery || byStore
})

const canStartLearn = computed(() => {
  if (!detail.value) return false
  if (detail.value.type === 'PUBLIC') return auth.isAuthed
  if (!auth.isAuthed) return false
  return access.value?.joinStatus === 'JOINED'
})

const primaryCtaText = computed(() => {
  if (!detail.value) return '加载中…'
  // 公开课程
  if (detail.value.type === 'PUBLIC') {
    // 未登录显示开始学习（点击后跳转登录）
    if (!auth.isAuthed) return '开始学习'
    // 已加入显示开始学习，未加入显示加入我的课程
    return access.value?.joinStatus === 'JOINED' ? '开始学习' : '加入我的课程'
  }
  // 私有课程
  if (!auth.isAuthed) return '登录后学习（需邀请码）'
  return access.value?.joinStatus === 'JOINED' ? '开始学习' : '输入邀请码加入'
})

async function init() {
  loading.value = true
  errorMessage.value = null
  try {
    await course.fetchCourseDetail(courseId.value)
    await course.fetchChapters(courseId.value)
    await fetchResources()
    const title = course.courseDetailMap[courseId.value]?.title
    if (title) {
      void history.recordCourseVisit({ courseId: courseId.value, courseTitle: title }).catch(() => undefined)
    }
    if (auth.isAuthed) {
      await course.fetchAccess(courseId.value).catch(() => undefined)
      // 如果当前在作业或通知标签页，加载数据
      if (activeTab.value === 'assignments') {
        await loadCourseAssignments()
      } else if (activeTab.value === 'notifications') {
        await loadCourseNotifications()
      }
    }
  } catch (e: any) {
    errorMessage.value = (e?.response?.data?.message as string | undefined) ?? '加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void init()
})

watch(
  () => courseId.value,
  () => {
    void init()
  },
)

function closeInvite() {
  ui.closeInvite()
  void router.replace({ query: { ...route.query, openInvite: undefined } })
}

async function onCta() {
  if (!detail.value) return

  // 公开课程
  if (detail.value.type === 'PUBLIC') {
    // 未登录，跳转登录
    if (!auth.isAuthed) {
      void router.push({
        name: 'login',
        query: { redirect: `/course/${courseId.value}` },
      })
      return
    }
    // 已加入，直接进入学习
    if (access.value?.joinStatus === 'JOINED') {
      void router.push(`/course/${courseId.value}/learn`)
      return
    }
    // 未加入，调用加入课程 API
    try {
      await course.joinPublicCourse(courseId.value)
      // 刷新 access 数据
      await course.fetchAccess(courseId.value).catch(() => undefined)
      ui.toast('成功加入课程', 'success')
      // 如果当前在作业或通知标签页，刷新数据
      if (activeTab.value === 'assignments') {
        await loadCourseAssignments()
      } else if (activeTab.value === 'notifications') {
        await loadCourseNotifications()
      }
      void router.push(`/course/${courseId.value}/learn`)
    } catch (e: any) {
      ui.toast(e?.response?.data?.message || '加入失败', 'error')
    }
    return
  }

  // 私有课程
  if (!auth.isAuthed) {
    void router.push({
      name: 'login',
      query: { redirect: `/course/${courseId.value}?openInvite=1` },
    })
    return
  }

  if (access.value?.joinStatus === 'JOINED') {
    void router.push(`/course/${courseId.value}/learn`)
    return
  }

  ui.openInvite(courseId.value)
}

async function onJoined() {
  // 刷新 access 数据
  await course.fetchAccess(courseId.value).catch(() => undefined)
  // 如果当前在作业或通知标签页，刷新数据
  if (activeTab.value === 'assignments') {
    await loadCourseAssignments()
  } else if (activeTab.value === 'notifications') {
    await loadCourseNotifications()
  }
  void router.push(`/course/${courseId.value}/learn`)
}

function goBack() {
  router.back()
}

function toggleChapter(id: string) {
  expanded.value = { ...expanded.value, [id]: !expanded.value[id] }
}

// 加载课程作业
async function loadCourseAssignments() {
  // 等待 access 数据加载完成
  if (!auth.isAuthed) return
  assignmentsLoading.value = true
  try {
    // 先确保 access 已获取
    if (!course.accessMap[courseId.value]) {
      await course.fetchAccess(courseId.value).catch(() => undefined)
    }
    // 检查是否已加入
    if (course.accessFor(courseId.value)?.joinStatus !== 'JOINED') {
      assignmentsLoading.value = false
      return
    }
    const res = await http.get(`/student/assignments?courseId=${courseId.value}`)
    const data = res.data as { code: number; message: string; data: { list: StudentAssignmentItem[] } }
    if (data.code === 0) {
      courseAssignments.value = data.data.list
    }
  } catch (e: any) {
    if (e?.response?.status === 403) {
      // 未加入课程，不显示错误
    }
  } finally {
    assignmentsLoading.value = false
  }
}

// 加载课程通知
async function loadCourseNotifications() {
  // 等待 access 数据加载完成
  if (!auth.isAuthed) return
  notificationsLoading.value = true
  try {
    // 先确保 access 已获取
    if (!course.accessMap[courseId.value]) {
      await course.fetchAccess(courseId.value).catch(() => undefined)
    }
    // 检查是否已加入
    if (course.accessFor(courseId.value)?.joinStatus !== 'JOINED') {
      notificationsLoading.value = false
      return
    }
    const res = await http.get(`/courses/${courseId.value}/notifications`)
    const data = res.data as { code: number; message: string; data: NotificationItem[] }
    if (data.code === 0) {
      courseNotifications.value = data.data
    }
  } catch (e: any) {
    if (e?.response?.status === 403) {
      // 未加入课程，不显示错误
    }
  } finally {
    notificationsLoading.value = false
  }
}

// 监听标签页切换
watch(activeTab, (tab) => {
  if (tab === 'assignments') {
    loadCourseAssignments()
  } else if (tab === 'notifications') {
    loadCourseNotifications()
  }
})
</script>

<template>
  <div class="space-y-4">
    <div v-if="!detail && loading" class="app-card h-[220px] animate-pulse" />

    <div v-else-if="!detail && errorMessage" class="app-card px-6 py-10">
      <ElEmpty :description="errorMessage">
        <ElButton class="app-btn" type="primary" @click="init">重试</ElButton>
      </ElEmpty>
    </div>

    <div v-else-if="detail" class="app-card overflow-hidden">
      <!-- 返回按钮 -->
      <div class="flex items-center gap-2 px-5 pt-4">
        <button
          class="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-[color:var(--muted)] transition-colors hover:bg-black/10 hover:text-[color:var(--text)]"
          @click="goBack"
        >
          <ArrowLeft class="h-4 w-4" />
        </button>
        <span class="text-sm text-[color:var(--muted)]">返回</span>
      </div>

      <div class="grid gap-4 p-5 md:grid-cols-[240px_1fr]">
        <img
          :src="detail.coverUrl || DEFAULT_COVER"
          :alt="detail.title"
          class="h-[150px] w-full rounded-[12px] object-cover md:h-[170px]"
        />
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <div class="text-lg font-semibold">{{ detail.title }}</div>
            <div
              class="rounded-full bg-[color:var(--brand)]/12 px-2.5 py-1 text-xs text-[color:var(--brand)]"
            >
              {{ detail.type }}
            </div>
            <div class="rounded-full bg-black/5 px-2.5 py-1 text-xs text-[color:var(--muted)]">
              {{ formatCourseStatus(detail.status) }}
            </div>
          </div>
          <div class="mt-2 text-sm text-[color:var(--muted)]">{{ detail.description }}</div>
          <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div class="text-xs text-[color:var(--muted)]">
              讲师：{{ detail.teacherName }} · 共 {{ detail.totalLessons }} 课时
            </div>
            <ElButton class="app-btn" type="primary" :disabled="!detail" @click="onCta">
              {{ primaryCtaText }}
            </ElButton>
          </div>

          <div v-if="detail.type === 'PRIVATE' && !canStartLearn" class="mt-3 text-xs text-[color:var(--muted)]">
            私有课学习前需登录并输入邀请码加入。未加入无法进入学习页。
          </div>
        </div>
      </div>
    </div>

    <!-- 导航栏 -->
    <div class="app-card px-5 py-0">
      <div class="flex border-b border-[color:var(--surface-2)]">
        <button
          v-for="tab in [
            { key: 'catalog', label: '课程目录' },
            { key: 'assignments', label: '课程作业' },
            { key: 'notifications', label: '课程通知' },
          ]"
          :key="tab.key"
          class="app-btn relative px-5 py-3 text-sm"
          :class="
            activeTab === tab.key
              ? 'font-medium text-[color:var(--brand)]'
              : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
          "
          @click="activeTab = tab.key as any"
        >
          {{ tab.label }}
          <span
            v-if="activeTab === tab.key"
            class="absolute bottom-0 left-0 right-0 h-0.5 bg-[color:var(--brand)]"
          />
        </button>
      </div>
    </div>

    <!-- 课程内容区域 -->
    <div class="app-card px-5 py-4">
      <!-- 课程目录 -->
      <div v-if="activeTab === 'catalog'">
        <div class="flex items-center justify-between">
          <div class="text-sm font-semibold">课程目录</div>
          <div class="text-xs text-[color:var(--muted)]">共 {{ chapters.length }} 章</div>
        </div>
        <div v-if="loading && !chapters.length" class="mt-4 space-y-3">
          <div v-for="i in 8" :key="i" class="h-10 w-full animate-pulse rounded-[12px] bg-black/5" />
        </div>
        <div v-else class="mt-4 space-y-3">
          <div
            v-for="ch in chapters"
            :key="ch.id"
            class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3"
          >
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="truncate text-sm font-medium">{{ ch.order }}. {{ ch.title }}</div>
                <div class="mt-1 text-xs text-[color:var(--muted)]">{{ ch.lessons.length }} 节</div>
              </div>
              <button
                v-if="ch.lessons.length > 4"
                class="app-btn rounded-[12px] px-3 py-2 text-xs text-[color:var(--brand)] hover:bg-white/60 dark:hover:bg-white/10"
                type="button"
                @click="toggleChapter(ch.id)"
              >
                {{ expanded[ch.id] ? '收起' : '展开' }}
              </button>
            </div>
            <div class="mt-3 grid gap-2 md:grid-cols-2">
              <div
                v-for="l in expanded[ch.id] ? ch.lessons : ch.lessons.slice(0, 4)"
                :key="l.id"
                class="flex items-center justify-between rounded-[12px] bg-white/50 px-3 py-2 text-xs dark:bg-white/5"
              >
                <div class="truncate">{{ l.title }}</div>
                <div class="shrink-0 text-[color:var(--muted)]">{{ getLessonTypeLabel(l) }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 课程作业 -->
      <div v-else-if="activeTab === 'assignments'">
        <div class="flex items-center justify-between mb-4">
          <div class="text-sm font-semibold">课程作业</div>
          <div class="text-xs text-[color:var(--muted)]">共 {{ courseAssignments.length }} 个作业</div>
        </div>
        <div v-if="!auth.isAuthed || access?.joinStatus !== 'JOINED'" class="py-10 text-center">
          <ElEmpty description="只有加入该课程才能查看作业">
            <ElButton type="primary" @click="onCta">{{ primaryCtaText }}</ElButton>
          </ElEmpty>
        </div>
        <div v-else-if="assignmentsLoading" class="grid gap-4 grid-cols-1 md:grid-cols-2">
          <div v-for="i in 4" :key="i" class="app-card animate-pulse p-4">
            <div class="space-y-3">
              <div class="h-4 bg-black/5 rounded w-1/4" />
              <div class="h-6 bg-black/5 rounded w-3/4" />
              <div class="h-4 bg-black/5 rounded w-1/2" />
              <div class="h-4 bg-black/5 rounded w-full" />
            </div>
          </div>
        </div>
        <div v-else-if="courseAssignments.length === 0" class="py-10 text-center">
          <ElEmpty description="暂无作业" />
        </div>
        <div v-else class="grid gap-4 grid-cols-1 md:grid-cols-2">
          <div
            v-for="assignment in courseAssignments"
            :key="assignment.assignmentId"
            class="app-card app-card-hover cursor-pointer p-4"
            @click="router.push(`/student/assignments/${assignment.assignmentId}`)"
          >
            <!-- 作业标题 -->
            <h3 class="font-semibold text-base mb-2 line-clamp-2" :title="assignment.title">
              {{ assignment.title }}
            </h3>

            <!-- 描述 -->
            <p v-if="assignment.description" class="text-sm text-[color:var(--muted)] mb-3 line-clamp-2">
              {{ assignment.description }}
            </p>

            <!-- 截止时间和题目数量 -->
            <div class="flex items-center justify-between mb-3">
              <div class="flex items-center gap-1 text-sm" :class="assignment.deadline && new Date(assignment.deadline) < new Date() ? 'text-red-500' : 'text-[color:var(--muted)]'">
                <Clock class="h-4 w-4" />
                {{ formatDate(assignment.deadline) }}
              </div>
              <div class="text-sm text-[color:var(--muted)]">
                {{ formatQuestionCount(assignment) }}
              </div>
            </div>

            <!-- 状态标签和正确数量 -->
            <div class="flex items-center justify-between">
              <ElTag :type="getStatusConfig(assignment.status).type as any" size="small">
                <span class="flex items-center gap-1">
                  <component :is="getStatusConfig(assignment.status).icon" class="h-3 w-3" />
                  {{ getStatusConfig(assignment.status).label }}
                </span>
              </ElTag>
              <div v-if="assignment.status === 'GRADED'" class="text-lg font-semibold text-green-600">
                {{ formatCorrectCount(assignment) }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 课程通知 -->
      <div v-else-if="activeTab === 'notifications'">
        <div class="flex items-center justify-between mb-4">
          <div class="text-sm font-semibold">课程通知</div>
          <div class="text-xs text-[color:var(--muted)]">共 {{ courseNotifications.length }} 条通知</div>
        </div>
        <div v-if="!auth.isAuthed || access?.joinStatus !== 'JOINED'" class="py-10 text-center">
          <ElEmpty description="只有加入该课程才能查看通知">
            <ElButton type="primary" @click="onCta">{{ primaryCtaText }}</ElButton>
          </ElEmpty>
        </div>
        <div v-else-if="notificationsLoading" class="space-y-3">
          <div v-for="i in 3" :key="i" class="h-20 w-full animate-pulse rounded-[12px] bg-black/5" />
        </div>
        <div v-else-if="courseNotifications.length === 0" class="py-10 text-center">
          <ElEmpty description="暂无通知" />
        </div>
        <div v-else class="space-y-3">
          <div
            v-for="notification in courseNotifications"
            :key="notification.id"
            class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 cursor-pointer hover:bg-[color:var(--surface-2)]/80 transition-colors"
            :class="{ 'border-l-4 border-[color:var(--brand)]': !notification.read }"
            @click="openNotificationDetail(notification)"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div class="font-medium">{{ notification.title }}</div>
                <ElTag v-if="!notification.read" type="danger" size="small">未读</ElTag>
              </div>
              <div class="text-xs text-[color:var(--muted)]">
                {{ new Date(notification.createdAt).toLocaleDateString() }}
              </div>
            </div>
            <div class="mt-1 text-xs text-[color:var(--muted)] line-clamp-2">{{ notification.content }}</div>
          </div>
        </div>
      </div>
    </div>

    <InviteDialog :course-id="courseId" :open="inviteOpen" @close="closeInvite" @joined="onJoined" />

    <!-- 通知详情弹窗 -->
    <ElDialog
      v-model="notificationDialogVisible"
      title="通知详情"
      width="500px"
      :close-on-click-modal="true"
    >
      <div v-if="selectedNotification" class="space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-semibold">{{ selectedNotification.title }}</h3>
          <ElTag v-if="selectedNotification.type" type="info" size="small">
            {{ selectedNotification.type === 'COMMENT_REPLY' ? '评论回复' :
               selectedNotification.type === 'ASSIGNMENT' ? '作业' :
               selectedNotification.type === 'COURSE' ? '课程' : '系统' }}
          </ElTag>
        </div>
        <div class="text-sm text-[color:var(--muted)]">
          {{ new Date(selectedNotification.createdAt).toLocaleString() }}
        </div>
        <div class="text-sm leading-relaxed whitespace-pre-wrap">
          {{ selectedNotification.content }}
        </div>
        <div v-if="selectedNotification.senderName" class="text-sm text-[color:var(--muted)]">
          发送人：{{ selectedNotification.senderName }}
        </div>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <ElButton @click="notificationDialogVisible = false">关闭</ElButton>
          <ElButton
            v-if="selectedNotification?.link || selectedNotification?.assignmentId || selectedNotification?.courseId"
            type="primary"
            @click="navigateToNotificationLink(selectedNotification!)"
          >
            查看详情
          </ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
