<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { Assignment, TeacherSubmissionView } from '@/types/models'
import { calculateObjectiveCorrectCount } from '@/lib/assignmentGrading'
import TeacherGradeDialog from '@/components/teacher/TeacherGradeDialog.vue'
import { Loader2, ArrowLeft, CheckCircle, XCircle, Clock, Users, Sparkles } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const assignmentId = route.params.id as string

const loading = ref(false)
const autoGrading = ref(false)
const assignment = ref<Assignment | null>(null)
const submissions = ref<TeacherSubmissionView[]>([])

// 统计
const stats = computed(() => {
  const total = submissions.value.length
  const submitted = submissions.value.filter(s => s.status !== 'NOT_SUBMITTED').length
  const graded = submissions.value.filter(s => s.status === 'GRADED').length
  const notSubmitted = total - submitted
  return { total, submitted, graded, notSubmitted }
})

function readNumber(value: unknown, fallback = 0) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : fallback
}

// 获取作业详情和提交列表
async function fetchData() {
  loading.value = true
  try {
    // 获取作业详情
    const assignmentRes = await http.get(`/teacher/assignments/${assignmentId}`)
    assignment.value = assignmentRes.data.data

    // 获取提交列表
    const submissionsRes = await http.get(`/teacher/assignments/${assignmentId}/submissions`)
    submissions.value = submissionsRes.data.data.list || []
  } catch {
    ElMessage.error('加载数据失败')
  } finally {
    loading.value = false
  }
}

// AI 批量判断
async function handleAutoGrade() {
  const ungradedCount = submissions.value.filter(s => s.status === 'SUBMITTED').length
  if (ungradedCount === 0) {
    ElMessage.info('没有需要 AI 判断的提交')
    return
  }

  try {
    await ElMessageBox.confirm(
      `确定要对 ${ungradedCount} 份未批改的作业进行 AI 批量判断吗？系统会判断单选、多选、判断、填空、简答、编程题；没有参考答案时，AI 会根据题目意思判断，低置信度结果会提示老师复核。`,
      'AI 批量判断',
      { type: 'warning' }
    )

    autoGrading.value = true
    const res = await http.post(`/teacher/assignments/${assignmentId}/auto-grade`)
    const data = res.data.data ?? {}
    const checkedCount = readNumber(data.checkedCount, 0)
    const gradedCount = readNumber(data.gradedCount, 0)
    const reviewCount = readNumber(data.reviewCount, 0)
    const failedCount = readNumber(data.failedCount, 0)
    ElMessage.success(`AI 已判断 ${checkedCount} 份提交，已批改 ${gradedCount} 份，${reviewCount} 题需要老师复核，失败 ${failedCount} 题`)
    await fetchData()
  } catch (e: any) {
    if (e !== 'cancel') {
      ElMessage.error('AI 批量判断失败，请稍后重试')
    }
  } finally {
    autoGrading.value = false
  }
}

// 返回
function goBack() {
  router.push('/teacher/assignments')
}

// 批改弹窗
const gradeDialog = ref({
  open: false,
  submission: null as TeacherSubmissionView | null
})

function openGradeDialog(submission: TeacherSubmissionView) {
  if (submission.status === 'NOT_SUBMITTED') {
    ElMessage.warning('该学生尚未提交作业')
    return
  }
  gradeDialog.value = {
    open: true,
    submission
  }
}

// 格式化状态
function formatStatus(status: string) {
  const map: Record<string, { text: string; type: 'success' | 'warning' | 'info' | 'danger' }> = {
    'NOT_SUBMITTED': { text: '未提交', type: 'danger' },
    'SUBMITTED': { text: '待批改', type: 'warning' },
    'GRADED': { text: '已批改', type: 'success' }
  }
  return map[status] || { text: status, type: 'info' }
}

