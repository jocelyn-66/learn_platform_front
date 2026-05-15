<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CourseCard from '@/components/CourseCard.vue'
import CourseCardSkeleton from '@/components/CourseCardSkeleton.vue'
import { useCourseStore } from '@/stores/course'
import { useDebouncedRef } from '@/composables/useDebouncedRef'
import { useUiStore } from '@/stores/ui'
import { ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const course = useCourseStore()
const ui = useUiStore()

function goBack() {
  router.back()
}

const q = ref('')
const debouncedQ = useDebouncedRef(q, 450)

const loading = ref(false)
let controller: AbortController | null = null

const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  if (!s) return []
  return course.courses.filter((c) => c.status === 'PUBLISHED').filter((c) => {
    return (
      c.title.toLowerCase().includes(s) ||
      c.description.toLowerCase().includes(s) ||
      c.teacherName.toLowerCase().includes(s) ||
      (c.teacherUsername ?? '').toLowerCase().includes(s)
    )
  })
})

function openCourse(id: string) {
  void router.push(`/course/${id}`)
}

async function doSearch(keyword: string) {
  const s = keyword.trim()
  if (s.length < 2) return
  loading.value = true
  try {
    controller?.abort()
    controller = new AbortController()
    await course.fetchCourses({ q: s, signal: controller.signal })
  } catch (e: any) {
    if (e?.code === 'ERR_CANCELED') return
    ui.toast('搜索失败，请稍后重试', 'error')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (course.courses.length) return
  void course.fetchCourses().catch(() => undefined)
})

watch(
  () => debouncedQ.value,
  (next) => {
    void doSearch(String(next))
  },
)
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-5 py-4">
      <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div class="flex items-center gap-3">
          <ElButton circle @click="goBack">
            <ArrowLeft class="h-4 w-4" />
          </ElButton>
          <div>
            <div class="text-sm font-semibold">搜索</div>
            <div class="mt-1 text-xs text-[color:var(--muted)]">输入至少 2 个字符开始搜索。</div>
          </div>
        </div>
        <div class="w-full md:w-[360px]">
          <ElInput v-model="q" placeholder="搜索课程/讲师…" clearable />
        </div>
      </div>
    </div>

    <div v-if="loading" class="course-grid">
      <CourseCardSkeleton v-for="i in 8" :key="i" />
    </div>

    <div v-else>
      <ElEmpty v-if="!q.trim()" description="请输入关键词开始搜索" />
      <ElEmpty v-else-if="!list.length" description="暂无匹配结果" />
      <TransitionGroup v-else name="fade-slide" tag="div" class="course-grid">
        <CourseCard v-for="c in list" :key="c.id" :course="c" @click="openCourse(c.id)" />
      </TransitionGroup>
    </div>
  </div>
</template>
