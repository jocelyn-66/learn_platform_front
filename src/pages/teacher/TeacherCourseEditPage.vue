<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import { useAiCoverGenerator } from '@/composables/teacher/useAiCoverGenerator'
import type { CourseDetail, CourseType } from '@/types/models'
import { formatCourseStatus } from '@/lib/courseStatus'
import { ArrowLeft, Plus, Sparkles, Trash2 } from 'lucide-vue-next'
import type { UploadFile, UploadRawFile } from 'element-plus'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const { aiCoverLoading, clearCoverObjectUrl, generateAiCover: requestAiCover } = useAiCoverGenerator()

function goBack() {
  router.back()
}

const courseId = computed(() => String(route.params.courseId))

const loading = ref(false)
const saving = ref(false)
const detail = ref<CourseDetail | null>(null)
const coverFile = ref<File | null>(null)
const coverPreview = ref<string>('')

const form = reactive({
  title: '',
  description: '',
  type: 'PUBLIC' as CourseType,
})

async function load() {
  loading.value = true
  try {
    const res = await http.get(`/courses/${courseId.value}`)
    const data = res.data as { code: number; message: string; data: CourseDetail }
    detail.value = data.data
    form.title = data.data.title
    form.description = data.data.description
    form.type = data.data.type
    // 设置当前封面预览
    coverPreview.value = data.data.coverUrl || ''
  } catch {
    ui.toast('加载失败', 'error')
  } finally {
    loading.value = false
  }
}

// 处理封面上传
function handleCoverChange(file: UploadFile) {
  const rawFile = file.raw as UploadRawFile
  if (!rawFile) return

  // 验证文件类型
  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!validTypes.includes(rawFile.type)) {
    ui.toast('请上传图片文件（JPG、PNG、GIF、WebP）', 'warning')
    return
  }

  // 验证文件大小（最大 5MB）
  const maxSize = 5 * 1024 * 1024
  if (rawFile.size > maxSize) {
    ui.toast('图片大小不能超过 5MB', 'warning')
    return
  }

  clearCoverObjectUrl()
  coverFile.value = rawFile

  // 生成预览
  const reader = new FileReader()
  reader.onload = (e) => {
    coverPreview.value = e.target?.result as string
  }
  reader.readAsDataURL(rawFile)
}

// 删除封面
async function removeCover() {
  if (!detail.value) return

  try {
    clearCoverObjectUrl()
    await http.put(`/teacher/courses/${courseId.value}`, {
      coverUrl: ''
    })
    coverPreview.value = ''
    coverFile.value = null
    if (detail.value) {
      detail.value.coverUrl = ''
    }
    ui.toast('封面已删除', 'success')
  } catch {
    ui.toast('删除失败', 'error')
  }
}

async function generateAiCover() {
  const result = await requestAiCover({
    title: form.title,
    description: form.description,
  })
  if (!result) return

  coverFile.value = result.file
  coverPreview.value = result.previewUrl
  ui.toast('AI 封面已生成，保存后生效', 'success')
}

async function save() {
  if (!form.title.trim()) {
    ui.toast('请输入课程标题', 'warning')
    return
  }
  saving.value = true
  try {
    // 使用 FormData 提交表单和图片
    const formData = new FormData()
    formData.append('title', form.title.trim())
    formData.append('description', form.description.trim())
    formData.append('type', form.type)

    // 如果有新封面图片，添加到表单
    if (coverFile.value) {
      formData.append('cover', coverFile.value)
      console.log('[CourseEdit] Appending cover file:', coverFile.value.name, coverFile.value.size)
    } else {
      console.log('[CourseEdit] No cover file to upload')
    }

    console.log('[CourseEdit] Sending PUT request with FormData')
    await http.put(`/teacher/courses/${courseId.value}`, formData)
    ui.toast('已保存', 'success')
    coverFile.value = null // 清空临时文件
    clearCoverObjectUrl()
    await load()
  } catch (error: any) {
    console.error('[CourseEdit] Save failed:', error)
    ui.toast('保存失败', 'error')
  } finally {
    saving.value = false
  }
}

function goContent() {
  void router.push(`/teacher/courses/${courseId.value}/content`)
}

function goInvite() {
  void router.push(`/teacher/courses/${courseId.value}/invite`)
}

