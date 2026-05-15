import { defineStore } from 'pinia'
import { ElMessage } from 'element-plus'

type ToastType = 'success' | 'warning' | 'info' | 'error'

export const useUiStore = defineStore('ui', {
  state: () => ({
    inviteOpen: false,
    inviteCourseId: null as string | null,
  }),
  actions: {
    openInvite(courseId: string) {
      this.inviteCourseId = courseId
      this.inviteOpen = true
    },
    closeInvite() {
      this.inviteOpen = false
      this.inviteCourseId = null
    },
    toast(message: string, type: ToastType = 'info') {
      ElMessage({
        message,
        type,
        showClose: true,
        duration: 2500,
      })
    },
  },
})

