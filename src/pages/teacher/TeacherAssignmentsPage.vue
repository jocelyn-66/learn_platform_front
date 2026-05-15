<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  AssignmentImportNeedsCourseError,
  useTeacherAssignments,
  type AssignmentExportFile,
} from '@/composables/teacher/useTeacherAssignments'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Loader2, ArrowUpDown, ArrowUp, ArrowDown, ArrowLeft, Download, Upload } from 'lucide-vue-next'
import type { Assignment, AssignmentStatus } from '@/types/models'

const router = useRouter()
const {
  loading,
  assignments,
  courses,
  courseMap,
  filter,
  fetchAssignments,
  resetFilter,
  deleteAssignment,
  publishAssignment,
  exportAssignment,
  importAssignmentDraft,
} = useTeacherAssignments()

// 状态下拉选项
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '草稿', value: 'DRAFT' },
  { label: '已发布', value: 'PUBLISHED' },
  { label: '定时发布', value: 'SCHEDULED' },
  { label: '归档', value: 'ARCHIVED' },
]

// 排序状态
const sortBy = ref<'deadline' | 'updatedAt'>('updatedAt')
const sortOrder = ref<'asc' | 'desc'>('desc')
const importInputRef = ref<HTMLInputElement | null>(null)
const importing = ref(false)
const importCourseDialogVisible = ref(false)
const importCourseId = ref('')
const pendingImportFile = ref<AssignmentExportFile | null>(null)

// 排序后的作业列表
const sortedAssignments = computed(() => {
  const list = [...assignments.value]
  return list.sort((a: Assignment, b: Assignment) => {
    const valA = a[sortBy.value]
    const valB = b[sortBy.value]

    // 处理空值
    if (!valA && !valB) return 0
    if (!valA) return sortOrder.value === 'asc' ? 1 : -1
    if (!valB) return sortOrder.value === 'asc' ? -1 : 1

    // 比较
    if (valA < valB) return sortOrder.value === 'asc' ? -1 : 1
    if (valA > valB) return sortOrder.value === 'asc' ? 1 : -1
    return 0
  })
})

// 切换排序
function toggleSort(field: 'deadline' | 'updatedAt') {
  if (sortBy.value === field) {
    // 切换排序方向
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    // 切换排序字段，默认降序
    sortBy.value = field
    sortOrder.value = 'desc'
  }
}

onMounted(() => {
  fetchAssignments()
})

function goBack() {
  router.back()
}

function goCreate() {
  void router.push('/teacher/assignments/create').catch(() => undefined)
}

function openImportPicker() {
  importInputRef.value?.click()
}

function goEdit(id: string) {
  void router.push(`/teacher/assignments/${id}/edit`).catch(() => undefined)
}

async function routeToImportedAssignment(created: { id: string } | null) {
  if (!created?.id) return
  await router.push(`/teacher/assignments/${created.id}/edit`).catch(() => undefined)
}

async function handleImportInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  importing.value = true
  try {
    const created = await importAssignmentDraft(file)
    await routeToImportedAssignment(created)
  } catch (e: any) {
    if (e instanceof AssignmentImportNeedsCourseError) {
      pendingImportFile.value = e.exportFile
      importCourseId.value = courses.value[0]?.id || ''
      importCourseDialogVisible.value = true
      ElMessage.warning('请选择要导入到的课程')
    } else {
      ElMessage.error((e?.message as string | undefined) || '导入失败')
    }
  } finally {
    importing.value = false
  }
}

async function confirmImportCourse() {
  if (!pendingImportFile.value) return
  if (!importCourseId.value) {
    ElMessage.warning('请选择目标课程')
    return
  }

  importing.value = true
  try {
    const created = await importAssignmentDraft(pendingImportFile.value, importCourseId.value)
    importCourseDialogVisible.value = false
    pendingImportFile.value = null
    await routeToImportedAssignment(created)
  } catch (e: any) {
    ElMessage.error((e?.message as string | undefined) || '导入失败')
  } finally {
    importing.value = false
  }
}

async function handleDelete(id: string) {
  try {
    await ElMessageBox.confirm('确定要删除该作业吗？', '提示', { type: 'warning' })
    await deleteAssignment(id)
  } catch {}
}

async function handlePublish(id: string) {
  try {
    await ElMessageBox.confirm('确定要发布该作业吗？发布后学生可见。', '提示', { type: 'info' })
    await publishAssignment(id)
  } catch {}
}

async function handleExport(id: string) {
  await exportAssignment(id)
}

function handleFilter() {
  void fetchAssignments()
}

function handleResetFilter() {
  resetFilter()
  void fetchAssignments()
}

function goViewSubmissions(id: string) {
  void router.push(`/teacher/assignments/${id}/submissions`)
}

