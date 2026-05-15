<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/lib/http'
import { useUiStore } from '@/stores/ui'
import { useAiCoverGenerator } from '@/composables/teacher/useAiCoverGenerator'
import type { CourseType } from '@/types/models'
import { ArrowLeft, Plus, Sparkles } from 'lucide-vue-next'
import type { UploadFile, UploadRawFile } from 'element-plus'

const router = useRouter()
const ui = useUiStore()
const { aiCoverLoading, clearCoverObjectUrl, generateAiCover: requestAiCover } = useAiCoverGenerator()

function goBack() {
  router.back()
}

const loading = ref(false)
const coverFile = ref<File | null>(null)
const coverPreview = ref<string>('')

const form = reactive({
  title: '',
  description: '',
  type: 'PUBLIC' as CourseType,
})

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

// 移除封面
function removeCover() {
  clearCoverObjectUrl()
  coverFile.value = null
  coverPreview.value = ''
}

async function generateAiCover() {
  const result = await requestAiCover({
    title: form.title,
    description: form.description,
  })
  if (!result) return

  coverFile.value = result.file
  coverPreview.value = result.previewUrl
  ui.toast('AI 封面已生成', 'success')
}

async function submit() {
  if (!form.title.trim()) {
    ui.toast('请输入课程标题', 'warning')
    return
  }

  loading.value = true
  try {
    // 使用 FormData 提交表单和图片
    const formData = new FormData()
    formData.append('title', form.title.trim())
    formData.append('description', form.description.trim())
    formData.append('type', form.type)

    // 如果有封面图片，添加到表单
    if (coverFile.value) {
      formData.append('cover', coverFile.value)
    }

    const res = await http.post('/teacher/courses', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })

    const data = res.data as { code: number; message: string; data: { id: string } }
    ui.toast('创建成功', 'success')
    await router.replace(`/teacher/courses/${data.data.id}/edit`)
  } catch {
    ui.toast('创建失败', 'error')
  } finally {
    loading.value = false
  }
}

</script>

<template>
  <div class="mx-auto max-w-[980px] space-y-4">
    <div class="app-card px-6 py-6">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">新建课程</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">创建草稿课程并进入编辑页。</div>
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
              <button
                class="absolute right-2 top-2 rounded-full bg-black/50 p-1 text-white hover:bg-black/70"
                @click="removeCover"
              >
                <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <!-- 上传按钮 -->
            <ElUpload
              v-else
              class="cover-uploader"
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
                    :disabled="loading || aiCoverLoading || !form.title.trim()"
                    @click="generateAiCover"
                  >
                    <Sparkles class="mr-1 h-4 w-4" />
                    AI 生成封面
                  </ElButton>
                </span>
              </ElTooltip>
              <div class="text-xs leading-relaxed text-[color:var(--muted)]">
                根据课程标题和简介生成封面。生成后会作为待上传封面，点击“创建”时一起保存。
              </div>
              <div v-if="coverPreview" class="text-xs text-[color:var(--muted)]">
                也可以继续手动上传图片覆盖当前封面。
              </div>
            </div>
          </div>
        </ElFormItem>

        <ElFormItem label="课程标题">
          <ElInput v-model="form.title" placeholder="请输入课程标题" />
        </ElFormItem>

        <ElFormItem label="课程简介">
          <ElInput v-model="form.description" type="textarea" :rows="3" placeholder="请输入简介" />
        </ElFormItem>

        <ElFormItem label="课程类型">
          <ElRadioGroup v-model="form.type">
            <ElRadioButton value="PUBLIC">公开课</ElRadioButton>
            <ElRadioButton value="PRIVATE">私有课</ElRadioButton>
          </ElRadioGroup>
        </ElFormItem>
      </ElForm>

      <div class="mt-4 flex justify-end gap-2">
        <ElButton class="app-btn" @click="$router.back()">返回</ElButton>
        <ElButton class="app-btn" type="primary" :loading="loading" :disabled="aiCoverLoading" @click="submit">创建</ElButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cover-uploader :deep(.el-upload) {
  display: block;
}
</style>
