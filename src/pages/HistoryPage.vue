<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Pagination from '@/components/Pagination.vue'
import { useUiStore } from '@/stores/ui'
import { useHistoryStore } from '@/stores/history'
import { useDebouncedRef } from '@/composables/useDebouncedRef'
import type { BrowsingHistoryRecord, BrowsingHistorySettings, HistoryTargetType } from '@/types/models'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}
const history = useHistoryStore()
const loading = ref(false)
const errorMessage = ref<string | null>(null)

const pageSize = 20
const page = ref(1)
const filters = reactive({
  targetType: 'all' as HistoryTargetType | 'all',
  courseId: 'all' as string | 'all',
  timeRange: 'all' as 'all' | 'today' | '7d' | '30d',
})
const keyword = ref('')
const debouncedKeyword = useDebouncedRef(keyword, 300)

const courseSelectOptions = computed(() => {
  return [{ id: 'all', title: '全部课程' }, ...history.courseOptions]
})

function sinceFromRange(): string | null {
  const now = new Date()
  if (filters.timeRange === 'all') return null
  if (filters.timeRange === 'today') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
    return d.toISOString()
  }
  const days = filters.timeRange === '7d' ? 7 : 30
  const d = new Date(Date.now() - days * 86400000)
  return d.toISOString()
}

function formatAgo(iso: string): string {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const diff = Date.now() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 24 * 60 * 60_000) return `${Math.floor(diff / (60 * 60_000))} 小时前`
  return `${Math.floor(diff / (24 * 60 * 60_000))} 天前`
}

function formatFull(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

function primaryTitle(r: BrowsingHistoryRecord) {
  return r.targetType === 'lesson' ? r.lessonTitle ?? r.courseTitle : r.courseTitle
}

function secondaryTitle(r: BrowsingHistoryRecord) {
  if (r.targetType === 'lesson') return r.courseTitle
  return '课程访问'
}

function openRecord(r: BrowsingHistoryRecord) {
  if (r.targetType === 'lesson' && r.lessonId) {
    void router.push({ path: `/course/${r.courseId}/learn`, query: { lessonId: r.lessonId } })
    return
  }
  void router.push(`/course/${r.courseId}`)
}

async function refresh() {
  loading.value = true
  errorMessage.value = null
  try {
    await history.fetchHistory({
      page: page.value,
      pageSize,
      type: filters.targetType,
      courseId: filters.courseId,
      q: debouncedKeyword.value,
      since: sinceFromRange(),
      until: null,
    })
  } catch (e: any) {
    errorMessage.value = (e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载失败'
  } finally {
    loading.value = false
  }
}

const settingsDialog = reactive({
  open: false,
  enabled: true,
  retentionDays: null as number | null,
})

function openSettings() {
  const s = history.settings
  settingsDialog.open = true
  settingsDialog.enabled = s?.enabled ?? true
  settingsDialog.retentionDays = s?.retentionDays ?? null
}

async function saveSettings() {
  const next: BrowsingHistorySettings = {
    enabled: settingsDialog.enabled,
    retentionDays: settingsDialog.retentionDays,
  }
  loading.value = true
  try {
    await history.updateSettings(next)
    ui.toast('设置已保存', 'success')
    settingsDialog.open = false
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '保存失败', 'error')
  } finally {
    loading.value = false
  }
}

async function removeOne(r: BrowsingHistoryRecord) {
  loading.value = true
  try {
    await history.deleteRecord(r.id)
    ui.toast('已删除', 'success')
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '删除失败', 'error')
  } finally {
    loading.value = false
  }
}

async function clearAll() {
  loading.value = true
  try {
    await history.clearAll()
    ui.toast('已清空', 'success')
    page.value = 1
    await refresh()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '清空失败', 'error')
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    await history.fetchSettings()
  } catch {
    await Promise.resolve()
  }
  await refresh()
})

watch(
  () => [filters.targetType, filters.courseId, filters.timeRange, debouncedKeyword.value] as const,
  () => {
    const reset = page.value !== 1
    page.value = 1
    if (!reset) void refresh()
  },
)

watch(
  () => page.value,
  () => {
    void refresh()
  },
)