function goResources() {
  void router.push(`/teacher/courses/${courseId.value}/resources`)
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="mx-auto max-w-[980px] space-y-4">
    <div v-if="loading" class="app-card h-[420px] animate-pulse" />
    <div v-else class="app-card px-6 py-6">
      <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">编辑课程</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">课程ID：{{ courseId }}</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton class="app-btn" @click="goContent">内容编排</ElButton>
          <ElButton class="app-btn" @click="goResources">资源管理</ElButton>
          <ElButton v-if="form.type === 'PRIVATE'" class="app-btn" @click="goInvite">邀请码</ElButton>
          <ElButton class="app-btn" type="primary" :loading="saving" :disabled="aiCoverLoading" @click="save">保存</ElButton>
        </div>
      </div>

      <ElForm class="mt-6" label-position="top">
        <!-- 课程封面 -->
        <ElFormItem label="课程封面">
          <div class="flex flex-wrap items-start gap-4">
            <!-- 封面预览 -->
            <div
              v-if="coverPreview"
              class="relative aspect-video w-64 overflow-hidden rounded-lg border border-white/10"
            >
              <img
                :src="coverPreview"
                alt="课程封面"
                class="h-full w-full object-cover"
              />
              <div class="absolute right-2 top-2 flex gap-2">
                <ElUpload
                  :auto-upload="false"
                  :show-file-list="false"
                  :on-change="handleCoverChange"
                  accept="image/*"
                >
                  <button
                    class="rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                    title="更换封面"
                  >
                    <Plus class="h-4 w-4" />
                  </button>
                </ElUpload>
                <button
                  class="rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                  title="删除封面"
                  @click="removeCover"
                >
                  <Trash2 class="h-4 w-4" />
                </button>
              </div>
            </div>

            <!-- 上传按钮 -->
            <ElUpload
              v-else
              :auto-upload="false"
              :show-file-list="false"
              :on-change="handleCoverChange"
              accept="image/*"
            >
              <div
                class="flex aspect-video w-64 flex-col items-center justify-center rounded-lg border-2 border-dashed border-white/20 bg-[color:var(--surface-2)] hover:border-[color:var(--brand)]"
              >
                <Plus class="h-8 w-8 text-[color:var(--muted)]" />
                <div class="mt-2 text-sm text-[color:var(--muted)]">点击上传封面</div>
                <div class="mt-1 text-xs text-[color:var(--muted)]">支持 JPG、PNG、GIF</div>
                <div class="text-xs text-[color:var(--muted)]">最大 5MB</div>
              </div>
            </ElUpload>

            <div class="min-w-[220px] max-w-[320px] space-y-2">
              <ElTooltip
                content="请先填写课程标题"
                placement="top"
                :disabled="Boolean(form.title.trim())"
              >
                <span class="inline-flex">
                  <ElButton
                    class="app-btn"
                    type="primary"
                    plain
                    :loading="aiCoverLoading"
                    :disabled="saving || aiCoverLoading || !form.title.trim()"
                    @click="generateAiCover"
                  >
                    <Sparkles class="mr-1 h-4 w-4" />
                    AI 生成封面
                  </ElButton>
                </span>
              </ElTooltip>
              <div class="text-xs leading-relaxed text-[color:var(--muted)]">
                根据课程标题和简介生成新封面，可替换当前封面；点击“保存”后上传生效。
              </div>
              <div v-if="coverFile" class="text-xs text-[color:var(--brand)]">
                当前有待保存的新封面。
              </div>
            </div>
          </div>
        </ElFormItem>

        <ElFormItem label="课程标题">
          <ElInput v-model="form.title" />
        </ElFormItem>

        <ElFormItem label="课程简介">
          <ElInput v-model="form.description" type="textarea" :rows="3" />
        </ElFormItem>

        <ElFormItem label="课程类型">
          <ElRadioGroup v-model="form.type">
            <ElRadioButton value="PUBLIC">公开课</ElRadioButton>
            <ElRadioButton value="PRIVATE">私有课</ElRadioButton>
          </ElRadioGroup>
          <div class="mt-2 text-xs text-[color:var(--muted)]">
            公开课：登录可见可学；私有课：详情可见，学习需邀请码加入。
          </div>
        </ElFormItem>
      </ElForm>

      <div
        v-if="detail"
        class="mt-4 rounded-[12px] bg-[color:var(--surface-2)] px-4 py-3 text-xs text-[color:var(--muted)]"
      >
        当前状态：{{ formatCourseStatus(detail.status) }} · 更新时间：{{ detail.updatedAt.slice(0, 10) }}
      </div>
    </div>
  </div>
</template>

<style scoped>
:deep(.el-upload) {
  display: block;
}
</style>
