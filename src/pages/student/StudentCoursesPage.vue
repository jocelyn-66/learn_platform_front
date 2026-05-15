<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Clock, Calendar, ArrowLeft } from 'lucide-vue-next'
import { useStudentStore } from '@/stores/student'
import type { StudentCourseItem } from '@/types/models'
import defaultCourseCover from '@/assets/default-course-cover.webp'

// 默认课程封面（base64 SVG）
const DEFAULT_COVER = defaultCourseCover

const router = useRouter()
const studentStore = useStudentStore()

// 搜索和筛选状态
const keyword = ref('')
const sortBy = ref<'lastLearnedAt' | 'courseCreatedAt'>('lastLearnedAt')
const sortOrder = ref<'asc' | 'desc'>('desc')
const currentPage = ref(1)
const pageSize = ref(12)

// 加载数据
async function loadData() {
  await studentStore.fetchMyCourses({
    keyword: keyword.value || undefined,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
    page: currentPage.value,
    pageSize: pageSize.value,
  })
}

onMounted(() => {
  loadData()
})

// 返回上一页
function goBack() {
  router.back()
}

// 搜索
function handleSearch() {
  currentPage.value = 1
  loadData()
}

// 排序切换
function handleSortChange(value: 'lastLearnedAt' | 'courseCreatedAt') {
  sortBy.value = value
  currentPage.value = 1
  loadData()
}

// 分页切换
function handlePageChange(page: number) {
  currentPage.value = page
  loadData()
}

// 跳转到课程详情
function goToCourse(courseId: string) {
  void router.push(`/course/${courseId}`)
}

// 格式化日期
function formatDate(dateStr: string) {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  
  if (days === 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 7) return `${days}天前`
  if (days < 30) return `${Math.floor(days / 7)}周前`
  return `${Math.floor(days / 30)}个月前`
}


</script>

<template>
  <div class="container mx-auto px-4 py-8">
    <!-- 页面标题 -->
    <div class="mb-6">
      <div class="flex items-center gap-3">
        <el-button circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </el-button>
        <div>
          <h1 class="text-2xl font-bold">我的课程</h1>
          <p class="text-gray-500 mt-1">共 {{ studentStore.coursesTotal }} 门课程</p>
        </div>
      </div>
    </div>

    <!-- 搜索和筛选栏 -->
    <div class="app-card px-5 py-4 mb-6">
      <div class="flex flex-wrap items-center gap-4">
        <!-- 搜索框 -->
        <div class="flex-1 min-w-[200px]">
          <el-input
            v-model="keyword"
            placeholder="搜索课程名称"
            clearable
            @keyup.enter="handleSearch"
          >
            <template #prefix>
              <Search class="h-4 w-4 text-gray-400" />
            </template>
          </el-input>
        </div>

        <!-- 排序选项 -->
        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">排序：</span>
          <el-radio-group v-model="sortBy" @change="handleSortChange">
            <el-radio-button label="lastLearnedAt">
              <span class="flex items-center gap-1">
                <Clock class="h-3 w-3" />
                最近学习
              </span>
            </el-radio-button>
            <el-radio-button label="courseCreatedAt">
              <span class="flex items-center gap-1">
                <Calendar class="h-3 w-3" />
                课程创建
              </span>
            </el-radio-button>
          </el-radio-group>
        </div>

        <!-- 搜索按钮 -->
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>
    </div>

    <!-- 加载状态 -->
    <div v-if="studentStore.coursesLoading" class="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div v-for="i in 8" :key="i" class="app-card animate-pulse">
        <div class="aspect-video bg-gray-200 rounded-t-lg" />
        <div class="p-4 space-y-3">
          <div class="h-4 bg-gray-200 rounded w-3/4" />
          <div class="h-3 bg-gray-200 rounded w-1/2" />
          <div class="h-2 bg-gray-200 rounded w-full" />
        </div>
      </div>
    </div>

    <!-- 课程列表 -->
    <div v-else-if="studentStore.myCourses.length > 0" class="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div
        v-for="course in studentStore.myCourses"
        :key="course.courseId"
        class="app-card app-card-hover cursor-pointer overflow-hidden"
        @click="goToCourse(course.courseId)"
      >
        <!-- 课程封面 -->
        <div class="aspect-video bg-gray-100 relative overflow-hidden">
          <img
            :src="course.coverUrl || DEFAULT_COVER"
            :alt="course.courseTitle"
            class="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
          />
          <!-- 课程类型标签 -->
          <div class="absolute top-2 right-2">
            <el-tag :type="course.type === 'PUBLIC' ? 'success' : 'warning'" size="small">
              {{ course.type === 'PUBLIC' ? '公开课' : '私有课' }}
            </el-tag>
          </div>
        </div>

        <!-- 课程信息 -->
        <div class="p-4">
          <h3 class="font-semibold text-lg mb-1 line-clamp-2" :title="course.courseTitle">
            {{ course.courseTitle }}
          </h3>
          <p class="text-sm text-gray-500 mb-3">
            {{ course.teacherName }}
          </p>

          <!-- 学习进度 - 课时数量 -->
          <div class="mb-3">
            <div class="flex justify-between text-xs text-gray-500 mb-1">
              <span>学习进度</span>
              <span class="font-medium">{{ course.completedLessons }}/{{ course.totalLessons }} 课时</span>
            </div>
            <!-- 保持进度条作为视觉辅助 -->
            <el-progress
              :percentage="Math.round((course.completedLessons / course.totalLessons) * 100) || 0"
              :show-text="false"
              :stroke-width="6"
            />
          </div>

          <!-- 最近学习时间 -->
          <div class="text-xs text-gray-400 flex items-center gap-1">
            <Clock class="h-3 w-3" />
            最近学习：{{ formatDate(course.lastLearnedAt) }}
          </div>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-else class="app-card px-5 py-16 text-center">
      <div class="text-gray-300 mb-4">
        <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      </div>
      <h3 class="text-lg font-semibold text-gray-600 mb-2">暂无学习课程</h3>
      <p class="text-gray-500 mb-4">您还没有加入任何课程，快去探索课程吧！</p>
      <el-button type="primary" @click="$router.push('/courses')">浏览课程</el-button>
    </div>

    <!-- 分页器 -->
    <div v-if="studentStore.coursesTotal > 0" class="mt-6 flex justify-center">
      <el-pagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :total="studentStore.coursesTotal"
        :page-sizes="[12, 24, 36, 48]"
        layout="total, sizes, prev, pager, next"
        @current-change="handlePageChange"
        @size-change="handleSearch"
      />
    </div>
  </div>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
