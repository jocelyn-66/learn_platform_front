<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/lib/http'
import type { CourseSummary, UserInfo, NotificationItem } from '@/types/models'
import { useUiStore } from '@/stores/ui'
import { useDebouncedRef } from '@/composables/useDebouncedRef'
import { ArrowLeft, Search, ArrowUpDown } from 'lucide-vue-next'

const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}

// 标签导航
const activeTab = ref<'publish' | 'manage'>('publish')

const coursesLoading = ref(false)
const studentsLoading = ref(false)
const sending = ref(false)

const courses = ref<CourseSummary[]>([])
const allStudents = ref<UserInfo[]>([])
const courseStudents = ref<UserInfo[]>([])

const form = reactive({
  courseId: '',
  recipientMode: 'COURSE' as 'COURSE' | 'CUSTOM' | 'ALL',
  recipientUserIds: [] as string[],
  title: '',
  content: '',
})

const confirmOpen = ref(false)

// 通知管理
const notifications = ref<NotificationItem[]>([])
const notificationsLoading = ref(false)
const notificationsTotal = ref(0)
const currentPage = ref(1)
const pageSize = ref(10)

// 筛选和搜索
const selectedCourseId = ref<string>('') // 选中的课程ID，空字符串表示全部
const selectedType = ref<string>('') // 选中的类型，空字符串表示全部
const searchKeywordRaw = ref<string>('') // 搜索关键词原始值
const searchKeyword = useDebouncedRef(searchKeywordRaw, 300) // 搜索关键词，300ms防抖
const sortOrder = ref<'desc' | 'asc'>('desc') // 排序：desc=倒序(最新在前)，asc=正序(最旧在前)

// 类型选项
const typeOptions = [
  { value: 'COMMENT_REPLY', label: '评论回复' },
  { value: 'SYSTEM', label: '系统' },
  { value: 'ASSIGNMENT', label: '作业' },
  { value: 'COURSE', label: '课程' },
]

// 用于筛选的课程列表
const courseOptions = computed(() => {
  return courses.value.map((course) => ({ id: course.id, title: course.title }))
})

// 当前页通知列表，筛选和排序由后端处理
const filteredNotifications = computed(() => {
  return notifications.value
})

// 分页后的通知列表
const paginatedNotifications = computed(() => {
  return filteredNotifications.value
})

// 更新总数量
const filteredTotal = computed(() => notificationsTotal.value)

// 通知详情弹窗
const detailDialogVisible = ref(false)
const selectedNotification = ref<NotificationItem | null>(null)

// 撤回确认弹窗
const withdrawDialogVisible = ref(false)
const withdrawing = ref(false)

const selectedCourse = computed(() => courses.value.find((c) => c.id === form.courseId) ?? null)

const recipientLabel = computed(() => {
  if (form.recipientMode === 'ALL') return `全部学员（${allStudents.value?.length || 0}）`
  if (form.recipientMode === 'COURSE') return `该课程学员（${courseStudents.value?.length || 0}）`
  return `自选学员（${form.recipientUserIds?.length || 0}）`
})

const canSend = computed(() => {
  if (!form.courseId) return false
  if (!form.title.trim()) return false
  if (!form.content.trim()) return false
  if (form.recipientMode === 'CUSTOM' && !(form.recipientUserIds?.length)) return false
  if (form.recipientMode === 'COURSE' && !(courseStudents.value?.length)) return false
  if (form.recipientMode === 'ALL' && !(allStudents.value?.length)) return false
  return true
})

async function loadCourses() {
  coursesLoading.value = true
  try {
    const res = await http.get('/teacher/courses', { params: { pageSize: 100 } })
    const data = res.data as {
      code: number
      message: string
      data: { list: CourseSummary[]; page: number; pageSize: number; total: number }
    }
    courses.value = data.data.list
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载课程失败', 'error')
  } finally {
    coursesLoading.value = false
  }
}

async function loadAllStudents() {
  try {
    const res = await http.get('/teacher/students')
    const data = res.data as {
      code: number
      message: string
      data: { list: UserInfo[]; page: number; pageSize: number; total: number }
    }
    allStudents.value = data.data.list || []
  } catch {
    allStudents.value = []
  }
}

