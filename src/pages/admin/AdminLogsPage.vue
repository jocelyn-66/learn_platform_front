<script setup lang="ts">
import { ref, onMounted, reactive } from 'vue'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import type { SystemLog, LogAction, Role } from '@/types/models'
import { getActionLabel, getTargetTypeLabel, getRoleLabel, isNavigable } from '@/lib/logger'
import { Loader2, Search, Filter, ArrowLeft } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}

const loading = ref(false)
const logs = ref<SystemLog[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)

// 详情弹窗
const detailDialogVisible = ref(false)
const selectedLog = ref<SystemLog | null>(null)

// 筛选条件
const filter = reactive({
  keyword: '',
  role: '' as Role | '',
  action: '' as LogAction | '',
  startDate: '',
  endDate: '',
})

// 操作类型选项
const actionOptions: { label: string; value: LogAction }[] = [
  { label: '发布课程', value: 'PUBLISH_COURSE' },
  { label: '更新课程', value: 'UPDATE_COURSE' },
  { label: '发布作业', value: 'PUBLISH_ASSIGNMENT' },
  { label: '提交作业', value: 'SUBMIT_ASSIGNMENT' },
  { label: '创建章节', value: 'CREATE_CHAPTER' },
  { label: '创建课时', value: 'CREATE_LESSON' },
  { label: '发布通知', value: 'PUBLISH_NOTIFICATION' },
  { label: '查看课程', value: 'VIEW_COURSE' },
  { label: '查看作业', value: 'VIEW_ASSIGNMENT' },
  { label: '登录', value: 'LOGIN' },
  { label: '登出', value: 'LOGOUT' },
  { label: '注册', value: 'REGISTER' },
]

// 角色选项
const roleOptions: { label: string; value: Role }[] = [
  { label: '学生', value: 'Student' },
  { label: '老师', value: 'Teacher' },
  { label: '管理员', value: 'Admin' },
]

async function fetchLogs() {
  loading.value = true
  try {
    const params: Record<string, string> = {
      page: String(page.value),
      pageSize: String(pageSize.value),
    }
    if (filter.keyword) params.q = filter.keyword
    if (filter.role) params.userRole = filter.role
    if (filter.action) params.action = filter.action
    if (filter.startDate) params.startDate = filter.startDate
    if (filter.endDate) params.endDate = filter.endDate

    const res = await http.get('/admin/logs', { params })
    const data = res.data as {
      code: number
      message: string
      data: { list: SystemLog[]; total: number; page: number; pageSize: number }
    }
    logs.value = data.data.list
    total.value = data.data.total
  } catch {
    ui.toast('加载日志失败', 'error')
  } finally {
    loading.value = false
  }
}

function handleFilter() {
  page.value = 1
  fetchLogs()
}

function resetFilter() {
  filter.keyword = ''
  filter.role = ''
  filter.action = ''
  filter.startDate = ''
  filter.endDate = ''
  page.value = 1
  fetchLogs()
}

function handlePageChange(newPage: number) {
  page.value = newPage
  fetchLogs()
}

function formatDate(date: string) {
  return new Date(date).toLocaleString()
}

// 查看详情
function viewDetail(row: SystemLog) {
  selectedLog.value = row
  detailDialogVisible.value = true
}

// 跳转到目标详情
function navigateToTarget(row: SystemLog) {
  if (!row.targetId) {
    ui.toast('该记录没有关联对象', 'warning')
    return
  }

  switch (row.targetType) {
    case 'course':
      router.push(`/course/${row.targetId}`)
      break
    case 'assignment':
      // 根据角色跳转到不同页面
      if (row.userRole === 'Student') {
        router.push(`/student/assignments/${row.targetId}`)
      } else {
        router.push(`/teacher/assignments/${row.targetId}/submissions`)
      }
      break
    case 'notification':
      router.push('/user/notifications')
      break
    default:
      ui.toast('暂不支持跳转到该类型', 'warning')
  }
}

onMounted(() => {
  fetchLogs()
})
</script>

