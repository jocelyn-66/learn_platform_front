<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useNotificationStore } from '@/stores/notification'
import { useUiStore } from '@/stores/ui'
import type { NotificationItem } from '@/types/models'
import { ArrowLeft } from 'lucide-vue-next'

const n = useNotificationStore()
const ui = useUiStore()
const router = useRouter()

function goBack() {
  router.back()
}

const loading = ref(false)
const openId = ref<string | null>(null)
const selectedIds = ref<string[]>([])

const dialogModel = computed({
  get: () => openId.value !== null,
  set: (v: boolean) => {
    if (!v) openId.value = null
  },
})

const current = computed(() => n.list.find((x) => x.id === openId.value) ?? null)

async function refresh() {
  loading.value = true
  try {
    await n.fetchNotifications()
  } catch {
    ui.toast('加载通知失败', 'error')
  } finally {
    loading.value = false
  }
}

async function open(item: NotificationItem) {
  openId.value = item.id
  await n.markRead(item.id).catch(() => undefined)
}

async function handleNotificationClick(item: NotificationItem) {
  // 所有通知都打开详情弹窗
  await open(item)
}

function goToLink(link: string) {
  dialogModel.value = false
  router.push(link)
}

async function markAllRead() {
  await n.markAllRead().catch(() => ui.toast('操作失败', 'error'))
}

// 全选/取消全选
function toggleSelectAll() {
  if (selectedIds.value.length === n.list.length) {
    selectedIds.value = []
  } else {
    selectedIds.value = n.list.map((item) => item.id)
  }
}

// 切换单选
function toggleSelect(id: string) {
  const idx = selectedIds.value.indexOf(id)
  if (idx > -1) {
    selectedIds.value.splice(idx, 1)
  } else {
    selectedIds.value.push(id)
  }
}

// 删除单条通知
async function deleteSingle(id: string) {
  try {
    await n.deleteNotification(id)
    dialogModel.value = false
    ui.toast('删除成功', 'success')
  } catch {
    ui.toast('删除失败', 'error')
  }
}

// 批量删除
async function batchDelete() {
  if (selectedIds.value.length === 0) return
  try {
    const count = selectedIds.value.length
    await n.deleteNotifications(selectedIds.value)
    selectedIds.value = []
    ui.toast(`已删除 ${count} 条通知`, 'success')
  } catch {
    ui.toast('批量删除失败', 'error')
  }
}

onMounted(() => {
  void refresh()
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
            <div class="text-lg font-semibold">通知</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">
              未读 {{ n.unreadCount }} 条 · 共 {{ n.list.length }} 条
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <ElButton class="app-btn" :disabled="loading" @click="refresh">刷新</ElButton>
          <ElButton class="app-btn" type="primary" plain :disabled="!n.unreadCount" @click="markAllRead">
            全部标为已读
          </ElButton>
          <ElButton
            v-if="selectedIds.length > 0"
            class="app-btn"
            type="danger"
            plain
            @click="batchDelete"
          >
            批量删除 ({{ selectedIds.length }})
          </ElButton>
        </div>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[320px] animate-pulse" />
    <div v-else class="app-card overflow-hidden">
      <ElEmpty v-if="!n.list.length" description="暂无通知" />
      <div v-else>
        <!-- 批量操作栏 -->
        <div v-if="n.list.length > 0" class="flex items-center gap-4 border-b border-black/5 px-6 py-3 dark:border-white/10">
          <ElCheckbox
            :model-value="selectedIds.length === n.list.length && n.list.length > 0"
            :indeterminate="selectedIds.length > 0 && selectedIds.length < n.list.length"
            @change="toggleSelectAll"
          >
            全选
          </ElCheckbox>
          <span v-if="selectedIds.length > 0" class="text-sm text-[color:var(--muted)]">
            已选择 {{ selectedIds.length }} 项
          </span>
        </div>
        <!-- 通知列表 -->
        <div class="divide-y divide-black/5 dark:divide-white/10">
          <div
            v-for="item in n.list"
            :key="item.id"
            class="flex items-start gap-4 px-6 py-4 hover:bg-[color:var(--surface-2)]"
          >
            <ElCheckbox
              :model-value="selectedIds.includes(item.id)"
              @change="toggleSelect(item.id)"
            />
            <button
              class="app-btn flex flex-1 items-start justify-between gap-4 text-left"
              type="button"
              @click="handleNotificationClick(item)"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <div class="truncate text-sm font-semibold">{{ item.title }}</div>
                  <span
                    v-if="!item.read"
                    class="inline-flex h-2 w-2 shrink-0 rounded-full bg-[color:var(--brand)]"
                    aria-label="未读"
                  />
                </div>
                <div v-if="item.courseTitle || item.senderName" class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--muted)]">
                  <div v-if="item.courseTitle">课程：{{ item.courseTitle }}</div>
                  <div v-if="item.senderName">来自：{{ item.senderName }}</div>
                </div>
                <div class="mt-1 line-clamp-2 text-sm text-[color:var(--muted)]">{{ item.content }}</div>
              </div>
              <div class="shrink-0 text-xs text-[color:var(--muted)]">{{ item.createdAt.slice(0, 10) }}</div>
            </button>
          </div>
        </div>
      </div>
    </div>

    <ElDialog v-model="dialogModel" width="560px" title="通知详情" :close-on-click-modal="false">
      <div v-if="current" class="space-y-4">
        <!-- 通知标题 -->
        <div class="text-base font-semibold">{{ current.title }}</div>

        <!-- 通知元信息 -->
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--muted)]">
          <div>时间：{{ current.createdAt }}</div>
          <div v-if="current.courseTitle">课程：{{ current.courseTitle }}</div>
          <div v-if="current.senderName">来自：{{ current.senderName }}</div>
          <div v-if="current.type">类型：{{ current.type === 'COMMENT_REPLY' ? '评论回复' : current.type === 'COURSE' ? '课程更新' : current.type === 'ASSIGNMENT' ? '作业相关' : '系统通知' }}</div>
        </div>

        <!-- 通知内容 -->
        <div class="rounded-lg bg-gray-50 p-4">
          <div class="whitespace-pre-wrap text-sm leading-relaxed">{{ current.content }}</div>
        </div>

        <!-- 操作按钮 -->
        <div class="flex items-center justify-end gap-3 pt-2">
          <ElButton v-if="current.link" type="primary" @click="goToLink(current.link)">
            前往查看
          </ElButton>
          <ElButton v-if="!current.read" type="success" plain @click="n.markRead(current.id); current.read = true">
            标记为已读
          </ElButton>
          <ElButton type="danger" plain @click="deleteSingle(current.id)">
            删除
          </ElButton>
          <ElButton @click="dialogModel = false">关闭</ElButton>
        </div>
      </div>
    </ElDialog>
  </div>
</template>

