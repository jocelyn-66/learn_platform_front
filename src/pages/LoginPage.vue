<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()

const loading = ref(false)
const isDev = import.meta.env.DEV
const form = reactive({
  username: 'student1',
  password: '123456',
})

async function submit() {
  loading.value = true
  try {
    await auth.login({ username: form.username, password: form.password })
    ui.toast('登录成功', 'success')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect)
  } catch (e: any) {
    const status = e?.response?.status as number | undefined
    const message = e?.response?.data?.message as string | undefined
    if (!status || status >= 500) {
      ui.toast('后端服务未连接，请确认 Django 已在 8000 端口运行', 'error')
    } else {
      ui.toast(message || '账号或密码错误', 'error')
    }
  } finally {
    loading.value = false
  }
}

async function reseed() {
  if (!isDev) return
  const mod = await import('@/mock/seed')
  mod.seedToLocalStorage()
  ui.toast('已生成随机测试数据并写入 localStorage', 'success')
  window.location.reload()
}
</script>

<template>
  <div class="mx-auto grid max-w-[980px] gap-6 md:grid-cols-2">
    <div class="app-card px-6 py-6">
      <div class="text-lg font-semibold">登录</div>
      <div class="mt-1 text-sm text-[color:var(--muted)]">
        公开课程仅登录可见；私有课程学习需邀请码加入。
      </div>

      <div class="mt-6 space-y-3">
        <ElForm label-position="top">
          <ElFormItem label="账号">
            <ElInput v-model="form.username" placeholder="请输入账号" autocomplete="username" />
          </ElFormItem>
          <ElFormItem label="密码">
            <ElInput
              v-model="form.password"
              type="password"
              placeholder="请输入密码"
              autocomplete="current-password"
              show-password
            />
          </ElFormItem>
        </ElForm>
        <ElButton class="app-btn w-full" type="primary" size="large" :loading="loading" @click="submit">
          登录
        </ElButton>
      </div>

      <div class="mt-4 text-center text-sm text-[color:var(--muted)]">
        还没有账号？
        <ElButton link type="primary" @click="$router.push('/register')">立即注册</ElButton>
      </div>

      <div class="mt-6 text-xs text-[color:var(--muted)]">
        <div>学生账号：3500814427@qq.com / 123456</div>
        <div class="mt-1">教师账号：3750691997@qq.com / 123456</div>
        <div class="mt-1">管理员账号：15973667763@163.com / 123456</div>
        <div class="mt-1">连接 Django 后端时，短账号会自动尝试对应的 @example.com 邮箱。</div>
      </div>

      <div v-if="isDev" class="mt-4">
        <ElButton class="app-btn" plain @click="reseed">一键生成测试数据（seed）</ElButton>
      </div>
    </div>

    <div class="app-card px-6 py-6">
      <div class="text-sm font-semibold">访问规则速览</div>
      <div class="mt-3 space-y-3 text-sm text-[color:var(--muted)]">
        <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
          <div class="font-medium text-[color:var(--text)]">公开课（PUBLIC）</div>
          <div class="mt-1">未登录不可访问列表/详情/学习，登录后可直接学习。</div>
        </div>
        <div class="rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3">
          <div class="font-medium text-[color:var(--text)]">私有课（PRIVATE）</div>
          <div class="mt-1">详情与目录对所有人可见，学习前需登录并输入固定邀请码加入。</div>
        </div>
      </div>
    </div>
  </div>
</template>
