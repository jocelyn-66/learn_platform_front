import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import router from './router'
import { createPinia } from 'pinia'
import { setActivePinia } from 'pinia'
import { onAuthInvalid, onForbidden, onInviteRequired } from '@/lib/appEvents'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

async function bootstrap() {
  // Mock 已禁用，直接请求后端 API
  // if (import.meta.env.DEV) {
  //   const { startMockWorker } = await import('./mock/browser')
  //   await startMockWorker()
  // }

  const app = createApp(App)

  const pinia = createPinia()
  app.use(pinia)
  app.use(router)

  setActivePinia(pinia)
  const auth = useAuthStore()
  const ui = useUiStore()

  onAuthInvalid((detail) => {
    auth.logout({ silent: true })
    const cur = router.currentRoute.value
    const redirect = cur.fullPath
    if (cur.name !== 'login') {
      void router.replace({ name: 'login', query: { redirect } })
    }
    if (detail.reason === 'expired') {
      ui.toast('登录已失效，请重新登录', 'warning')
    } else {
      ui.toast('请先登录后继续', 'warning')
    }
  })

  onForbidden((detail) => {
    ui.toast(detail.message ?? '无权限访问', 'warning')
    const cur = router.currentRoute.value
    if (cur.name !== 'forbidden') {
      void router.push({ name: 'forbidden' })
    }
  })

  onInviteRequired((detail) => {
    if (detail.courseId) {
      ui.openInvite(detail.courseId)
      const cur = router.currentRoute.value
      if (cur.name !== 'courseDetail' || String(cur.params.courseId) !== detail.courseId) {
        void router.replace({
          name: 'courseDetail',
          params: { courseId: detail.courseId },
          query: { openInvite: '1' },
        })
      }
    }
    if (detail.message) {
      ui.toast(detail.message, 'warning')
    }
  })

  await auth.refreshMe().catch(() => auth.logout({ silent: true }))

  app.config.errorHandler = (error) => {
    ui.toast('页面发生错误，请刷新重试', 'error')
    console.error(error)
  }

  router.onError(() => {
    ui.toast('页面加载失败，请稍后重试', 'error')
  })
  app.mount('#app')
}

void bootstrap()
