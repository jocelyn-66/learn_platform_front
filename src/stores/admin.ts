import { defineStore } from 'pinia'
import { http } from '@/lib/http'
import type { AdminCourseResource, ResourceOfflineRecord } from '@/types/models'

export const useAdminStore = defineStore('admin', {
  state: () => ({
    // 课程资源管理
    courseResources: [] as AdminCourseResource[],
    resourcesLoading: false,

    // 资源下架记录
    offlineRecords: [] as ResourceOfflineRecord[],
    offlineRecordsLoading: false,
  }),

  actions: {
    // 获取课程资源列表
    async fetchCourseResources(courseId: string) {
      this.resourcesLoading = true
      try {
        const res = await http.get(`/admin/courses/${courseId}/resources`)
        const data = res.data as { code: number; message: string; data: AdminCourseResource[] }
        if (data.code === 0) {
          this.courseResources = data.data
        }
      } finally {
        this.resourcesLoading = false
      }
    },

    // 警告资源上传者
    async warnResourceUploader(resourceId: string, reason: string) {
      const res = await http.post(`/admin/resources/${resourceId}/warn`, { reason })
      const data = res.data as {
        code: number
        message: string
        data: { warningCount: number; notificationId?: string }
      }
      if (data.code === 0) {
        // 更新本地资源的警告次数
        const resource = this.courseResources.find(r => r.id === resourceId)
        if (resource) {
          resource.warningCount = data.data.warningCount
        }
        return data.data
      }
      throw new Error(data.message)
    },

    // 下架资源并通知上传者
    async offlineResource(resourceId: string, reason: string) {
      const res = await http.post(`/admin/resources/${resourceId}/offline`, { reason })
      const data = res.data as {
        code: number
        message: string
        data: { success: boolean; notificationId?: string }
      }
      if (data.code === 0) {
        // 更新本地资源状态
        const resource = this.courseResources.find(r => r.id === resourceId)
        if (resource) {
          resource.status = 'OFFLINE'
        }
        return data.data
      }
      throw new Error(data.message)
    },

    // 获取资源下架记录
    async fetchOfflineRecords() {
      this.offlineRecordsLoading = true
      try {
        const res = await http.get('/admin/resources/offline-records')
        const data = res.data as { code: number; message: string; data: ResourceOfflineRecord[] }
        if (data.code === 0) {
          this.offlineRecords = data.data
        }
      } finally {
        this.offlineRecordsLoading = false
      }
    },

    // 清空课程资源
    clearCourseResources() {
      this.courseResources = []
    },
  },
})
