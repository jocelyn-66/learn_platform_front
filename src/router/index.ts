import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useCourseStore } from '@/stores/course'
import { useUiStore } from '@/stores/ui'
import type { Role } from '@/types/models'

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/pages/LoginPage.vue') },
  { path: '/register', name: 'register', component: () => import('@/pages/RegisterPage.vue') },
  { path: '/403', name: 'forbidden', component: () => import('@/pages/ForbiddenPage.vue') },

  {
    path: '/',
    name: 'home',
    component: () => import('@/pages/HomePage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/courses',
    name: 'courses',
    component: () => import('@/pages/CoursesPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/search',
    name: 'search',
    component: () => import('@/pages/SearchPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/course/:courseId',
    name: 'courseDetail',
    component: () => import('@/pages/CourseDetailPage.vue'),
    meta: { authRequiredIfPublic: true },
  },
  {
    path: '/course/:courseId/learn',
    name: 'learn',
    component: () => import('@/pages/LearnPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/user/learning',
    name: 'learning',
    component: () => import('@/pages/LearningProgressPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/history',
    name: 'history',
    component: () => import('@/pages/HistoryPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/user/notifications',
    name: 'notifications',
    component: () => import('@/pages/UserNotificationsPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/user/security',
    name: 'security',
    component: () => import('@/pages/UserSecurityPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/user/profile',
    name: 'profile',
    component: () => import('@/pages/UserCenterPage.vue'),
    meta: { requiresAuth: true },
  },

  // 学生端路由
  {
    path: '/student/courses',
    name: 'studentCourses',
    component: () => import('@/pages/student/StudentCoursesPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/student/assignments',
    name: 'studentAssignments',
    component: () => import('@/pages/student/StudentAssignmentsPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/student/assignments/:id',
    name: 'studentAssignmentDetail',
    component: () => import('@/pages/student/StudentAssignmentDetailPage.vue'),
    meta: { requiresAuth: true },
  },

  {
    path: '/teacher/dashboard',
    name: 'teacherDashboard',
    component: () => import('@/pages/teacher/TeacherDashboardPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/courses',
    name: 'teacherCourses',
    component: () => import('@/pages/teacher/TeacherCoursesPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/invites',
    name: 'teacherInvites',
    component: () => import('@/pages/teacher/TeacherInviteManagerPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/assignments',
    name: 'teacherAssignments',
    component: () => import('@/pages/teacher/TeacherAssignmentsPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/assignments/create',
    name: 'teacherAssignmentCreate',
    component: () => import('@/pages/teacher/TeacherAssignmentEditPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/assignments/:id/edit',
    name: 'teacherAssignmentEdit',
    component: () => import('@/pages/teacher/TeacherAssignmentEditPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/assignments/:id/submissions',
    name: 'teacherAssignmentSubmissions',
    component: () => import('@/pages/teacher/TeacherAssignmentSubmissionsPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/notifications/publish',
    name: 'teacherNotificationPublish',
    component: () => import('@/pages/teacher/TeacherNotificationPublishPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/courses/create',
    name: 'teacherCourseCreate',
    component: () => import('@/pages/teacher/TeacherCourseCreatePage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/courses/:courseId/edit',
    name: 'teacherCourseEdit',
    component: () => import('@/pages/teacher/TeacherCourseEditPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/courses/:courseId/content',
    name: 'teacherCourseContent',
    component: () => import('@/pages/teacher/TeacherCourseContentPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/courses/:courseId/resources',
    name: 'teacherCourseResources',
    component: () => import('@/pages/teacher/TeacherCourseResourcesPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/courses/:courseId/invite',
    name: 'teacherCourseInvite',
    component: () => import('@/pages/teacher/TeacherCourseInvitePage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },
  {
    path: '/teacher/students/:studentId',
    name: 'teacherStudentDetail',
    component: () => import('@/pages/teacher/TeacherStudentDetailPage.vue'),
    meta: { requiresAuth: true, roles: ['Teacher'] },
  },

  {
    path: '/admin/dashboard',
    name: 'adminDashboard',
    component: () => import('@/pages/admin/AdminDashboardPage.vue'),
    meta: { requiresAuth: true, roles: ['Admin'] },
  },
  {
    path: '/admin/users',
    name: 'adminUsers',
    component: () => import('@/pages/admin/AdminUsersPage.vue'),
    meta: { requiresAuth: true, roles: ['Admin'] },
  },
  {
    path: '/admin/courses',
    name: 'adminCourses',
    component: () => import('@/pages/admin/AdminCoursesPage.vue'),
    meta: { requiresAuth: true, roles: ['Admin'] },
  },
  {
    path: '/admin/categories',
    name: 'adminCategories',
    component: () => import('@/pages/admin/AdminCategoriesPage.vue'),
    meta: { requiresAuth: true, roles: ['Admin'] },
  },
  {
    path: '/admin/content/moderation',
    name: 'adminContentModeration',
    component: () => import('@/pages/admin/AdminContentModerationPage.vue'),
    meta: { requiresAuth: true, roles: ['Admin'] },
  },
  {
    path: '/admin/logs',
    name: 'adminLogs',
    component: () => import('@/pages/admin/AdminLogsPage.vue'),
    meta: { requiresAuth: true, roles: ['Admin'] },
  },

  { path: '/:pathMatch(.*)*', name: 'notFound', component: () => import('@/pages/NotFoundPage.vue') },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  const course = useCourseStore()
  const ui = useUiStore()

  const requiresAuth = Boolean(to.meta.requiresAuth)

  if (to.name !== 'login' && requiresAuth && !auth.isAuthed) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }

  const roles = (to.meta.roles as Role[] | undefined) ?? null
  if (roles && roles.length) {
    const ok = roles.some((r) => auth.roles.includes(r))
    if (!ok) {
      return { name: 'forbidden' }
    }
  }

  if (to.name === 'courseDetail' && !auth.isAuthed && to.meta.authRequiredIfPublic) {
    const courseId = String(to.params.courseId)
    try {
      await course.fetchCourseDetail(courseId)
    } catch (e: any) {
      const status = e?.response?.status as number | undefined
      if (status === 401) {
        return { name: 'login', query: { redirect: to.fullPath } }
      }
    }
  }

  if (to.name === 'learn') {
    const courseId = String(to.params.courseId)
    try {
      await course.fetchAccess(courseId)
    } catch (e: any) {
      const status = e?.response?.status as number | undefined
      if (status === 404) {
        return { name: 'notFound' }
      }
      return true
    }
    const access = course.accessFor(courseId)
    if (access && !access.canLearn && access.joinStatus === 'NOT_JOINED') {
      ui.openInvite(courseId)
      return {
        name: 'courseDetail',
        params: { courseId },
        query: { openInvite: '1' },
      }
    }
  }

  return true
})

export default router