async function loadCourseStudents(courseId: string) {
  if (!courseId) {
    courseStudents.value = []
    return
  }
  studentsLoading.value = true
  try {
    const res = await http.get(`/teacher/courses/${courseId}/students`)
    const data = res.data as {
      code: number
      message: string
      data: { list: UserInfo[]; page: number; pageSize: number; total: number }
    }
    courseStudents.value = data.data.list || []
  } catch (e: any) {
    courseStudents.value = []
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载学员失败', 'error')
  } finally {
    studentsLoading.value = false
  }
}

watch(
  () => form.courseId,
  async (id) => {
    form.recipientUserIds = []
    await loadCourseStudents(id)
  },
)

function openConfirm() {
  if (!canSend.value) return
  confirmOpen.value = true
}

function applyWrap(left: string, right = left) {
  const el = document.getElementById('notify-content') as HTMLTextAreaElement | null
  if (!el) return
  const v = form.content
  const start = el.selectionStart ?? 0
  const end = el.selectionEnd ?? 0
  const before = v.slice(0, start)
  const sel = v.slice(start, end)
  const after = v.slice(end)
  const next = `${before}${left}${sel || ''}${right}${after}`
  form.content = next
  el.focus()
  const cursor = start + left.length + (sel || '').length + right.length
  el.setSelectionRange(cursor, cursor)
}

function insertLinePrefix(prefix: string) {
  const el = document.getElementById('notify-content') as HTMLTextAreaElement | null
  if (!el) return
  const v = form.content
  const start = el.selectionStart ?? 0
  const lineStart = v.lastIndexOf('\n', start - 1) + 1
  const before = v.slice(0, lineStart)
  const rest = v.slice(lineStart)
  form.content = `${before}${prefix}${rest}`
  el.focus()
  const cursor = start + prefix.length
  el.setSelectionRange(cursor, cursor)
}

async function send() {
  sending.value = true
  try {
    const payload: any = {
      courseId: form.courseId,
      recipientMode: form.recipientMode,
      title: form.title.trim(),
      content: form.content.trim(),
    }
    if (form.recipientMode === 'CUSTOM') payload.recipientUserIds = form.recipientUserIds

    const res = await http.post('/teacher/notifications/send', payload)
    const data = res.data as { code: number; message: string; data: { sent: number } }
    ui.toast(`已发送给 ${data.data.sent} 人`, 'success')
    confirmOpen.value = false
    form.title = ''
    form.content = ''
    form.recipientUserIds = []
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '发送失败', 'error')
  } finally {
    sending.value = false
  }
}

// 加载老师发送的通知
async function loadNotifications() {
  notificationsLoading.value = true
  try {
    const params: Record<string, string | number> = {
      page: currentPage.value,
      pageSize: pageSize.value,
      sortOrder: sortOrder.value,
    }
    if (selectedCourseId.value) params.courseId = selectedCourseId.value
    if (selectedType.value) params.type = selectedType.value
    const keyword = searchKeyword.value.trim()
    if (keyword) params.q = keyword

    const res = await http.get('/teacher/notifications', { params })
    const data = res.data as {
      code: number
      message: string
      data: { list: NotificationItem[]; total: number; page: number; pageSize: number }
    }
    notifications.value = data.data.list
    notificationsTotal.value = data.data.total
    currentPage.value = data.data.page
    pageSize.value = data.data.pageSize
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载通知失败', 'error')
  } finally {
    notificationsLoading.value = false
  }
}

// 获取通知类型标签
function getNotificationTypeLabel(type: string) {
  const map: Record<string, string> = {
    COMMENT_REPLY: '评论回复',
    SYSTEM: '系统',
    ASSIGNMENT: '作业',
    COURSE: '课程',
  }
  return map[type] || '其他'
}

// 获取通知类型标签样式
function getNotificationTypeTag(type: string): 'success' | 'warning' | 'info' | 'danger' {
  const map: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
    COMMENT_REPLY: 'info',
    SYSTEM: 'info',
    ASSIGNMENT: 'warning',
    COURSE: 'success',
  }
  return map[type] || 'info'
}