<template>
  <div class="space-y-4">
    <!-- 页面头部 -->
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">系统日志</div>
            <div class="mt-1 text-sm text-gray-500">查看所有用户的操作记录</div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <ElButton :disabled="loading" @click="fetchLogs">刷新</ElButton>
        </div>
      </div>

      <!-- 筛选区域 -->
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <ElInput
          v-model="filter.keyword"
          placeholder="搜索用户名/操作对象"
          clearable
          style="width: 200px"
          @keyup.enter="handleFilter"
        >
          <template #prefix>
            <Search class="h-4 w-4" />
          </template>
        </ElInput>
        <ElSelect v-model="filter.role" placeholder="角色" clearable style="width: 120px">
          <ElOption
            v-for="opt in roleOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
        <ElSelect v-model="filter.action" placeholder="操作类型" clearable style="width: 140px">
          <ElOption
            v-for="opt in actionOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
        <ElDatePicker
          v-model="filter.startDate"
          type="date"
          placeholder="开始日期"
          value-format="YYYY-MM-DD"
          style="width: 140px"
        />
        <ElDatePicker
          v-model="filter.endDate"
          type="date"
          placeholder="结束日期"
          value-format="YYYY-MM-DD"
          style="width: 140px"
        />
        <ElButton type="primary" :loading="loading" @click="handleFilter">筛选</ElButton>
        <ElButton plain @click="resetFilter">重置</ElButton>
      </div>
    </div>

    <!-- 日志列表 -->
    <div class="app-card px-4 py-4">
      <ElTable v-loading="loading" :data="logs" stripe style="width: 100%">
        <ElTableColumn prop="createdAt" label="时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.createdAt) }}
          </template>
        </ElTableColumn>
        <ElTableColumn prop="userName" label="用户" width="120" />
        <ElTableColumn prop="userRole" label="角色" width="100">
          <template #default="{ row }">
            <ElTag size="small">{{ getRoleLabel(row.userRole) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="action" label="操作" width="140">
          <template #default="{ row }">
            <ElTag size="small" type="info">{{ getActionLabel(row.action) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="targetType" label="对象类型" width="100">
          <template #default="{ row }">
            {{ getTargetTypeLabel(row.targetType) }}
          </template>
        </ElTableColumn>
        <ElTableColumn prop="targetName" label="对象名称" min-width="150">
          <template #default="{ row }">
            <ElButton
              v-if="row.targetId && isNavigable(row.targetType)"
              link
              type="primary"
              @click="navigateToTarget(row)"
            >
              {{ row.targetName || '-' }}
            </ElButton>
            <span v-else>{{ row.targetName || '-' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="details" label="详情" min-width="200">
          <template #default="{ row }">
            {{ row.details || '-' }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <ElButton link type="primary" @click="viewDetail(row)">查看详情</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>

      <!-- 分页 -->
      <div class="mt-4 flex justify-end">
        <ElPagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          @current-change="handlePageChange"
          @size-change="handleFilter"
        />
      </div>

      <ElEmpty v-if="!logs.length && !loading" description="暂无日志记录" />
    </div>

    <!-- 详情弹窗 -->
    <ElDialog v-model="detailDialogVisible" title="日志详情" width="600px">
      <div v-if="selectedLog" class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <div class="text-sm text-gray-500">时间</div>
            <div>{{ formatDate(selectedLog.createdAt) }}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">用户</div>
            <div>{{ selectedLog.userName }} ({{ getRoleLabel(selectedLog.userRole) }})</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">操作</div>
            <div>{{ getActionLabel(selectedLog.action) }}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">对象类型</div>
            <div>{{ getTargetTypeLabel(selectedLog.targetType) }}</div>
          </div>
        </div>

        <div v-if="selectedLog.targetName">
          <div class="text-sm text-gray-500">对象名称</div>
          <div class="flex items-center gap-2">
            {{ selectedLog.targetName }}
            <ElButton
              v-if="selectedLog.targetId && isNavigable(selectedLog.targetType)"
              link
              type="primary"
              size="small"
              @click="navigateToTarget(selectedLog); detailDialogVisible = false"
            >
              查看对象
            </ElButton>
          </div>
        </div>

        <div v-if="selectedLog.details">
          <div class="text-sm text-gray-500">详情</div>
          <div class="rounded bg-gray-50 p-3">{{ selectedLog.details }}</div>
        </div>

        <div v-if="selectedLog.ip">
          <div class="text-sm text-gray-500">IP地址</div>
          <div>{{ selectedLog.ip }}</div>
        </div>
      </div>
    </ElDialog>
  </div>
</template>
