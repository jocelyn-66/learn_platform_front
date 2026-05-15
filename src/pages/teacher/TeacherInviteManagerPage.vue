<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()

type InviteRow = {
  courseId: string
  courseTitle: string
  inviteCode: string
  createdAt: string
  updatedAt: string
  used: boolean
}

type InviteLog = {
  id: string
  courseId: string
  courseTitle: string
  action: 'MANUAL_UPDATE' | 'RANDOM_RESET' | 'BATCH_RESET'
  oldCode: string | null
  newCode: string
  operatorId: string
  operatorName: string
  createdAt: string
}

const ui = useUiStore()

function goBack() {
  router.back()
}

const loading = ref(false)
const saving = ref(false)
const list = ref<InviteRow[]>([])
const selected = ref<InviteRow[]>([])

const filters = reactive({
  q: '',
  used: 'ALL' as 'ALL' | 'USED' | 'UNUSED',
  range: null as [Date, Date] | null,
})

const filtered = computed(() => {
  const data = list.value || []
  const q = filters.q.trim().toLowerCase()
  const byQ = q
    ? data.filter((x) => x.courseTitle.toLowerCase().includes(q) || x.inviteCode.toLowerCase().includes(q))
    : data

  const byUsed =
    filters.used === 'ALL'
      ? byQ
      : filters.used === 'USED'
        ? byQ.filter((x) => x.used)
        : byQ.filter((x) => !x.used)

  const byRange = filters.range
    ? byUsed.filter((x) => {
        const t = new Date(x.createdAt).getTime()
        return t >= filters.range![0].getTime() && t <= filters.range![1].getTime()
      })
    : byUsed

  return byRange
})

const batchDisabled = computed(() => saving.value || !selected.value.length)

const editDialog = reactive({
  open: false,
  courseId: '',
  courseTitle: '',
  currentCode: '',
  nextCode: '',
  createdAt: '',
  used: false,
})

const logsDialog = reactive({
  open: false,
  loading: false,
  list: [] as InviteLog[],
  courseId: '' as string,
})

function actionLabel(a: InviteLog['action']) {
  if (a === 'MANUAL_UPDATE') return '手动修改'
  if (a === 'RANDOM_RESET') return '随机刷新'
  return '批量刷新'
}

function openEdit(row: InviteRow) {
  editDialog.open = true
  editDialog.courseId = row.courseId
  editDialog.courseTitle = row.courseTitle
  editDialog.currentCode = row.inviteCode
  editDialog.nextCode = row.inviteCode
  editDialog.createdAt = row.createdAt
  editDialog.used = row.used
}

async function refresh() {
  loading.value = true
  try {
    const res = await http.get('/teacher/invites')
    const data = res.data as {
      code: number
      message: string
      data: { list: InviteRow[]; page: number; pageSize: number; total: number }
    }
    list.value = data.data.list || []
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载邀请码失败', 'error')
    list.value = []
  } finally {
    loading.value = false
  }
}

function onSelectionChange(rows: InviteRow[]) {
  selected.value = rows
}

function resetFilters() {
  filters.q = ''
  filters.used = 'ALL'
  filters.range = null
}

function normalize(code: string) {
  return code.trim().toUpperCase()
}

function valid(code: string) {
  return /^INV[0-9A-Z]{6}$/.test(code)
}

async function randomForCourse(row: InviteRow) {
  saving.value = true
  try {
    await http.post(`/teacher/courses/${row.courseId}/invite/reset`)
    ui.toast('已刷新邀请码', 'success')
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '刷新失败', 'error')
  } finally {
    saving.value = false
  }
}

async function copyInvite(code: string) {
  try {
    await window.navigator.clipboard.writeText(code)
    ui.toast('已复制邀请码', 'success')
  } catch {
    ui.toast('复制失败', 'error')
  }
}

async function saveManual() {
  const next = normalize(editDialog.nextCode)
  if (!valid(next)) {
    ui.toast('邀请码格式错误（例如：INV12ABCD）', 'warning')
    return
  }
  saving.value = true
  try {
    await http.put(`/teacher/courses/${editDialog.courseId}/invite`, { inviteCode: next })
    ui.toast('邀请码已修改并生效', 'success')
    editDialog.open = false
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '修改失败', 'error')
  } finally {
    saving.value = false
  }
}

function generateInDialog() {
  const tail = Math.random().toString(16).slice(2).toUpperCase().slice(0, 6).padStart(6, '0')
  editDialog.nextCode = `INV${tail}`
}

async function batchReset() {
  saving.value = true
  try {
    const ids = selected.value.map((x) => x.courseId)
    const res = await http.post('/teacher/invites/batch-reset', { courseIds: ids })
    const data = res.data as { code: number; message: string; data: { updated: number } }
    ui.toast(`已批量刷新 ${data.data.updated} 门课程`, 'success')
    selected.value = []
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '批量刷新失败', 'error')
  } finally {
    saving.value = false
  }
}

async function openLogs(courseId?: string) {
  logsDialog.open = true
  logsDialog.courseId = courseId ?? ''
  logsDialog.loading = true
  try {
    const res = await http.get('/teacher/invites/logs')
    const data = res.data as {
      code: number
      message: string
      data: { list: InviteLog[]; page: number; pageSize: number; total: number }
    }
    logsDialog.list = data.data.list
  } catch (e: any) {
    logsDialog.list = []
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载日志失败', 'error')
  } finally {
    logsDialog.loading = false
  }
}

const visibleLogs = computed(() => {
  if (!logsDialog.courseId) return logsDialog.list
  return logsDialog.list.filter((x) => x.courseId === logsDialog.courseId)
})

onMounted(() => {
  void refresh()
})
</script>