const isDisabled = computed(() => history.settings?.enabled === false)
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">浏览记录</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">最近访问的课程与课时（Mock）。</div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <ElButton class="app-btn" :disabled="loading" @click="openSettings">隐私设置</ElButton>
          <ElPopconfirm title="确认清空全部浏览记录？" @confirm="clearAll">
            <template #reference>
              <ElButton class="app-btn" type="danger" plain :disabled="loading">清空全部</ElButton>
            </template>
          </ElPopconfirm>
        </div>
      </div>

      <div v-if="isDisabled" class="mt-3 rounded-[12px] bg-black/5 px-4 py-3 text-sm text-[color:var(--muted)]">
        你已关闭浏览记录。开启后才会记录新的访问行为。
      </div>
    </div>

    <div class="app-card px-6 py-5">
      <div class="grid gap-3 md:grid-cols-5">
        <ElSelect v-model="filters.targetType" placeholder="类型" class="w-full">
          <ElOption label="全部类型" value="all" />
          <ElOption label="课程" value="course" />
          <ElOption label="章节/课时" value="lesson" />
        </ElSelect>

        <ElSelect v-model="filters.timeRange" placeholder="时间" class="w-full">
          <ElOption label="全部时间" value="all" />
          <ElOption label="今天" value="today" />
          <ElOption label="近 7 天" value="7d" />
          <ElOption label="近 30 天" value="30d" />
        </ElSelect>

        <ElSelect v-model="filters.courseId" filterable placeholder="课程" class="w-full">
          <ElOption v-for="c in courseSelectOptions" :key="c.id" :label="c.title" :value="c.id" />
        </ElSelect>

        <ElInput v-model="keyword" placeholder="搜索课程或章节标题" clearable class="md:col-span-2" />
      </div>
    </div>

    <div v-if="loading && !history.items.length" class="app-card px-6 py-6">
      <div class="space-y-3">
        <div v-for="i in 10" :key="i" class="h-14 w-full animate-pulse rounded-[12px] bg-black/5" />
      </div>
    </div>

    <div v-else-if="errorMessage" class="app-card px-6 py-10">
      <ElEmpty :description="errorMessage">
        <ElButton class="app-btn" type="primary" @click="refresh">重试</ElButton>
      </ElEmpty>
    </div>

    <div v-else class="app-card px-6 py-5">
      <ElEmpty v-if="!history.total" description="暂无浏览记录" />

      <div v-else class="space-y-2">
        <button
          v-for="r in history.items"
          :key="r.id"
          class="app-btn w-full rounded-[14px] bg-[color:var(--surface-2)] px-4 py-3 text-left hover:bg-white/60 dark:hover:bg-white/10"
          type="button"
          @click="openRecord(r)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="truncate text-sm font-semibold">{{ primaryTitle(r) }}</div>
              <div class="mt-1 truncate text-xs text-[color:var(--muted)]">{{ secondaryTitle(r) }}</div>
            </div>
            <div class="shrink-0 text-right">
              <ElTooltip :content="formatFull(r.visitedAt)" placement="top">
                <div class="text-xs text-[color:var(--muted)]">{{ formatAgo(r.visitedAt) }}</div>
              </ElTooltip>
              <ElPopconfirm title="确认删除该条记录？" @confirm.stop="removeOne(r)">
                <template #reference>
                  <button
                    class="mt-1 text-xs text-[color:var(--danger)] hover:underline"
                    type="button"
                    @click.stop
                  >
                    删除
                  </button>
                </template>
              </ElPopconfirm>
            </div>
          </div>
        </button>

        <div class="mt-4">
          <Pagination v-model:page="page" :total="history.total" :page-size="pageSize" :loading="loading" />
        </div>
      </div>
    </div>

    <ElDialog v-model="settingsDialog.open" title="隐私设置" width="520px">
      <ElForm label-position="top">
        <ElFormItem label="记录浏览历史">
          <ElSwitch v-model="settingsDialog.enabled" />
        </ElFormItem>
        <ElFormItem label="自动清理（保留天数）">
          <ElSelect v-model="settingsDialog.retentionDays" class="w-full" :disabled="!settingsDialog.enabled">
            <ElOption label="关闭" :value="null" />
            <ElOption label="7 天" :value="7" />
            <ElOption label="30 天" :value="30" />
            <ElOption label="90 天" :value="90" />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <ElButton class="app-btn" @click="settingsDialog.open = false">取消</ElButton>
          <ElButton class="app-btn" type="primary" :loading="loading" @click="saveSettings">保存</ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>

