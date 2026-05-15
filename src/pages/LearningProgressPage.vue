<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ProgressRing from '@/components/ProgressRing.vue'
import { useCourseStore } from '@/stores/course'
import { useAuthStore } from '@/stores/auth'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const course = useCourseStore()
const auth = useAuthStore()

function goBack() {
  router.back()
}

const loading = ref(false)

const recordCount = computed(() => {
  const userId = auth.user?.id
  if (!userId) return 0
  return course.learningRecords.filter((x) => x.userId === userId).length
})

onMounted(async () => {
  if (course.courses.length) return
  loading.value = true
  try {
    await course.fetchCourses()
  } finally {
    loading.value = false
  }
})

const progressByCourse = computed(() => {
  const userId = auth.user?.id
  if (!userId) return []
  const map = new Map<string, number[]>()
  for (const r of course.learningRecords.filter((x) => x.userId === userId)) {
    const list = map.get(r.courseId) ?? []
    list.push(r.progressPct)
    map.set(r.courseId, list)
  }
  const out: Array<{ courseId: string; avg: number; count: number }> = []
  for (const [courseId, list] of map.entries()) {
    const avg = list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)
    out.push({ courseId, avg, count: list.length })
  }
  out.sort((a, b) => b.avg - a.avg)
  return out
})

const items = computed(() => {
  return progressByCourse.value
    .map((p) => {
      const meta = course.courses.find((c) => c.id === p.courseId)
      return {
        ...p,
        title: meta?.title ?? p.courseId,
        coverUrl: meta?.coverUrl ?? '',
        type: meta?.type ?? 'PRIVATE',
      }
    })
    .slice(0, 24)
})

function go(courseId: string) {
  void router.push(`/course/${courseId}`)
}
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-5 py-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-sm font-semibold">学习进度</div>
            <div class="mt-1 text-xs text-[color:var(--muted)]">按学习记录聚合展示（Mock）。</div>
          </div>
        </div>
        <div class="text-xs text-[color:var(--muted)]">记录数：{{ recordCount }}</div>
      </div>
    </div>

    <div v-if="loading" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in 9" :key="i" class="app-card h-[160px] animate-pulse" />
    </div>

    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <button
        v-for="it in items"
        :key="it.courseId"
        class="app-card app-card-hover flex items-center gap-4 px-5 py-4 text-left"
        type="button"
        @click="go(it.courseId)"
      >
        <ProgressRing :value="it.avg" :size="72" :stroke="9" label="平均" />
        <div class="min-w-0">
          <div class="truncate text-sm font-semibold">{{ it.title }}</div>
          <div class="mt-1 text-xs text-[color:var(--muted)]">{{ it.type }} · 记录 {{ it.count }} 条</div>
        </div>
      </button>
    </div>

    <div v-if="!items.length" class="app-card px-5 py-10 text-center">
      <div class="text-sm font-semibold">暂无学习记录</div>
      <div class="mt-2 text-xs text-[color:var(--muted)]">进入课程学习后会自动生成进度。</div>
    </div>
  </div>
</template>

