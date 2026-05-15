<script setup lang="ts">
import type { CourseSummary } from '@/types/models'
import { formatCourseStatus } from '@/lib/courseStatus'
import defaultCourseCover from '@/assets/default-course-cover.webp'


// 默认课程封面（base64 SVG）
const DEFAULT_COVER = defaultCourseCover

defineProps<{
  course: CourseSummary
}>()

defineEmits<{ click: [] }>()

function handleImageError(e: Event) {
  const img = e.target as HTMLImageElement
  img.src = DEFAULT_COVER
}
</script>

<template>
  <button
    class="app-card app-card-hover group flex h-full w-full flex-col overflow-hidden text-left"
    type="button"
    @click="$emit('click')"
  >
    <div class="relative aspect-video w-full overflow-hidden">
      <img
        :src="course.coverUrl || DEFAULT_COVER"
        :alt="course.title"
        class="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.05]"
        loading="lazy"
        @error="handleImageError"
      />
      <div
        class="absolute left-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs text-white"
      >
        {{ course.type === 'PUBLIC' ? '公开课' : '私有课' }}
      </div>
    </div>
    <div class="flex flex-1 flex-col p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="truncate text-sm font-semibold">{{ course.title }}</div>
          <div class="mt-1 line-clamp-2 text-xs text-[color:var(--muted)]">
            {{ course.description }}
          </div>
        </div>
        <div
          class="shrink-0 rounded-[10px] bg-[color:var(--brand)]/12 px-2 py-1 text-xs text-[color:var(--brand)]"
        >
          {{ formatCourseStatus(course.status) }}
        </div>
      </div>
      <div class="mt-auto flex items-center justify-between pt-3 text-xs text-[color:var(--muted)]">
        <div class="truncate">讲师：{{ course.teacherName }}</div>
        <div class="shrink-0">{{ new Date(course.updatedAt).toLocaleDateString() }}</div>
      </div>
    </div>
  </button>
</template>
