<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { http } from '@/lib/http'
import type { CourseSummary, AdminCourseResource } from '@/types/models'
import { useUiStore } from '@/stores/ui'
import { useAdminStore } from '@/stores/admin'
import { formatCourseStatus } from '@/lib/courseStatus'
import { FolderOpen, AlertTriangle, Ban, Eye, ArrowLeft } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

const router = useRouter()
const ui = useUiStore()
const adminStore = useAdminStore()

function goBack() {
  router.back()
}

const loading = ref(false)
const list = ref<CourseSummary[]>([])

// 资源管理弹窗状态
const resourcesDialogVisible = ref(false)
const selectedCourse = ref<CourseSummary | null>(null)

// 警告弹窗状态
const warnDialogVisible = ref(false)
const warnReason = ref('')
const selectedResource = ref<AdminCourseResource | null>(null)
const warning = ref(false)

// 下架弹窗状态
const offlineDialogVisible = ref(false)
const offlineReason = ref('')
const offlining = ref(false)

async function refresh() {
  loading.value = true
  try {
    const res = await http.get('/admin/courses')
    const data = res.data as {
      code: number
      message: string
      data: { list: CourseSummary[]; page: number; pageSize: number; total: number }
    }
    list.value = data.data.list
  } catch {
    ui.toast('加载课程失败', 'error')
  } finally {
    loading.value = false
  }
}

async function publish(id: string) {
  await http.post(`/admin/courses/${id}/publish`).catch(() => ui.toast('操作失败', 'error'))
  await refresh()
}

async function offline(id: string) {
  await http.post(`/admin/courses/${id}/offline`).catch(() => ui.toast('操作失败', 'error'))
  await refresh()
}

// 打开资源管理弹窗
async function openResourcesDialog(course: CourseSummary) {
  selectedCourse.value = course
  resourcesDialogVisible.value = true
  await adminStore.fetchCourseResources(course.id)
}

// 关闭资源管理弹窗
function closeResourcesDialog() {
  resourcesDialogVisible.value = false
  selectedCourse.value = null
  adminStore.clearCourseResources()
}

// 打开警告弹窗
function openWarnDialog(resource: AdminCourseResource) {
  selectedResource.value = resource
  warnReason.value = ''
  warnDialogVisible.value = true
}

// 关闭警告弹窗
function closeWarnDialog() {
  warnDialogVisible.value = false
  selectedResource.value = null
  warnReason.value = ''
}

// 确认警告
async function confirmWarn() {
  if (!selectedResource.value || !warnReason.value.trim()) return

  warning.value = true
  try {
    await adminStore.warnResourceUploader(selectedResource.value.id, warnReason.value)
    ui.toast('警告已发送', 'success')
    closeWarnDialog()
  } catch (e: any) {
    ui.toast(e.message || '警告失败', 'error')
  } finally {
    warning.value = false
  }
}

// 打开下架弹窗
function openOfflineDialog(resource: AdminCourseResource) {
  selectedResource.value = resource
  offlineReason.value = ''
  offlineDialogVisible.value = true
}

// 关闭下架弹窗
function closeOfflineDialog() {
  offlineDialogVisible.value = false
  selectedResource.value = null
  offlineReason.value = ''
}

// 确认下架
async function confirmOffline() {
  if (!selectedResource.value || !offlineReason.value.trim()) return

  offlining.value = true
  try {
    await adminStore.offlineResource(selectedResource.value.id, offlineReason.value)
    ui.toast('资源已下架并通知上传者', 'success')
    closeOfflineDialog()
  } catch (e: any) {
    ui.toast(e.message || '下架失败', 'error')
  } finally {
    offlining.value = false
  }
}

// 获取资源状态标签类型
function getResourceStatusType(status: string) {
  switch (status) {
    case 'NORMAL':
      return 'success'
    case 'REVIEWING':
      return 'warning'
    case 'OFFLINE':
      return 'danger'
    default:
      return 'info'
  }
}

