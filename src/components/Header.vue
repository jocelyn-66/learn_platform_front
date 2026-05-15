<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, Moon, Sun } from 'lucide-vue-next'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { useNotificationStore } from '@/stores/notification'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()
const notification = useNotificationStore()

const { theme, toggleTheme, isDark } = useTheme()

const activePath = computed(() => route.path)

const nav = computed(() => {
  if (!auth.isAuthed) return []
  // 老师端只显示首页
  if (auth.roles.includes('Teacher')) {
    return [{ label: '首页', to: '/' }]
  }
  // 学生端：首页、课程、我的课程、我的作业、浏览记录（没有搜索、学习进度）
  if (auth.roles.includes('Student')) {
    return [
      { label: '首页', to: '/' },
      { label: '课程', to: '/courses' },
      { label: '我的课程', to: '/student/courses' },
      { label: '我的作业', to: '/student/assignments' },
      { label: '浏览记录', to: '/history' },
    ]
  }
  // 管理员等：只保留首页
  // return [
  //   { label: '首页', to: '/' },
  // ]
})

const teacherNav = computed(() => {
  if (!auth.isAuthed) return []
  if (!auth.roles.includes('Teacher')) return []
  return [
    { label: '讲师工作台', to: '/teacher/dashboard' },
    { label: '课程管理', to: '/teacher/courses' },
    { label: '作业管理', to: '/teacher/assignments' },
    { label: '邀请码管理', to: '/teacher/invites' },
    { label: '通知管理', to: '/teacher/notifications/publish' },
  ]
})

const adminNav = computed(() => {
  if (!auth.isAuthed) return []
  if (!auth.roles.includes('Admin')) return []
  return [
    { label: '管理员控制台', to: '/admin/dashboard' },
    { label: '用户管理', to: '/admin/users' },
    { label: '课程管理', to: '/admin/courses' },
    { label: '系统日志', to: '/admin/logs' },
  ]
})

function go(to: string) {
  void router.push(to).catch(() => {
    ui.toast('页面跳转失败，请稍后重试', 'error')
  })
}

function logout() {
  auth.logout()
  ui.toast('已退出登录', 'success')
  void router.push('/login')
}

onMounted(() => {
  if (!auth.isAuthed) return
  void notification.fetchNotifications().catch(() => undefined)
  notification.startPolling()
})

watch(
  () => auth.isAuthed,
  (v) => {
    if (v) {
      void notification.fetchNotifications().catch(() => undefined)
      notification.startPolling()
    } else {
      notification.stopPolling()
    }
  },
)
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-white/10 bg-[color:var(--bg)]/70 backdrop-blur">
    <div class="container mx-auto px-4 py-4">
      <div class="app-card flex items-center justify-between px-4 py-3">
        <button
          class="app-btn flex items-center gap-3 rounded-[12px] px-2 py-1 text-left"
          type="button"
          @click="go('/')"
        >
          <div
            class="grid h-10 w-10 place-items-center rounded-[12px] bg-[color:var(--brand)]/15 text-[color:var(--brand)]"
          >
            <span class="text-lg font-semibold">L</span>
          </div>
          <div class="leading-tight">
            <div class="text-sm font-semibold">在线学习平台</div>
            <div class="text-xs text-[color:var(--muted)]">免费版 · Vue3</div>
          </div>
        </button>

        <nav class="hidden items-center gap-1 md:flex">
          <button
            v-for="item in nav"
            :key="item.to"
            class="app-btn rounded-[12px] px-3 py-2 text-sm"
            :class="
              activePath === item.to
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text)] hover:bg-[color:var(--surface-2)]'
            "
            type="button"
            @click="go(item.to)"
          >
            {{ item.label }}
          </button>

          <template v-if="teacherNav.length">
            <button
              v-for="item in teacherNav"
              :key="item.to"
              class="app-btn rounded-[12px] px-3 py-2 text-sm"
              :class="
                activePath === item.to
                  ? 'bg-[color:var(--brand)] text-white shadow-sm'
                  : 'text-[color:var(--text)] hover:bg-[color:var(--surface-2)]'
              "
              type="button"
              @click="go(item.to)"
            >
              {{ item.label }}
            </button>
          </template>

          <template v-if="adminNav.length">
            <button
              v-for="item in adminNav"
              :key="item.to"
              class="app-btn rounded-[12px] px-3 py-2 text-sm"
              :class="
                activePath === item.to
                  ? 'bg-[color:var(--brand)] text-white shadow-sm'
                  : 'text-[color:var(--text)] hover:bg-[color:var(--surface-2)]'
              "
              type="button"
              @click="go(item.to)"
            >
              {{ item.label }}
            </button>
          </template>
        </nav>

        <div class="flex items-center gap-2">
          <ElTooltip content="切换暗色模式" placement="bottom">
            <button
              class="app-btn grid h-10 w-10 place-items-center rounded-[12px] bg-[color:var(--surface-2)] hover:bg-[color:var(--surface-2)]/80"
              type="button"
              @click="toggleTheme"
              :aria-label="theme === 'dark' ? '切换浅色' : '切换暗色'"
            >
              <Moon v-if="isDark" class="h-5 w-5" />
              <Sun v-else class="h-5 w-5" />
            </button>
          </ElTooltip>
          <button
            v-if="auth.isAuthed"
            class="app-btn relative grid h-10 w-10 place-items-center rounded-[12px] bg-[color:var(--surface-2)] hover:bg-[color:var(--surface-2)]/80"
            type="button"
            aria-label="通知"
            @click="go('/user/notifications')"
          >
            <Bell class="h-5 w-5" />
            <span
              v-if="notification.unreadCount"
              class="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[color:var(--brand)] px-1 text-[10px] font-semibold text-white"
            >
              {{ notification.unreadCount > 99 ? '99+' : notification.unreadCount }}
            </span>
          </button>

          <ElButton v-if="!auth.isAuthed" class="app-btn" type="primary" plain @click="go('/login')">登录</ElButton>
          <ElDropdown v-else trigger="click">
            <ElButton class="app-btn" type="primary" plain>{{ auth.user?.name ?? '用户' }}</ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem @click="go('/user/profile')">个人资料</ElDropdownItem>
                <ElDropdownItem @click="go('/user/security')">安全设置</ElDropdownItem>
                <ElDropdownItem @click="go('/user/notifications')">通知</ElDropdownItem>
                <ElDropdownItem divided @click="logout">退出登录</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
      </div>
    </div>
  </header>
</template>

