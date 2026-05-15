<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CourseCard from '@/components/CourseCard.vue'
import CourseCardSkeleton from '@/components/CourseCardSkeleton.vue'
import { useCourseStore } from '@/stores/course'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const course = useCourseStore()
const auth = useAuthStore()

const loading = ref(false)

const recommended = computed(() => course.courses.filter((c) => c.status === 'PUBLISHED').slice(0, 8))

onMounted(async () => {
  if (course.courses.length) return
  loading.value = true
  try {
    await course.fetchCourses()
  } finally {
    loading.value = false
  }
})

function openCourse(id: string) {
  void router.push(`/course/${id}`)
}
</script>

<template>
  <div class="space-y-6">
    <section class="app-card px-6 py-6">
      <div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div class="text-lg font-semibold">欢迎回来，{{ auth.user?.name ?? '学员' }}</div>
          <div class="mt-1 text-sm text-[color:var(--muted)]">从推荐课程开始学习，继续你的进度。</div>
        </div>
        <ElButton class="app-btn" type="primary" @click="router.push('/courses')">浏览全部课程</ElButton>
      </div>
    </section>

    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <div class="text-sm font-semibold">推荐课程</div>
        <div class="text-xs text-[color:var(--muted)]">共 {{ course.courses.length }} 门</div>
      </div>
      <div v-if="loading" class="course-grid">
        <CourseCardSkeleton v-for="i in 8" :key="i" />
      </div>
      <TransitionGroup v-else name="fade-slide" tag="div" class="course-grid">
        <CourseCard v-for="c in recommended" :key="c.id" :course="c" @click="openCourse(c.id)" />
      </TransitionGroup>
    </section>
  </div>
</template>
