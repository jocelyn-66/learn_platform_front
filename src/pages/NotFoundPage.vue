<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <div class="app-card mx-auto max-w-[640px] px-6 py-10 text-center">
    <div class="text-lg font-semibold">404 未找到</div>
    <div class="mt-2 text-sm text-[color:var(--muted)]">页面不存在或已被移除。</div>
    <div class="mt-6 flex justify-center gap-2">
      <ElButton class="app-btn" @click="router.back()">返回</ElButton>
      <ElButton class="app-btn" type="primary" @click="router.push('/')">去首页</ElButton>
    </div>
  </div>
</template>

