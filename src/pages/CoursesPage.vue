<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CourseCard from '@/components/CourseCard.vue'
import CourseCardSkeleton from '@/components/CourseCardSkeleton.vue'
import Pagination from '@/components/Pagination.vue'
import { useCourseStore } from '@/stores/course'
import { useDebouncedRef } from '@/composables/useDebouncedRef'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const course = useCourseStore()
const ui = useUiStore()

const q = ref('')
const debouncedQ = useDebouncedRef(q, 450)
const loading = ref(false)
const errorMessage = ref<string | null>(null)
let controller: AbortController | null = null

const pageSize = 20
const page = ref(1)
const pageLoading = ref(false)

async function refresh() {
  controller?.abort()
  controller = new AbortController()
  const s = q.value.trim()
  loading.value = true
  errorMessage.value = null
  try {
    if (s && s.length >= 2) {
      await course.fetchCourses({ q: s, signal: controller.signal })
    } else {
      await course.fetchCourses({ signal: controller.signal })
    }
  } catch (e: any) {
    if (e?.code === 'ERR_CANCELED') return
    errorMessage.value = (e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载失败'
    ui.toast(errorMessage.value, 'error')
  } finally {
    loading.value = false
  }
}

const filtered = computed(() => {
  const s = q.value.trim().toLowerCase()
  const base = course.courses.filter((c) => c.status === 'PUBLISHED')
  if (!s) return base
  return base.filter((c) => {
    return (
      c.title.toLowerCase().includes(s) ||
      c.description.toLowerCase().includes(s) ||
      c.teacherName.toLowerCase().includes(s) ||
      (c.teacherUsername ?? '').toLowerCase().includes(s)
    )
  })
})

const total = computed(() => filtered.value.length)
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

const paged = computed(() => {
  const p = Math.min(Math.max(1, page.value), totalPages.value)
  const start = (p - 1) * pageSize
  return filtered.value.slice(start, start + pageSize)
})

onMounted(async () => {
  if (course.courses.length) return
  loading.value = true
  errorMessage.value = null
  try {
    await course.fetchCourses()
  } catch (e: any) {
    errorMessage.value = (e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载失败'
  } finally {
    loading.value = false
  }
})

watch(
  () => debouncedQ.value,
  async (next) => {
    const s = String(next).trim()
    page.value = 1
    controller?.abort()
    controller = new AbortController()

    if (!s) {
      loading.value = true
      errorMessage.value = null
      try {
        await course.fetchCourses({ signal: controller.signal })
      } catch (e: any) {
        if (e?.code === 'ERR_CANCELED') return
        errorMessage.value = (e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载失败'
        ui.toast(errorMessage.value, 'error')
      } finally {
        loading.value = false
      }
      return
    }
    if (s.length < 2) return
    loading.value = true
    errorMessage.value = null
    try {
      await course.fetchCourses({ q: s, signal: controller.signal })
    } catch (e: any) {
      if (e?.code === 'ERR_CANCELED') return
      errorMessage.value = (e?.response?.data?.message as string | undefined) ?? e?.message ?? '加载失败'
      ui.toast(errorMessage.value, 'error')
    } finally {
      loading.value = false
    }
  },
)

watch(
  () => filtered.value.length,
  () => {
    page.value = 1
  },
)

watch(
  () => page.value,
  (next) => {
    if (next < 1) page.value = 1
    if (next > totalPages.value) page.value = totalPages.value
    pageLoading.value = true
    window.setTimeout(() => {
      pageLoading.value = false
    }, 180)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  },
)

function openCourse(id: string) {
  void router.push(`/course/${id}`)
}
</script>

<template>
  <div class="space-y-4">
    <div class="app-card px-5 py-4">
      <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div class="text-sm font-semibold">课程列表</div>
          <div class="mt-1 text-xs text-[color:var(--muted)]">支持关键词搜索与基础筛选（Mock）。</div>
        </div>
        <div class="w-full md:w-[360px]">
          <ElInput v-model="q" placeholder="搜索课程/讲师…" clearable />
        </div>
      </div>
    </div>

    <div v-if="loading" class="course-grid">
      <CourseCardSkeleton v-for="i in 12" :key="i" />
    </div>

    <div v-else>
      <div v-if="errorMessage" class="app-card px-6 py-10">
        <ElEmpty :description="errorMessage">
          <ElButton class="app-btn" type="primary" @click="refresh">重试</ElButton>
        </ElEmpty>
      </div>
      <div v-else>
        <div v-if="pageLoading" class="course-grid">
          <CourseCardSkeleton v-for="i in pageSize" :key="i" />
        </div>
        <template v-else>
          <ElEmpty v-if="!total" description="暂无课程" />
          <TransitionGroup v-else name="fade-slide" tag="div" class="course-grid">
            <CourseCard v-for="c in paged" :key="c.id" :course="c" @click="openCourse(c.id)" />
          </TransitionGroup>

          <div v-if="total > pageSize" class="app-card mt-4 px-4 py-3">
            <Pagination v-model:page="page" :total="total" :page-size="pageSize" :loading="pageLoading" />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

