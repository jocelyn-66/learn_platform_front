<script setup lang="ts">
import { onMounted, reactive, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/lib/http'
import type { CourseSummary, CourseType, CourseStatus } from '@/types/models'
import { useUiStore } from '@/stores/ui'
import { formatCourseStatus } from '@/lib/courseStatus'
import { Loading } from '@element-plus/icons-vue'

const router = useRouter()
const ui = useUiStore()

const loading = ref(false)
const list = ref<CourseSummary[]>([])

// 筛选条件
const filterForm = reactive({
  keyword: '',
  type: '' as CourseType | '',
  status: '' as CourseStatus | '',
  timeRange: 'all' as '7d' | '30d' | '90d' | 'all',
})

// 筛选选项
const typeOptions = [
  { label: '全部类型', value: '' },
  { label: '公开课', value: 'PUBLIC' },
  { label: '私有课', value: 'PRIVATE' },
]

const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '已发布', value: 'PUBLISHED' },
  { label: '已下线', value: 'OFFLINE' },
  { label: '草稿', value: 'DRAFT' },
]

const timeRangeOptions = [
  { label: '全部时间', value: 'all' },
  { label: '最近7天', value: '7d' },
  { label: '最近30天', value: '30d' },
  { label: '最近90天', value: '90d' },
]

// 学生数量缓存
const studentCounts = ref<Record<string, number>>({})

type CourseStudentRow = {
  id: string
  name: string
  email?: string
  joinedAt?: string
  avatar?: string
}

// 学生列表弹窗状态
const studentsDialog = reactive({
  open: false,
  courseId: '' as string,
  courseTitle: '' as string,
  students: [] as CourseStudentRow[],
  loading: false,
})

async function refresh() {
  loading.value = true
  try {
    const params: Record<string, string> = {}
    if (filterForm.keyword) params.keyword = filterForm.keyword
    if (filterForm.type) params.type = filterForm.type
    if (filterForm.status) params.status = filterForm.status
    if (filterForm.timeRange && filterForm.timeRange !== 'all') params.timeRange = filterForm.timeRange

    const res = await http.get('/teacher/courses', { params })
    const data = res.data as {
      code: number
      message: string
      data: { list: CourseSummary[]; page: number; pageSize: number; total: number }
    }
    list.value = data.data.list
    // 获取每门课的学生数量
    for (const course of data.data.list) {
      void fetchStudentCount(course.id)
    }
  } catch {
    ui.toast('加载课程失败', 'error')
  } finally {
    loading.value = false
  }
}

function resetFilter() {
  filterForm.keyword = ''
  filterForm.type = ''
  filterForm.status = ''
  filterForm.timeRange = 'all'
  void refresh()
}

async function fetchStudentCount(courseId: string) {
  try {
    const res = await http.get(`/teacher/courses/${courseId}/students`)
    const data = res.data as {
      code: number
      message: string
      data: { list: Array<{ id: string }>; page: number; pageSize: number; total: number }
    }
    studentCounts.value[courseId] = data.data.list?.length ?? 0
  } catch {
    studentCounts.value[courseId] = 0
  }
}

async function openStudentsDialog(courseId: string, courseTitle: string) {
  studentsDialog.open = true
  studentsDialog.courseId = courseId
  studentsDialog.courseTitle = courseTitle
  studentsDialog.loading = true
  try {
    const res = await http.get(`/teacher/courses/${courseId}/students`)
    const data = res.data as {
      code: number
      message: string
      data: { list: Array<{ id: string; name: string; email?: string; joinedAt?: string }>; page: number; pageSize: number; total: number }
    }
    studentsDialog.students = data.data.list?.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      joinedAt: u.joinedAt,
      avatar: undefined,
    })) ?? []
  } catch {
    ui.toast('加载学生列表失败', 'error')
    studentsDialog.students = []
  } finally {
    studentsDialog.loading = false
  }
}

function goStudentDetail(studentId: string) {
  studentsDialog.open = false
  void router.push({
    path: `/teacher/students/${studentId}`,
    query: studentsDialog.courseId ? { courseId: studentsDialog.courseId } : undefined,
  })
}

function goCreate() {
  void router.push('/teacher/courses/create')
}

function goEdit(id: string) {
  void router.push(`/teacher/courses/${id}/edit`)
}

function goContent(id: string) {
  void router.push(`/teacher/courses/${id}/content`)
}

function goInvite(id: string) {
  void router.push(`/teacher/courses/${id}/invite`)
}

function goResources(id: string) {
  void router.push(`/teacher/courses/${id}/resources`)
}

function goUploadVideo(id: string) {
  void router.push({ path: `/teacher/courses/${id}/resources`, query: { upload: 'video' } })
}

async function publish(id: string) {
  await http.post(`/teacher/courses/${id}/publish`).catch(() => ui.toast('操作失败', 'error'))
  await refresh()
}