// 打开通知详情
function openNotificationDetail(notification: NotificationItem) {
  selectedNotification.value = notification
  detailDialogVisible.value = true
}

// 跳转到通知相关页面
function navigateToNotificationLink(notification: NotificationItem) {
  detailDialogVisible.value = false
  if (notification.link) {
    router.push(notification.link)
  } else if (notification.assignmentId) {
    router.push(`/student/assignments/${notification.assignmentId}`)
  } else if (notification.courseId) {
    router.push(`/course/${notification.courseId}`)
  }
}

// 打开撤回确认
function openWithdrawDialog(notification: NotificationItem) {
  selectedNotification.value = notification
  withdrawDialogVisible.value = true
}

// 撤回通知
async function withdrawNotification() {
  if (!selectedNotification.value) return

  withdrawing.value = true
  try {
    await http.delete(`/teacher/notifications/${selectedNotification.value.id}`)
    ui.toast('通知已撤回', 'success')
    withdrawDialogVisible.value = false
    detailDialogVisible.value = false
    // 刷新通知列表
    await loadNotifications()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '撤回失败', 'error')
  } finally {
    withdrawing.value = false
  }
}

// 监听标签切换
watch(activeTab, (tab) => {
  if (tab === 'manage') {
    void loadNotifications()
  }
})

// 监听筛选条件变化，重置分页并重新请求
watch([selectedCourseId, selectedType, searchKeyword, sortOrder], () => {
  if (currentPage.value !== 1) {
    currentPage.value = 1
    return
  }
  if (activeTab.value === 'manage') {
    void loadNotifications()
  }
})

watch(currentPage, () => {
  if (activeTab.value === 'manage') {
    void loadNotifications()
  }
})

onMounted(() => {
  void loadCourses()
  void loadAllStudents()
})
</script>

