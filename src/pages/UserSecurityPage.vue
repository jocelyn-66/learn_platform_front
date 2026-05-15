<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}

const form = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const loading = ref(false)

async function submit() {
  if (!form.currentPassword || !form.newPassword) {
    ui.toast('请填写完整信息', 'warning')
    return
  }
  if (form.newPassword !== form.confirmPassword) {
    ui.toast('两次输入的新密码不一致', 'warning')
    return
  }

  loading.value = true
  try {
    await http.post('/user/change-password', {
      oldPassword: form.currentPassword,
      newPassword: form.newPassword,
    })
    ui.toast('密码已更新', 'success')
    form.currentPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
  } catch {
    ui.toast('修改失败，请检查输入或稍后重试', 'error')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[920px] space-y-4">
    <div class="app-card px-6 py-6">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">安全设置</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">支持修改登录密码（Mock）。</div>
        </div>
      </div>

      <ElForm class="mt-6" label-position="top">
        <ElFormItem label="当前密码">
          <ElInput v-model="form.currentPassword" type="password" autocomplete="current-password" show-password />
        </ElFormItem>
        <ElFormItem label="新密码">
          <ElInput v-model="form.newPassword" type="password" autocomplete="new-password" show-password />
        </ElFormItem>
        <ElFormItem label="确认新密码">
          <ElInput v-model="form.confirmPassword" type="password" autocomplete="new-password" show-password />
        </ElFormItem>
      </ElForm>

      <div class="mt-4 flex justify-end">
        <ElButton class="app-btn" type="primary" :loading="loading" @click="submit">保存</ElButton>
      </div>
    </div>
  </div>
</template>

