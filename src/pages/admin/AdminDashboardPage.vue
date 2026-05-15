<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Users, BookOpen, ArrowRight, FileText } from 'lucide-vue-next'
import { http } from '@/lib/http'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
} from 'echarts/components'
import VChart from 'vue-echarts'

// 注册 ECharts 组件
use([
  CanvasRenderer,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
])

const auth = useAuthStore()
const router = useRouter()
const name = computed(() => auth.user?.name ?? '管理员')

// 统计数据
const stats = ref({
  studentCount: 0,
  teacherCount: 0,
  courseCount: 0,
})

const loading = ref(false)

// 获取统计数据
async function fetchStats() {
  loading.value = true
  try {
    // 获取用户列表统计学生和教师数量
    const usersRes = await http.get('/admin/users')
    const usersData = usersRes.data as {
      data: { list: Array<{ roles: string[] }>; page: number; pageSize: number; total: number }
    }

    // 获取课程列表
    const coursesRes = await http.get('/admin/courses')
    const coursesData = coursesRes.data as {
      data: { list: Array<unknown>; page: number; pageSize: number; total: number }
    }

    // 统计学生和教师数量
    const userList = usersData.data?.list || []
    const studentCount = userList.filter(u => u.roles.includes('Student')).length
    const teacherCount = userList.filter(u => u.roles.includes('Teacher')).length

    stats.value = {
      studentCount,
      teacherCount,
      courseCount: coursesData.data?.list?.length || 0,
    }
  } catch (error) {
    console.error('获取统计数据失败:', error)
    // 使用默认数据
    stats.value = {
      studentCount: 0,
      teacherCount: 0,
      courseCount: 0,
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchStats()
})

// 人员情况图表配置
const userChartOption = computed(() => ({
  title: {
    text: '人员情况',
    left: 'center',
    textStyle: {
      fontSize: 16,
      fontWeight: 'normal',
    },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: {
      type: 'shadow',
    },
  },
  grid: {
    left: '3%',
    right: '4%',
    bottom: '3%',
    containLabel: true,
  },
  xAxis: {
    type: 'category',
    data: ['学生', '老师'],
    axisTick: {
      alignWithLabel: true,
    },
  },
  yAxis: {
    type: 'value',
    minInterval: 1,
  },
  series: [
    {
      name: '人数',
      type: 'bar',
      barWidth: '60%',
      data: [
        {
          value: stats.value.studentCount,
          itemStyle: { color: '#3b82f6' },
        },
        {
          value: stats.value.teacherCount,
          itemStyle: { color: '#10b981' },
        },
      ],
      label: {
        show: true,
        position: 'top',
      },
    },
  ],
}))

// 课程情况图表配置
const courseChartOption = computed(() => ({
  title: {
    text: '课程情况',
    left: 'center',
    textStyle: {
      fontSize: 16,
      fontWeight: 'normal',
    },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: {
      type: 'shadow',
    },
  },
  grid: {
    left: '3%',
    right: '4%',
    bottom: '3%',
    containLabel: true,
  },
  xAxis: {
    type: 'category',
    data: ['课程总数'],
    axisTick: {
      alignWithLabel: true,
    },
  },
  yAxis: {
    type: 'value',
    minInterval: 1,
  },
  series: [
    {
      name: '数量',
      type: 'bar',
      barWidth: '60%',
      data: [
        {
          value: stats.value.courseCount,
          itemStyle: { color: '#f59e0b' },
        },
      ],
      label: {
        show: true,
        position: 'top',
      },
    },
  ],
}))

function goToUsers() {
  void router.push('/admin/users')
}

function goToCourses() {
  void router.push('/admin/courses')
}

function goToLogs() {
  void router.push('/admin/logs')
}
</script>

<template>
  <div class="space-y-6">
    <!-- 页面标题 -->
    <div class="app-card px-6 py-6">
      <h1 class="text-2xl font-bold">管理员控制台</h1>
      <p class="mt-2 text-gray-500">欢迎，{{ name }}。管理平台用户和课程资源</p>
    </div>

    <!-- 功能入口卡片 -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <!-- 用户管理入口 -->
      <div class="app-card p-6 hover:shadow-lg transition-shadow cursor-pointer" @click="goToUsers">
        <div class="flex items-center gap-4">
          <div class="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
            <Users class="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h3 class="text-lg font-semibold">用户管理</h3>
            <p class="text-sm text-gray-500 mt-1">创建、编辑、禁用用户，分配角色</p>
          </div>
        </div>
        <div class="mt-4 flex justify-end">
          <el-button type="primary" link>
            进入管理 <ArrowRight class="h-4 w-4 ml-1" />
          </el-button>
        </div>
      </div>

      <!-- 课程管理入口 -->
      <div class="app-card p-6 hover:shadow-lg transition-shadow cursor-pointer" @click="goToCourses">
        <div class="flex items-center gap-4">
          <div class="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
            <BookOpen class="h-6 w-6 text-green-600" />
          </div>
          <div>
            <h3 class="text-lg font-semibold">课程管理</h3>
            <p class="text-sm text-gray-500 mt-1">上架、下架课程，内容审核</p>
          </div>
        </div>
        <div class="mt-4 flex justify-end">
          <el-button type="primary" link>
            进入管理 <ArrowRight class="h-4 w-4 ml-1" />
          </el-button>
        </div>
      </div>

      <!-- 系统日志入口 -->
      <div class="app-card p-6 hover:shadow-lg transition-shadow cursor-pointer" @click="goToLogs">
        <div class="flex items-center gap-4">
          <div class="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
            <FileText class="h-6 w-6 text-purple-600" />
          </div>
          <div>
            <h3 class="text-lg font-semibold">系统日志</h3>
            <p class="text-sm text-gray-500 mt-1">查看用户操作记录，支持筛选和搜索</p>
          </div>
        </div>
        <div class="mt-4 flex justify-end">
          <el-button type="primary" link>
            查看日志 <ArrowRight class="h-4 w-4 ml-1" />
          </el-button>
        </div>
      </div>
    </div>

    <!-- 统计图表区域 -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <!-- 人员情况图表 -->
      <div class="app-card p-6">
        <v-chart
          class="h-64 w-full"
          :option="userChartOption"
          :loading="loading"
          autoresize
        />
      </div>

      <!-- 课程情况图表 -->
      <div class="app-card p-6">
        <v-chart
          class="h-64 w-full"
          :option="courseChartOption"
          :loading="loading"
          autoresize
        />
      </div>
    </div>
  </div>
</template>