<template>
  <div class="mx-auto max-w-[980px] space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">通知管理</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">发布通知并查看发送记录。</div>
          </div>
        </div>
        <ElButton v-if="activeTab === 'publish'" class="app-btn" :loading="coursesLoading" @click="loadCourses">刷新课程</ElButton>
        <ElButton v-else class="app-btn" :loading="notificationsLoading" @click="loadNotifications">刷新</ElButton>
      </div>
    </div>

    <!-- 标签导航 -->
    <div class="app-card px-6 py-3">
      <ElRadioGroup v-model="activeTab" class="flex gap-2">
        <ElRadioButton label="publish">通知发布</ElRadioButton>
        <ElRadioButton label="manage">查看通知</ElRadioButton>
      </ElRadioGroup>
    </div>

    <!-- 通知发布 -->
    <div v-if="activeTab === 'publish'" class="app-card px-6 py-6">
      <ElForm label-position="top" class="space-y-3">
        <ElFormItem label="选择课程">
          <ElSelect v-model="form.courseId" class="w-full" filterable placeholder="请选择课程" :loading="coursesLoading">
            <ElOption v-for="c in courses" :key="c.id" :label="c.title" :value="c.id" />
          </ElSelect>
          <div v-if="selectedCourse" class="mt-2 text-xs text-[color:var(--muted)]">
            课程类型：{{ selectedCourse.type === 'PUBLIC' ? '公开课' : '私有课' }} · 讲师：{{ selectedCourse.teacherName }}
          </div>
        </ElFormItem>

        <ElFormItem label="接收对象">
          <div class="w-full space-y-3">
            <ElRadioGroup v-model="form.recipientMode" class="flex flex-wrap gap-2">
              <ElRadioButton label="COURSE" :disabled="!form.courseId">该课程学员</ElRadioButton>
              <ElRadioButton label="CUSTOM" :disabled="!form.courseId">自选学员</ElRadioButton>
              <ElRadioButton label="ALL">全部学员</ElRadioButton>
            </ElRadioGroup>

            <div class="text-xs text-[color:var(--muted)]">
              当前：{{ recipientLabel }}
              <span v-if="studentsLoading" class="ml-2">加载学员中…</span>
            </div>

            <ElSelect
              v-if="form.recipientMode === 'CUSTOM'"
              v-model="form.recipientUserIds"
              multiple
              filterable
              class="w-full"
              placeholder="请选择学员"
              :disabled="!form.courseId || studentsLoading"
              :loading="studentsLoading"
            >
              <ElOption
                v-for="s in courseStudents"
                :key="s.id"
                :label="`${s.name}（${s.username ?? s.id}）`"
                :value="s.id"
              />
            </ElSelect>
          </div>
        </ElFormItem>

        <ElFormItem label="通知标题">
          <ElInput v-model="form.title" placeholder="请输入通知标题" maxlength="40" show-word-limit />
        </ElFormItem>

        <ElFormItem label="通知内容">
          <div class="w-full space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <ElButton class="app-btn" size="small" @click="applyWrap('**', '**')">加粗</ElButton>
              <ElButton class="app-btn" size="small" @click="applyWrap('_', '_')">斜体</ElButton>
              <ElButton class="app-btn" size="small" @click="applyWrap('`', '`')">代码</ElButton>
              <ElButton class="app-btn" size="small" @click="insertLinePrefix('- ')">列表</ElButton>
              <div class="text-xs text-[color:var(--muted)]">支持基础 Markdown 标记（预览在发送确认中查看）。</div>
            </div>
            <ElInput
              id="notify-content"
              v-model="form.content"
              type="textarea"
              :rows="8"
              placeholder="请输入通知内容…"
              maxlength="800"
              show-word-limit
            />
          </div>
        </ElFormItem>

        <div class="flex flex-wrap items-center justify-end gap-2 pt-2">
          <ElButton class="app-btn" :disabled="!canSend" type="primary" @click="openConfirm">发送通知</ElButton>
        </div>
      </ElForm>
    </div>

    <ElDialog v-model="confirmOpen" title="确认发送通知" width="640px">
      <div class="space-y-3">
        <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 text-sm">
          <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div>课程：<span class="font-semibold">{{ selectedCourse?.title ?? '-' }}</span></div>
            <div>接收对象：<span class="font-semibold">{{ recipientLabel }}</span></div>
          </div>
        </div>
        <div>
          <div class="text-sm font-semibold">标题</div>
          <div class="mt-1 text-sm text-[color:var(--text)]">{{ form.title.trim() }}</div>
        </div>
        <div>
          <div class="text-sm font-semibold">内容预览</div>
          <div class="mt-1 whitespace-pre-wrap rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 text-sm">
            {{ form.content.trim() }}
          </div>
        </div>
        <div class="text-xs text-[color:var(--muted)]">发送后学员端将准实时收到通知（轮询刷新）。</div>
      </div>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" :disabled="sending" @click="confirmOpen = false">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="sending" @click="send">确认发送</ElButton>
        </div>
      </template>
    </ElDialog>

    <!-- 通知管理 -->
    <div v-if="activeTab === 'manage'" class="app-card px-6 py-6">
      <!-- 筛选栏 -->
      <div class="mb-4 flex flex-wrap items-center gap-3">
  <!-- 将课程、类型、搜索框组合，确保它们始终绑定在同一行 -->
  <div class="flex items-center gap-3 shrink-0">
    <ElSelect
      v-model="selectedCourseId"
      placeholder="全部课程"
      clearable
      class="w-[180px]"
    >
      <ElOption
        v-for="course in courseOptions"
        :key="course.id"
        :label="course.title"
        :value="course.id"
      />
    </ElSelect>

    <ElSelect
      v-model="selectedType"
      placeholder="全部类型"
      clearable
      class="w-[140px]"
    >
      <ElOption
        v-for="type in typeOptions"
        :key="type.value"
        :label="type.label"
        :value="type.value"
      />
    </ElSelect>

    <ElInput
      v-model="searchKeywordRaw"
      placeholder="搜索通知标题或内容..."
      clearable
      class="w-[240px]"
    >
      <template #prefix>
        <Search class="h-4 w-4 text-gray-400" />
      </template>
    </ElInput>
  </div>

  <!-- 排序按钮 -->
  <ElButton
    class="app-btn"
    @click="sortOrder = sortOrder === 'desc' ? 'asc' : 'desc'"
  >
    <template #icon>
      <ArrowUpDown class="h-4 w-4" />
    </template>
    {{ sortOrder === 'desc' ? '最新优先' : '最早优先' }}
  </ElButton>

  <!-- 结果统计 -->
  <div class="ml-auto text-sm text-[color:var(--muted)]">
    共 {{ filteredTotal }} 条通知
  </div>
