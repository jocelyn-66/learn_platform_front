<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Clock, Calendar, FileText, CheckCircle, AlertCircle, XCircle, ArrowLeft } from 'lucide-vue-next'
import { useStudentStore } from '@/stores/student'

const router = useRouter()
const studentStore = useStudentStore()

// 搜索和筛选状态
const keyword = ref('')
const sortBy = ref<'createdAt' | 'deadline'>('createdAt')
const sortOrder = ref<'asc' | 'desc'>('desc')
const statusFilter = ref<'PENDING' | 'SUBMITTED' | 'GRADED' | 'OVERDUE' | ''>('')
const currentPage = ref(1)
const pageSize = ref(12)

// 加载数据
async function loadData() {
  await studentStore.fetchMyAssignments({
    keyword: keyword.value || undefined,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
    status: statusFilter.value || undefined,
    page: currentPage.value,
    pageSize: pageSize.value,
  })
}

onMounted(() => {
  loadData()
})

// 返回上一页
function goBack() {
  router.back()
}

// 搜索
function handleSearch() {
  currentPage.value = 1
  loadData()
}

// 排序切换
function handleSortChange(value: 'createdAt' | 'deadline') {
  sortBy.value = value
  currentPage.value = 1
  loadData()
}

// 状态筛选切换
function handleStatusChange(value: string) {
  statusFilter.value = value as any
  currentPage.value = 1
  loadData()
}

// 分页切换
function handlePageChange(page: number) {
  currentPage.value = page
  loadData()
}

// 跳转到作业详情
function goToAssignment(assignmentId: string) {
  void router.push(`/student/assignments/${assignmentId}`)
}

function formatQuestionCount(assignment: { questionCount?: number }) {
  return assignment.questionCount === undefined ? '共 - 题' : `共 ${assignment.questionCount} 题`
}

function formatCorrectCount(assignment: { correctCount?: number; questionCount?: number }) {
  const questionCount = assignment.questionCount ?? 0
  return `正确 ${assignment.correctCount ?? 0} / ${questionCount} 题`
}

// 格式化日期
function formatDate(dateStr?: string) {
  if (!dateStr) return '无截止日期'
  const date = new Date(dateStr)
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

// 状态选项
const statusOptions = [
  { label: '全部', value: '' },
  { label: '待完成', value: 'PENDING' },
  { label: '已提交', value: 'SUBMITTED' },
  { label: '已批改', value: 'GRADED' },
  { label: '已截止', value: 'OVERDUE' },
]
</script>

<template>
  <div class="container mx-auto px-4 py-8">
    <!-- 页面标题 -->
    <div class="mb-6">
      <div class="flex items-center gap-3">
        <el-button circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </el-button>
        <div>
          <h1 class="text-2xl font-bold">我的作业</h1>
          <p class="text-gray-500 mt-1">共 {{ studentStore.assignmentsTotal }} 个作业</p>
        </div>
      </div>
    </div>

    <!-- 搜索和筛选栏 -->
    <div class="app-card px-5 py-4 mb-6">
      <div class="flex flex-wrap items-center gap-4">
        <!-- 搜索框 -->
        <div class="flex-1 min-w-[200px]">
          <el-input
            v-model="keyword"
            placeholder="搜索作业标题或课程名称"
            clearable
            @keyup.enter="handleSearch"
          >
            <template #prefix>
              <Search class="h-4 w-4 text-gray-400" />
            </template>
          </el-input>
        </div>

        <!-- 状态筛选 -->
        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">状态：</span>
          <el-select v-model="statusFilter" placeholder="全部状态" clearable style="width: 120px" @change="handleStatusChange">
            <el-option
              v-for="opt in statusOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </div>

        <!-- 排序选项 -->
        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">排序：</span>
          <el-radio-group v-model="sortBy" @change="handleSortChange">
            <el-radio-button label="createdAt">
              <span class="flex items-center gap-1">
                <Calendar class="h-3 w-3" />
                发布时间
              </span>
            </el-radio-button>
            <el-radio-button label="deadline">
              <span class="flex items-center gap-1">
                <Clock class="h-3 w-3" />
                截止时间
              </span>
            </el-radio-button>
          </el-radio-group>
        </div>

        <!-- 搜索按钮 -->
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>
    </div>

    <!-- 加载状态 -->
    <div v-if="studentStore.assignmentsLoading" class="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in 6" :key="i" class="app-card animate-pulse">
        <div class="p-4 space-y-3">
          <div class="h-4 bg-gray-200 rounded w-1/4" />
          <div class="h-6 bg-gray-200 rounded w-3/4" />
          <div class="h-4 bg-gray-200 rounded w-1/2" />
          <div class="h-4 bg-gray-200 rounded w-full" />
        </div>
      </div>
    </div>

    <!-- 作业列表 -->
    <div v-else-if="studentStore.myAssignments.length > 0" class="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="assignment in studentStore.myAssignments"
        :key="assignment.assignmentId"
        class="app-card app-card-hover cursor-pointer"
        @click="goToAssignment(assignment.assignmentId)"
      >
        <div class="p-4">
          <!-- 课程名称 -->
          <div class="text-sm text-gray-500 mb-2">{{ assignment.courseTitle }}</div>

          <!-- 作业标题 -->
          <h3 class="font-semibold text-lg mb-3 line-clamp-2" :title="assignment.title">
            {{ assignment.title }}
          </h3>

          <!-- 描述 -->
          <p v-if="assignment.description" class="text-sm text-gray-500 mb-3 line-clamp-2">
            {{ assignment.description }}
          </p>

          <!-- 截止时间和题目数量 -->
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-1 text-sm" :class="assignment.deadline && new Date(assignment.deadline) < new Date() ? 'text-red-500' : 'text-gray-500'">
              <Clock class="h-4 w-4" />
              {{ formatDate(assignment.deadline) }}
            </div>
            <div class="text-sm text-gray-500">
              {{ formatQuestionCount(assignment) }}
            </div>
          </div>

          <!-- 状态标签和正确数量 -->
          <div class="flex items-center justify-between">
            <el-tag :type="getStatusConfig(assignment.status).type as any" size="small">
              <span class="flex items-center gap-1">
                <component :is="getStatusConfig(assignment.status).icon" class="h-3 w-3" />
                {{ getStatusConfig(assignment.status).label }}
              </span>
            </el-tag>
            <div v-if="assignment.status === 'GRADED'" class="text-lg font-semibold text-green-600">
              {{ formatCorrectCount(assignment) }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-else class="app-card px-5 py-16 text-center">
      <div class="text-gray-300 mb-4">
        <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      </div>
      <h3 class="text-lg font-semibold text-gray-600 mb-2">暂无作业</h3>
      <p class="text-gray-500 mb-4">您还没有被分配任何作业</p>
    </div>

    <!-- 分页器 -->
    <div v-if="studentStore.assignmentsTotal > 0" class="mt-6 flex justify-center">
      <el-pagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :total="studentStore.assignmentsTotal"
        :page-sizes="[12, 24, 36, 48]"
        layout="total, sizes, prev, pager, next"
        @current-change="handlePageChange"
        @size-change="handleSearch"
      />
    </div>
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
