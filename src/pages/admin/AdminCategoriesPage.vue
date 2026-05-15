<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { http } from '@/lib/http'
import type { CourseCategory } from '@/types/models'
import { useUiStore } from '@/stores/ui'
import { useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const ui = useUiStore()

function goBack() {
  router.back()
}
const loading = ref(false)
const list = ref<CourseCategory[]>([])

const form = reactive({ name: '' })
const creating = ref(false)

async function refresh() {
  loading.value = true
  try {
    const res = await http.get('/admin/categories')
    const data = res.data as { code: number; message: string; data: CourseCategory[] }
    list.value = data.data
  } catch {
    ui.toast('加载类目失败', 'error')
  } finally {
    loading.value = false
  }
}

async function create() {
  if (!form.name.trim()) {
    ui.toast('请输入类目名称', 'warning')
    return
  }
  creating.value = true
  try {
    await http.post('/admin/categories', { name: form.name.trim() })
    form.name = ''
    ui.toast('已创建', 'success')
    await refresh()
  } catch {
    ui.toast('创建失败', 'error')
  } finally {
    creating.value = false
  }
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-lg font-semibold">类目管理</div>
            <div class="mt-1 text-sm text-[color:var(--muted)]">维护课程类目（Mock）。</div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <ElInput v-model="form.name" placeholder="新增类目名称" class="w-[220px]" />
          <ElButton class="app-btn" type="primary" :loading="creating" @click="create">新增</ElButton>
        </div>
      </div>
    </div>

    <div v-if="loading" class="app-card h-[320px] animate-pulse" />
    <div v-else class="app-card px-4 py-4">
      <ElTable :data="list" stripe style="width: 100%">
        <ElTableColumn prop="name" label="类目名称" />
        <ElTableColumn prop="id" label="类目ID" width="180" />
      </ElTable>
      <ElEmpty v-if="!list.length" class="py-10" description="暂无类目" />
    </div>
  </div>
</template>