// 获取资源状态标签文字
function getResourceStatusLabel(status: string) {
  switch (status) {
    case 'NORMAL':
      return '正常'
    case 'REVIEWING':
      return '审核中'
    case 'OFFLINE':
      return '已下架'
    default:
      return '未知'
  }
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">课程管理</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">上下架与内容抽检（Mock）。</div>
          </div>
        </div>
        <ElButton class="app-btn" :disabled="loading" @click="refresh">刷新</ElButton>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[420px] animate-pulse" />
    <div v-else class="app-card px-4 py-4">
      <ElTable :data="list" stripe style="width: 100%">
        <ElTableColumn prop="title" label="课程" min-width="240" />
        <ElTableColumn prop="type" label="类型" width="110" />
        <ElTableColumn prop="status" label="状态" width="130">
          <template #default="scope">{{ formatCourseStatus(scope.row.status) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="320" fixed="right">
          <template #default="scope">
            <div class="flex items-center gap-2">
              <ElButton
                v-if="scope.row.status !== 'PUBLISHED'"
                class="app-btn"
                type="primary"
                size="small"
                plain
                @click="publish(scope.row.id)"
              >
                上架
              </ElButton>
              <ElButton
                v-if="scope.row.status === 'PUBLISHED'"
                class="app-btn"
                type="warning"
                size="small"
                plain
                @click="offline(scope.row.id)"
              >
                下架
              </ElButton>
              <ElButton
                class="app-btn"
                type="info"
                size="small"
                plain
                @click="openResourcesDialog(scope.row)"
              >
                <FolderOpen class="h-3 w-3 mr-1" />
                查看资源
              </ElButton>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      <ElEmpty v-if="!list.length" class="py-10" description="暂无课程" />
    </div>

    <!-- 资源管理弹窗 -->
    <ElDialog
      v-model="resourcesDialogVisible"
      :title="`课程资源管理 - ${selectedCourse?.title || ''}`"
      width="900px"
      destroy-on-close
      @closed="closeResourcesDialog"
    >
      <div v-if="adminStore.resourcesLoading" class="py-8 text-center">
        <ElSkeleton :rows="5" animated />
      </div>
      <div v-else-if="adminStore.courseResources.length > 0">
        <ElTable :data="adminStore.courseResources" stripe>
          <ElTableColumn prop="name" label="资源名称" min-width="200" />
          <ElTableColumn prop="type" label="类型" width="100">
            <template #default="scope">
              <ElTag :type="scope.row.type === 'VIDEO' ? 'primary' : 'info'" size="small">
                {{ scope.row.type === 'VIDEO' ? '视频' : '文档' }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="uploaderName" label="上传者" width="120" />
          <ElTableColumn prop="status" label="状态" width="100">
            <template #default="scope">
              <ElTag :type="getResourceStatusType(scope.row.status)" size="small">
                {{ getResourceStatusLabel(scope.row.status) }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="warningCount" label="警告次数" width="100">
            <template #default="scope">
              <span v-if="scope.row.warningCount > 0" class="text-orange-500 font-semibold">
                {{ scope.row.warningCount }}
              </span>
              <span v-else class="text-gray-400">0</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="200" fixed="right">
            <template #default="scope">
              <div class="flex items-center gap-2">
                <ElButton
                  v-if="scope.row.status !== 'OFFLINE'"
                  type="warning"
                  size="small"
                  plain
                  @click="openWarnDialog(scope.row)"
                >
                  <AlertTriangle class="h-3 w-3 mr-1" />
                  警告
                </ElButton>
                <ElButton
                  v-if="scope.row.status !== 'OFFLINE'"
                  type="danger"
                  size="small"
                  plain
                  @click="openOfflineDialog(scope.row)"
                >
                  <Ban class="h-3 w-3 mr-1" />
                  下架
                </ElButton>
                <ElTag v-else type="info" size="small">已处理</ElTag>
              </div>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
      <ElEmpty v-else description="该课程暂无资源" />
    </ElDialog>

    <!-- 警告弹窗 -->
    <ElDialog
      v-model="warnDialogVisible"
      title="警告资源上传者"
      width="500px"
      destroy-on-close
      @closed="closeWarnDialog"
    >
      <div v-if="selectedResource" class="space-y-4">
        <div class="p-3 bg-gray-50 rounded">
          <div class="text-sm text-gray-500">资源名称</div>
          <div class="font-medium">{{ selectedResource.name }}</div>
        </div>
        <div class="p-3 bg-gray-50 rounded">
          <div class="text-sm text-gray-500">上传者</div>
          <div class="font-medium">{{ selectedResource.uploaderName }}</div>
        </div>
        <ElAlert type="warning" :closable="false">
          警告原因将发送给上传者，提醒其及时整改。
        </ElAlert>
        <ElInput
          v-model="warnReason"
          type="textarea"
          :rows="4"
          placeholder="请输入警告原因，如：视频内容包含不当信息..."
        />
      </div>
      <template #footer>
        <ElButton @click="closeWarnDialog">取消</ElButton>
        <ElButton type="warning" :loading="warning" :disabled="!warnReason.trim()" @click="confirmWarn">
          发送警告
        </ElButton>
      </template>
    </ElDialog>

    <!-- 下架弹窗 -->
    <ElDialog
      v-model="offlineDialogVisible"
      title="下架资源"
      width="500px"
      destroy-on-close
      @closed="closeOfflineDialog"
    >
      <div v-if="selectedResource" class="space-y-4">
        <div class="p-3 bg-gray-50 rounded">
          <div class="text-sm text-gray-500">资源名称</div>
          <div class="font-medium">{{ selectedResource.name }}</div>
        </div>
        <div class="p-3 bg-gray-50 rounded">
          <div class="text-sm text-gray-500">上传者</div>
          <div class="font-medium">{{ selectedResource.uploaderName }}</div>
        </div>
        <ElAlert type="error" :closable="false">
          资源将被下架，并通知上传者下架原因。此操作不可撤销。
        </ElAlert>
        <ElInput
          v-model="offlineReason"
          type="textarea"
          :rows="4"
          placeholder="请输入下架原因，如：视频内容严重违规..."
        />
      </div>
      <template #footer>
        <ElButton @click="closeOfflineDialog">取消</ElButton>
        <ElButton type="danger" :loading="offlining" :disabled="!offlineReason.trim()" @click="confirmOffline">
          确认下架
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>
