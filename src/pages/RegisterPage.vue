<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { ElMessage } from 'element-plus'
import type { Role } from '@/types/models'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()

const form = reactive({
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
  verificationCode: '',
  role: 'Student' as Role,
})

const loading = ref(false)
const sendingCode = ref(false)
const countdown = ref(0)

const canSendCode = computed(() => {
  return form.email && countdown.value === 0
})

const countdownText = computed(() => {
  return countdown.value > 0 ? `${countdown.value}s后重试` : '发送验证码'
})

async function sendVerificationCode() {
  if (!form.email) {
    ElMessage.warning('请输入邮箱')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    ElMessage.warning('请输入有效的邮箱地址')
    return
  }

  sendingCode.value = true
  try {
    const res = await http.post('/auth/send-verification-code', { email: form.email })
    const data = res.data as { code: number; message: string; data: boolean }
    ElMessage.success(data.message || '验证码已发送')
    countdown.value = 60
    const timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) {
        clearInterval(timer)
      }
    }, 1000)
  } catch (e: any) {
    const msg = e?.response?.data?.message || '发送失败'
    ElMessage.error(msg)
  } finally {
    sendingCode.value = false
  }
}

async function handleRegister() {
  if (!form.username.trim()) {
    ElMessage.warning('请输入用户名')
    return
  }
  if (!form.email.trim()) {
    ElMessage.warning('请输入邮箱')
    return
  }
  if (!form.password) {
    ElMessage.warning('请输入密码')
    return
  }
  if (form.password.length < 6) {
    ElMessage.warning('密码长度至少6位')
    return
  }
  if (form.password !== form.confirmPassword) {
    ElMessage.warning('两次输入的密码不一致')
    return
  }
  if (!form.verificationCode.trim()) {
    ElMessage.warning('请输入验证码')
    return
  }

  loading.value = true
  try {
    await auth.register({
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
      verificationCode: form.verificationCode.trim(),
      role: form.role,
    })
    ElMessage.success('注册成功')
    void router.replace('/')
  } catch (e: any) {
    const msg = e?.response?.data?.message || '注册失败'
    ElMessage.error(msg)
  } finally {
    loading.value = false
  }
}

function goToLogin() {
  void router.push('/login')
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-[color:var(--surface-2)] p-4">
    <div class="w-full max-w-md rounded-2xl bg-[color:var(--surface-1)] p-8 shadow-lg">
      <h1 class="mb-6 text-center text-2xl font-bold">用户注册</h1>

      <el-form label-position="top" @submit.prevent="handleRegister">
        <!-- 用户名 -->
        <el-form-item label="用户名">
          <el-input v-model="form.username" placeholder="请输入用户名" clearable />
        </el-form-item>

        <!-- 邮箱 -->
        <el-form-item label="邮箱">
          <el-input v-model="form.email" placeholder="请输入邮箱" clearable />
        </el-form-item>

        <!-- 密码 -->
        <el-form-item label="密码">
          <el-input v-model="form.password" type="password" placeholder="请输入密码（至少6位）" show-password />
        </el-form-item>

        <!-- 确认密码 -->
        <el-form-item label="确认密码">
          <el-input v-model="form.confirmPassword" type="password" placeholder="请再次输入密码" show-password />
        </el-form-item>

        <!-- 角色选择 -->
        <el-form-item label="角色">
          <el-radio-group v-model="form.role">
            <el-radio label="Student">学生</el-radio>
            <el-radio label="Teacher">老师</el-radio>
          </el-radio-group>
        </el-form-item>

        <!-- 验证码 -->
        <el-form-item label="验证码">
          <div class="flex gap-2">
            <el-input v-model="form.verificationCode" placeholder="请输入6位验证码" maxlength="6" />
            <el-button
              :disabled="!canSendCode"
              :loading="sendingCode"
              style="min-width: 120px"
              @click="sendVerificationCode"
            >
              {{ countdownText }}
            </el-button>
          </div>
        </el-form-item>

        <!-- 注册按钮 -->
        <el-form-item>
          <el-button type="primary" :loading="loading" class="w-full" @click="handleRegister">
            注册
          </el-button>
        </el-form-item>

        <!-- 返回登录 -->
        <div class="mt-4 text-center text-sm text-[color:var(--muted)]">
          已有账号？
          <el-button link type="primary" @click="goToLogin">立即登录</el-button>
        </div>

        <!-- 测试账号提示 -->
        <div class="mt-6 text-xs text-[color:var(--muted)]">
          <div>学生账号：student1 / 123456，student2 / 123456</div>
          <div class="mt-1">教师账号：teacher1 / 123456</div>
          <div class="mt-1">管理员账号：admin1 / 123456</div>
          <div class="mt-2 text-orange-500">提示：模拟环境下验证码为 123456</div>
        </div>
      </el-form>
    </div>
  </div>
</template>
