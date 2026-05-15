<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()

function goBack() {
  router.back()
}

const items = [
  { id: 'm_0001', type: '评论', status: '待处理', content: '这节课很有帮助！' },
  { id: 'm_0002', type: '问答', status: '已处理', content: '请问这一段代码为什么要这样写？' },
]
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-5">
      <div class="flex items-center gap-3">
        <ElButton circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </ElButton>
        <div>
          <div class="text-lg font-semibold">内容合规</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">示例占位：后续可接入真实评论/问答审核。</div>
        </div>
      </div>
    </div>

    <div class="app-card px-4 py-4">
      <ElTable :data="items" stripe style="width: 100%">
        <ElTableColumn prop="type" label="类型" width="120" />
        <ElTableColumn prop="status" label="状态" width="120" />
        <ElTableColumn prop="content" label="内容" min-width="280" />
      </ElTable>
    </div>
  </div>
</template>