// 格式化日期
function formatDate(date?: string) {
  if (!date) return '-'
  return new Date(date).toLocaleString()
}

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="space-y-4">
    <!-- 页面头部 -->
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3">
          <el-button circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </el-button>
          <div>
            <div class="text-lg font-semibold">{{ assignment?.title || '作业提交详情' }}</div>
            <div class="mt-1 text-sm text-gray-500">
              查看学生提交情况并进行批改
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <el-button :disabled="loading" @click="fetchData">刷新</el-button>
          <el-button
            type="primary"
            :loading="autoGrading"
            :disabled="stats.submitted === 0 || autoGrading"
            @click="handleAutoGrade"
          >
            <Sparkles class="mr-1 h-4 w-4" /> AI 批量判断
          </el-button>
        </div>
      </div>
    </div>

    <!-- 统计卡片 -->
    <div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <div class="app-card px-4 py-4">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100">
            <Users class="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ stats.total }}</div>
            <div class="text-xs text-gray-500">总学生数</div>
          </div>
        </div>
      </div>
      <div class="app-card px-4 py-4">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-full bg-green-100">
            <CheckCircle class="h-5 w-5 text-green-600" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ stats.submitted }}</div>
            <div class="text-xs text-gray-500">已提交</div>
          </div>
        </div>
      </div>
      <div class="app-card px-4 py-4">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100">
            <Clock class="h-5 w-5 text-orange-600" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ stats.submitted - stats.graded }}</div>
            <div class="text-xs text-gray-500">待批改</div>
          </div>
        </div>
      </div>
      <div class="app-card px-4 py-4">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-full bg-red-100">
            <XCircle class="h-5 w-5 text-red-600" />
          </div>
          <div>
            <div class="text-2xl font-bold">{{ stats.notSubmitted }}</div>
            <div class="text-xs text-gray-500">未提交</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 加载中 -->
    <div v-if="loading" class="app-card h-[300px] flex items-center justify-center">
      <Loader2 class="h-8 w-8 animate-spin text-gray-400" />
    </div>

    <!-- 学生列表 -->
    <div v-else class="app-card px-4 py-4">
      <el-table :data="submissions" stripe style="width: 100%">
        <el-table-column prop="studentName" label="学生姓名" min-width="120" />
        <el-table-column prop="submittedAt" label="提交时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.submittedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="规则题正确" width="120">
          <template #default="{ row }">
            <span v-if="row.status === 'NOT_SUBMITTED'">-</span>
            <span v-else-if="assignment">
              {{ calculateObjectiveCorrectCount(assignment.questions, row.answers) }} 题
            </span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="正确数量" width="120">
          <template #default="{ row }">
            <span v-if="row.status === 'NOT_SUBMITTED'">-</span>
            <span v-else-if="row.status === 'GRADED'" class="font-medium text-green-600">
              {{ row.correctCount ?? 0 }} / {{ row.questionCount ?? assignment?.questions.length ?? 0 }} 题
            </span>
            <span v-else class="text-gray-400">待批改</span>
          </template>
        </el-table-column>
        <el-table-column label="AI复核" width="120">
          <template #default="{ row }">
            <span v-if="row.status === 'NOT_SUBMITTED'">-</span>
            <el-tag v-else-if="row.reviewCount && row.reviewCount > 0" size="small" type="warning">
              {{ row.reviewCount }} 题需复核
            </el-tag>
            <el-tag v-else-if="row.aiCheckedCount && row.aiCheckedCount > 0" size="small" type="success">
              已判断
            </el-tag>
            <span v-else class="text-gray-400">-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <div class="flex flex-col items-start gap-1">
              <el-tag :type="formatStatus(row.status).type" size="small">
                {{ formatStatus(row.status).text }}
              </el-tag>
              <el-tag v-if="row.reviewCount && row.reviewCount > 0" type="warning" size="small">
                需复核
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status !== 'NOT_SUBMITTED'"
              link
              type="primary"
              @click="openGradeDialog(row)"
            >
              {{ row.status === 'GRADED' ? '查看' : '批改' }}
            </el-button>
            <span v-else class="text-gray-400 text-sm">-</span>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!submissions.length" description="暂无学生数据" />
    </div>

    <!-- 批改弹窗 -->
    <TeacherGradeDialog
      v-model="gradeDialog.open"
      :assignment="assignment"
      :submission="gradeDialog.submission"
      @graded="fetchData"
    />

  </div>
</template>