function formatStatus(status: string) {
  const map: Record<string, string> = {
    DRAFT: '草稿',
    PUBLISHED: '已发布',
    SCHEDULED: '定时发布',
    ARCHIVED: '归档'
  }
  return map[status] || status
}
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3">
          <el-button circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </el-button>
          <div>
            <div class="text-lg font-semibold">作业管理</div>
            <div class="mt-1 text-sm text-gray-500">创建、编辑、发布作业，查看作业提交情况。</div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <el-button :disabled="loading" @click="() => fetchAssignments()">刷新</el-button>
          <input
            ref="importInputRef"
            class="hidden"
            type="file"
            accept=".json,application/json"
            @change="handleImportInputChange"
          />
          <el-button type="primary" plain :loading="importing" :disabled="loading" @click="openImportPicker">
            <Upload class="mr-1 h-4 w-4" />
            导入作业
          </el-button>
          <el-button type="primary" @click="goCreate">新建作业</el-button>
        </div>
      </div>

      <!-- 筛选区域 -->
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <el-input
          v-model="filter.keyword"
          placeholder="搜索作业或课程名称"
          clearable
          style="width: 220px"
          @keyup.enter="handleFilter"
        />
        <el-select v-model="filter.courseId" placeholder="选择课程" clearable style="width: 200px">
          <el-option
            v-for="course in courses"
            :key="course.id"
            :label="course.title"
            :value="course.id"
          />
        </el-select>
        <el-select v-model="filter.status" placeholder="选择状态" clearable style="width: 140px">
          <el-option
            v-for="opt in statusOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
        <el-button type="primary" :loading="loading" @click="handleFilter">筛选</el-button>
        <el-button plain @click="handleResetFilter">重置</el-button>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[200px] flex items-center justify-center">
      <Loader2 class="h-7 w-7 animate-spin text-gray-400" />
    </div>
    <div v-else class="app-card px-4 py-4">
      <el-table :data="sortedAssignments" stripe style="width: 100%">
        <el-table-column prop="title" label="作业标题" min-width="200" />
        <el-table-column prop="courseId" label="所属课程" width="200">
          <template #default="{ row }">
            <span class="text-sm">{{ courseMap[row.courseId] || '未知课程' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'PUBLISHED' ? 'success' : row.status === 'DRAFT' ? 'info' : 'warning'">
              {{ formatStatus(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="deadline" label="截止日期" width="180" :sortable="false">
          <template #header>
            <div class="flex items-center gap-1 cursor-pointer select-none" @click="toggleSort('deadline')">
              <span>截止日期</span>
              <component
                :is="sortBy === 'deadline' ? (sortOrder === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown"
                class="h-4 w-4"
                :class="sortBy === 'deadline' ? 'text-primary' : 'text-gray-400'"
              />
            </div>
          </template>
          <template #default="{ row }">
            {{ row.deadline ? new Date(row.deadline).toLocaleString() : '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="updatedAt" label="更新时间" width="180" :sortable="false">
          <template #header>
            <div class="flex items-center gap-1 cursor-pointer select-none" @click="toggleSort('updatedAt')">
              <span>更新时间</span>
              <component
                :is="sortBy === 'updatedAt' ? (sortOrder === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown"
                class="h-4 w-4"
                :class="sortBy === 'updatedAt' ? 'text-primary' : 'text-gray-400'"
              />
            </div>
          </template>
          <template #default="{ row }">
            {{ new Date(row.updatedAt).toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="380" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="goEdit(row.id)">编辑</el-button>
            <el-button
              v-if="row.status === 'PUBLISHED'"
              link
              type="info"
              @click="handleExport(row.id)"
            >
              <Download class="mr-1 h-3.5 w-3.5" />
              导出
            </el-button>
            <el-button
              v-if="row.status === 'DRAFT'"
              link
              type="success"
              @click="handlePublish(row.id)"
            >
              发布
            </el-button>
            <el-button link type="danger" @click="handleDelete(row.id)">删除</el-button>
            <el-button link type="info" @click="goViewSubmissions(row.id)">查看提交</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!assignments.length" description="暂无作业" />
    </div>

    <el-dialog v-model="importCourseDialogVisible" title="选择导入课程" width="480px">
      <div class="space-y-4">
        <div class="text-sm text-[color:var(--muted)]">
          导入文件来自课程「{{ pendingImportFile?.source.courseTitle || '未知课程' }}」，请选择当前账号下要创建草稿的课程。
        </div>
        <el-select v-model="importCourseId" placeholder="请选择目标课程" filterable class="w-full">
          <el-option
            v-for="course in courses"
            :key="course.id"
            :label="course.title"
            :value="course.id"
          />
        </el-select>
        <el-empty v-if="!courses.length" description="暂无可导入的课程" />
      </div>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <el-button @click="importCourseDialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="importing" :disabled="!importCourseId" @click="confirmImportCourse">
            导入为草稿
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>