</div>

      <div v-if="notificationsLoading" class="space-y-3">
        <div v-for="i in 5" :key="i" class="h-16 w-full animate-pulse rounded-[12px] bg-black/5" />
      </div>
      <div v-else-if="filteredNotifications.length === 0" class="py-10 text-center">
        <ElEmpty :description="searchKeywordRaw || selectedCourseId || selectedType ? '没有找到匹配的通知' : '暂无发送记录'" />
      </div>
      <div v-else class="space-y-3">
        <div
          v-for="notification in paginatedNotifications"
          :key="notification.id"
          class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 cursor-pointer hover:bg-[color:var(--surface-2)]/80 transition-colors"
          @click="openNotificationDetail(notification)"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <div class="font-medium">{{ notification.title }}</div>
              <ElTag v-if="notification.type" :type="getNotificationTypeTag(notification.type)" size="small">
                {{ getNotificationTypeLabel(notification.type) }}
              </ElTag>
            </div>
            <div class="text-xs text-[color:var(--muted)]">
              {{ new Date(notification.createdAt).toLocaleString() }}
            </div>
          </div>
          <div class="mt-1 text-sm text-[color:var(--muted)] line-clamp-2">{{ notification.content }}</div>
          <div v-if="notification.courseTitle" class="mt-2 text-xs text-[color:var(--muted)]">
            课程：{{ notification.courseTitle }}
          </div>
        </div>
      </div>

      <!-- 分页 -->
      <div v-if="filteredTotal > pageSize" class="mt-4 flex justify-center">
        <ElPagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :total="filteredTotal"
          layout="prev, pager, next"
        />
      </div>
    </div>

    <!-- 通知详情弹窗 -->
    <ElDialog
      v-model="detailDialogVisible"
      title="通知详情"
      width="600px"
      :close-on-click-modal="true"
    >
      <div v-if="selectedNotification" class="space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-semibold">{{ selectedNotification.title }}</h3>
          <ElTag v-if="selectedNotification.type" :type="getNotificationTypeTag(selectedNotification.type)" size="small">
            {{ getNotificationTypeLabel(selectedNotification.type) }}
          </ElTag>
        </div>

        <div class="text-sm text-[color:var(--muted)]">
          {{ new Date(selectedNotification.createdAt).toLocaleString() }}
        </div>

        <div class="text-sm leading-relaxed whitespace-pre-wrap rounded-[12px] bg-[color:var(--surface)] px-4 py-3">
          {{ selectedNotification.content }}
        </div>

        <div v-if="selectedNotification.courseTitle" class="text-sm">
          <span class="text-[color:var(--muted)]">课程：</span>
          <span>{{ selectedNotification.courseTitle }}</span>
        </div>

        <div class="text-sm">
          <span class="text-[color:var(--muted)]">接收人：</span>
          <span>该课程所有学员</span>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-between items-center">
          <ElButton type="danger" plain @click="openWithdrawDialog(selectedNotification!)">
            撤回通知
          </ElButton>
          <div class="flex gap-2">
            <ElButton @click="detailDialogVisible = false">关闭</ElButton>
            <ElButton
              v-if="selectedNotification?.link || selectedNotification?.assignmentId || selectedNotification?.courseId"
              type="primary"
              @click="navigateToNotificationLink(selectedNotification!)"
            >
              查看相关页面
            </ElButton>
          </div>
        </div>
      </template>
    </ElDialog>

    <!-- 撤回确认弹窗 -->
    <ElDialog
      v-model="withdrawDialogVisible"
      title="确认撤回"
      width="400px"
    >
      <div class="text-sm">
        <p>确定要撤回这条通知吗？</p>
        <p class="mt-2 text-[color:var(--muted)]">撤回后，学员将不再看到这条通知。</p>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <ElButton @click="withdrawDialogVisible = false">取消</ElButton>
          <ElButton type="danger" :loading="withdrawing" @click="withdrawNotification">
            确认撤回
          </ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>
