<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import type { UserInfo } from '@/types/models'
import { ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}

const studentId = computed(() => String(route.params.studentId))
const sourceCourseId = computed(() => {
  const value = route.query.courseId
  return typeof value === 'string' ? value : ''
})

type TeacherStudentInfo = UserInfo & {
  joinedAt?: string
  joinedCourseId?: string
  joinedCourseTitle?: string
}

// 加载状态
const loading = ref(false)

// 学生基本信息
const studentInfo = ref<TeacherStudentInfo | null>(null)

// 课程学习进度
const courseProgress = ref<Array<{
  courseId: string
  courseTitle: string
  totalLessons: number
  completedLessons: number
  progressPct: number
  lastLearnedAt?: string
}>>([])

// 作业完成情况
const assignments = ref<Array<{
  assignmentId: string
  title: string
  courseId: string
  courseTitle: string
  deadline?: string
  totalScore: number
  correctCount?: number
  questionCount?: number
  status: 'PENDING' | 'SUBMITTED' | 'GRADED'
  submittedAt?: string
  score?: number
}>>([])

// 课程进度筛选
const courseSearch = ref('')
const courseStatusFilter = ref<'ALL' | 'IN_PROGRESS' | 'COMPLETED'>('ALL')
const coursePage = ref(1)
const coursePageSize = ref(10)

// 作业筛选
const assignmentSearch = ref('')
const assignmentStatusFilter = ref<'ALL' | 'PENDING' | 'SUBMITTED' | 'GRADED'>('ALL')
const assignmentPage = ref(1)
const assignmentPageSize = ref(10)

// 过滤后的课程进度
const filteredCourseProgress = computed(() => {
  let result = courseProgress.value

  // 搜索过滤
  if (courseSearch.value) {
    const keyword = courseSearch.value.toLowerCase()
    result = result.filter((c) => c.courseTitle.toLowerCase().includes(keyword))
  }

  // 状态过滤
  if (courseStatusFilter.value !== 'ALL') {
    result = result.filter((c) => {
      if (courseStatusFilter.value === 'COMPLETED') return c.progressPct >= 100
      if (courseStatusFilter.value === 'IN_PROGRESS') return c.progressPct < 100
      return true
    })
  }

  return result
})

const filteredCourseProgressTotal = computed(() => filteredCourseProgress.value.length)

// 分页后的课程进度
const paginatedCourseProgress = computed(() => {
  const start = (coursePage.value - 1) * coursePageSize.value
  const end = start + coursePageSize.value
  return filteredCourseProgress.value.slice(start, end)
})

// 过滤后的作业
const filteredAssignments = computed(() => {
  let result = assignments.value

  // 搜索过滤
  if (assignmentSearch.value) {
    const keyword = assignmentSearch.value.toLowerCase()
    result = result.filter(
      (a) =>
        a.title.toLowerCase().includes(keyword) ||
        a.courseTitle.toLowerCase().includes(keyword)
    )
  }

  // 状态过滤
  if (assignmentStatusFilter.value !== 'ALL') {
    result = result.filter((a) => a.status === assignmentStatusFilter.value)
  }

  return result
})

const filteredAssignmentsTotal = computed(() => filteredAssignments.value.length)

// 分页后的作业
const paginatedAssignments = computed(() => {
  const start = (assignmentPage.value - 1) * assignmentPageSize.value
  const end = start + assignmentPageSize.value
  return filteredAssignments.value.slice(start, end)
})

// 获取学生详情
async function fetchStudentInfo() {
  try {
    const params = sourceCourseId.value ? { courseId: sourceCourseId.value } : undefined
    const res = await http.get(`/teacher/students/${studentId.value}`, { params })
    const data = res.data as { code: number; message: string; data: TeacherStudentInfo }
    studentInfo.value = data.data
  } catch {
    ui.toast('加载学生信息失败', 'error')
  }
}

