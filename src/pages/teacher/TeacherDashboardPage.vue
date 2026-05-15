<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

const name = computed(() => auth.user?.name ?? '讲师')
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-6 py-6">
      <div class="text-lg font-semibold">讲师工作台</div>
      <div class="mt-1 text-sm text-[color:var(--muted)]">欢迎，{{ name }}。</div>
    </div>

    <div class="grid gap-4 md:grid-cols-3">
        <!-- 课程管理卡片 -->
      <router-link 
        :to="{ name: 'teacherCourses' }" 
        class="app-card px-5 py-4 block cursor-pointer transition hover:shadow-md hover:border-primary"
      >
        <div class="text-xs text-[color:var(--muted)]">常用入口</div>
        <div class="mt-2 text-sm font-semibold">课程管理</div>
        <div class="mt-1 text-xs text-[color:var(--muted)]">创建、编辑、发布与下线课程。</div>
      </router-link>
      <!-- 邀请码管理卡片 -->
      <router-link 
        :to="{ name: 'teacherInvites' }" 
        class="app-card px-5 py-4 block cursor-pointer transition hover:shadow-md hover:border-primary"
      >
        <div class="text-xs text-[color:var(--muted)]">私有课</div>
        <div class="mt-2 text-sm font-semibold">邀请码管理</div>
        <div class="mt-1 text-xs text-[color:var(--muted)]">查看/复制/重置邀请码（可选）。</div>
      </router-link>
      <!-- 内容编排卡片（Mock） -->
      <router-link 
        :to="{ name: 'teacherCourses' }" 
        class="app-card px-5 py-4 block cursor-pointer transition hover:shadow-md hover:border-primary"
      >
        <div class="text-xs text-[color:var(--muted)]">内容编排</div>
        <div class="mt-2 text-sm font-semibold">章节与课时</div>
        <div class="mt-1 text-xs text-[color:var(--muted)]">管理章节与课时资源（Mock）。</div>
      </router-link>
    </div>
  </div>
</template>