<template>
  <div class="mx-auto max-w-[1180px] space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">邀请码管理</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">仅展示你的私有课程邀请码，修改后即时生效。</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton class="app-btn" :disabled="loading" @click="refresh">刷新</ElButton>
          <ElPopconfirm title="确认批量刷新选中课程的邀请码？旧码将立即失效。" @confirm="batchReset">
            <template #reference>
              <ElButton class="app-btn" type="danger" plain :disabled="batchDisabled">批量刷新</ElButton>
            </template>
          </ElPopconfirm>
          <ElButton class="app-btn" type="primary" plain @click="openLogs()">操作日志</ElButton>
        </div>
      </div>
    </div>

    <div class="app-card px-6 py-5">
      <div class="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <ElInput v-model="filters.q" clearable placeholder="搜索课程名称或邀请码" />
        <ElSelect v-model="filters.used" placeholder="使用状态" class="w-full">
          <ElOption label="全部状态" value="ALL" />
          <ElOption label="已使用" value="USED" />
          <ElOption label="未使用" value="UNUSED" />
        </ElSelect>
        <ElDatePicker
          v-model="filters.range"
          type="daterange"
          start-placeholder="创建开始"
          end-placeholder="创建结束"
          class="w-full"
        />
        <div class="flex items-center justify-end gap-2">
          <ElButton
            class="app-btn"
            plain
            @click="resetFilters"
          >
            重置筛选
          </ElButton>
        </div>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[420px] animate-pulse" />
    <div v-else class="app-card px-4 py-4">
      <ElTable
        :data="filtered"
        stripe
        style="width: 100%"
        @selection-change="onSelectionChange"
      >
        <ElTableColumn type="selection" width="48" />
        <ElTableColumn prop="courseTitle" label="课程" min-width="240" />
        <ElTableColumn label="邀请码" min-width="150">
          <template #default="scope">
            <div class="flex items-center gap-2">
              <span class="font-semibold">{{ scope.row.inviteCode }}</span>
              <ElButton
                class="app-btn"
                size="small"
                plain
                :disabled="saving"
                @click="copyInvite(scope.row.inviteCode)"
              >
                复制
              </ElButton>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="创建时间" width="140">
          <template #default="scope">{{ String(scope.row.createdAt).slice(0, 10) }}</template>
        </ElTableColumn>
        <ElTableColumn label="使用状态" width="120">
          <template #default="scope">
            <ElTag v-if="scope.row.used" type="warning">已使用</ElTag>
            <ElTag v-else type="success">未使用</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="320" fixed="right">
          <template #default="scope">
            <div class="flex flex-wrap gap-2">
              <ElButton class="app-btn" size="small" :disabled="saving" @click="openEdit(scope.row)">修改</ElButton>
              <ElPopconfirm title="确认随机刷新该课程邀请码？旧码将立即失效。" @confirm="randomForCourse(scope.row)">
                <template #reference>
                  <ElButton class="app-btn" size="small" type="danger" plain :disabled="saving">随机刷新</ElButton>
                </template>
              </ElPopconfirm>
              <ElButton class="app-btn" size="small" plain @click="openLogs(scope.row.courseId)">日志</ElButton>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      <ElEmpty v-if="!filtered.length" class="py-10" description="暂无私有课程邀请码" />
    </div>

    <ElDialog v-model="editDialog.open" title="修改邀请码" width="620px" :close-on-click-modal="false">
      <div class="space-y-3">
        <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 text-sm">
          <div class="font-semibold">{{ editDialog.courseTitle }}</div>
          <div class="mt-1 text-xs text-[color:var(--muted)]">
            创建时间：{{ editDialog.createdAt.slice(0, 10) }} ·
            <span v-if="editDialog.used">已使用</span><span v-else>未使用</span>
          </div>
        </div>
        <div>
          <div class="text-xs text-[color:var(--muted)]">当前邀请码</div>
          <div class="mt-1 text-sm font-semibold">{{ editDialog.currentCode }}</div>
        </div>
        <div class="space-y-2">
          <div class="text-xs text-[color:var(--muted)]">新邀请码（唯一）</div>
          <ElInput v-model="editDialog.nextCode" placeholder="例如：INV12ABCD" maxlength="9" />
          <div class="flex flex-wrap items-center gap-2">
            <ElButton class="app-btn" size="small" @click="generateInDialog">随机生成</ElButton>
            <div class="text-xs text-[color:var(--muted)]">格式固定为 INV + 6 位大写字母/数字。</div>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" :disabled="saving" @click="editDialog.open = false">取消</ElButton>
          <ElPopconfirm title="确认修改邀请码？旧码将立即失效。" @confirm="saveManual">
            <template #reference>
              <ElButton class="app-btn" type="primary" :loading="saving" :disabled="normalize(editDialog.nextCode) === editDialog.currentCode">
                确认修改
              </ElButton>
            </template>
          </ElPopconfirm>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="logsDialog.open" title="邀请码操作日志" width="820px">
      <div v-if="logsDialog.loading" class="h-[260px] animate-pulse rounded-[12px] bg-black/5" />
      <div v-else>
        <ElEmpty v-if="!visibleLogs.length" description="暂无日志" />
        <div v-else class="space-y-2">
          <div v-for="l in visibleLogs" :key="l.id" class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="text-sm font-semibold">{{ actionLabel(l.action) }} · {{ l.courseTitle }}</div>
              <div class="text-xs text-[color:var(--muted)]">{{ l.createdAt }}</div>
            </div>
            <div class="mt-2 text-xs text-[color:var(--muted)]">
              {{ l.oldCode ? `旧码：${l.oldCode}` : '旧码：—' }} · 新码：{{ l.newCode }} · 操作人：{{ l.operatorName }}
            </div>
          </div>
        </div>
      </div>
    </ElDialog>
  </div>
</template>