// 获取学习记录
async function fetchLearningRecords() {
  try {
    const params = sourceCourseId.value ? { courseId: sourceCourseId.value } : undefined
    const res = await http.get(`/teacher/students/${studentId.value}/learning-records`, { params })
    const data = res.data as {
      code: number
      message: string
      data: Array<{
        courseId: string
        courseTitle: string
        totalLessons: number
        completedLessons: number
        progressPct: number
        lastLearnedAt?: string
      }>
    }
    courseProgress.value = data.data
  } catch {
    ui.toast('加载学习记录失败', 'error')
  }
}

// 获取作业完成情况
async function fetchAssignments() {
  try {
    const res = await http.get(`/teacher/students/${studentId.value}/assignments`)
    const data = res.data as {
      code: number
      message: string
      data: Array<{
        assignmentId: string
        title: string
        courseId: string
        courseTitle: string
        deadline?: string
        totalScore: number
        correctCount?: number
        questionCount?: number
        status: 'PENDING' | 'SUBMITTED' | 'GRADED'
        submittedAt?: string
        score?: number
      }>
    }
    assignments.value = data.data
  } catch {
    ui.toast('加载作业记录失败', 'error')
  }
}

// 初始化
async function init() {
  loading.value = true
  await Promise.all([fetchStudentInfo(), fetchLearningRecords(), fetchAssignments()])
  loading.value = false
}

// 格式化日期
function formatDate(date?: string): string {
  if (!date) return '-'
  return String(date).slice(0, 10)
}

function formatDateTime(date?: string): string {
  if (!date) return '-'
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    return String(date).slice(0, 16).replace('T', ' ')
  }
  return parsed.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// 获取作业状态标签
function getAssignmentStatusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: '待完成',
    SUBMITTED: '已提交',
    GRADED: '已批改',
  }
  return map[status] || status
}

// 获取作业状态类型
function getAssignmentStatusType(status: string): 'info' | 'success' | 'warning' | 'primary' {
  const map: Record<string, 'info' | 'success' | 'warning' | 'primary'> = {
    PENDING: 'info',
    SUBMITTED: 'warning',
    GRADED: 'success',
  }
  return map[status] || 'info'
}

onMounted(() => {
  void init()
})
</script>

