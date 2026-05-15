<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { http } from '@/lib/http'

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()

const rolesText = computed(() => (auth.user?.roles ?? []).join(' / ') || 'Guest')

// 昵称编辑状态
const isEditing = ref(false)
const editingName = ref('')
const isLoading = ref(false)

// 邮箱修改弹窗状态
const emailDialogVisible = ref(false)
const newEmail = ref('')
const emailVerificationCode = ref('')
const isSendingCode = ref(false)
const isUpdatingEmail = ref(false)
const sendCodeCountdown = ref(0)

function startEdit() {
  editingName.value = auth.user?.name || ''
  isEditing.value = true
}

function cancelEdit() {
  isEditing.value = false
}

async function saveProfile() {
  const name = editingName.value.trim()
  if (!name) {
    ui.toast('昵称不能为空', 'error')
    return
  }
  if (name.length < 2 || name.length > 20) {
    ui.toast('昵称长度需在2-20个字符之间', 'error')
    return
  }

  isLoading.value = true
  try {
    await auth.updateProfile({ name })
    ui.toast('昵称修改成功', 'success')
    isEditing.value = false
  } catch (e) {
    ui.toast('修改失败，请重试', 'error')
  } finally {
    isLoading.value = false
  }
}

// 邮箱修改相关
function openEmailDialog() {
  newEmail.value = ''
  emailVerificationCode.value = ''
  emailDialogVisible.value = true
}

function closeEmailDialog() {
  emailDialogVisible.value = false
}

// 发送验证码
async function sendEmailVerificationCode() {
  const email = newEmail.value.trim()
  if (!email) {
    ui.toast('请输入新邮箱', 'error')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    ui.toast('邮箱格式不正确', 'error')
    return
  }

  isSendingCode.value = true
  try {
    await http.post('/auth/send-verification-code', { email })
    ui.toast('验证码已发送', 'success')
    // 开始倒计时
    sendCodeCountdown.value = 60
    const timer = setInterval(() => {
      sendCodeCountdown.value--
      if (sendCodeCountdown.value <= 0) {
        clearInterval(timer)
      }
    }, 1000)
  } catch (e: any) {
    ui.toast(e?.response?.data?.message || '发送失败', 'error')
  } finally {
    isSendingCode.value = false
  }
}

// 保存新邮箱
async function saveEmail() {
  const email = newEmail.value.trim()
  const code = emailVerificationCode.value.trim()

  if (!email) {
    ui.toast('请输入新邮箱', 'error')
    return
  }
  if (!code) {
    ui.toast('请输入验证码', 'error')
    return
  }

  isUpdatingEmail.value = true
  try {
    await auth.updateEmail({ email, verificationCode: code })
    ui.toast('邮箱修改成功', 'success')
    emailDialogVisible.value = false
  } catch (e: any) {
    ui.toast(e?.response?.data?.message || '修改失败', 'error')
  } finally {
    isUpdatingEmail.value = false
  }
}

function logout() {
  auth.logout()
  ui.toast('已退出登录', 'success')
  void router.replace('/login')
}

// 获取用户名（从 id 中提取或直接使用 username）
const username = computed(() => {
  return auth.user?.username || auth.user?.id?.replace('u_', '') || ''
})
</script>

<template>
  <div class="space-y-4">
    <div class="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div class="app-card px-6 py-6">
        <div class="text-sm font-semibold">个人资料</div>
        <div class="mt-4 grid gap-3 md:grid-cols-2">
          <!-- 昵称 -->
          <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
            <div class="text-xs text-[color:var(--muted)]">昵称</div>
            <div v-if="!isEditing" class="mt-1 flex items-center justify-between">
              <span class="text-sm font-medium">{{ auth.user?.name }}</span>
              <ElButton type="primary" link @click="startEdit">修改</ElButton>
            </div>
            <div v-else class="mt-2 flex items-center gap-2">
              <ElInput v-model="editingName" placeholder="请输入昵称" maxlength="20" />
              <ElButton type="primary" :loading="isLoading" @click="saveProfile">保存</ElButton>
              <ElButton @click="cancelEdit">取消</ElButton>
            </div>
          </div>

          <!-- 角色 -->
          <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
            <div class="text-xs text-[color:var(--muted)]">角色</div>
            <div class="mt-1 text-sm font-medium">{{ rolesText }}</div>
          </div>

          <!-- 邮箱 -->
          <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
            <div class="text-xs text-[color:var(--muted)]">邮箱</div>
            <div class="mt-1 flex items-center justify-between">
              <span class="text-sm font-medium">{{ auth.user?.email || '未设置' }}</span>
              <ElButton type="primary" link @click="openEmailDialog">修改</ElButton>
            </div>
          </div>
        </div>
        <div class="mt-5 text-xs text-[color:var(--muted)]">
          安全设置、通知等页面可在后续迭代扩展（本期聚焦核心学习链路）。
        </div>
      </div>

      <aside class="space-y-4">
        <div class="app-card px-6 py-6">
          <div class="text-sm font-semibold">账号操作</div>
          <div class="mt-4 space-y-2">
            <ElButton class="app-btn w-full" type="primary" plain @click="router.push('/')">返回首页</ElButton>
            <ElButton class="app-btn w-full" type="danger" plain @click="logout">退出登录</ElButton>
          </div>
        </div>
      </aside>
    </div>

    <!-- 修改邮箱弹窗 -->
    <ElDialog v-model="emailDialogVisible" title="修改邮箱" width="400px" :close-on-click-modal="false">
      <div class="space-y-4">
        <div>
          <label class="mb-1 block text-xs text-[color:var(--muted)]">新邮箱</label>
          <ElInput v-model="newEmail" placeholder="请输入新邮箱" />
        </div>
        <div>
          <label class="mb-1 block text-xs text-[color:var(--muted)]">验证码</label>
          <div class="flex gap-2">
            <ElInput v-model="emailVerificationCode" placeholder="请输入验证码" maxlength="6" />
            <ElButton
              :disabled="sendCodeCountdown > 0 || isSendingCode"
              :loading="isSendingCode"
              @click="sendEmailVerificationCode"
            >
              {{ sendCodeCountdown > 0 ? `${sendCodeCountdown}s` : '获取验证码' }}
            </ElButton>
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton @click="closeEmailDialog">取消</ElButton>
        <ElButton type="primary" :loading="isUpdatingEmail" @click="saveEmail">确认修改</ElButton>
      </template>
    </ElDialog>
  </div>
</template>
