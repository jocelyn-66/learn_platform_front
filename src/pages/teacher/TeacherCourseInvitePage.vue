<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import type { CourseDetail } from '@/types/models'
import { ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}

const courseId = computed(() => String(route.params.courseId))

const loading = ref(false)
const detail = ref<CourseDetail | null>(null)
const inviteCode = ref<string | null>(null)
const createdAt = ref<string | null>(null)
const used = ref(false)
const nextCode = ref('')
const saving = ref(false)

async function load() {
  loading.value = true
  try {
    const d = await http.get(`/courses/${courseId.value}`)
    detail.value = (d.data as { code: number; message: string; data: CourseDetail }).data
    const res = await http.get(`/teacher/courses/${courseId.value}/invite`)
    const data = (res.data as {
      code: number
      message: string
      data: { inviteCode: string; createdAt?: string; used?: boolean }
    }).data
    inviteCode.value = data.inviteCode
    createdAt.value = data.createdAt ?? null
    used.value = Boolean(data.used)
    nextCode.value = data.inviteCode
  } catch {
    ui.toast('加载失败', 'error')
  } finally {
    loading.value = false
  }
}

async function reset() {
  await http
    .post(`/teacher/courses/${courseId.value}/invite/reset`)
    .then(async () => load())
    .catch(() => ui.toast('重置失败', 'error'))
}

function normalize(code: string) {
  return code.trim().toUpperCase()
}

function isValid(code: string) {
  return /^INV[0-9A-Z]{6}$/.test(code)
}

function genRandom() {
  const tail = Math.random().toString(16).slice(2).toUpperCase().slice(0, 6).padStart(6, '0')
  nextCode.value = `INV${tail}`
}

async function save() {
  const next = normalize(nextCode.value)
  if (!isValid(next)) {
    ui.toast('邀请码格式错误（例如：INV12ABCD）', 'warning')
    return
  }
  saving.value = true
  try {
    await http.put(`/teacher/courses/${courseId.value}/invite`, { inviteCode: next })
    ui.toast('邀请码已修改并生效', 'success')
    await load()
  } catch (e: any) {
    ui.toast((e?.response?.data?.message as string | undefined) ?? e?.message ?? '修改失败', 'error')
  } finally {
    saving.value = false
  }
}

async function copy() {
  if (!inviteCode.value) return
  await navigator.clipboard.writeText(inviteCode.value).catch(() => undefined)
  ui.toast('已复制邀请码', 'success')
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="mx-auto max-w-[980px] space-y-4">
    <div v-if="loading" class="app-card h-[320px] animate-pulse" />
    <div v-else class="app-card px-6 py-6">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">邀请码管理</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">课程：{{ detail?.title ?? courseId }}</div>
        </div>
      </div>

      <div v-if="detail?.type !== 'PRIVATE'" class="mt-6 rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 text-sm">
        仅私有课支持邀请码。
      </div>
      <div v-else class="mt-6 space-y-3">
        <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
          <div class="text-xs text-[color:var(--muted)]">当前邀请码</div>
          <div class="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div class="text-base font-semibold">{{ inviteCode ?? '—' }}</div>
            <div class="flex items-center gap-2">
              <ElButton class="app-btn" :disabled="!inviteCode" @click="copy">复制</ElButton>
              <ElPopconfirm title="确认重置邀请码？旧码将立即失效。" @confirm="reset">
                <template #reference>
                  <ElButton class="app-btn" type="danger" plain>重置</ElButton>
                </template>
              </ElPopconfirm>
            </div>
          </div>
        </div>
        <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs text-[color:var(--muted)]">
              创建时间：{{ createdAt ? createdAt.slice(0, 10) : '—' }} ·
              <span v-if="used">已使用</span><span v-else>未使用</span>
            </div>
            <ElButton class="app-btn" plain size="small" @click="genRandom">随机生成</ElButton>
          </div>
          <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <ElInput v-model="nextCode" maxlength="9" placeholder="例如：INV12ABCD" />
            <ElPopconfirm title="确认修改邀请码？旧码将立即失效。" @confirm="save">
              <template #reference>
                <ElButton class="app-btn" type="primary" :loading="saving" :disabled="normalize(nextCode) === inviteCode">
                  保存
                </ElButton>
              </template>
            </ElPopconfirm>
          </div>
          <div class="mt-2 text-xs text-[color:var(--muted)]">格式固定为 INV + 6 位大写字母/数字，且需全局唯一。</div>
        </div>
        <div class="text-xs text-[color:var(--muted)]">
          学员加入时只输入邀请码，不应在任何页面或埋点中泄露。
        </div>
      </div>
    </div>
  </div>
</template>