<template>
  <div class="space-y-4">
    <!-- 返回按钮和标题 -->
    <div class="app-card px-6 py-5">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">学生详情</div>
          <div class="text-sm text-[color:var(--muted)]">{{ studentInfo?.name || '-' }}</div>
        </div>
      </div>
    </div>

    <!-- 加载中 -->
    <div v-if="loading" class="app-card h-[400px] animate-pulse" />

    <template v-else>
      <!-- 个人信息卡片 -->
      <div class="app-card px-6 py-5">
        <div class="text-base font-semibold mb-4">基本信息</div>
        <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
          <div>
            <div class="text-xs text-[color:var(--muted)]">姓名</div>
            <div class="text-sm font-medium">{{ studentInfo?.name || '-' }}</div>
          </div>
          <div>
            <div class="text-xs text-[color:var(--muted)]">注册时间</div>
            <div class="text-sm font-medium">{{ formatDate(studentInfo?.createdAt) }}</div>
          </div>
          <div v-if="studentInfo?.joinedCourseTitle">
            <div class="text-xs text-[color:var(--muted)]">加入课程</div>
            <div class="truncate text-sm font-medium" :title="studentInfo.joinedCourseTitle">
              {{ studentInfo.joinedCourseTitle }}
            </div>
          </div>
          <div v-if="studentInfo?.joinedAt">
            <div class="text-xs text-[color:var(--muted)]">加入课程时间</div>
            <div class="text-sm font-medium">{{ formatDateTime(studentInfo.joinedAt) }}</div>
          </div>
          <div>
            <div class="text-xs text-[color:var(--muted)]">状态</div>
            <div class="text-sm font-medium">
              <ElTag v-if="studentInfo?.disabled" type="danger" size="small">已禁用</ElTag>
              <ElTag v-else type="success" size="small">正常</ElTag>
            </div>
          </div>
        </div>
      </div>

      <!-- 课程学习进度 -->
      <div class="app-card px-6 py-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
          <div class="text-base font-semibold">课程学习进度</div>
          <div class="flex gap-2">
            <ElInput
              v-model="courseSearch"
              placeholder="搜索课程"
              clearable
              style="width: 180px"
            />
            <ElSelect v-model="courseStatusFilter" placeholder="状态" style="width: 120px">
              <ElOption label="全部" value="ALL" />
              <ElOption label="进行中" value="IN_PROGRESS" />
              <ElOption label="已完成" value="COMPLETED" />
            </ElSelect>
          </div>
        </div>

        <ElTable v-if="paginatedCourseProgress.length" :data="paginatedCourseProgress" stripe>
          <ElTableColumn prop="courseTitle" label="课程" min-width="200" />
          <ElTableColumn label="进度" width="200">
            <template #default="scope">
              <ElProgress :percentage="scope.row.progressPct" />
            </template>
          </ElTableColumn>
          <ElTableColumn label="已完成课时" width="120">
            <template #default="scope">
              {{ scope.row.completedLessons }}/{{ scope.row.totalLessons }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="最近学习" width="140">
            <template #default="scope">{{ formatDate(scope.row.lastLearnedAt) }}</template>
          </ElTableColumn>
        </ElTable>
        <ElEmpty v-else description="暂无学习记录" />

        <ElPagination
          v-if="filteredCourseProgressTotal > 0"
          v-model:current-page="coursePage"
          v-model:page-size="coursePageSize"
          :total="filteredCourseProgressTotal"
          layout="prev, pager, next, sizes, total"
          class="mt-4"
        />
      </div>

      <!-- 作业完成情况 -->
      <div class="app-card px-6 py-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
          <div class="text-base font-semibold">作业完成情况</div>
          <div class="flex gap-2">
            <ElInput
              v-model="assignmentSearch"
              placeholder="搜索作业"
              clearable
              style="width: 180px"
            />
            <ElSelect v-model="assignmentStatusFilter" placeholder="状态" style="width: 120px">
              <ElOption label="全部" value="ALL" />
              <ElOption label="待完成" value="PENDING" />
              <ElOption label="已提交" value="SUBMITTED" />
              <ElOption label="已批改" value="GRADED" />
            </ElSelect>
          </div>
        </div>

        <ElTable v-if="paginatedAssignments.length" :data="paginatedAssignments" stripe>
          <ElTableColumn prop="courseTitle" label="课程" min-width="150" />
          <ElTableColumn prop="title" label="作业" min-width="180" />
          <ElTableColumn label="截止时间" width="120">
            <template #default="scope">{{ formatDate(scope.row.deadline) }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="100">
            <template #default="scope">
              <ElTag :type="getAssignmentStatusType(scope.row.status)" size="small">
                {{ getAssignmentStatusLabel(scope.row.status) }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="正确题数" width="120">
            <template #default="scope">
              {{
                scope.row.status === 'GRADED'
                  ? `${scope.row.correctCount ?? 0}/${scope.row.questionCount ?? 0} 题`
                  : '-'
              }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="提交时间" width="140">
            <template #default="scope">{{ formatDate(scope.row.submittedAt) }}</template>
          </ElTableColumn>
        </ElTable>
        <ElEmpty v-else description="暂无作业记录" />

        <ElPagination
          v-if="filteredAssignmentsTotal > 0"
          v-model:current-page="assignmentPage"
          v-model:page-size="assignmentPageSize"
          :total="filteredAssignmentsTotal"
          layout="prev, pager, next, sizes, total"
          class="mt-4"
        />
      </div>
    </template>
  </div>
</template>
