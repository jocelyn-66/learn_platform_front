<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useCourseStore } from '@/stores/course'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{
  courseId: string
  open: boolean
}>()

const emit = defineEmits<{ close: []; joined: [] }>()

const ui = useUiStore()
const course = useCourseStore()

const isDev = import.meta.env.DEV

const code = ref('')
const loading = ref(false)
const inputRef = ref<any>(null)

const model = computed({
  get: () => props.open,
  set: (v: boolean) => {
    if (!v) emit('close')
  },
})

watch(
  () => props.open,
  async (v) => {
    if (v) {
      loading.value = false
      await nextTick()
      inputRef.value?.focus?.()
    }
  },
)

async function submit() {
  if (loading.value) return
  if (!code.value.trim()) {
    ui.toast('请输入邀请码', 'warning')
    await nextTick()
    inputRef.value?.focus?.()
    return
  }
  loading.value = true
  try {
    await course.joinWithInvite(props.courseId, code.value.trim())
    ui.toast('加入成功，正在进入学习…', 'success')
  } catch (e: any) {
    const msg = (e?.response?.data?.message as string | undefined) ?? '邀请码不正确或已失效，请重试'
    ui.toast(msg, 'error')
    loading.value = false
    await nextTick()
    inputRef.value?.focus?.()
    return
  }

  loading.value = false
  emit('joined')
  emit('close')
}
</script>

<template>
  <ElDialog
    v-model="model"
    title="输入邀请码加入课程"
    width="420px"
    :close-on-click-modal="false"
  >
    <div class="space-y-3">
      <div class="text-xs text-[color:var(--muted)]">加入后即可学习受控内容。</div>
      <div v-if="isDev" class="text-xs text-[color:var(--muted)]">
        开发环境邀请码规则：INV + 课程ID末 6 位（不展示具体邀请码）
      </div>
      <ElInput ref="inputRef" v-model="code" placeholder="请输入邀请码" :disabled="loading" @keyup.enter="submit" />
    </div>
    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <ElButton class="app-btn" :disabled="loading" @click="emit('close')">取消</ElButton>
        <ElButton class="app-btn" type="primary" :loading="loading" @click="submit">
          验证并加入
        </ElButton>
      </div>
    </template>
  </ElDialog>
</template>