async function offline(id: string) {
  await http.post(`/teacher/courses/${id}/offline`).catch(() => ui.toast('操作失败', 'error'))
  await refresh()
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div class="text-lg font-semibold">我的课程</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">课程创建、编辑、发布/下线（Mock）。</div>
        </div>
        <div class="flex items-center gap-2">
          <ElButton class="app-btn" :disabled="loading" @click="refresh">刷新</ElButton>
          <ElButton class="app-btn" type="primary" @click="goCreate">新建课程</ElButton>
        </div>
      </div>

      <!-- 筛选区域 -->
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <ElInput
          v-model="filterForm.keyword"
          placeholder="搜索课程名称"
          clearable
          style="width: 200px"
          @keyup.enter="refresh"
        />
        <ElSelect v-model="filterForm.type" placeholder="课程类型" clearable style="width: 120px">
          <ElOption
            v-for="opt in typeOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
        <ElSelect v-model="filterForm.status" placeholder="课程状态" clearable style="width: 120px">
          <ElOption
            v-for="opt in statusOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
        <ElSelect v-model="filterForm.timeRange" placeholder="更新时间" style="width: 130px">
          <ElOption
            v-for="opt in timeRangeOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
        <ElButton class="app-btn" type="primary" :loading="loading" @click="refresh">筛选</ElButton>
        <ElButton class="app-btn" plain @click="resetFilter">重置</ElButton>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[420px] animate-pulse" />
    <div v-else class="app-card px-4 py-4">
      <ElTable :data="list" stripe style="width: 100%" class="courses-table">
        <ElTableColumn prop="title" label="课程" min-width="120" show-overflow-tooltip>
          <template #default="scope">
            <span class="truncate-text">{{ scope.row.title }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="type" label="类型" width="90" />
        <ElTableColumn label="学生数" width="80">
          <template #default="scope">
            <span>{{ studentCounts[scope.row.id] ?? '-' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="status" label="状态" width="90">
          <template #default="scope">{{ formatCourseStatus(scope.row.status) }}</template>
        </ElTableColumn>
        <ElTableColumn prop="updatedAt" label="更新时间" width="130">
          <template #default="scope">{{ String(scope.row.updatedAt).slice(0, 10) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="480" fixed="right">
          <template #default="scope">
            <div class="flex flex-wrap gap-2">
              <ElButton class="app-btn" size="small" @click="goEdit(scope.row.id)">编辑</ElButton>
              <ElButton class="app-btn" size="small" @click="goContent(scope.row.id)">内容</ElButton>
              <ElButton class="app-btn" size="small" @click="goResources(scope.row.id)">管理资源</ElButton>
              <ElButton
                class="app-btn"
                size="small"
                type="info"
                plain
                @click="openStudentsDialog(scope.row.id, scope.row.title)"
              >
                学生({{ studentCounts[scope.row.id] ?? '-' }})
              </ElButton>
              <ElButton
                v-if="scope.row.type === 'PRIVATE'"
                class="app-btn"
                size="small"
                @click="goInvite(scope.row.id)"
              >
                邀请码
              </ElButton>
              <ElButton
                v-if="scope.row.status !== 'PUBLISHED'"
                class="app-btn"
                type="primary"
                size="small"
                plain
                @click="publish(scope.row.id)"
              >
                发布
              </ElButton>
              <ElButton
                v-if="scope.row.status === 'PUBLISHED'"
                class="app-btn"
                type="warning"
                size="small"
                plain
                @click="offline(scope.row.id)"
              >
                下线
              </ElButton>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>

      <ElEmpty v-if="!list.length" class="py-10" description="暂无课程" />
    </div>

    <!-- 学生列表弹窗 -->
    <ElDialog v-model="studentsDialog.open" :title="`学生列表 - ${studentsDialog.courseTitle}`" width="600px">
      <div v-if="studentsDialog.loading" class="py-8 text-center">
        <ElIcon class="is-loading"><Loading /></ElIcon>
        <span class="ml-2">加载中...</span>
      </div>
      <div v-else-if="!studentsDialog.students.length" class="py-8">
        <ElEmpty description="暂无学生" />
      </div>
      <div v-else class="max-h-[400px] overflow-auto">
        <ElTable :data="studentsDialog.students" stripe style="width: 100%">
          <ElTableColumn label="头像" width="80">
            <template #default="scope">
              <ElAvatar v-if="scope.row.avatar" :src="scope.row.avatar" size="small" />
              <ElAvatar v-else size="small">{{ scope.row.name.charAt(0) }}</ElAvatar>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="name" label="姓名" min-width="200" />
          <ElTableColumn label="操作" width="100" fixed="right">
            <template #default="scope">
              <ElButton
                class="app-btn"
                size="small"
                type="primary"
                plain
                @click="goStudentDetail(scope.row.id)"
              >
                详情
              </ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="studentsDialog.open = false">关闭</ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.courses-table :deep(.truncate-text) {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
