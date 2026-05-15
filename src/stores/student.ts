import { defineStore } from 'pinia'
import { http } from '@/lib/http'
import type {
  StudentCourseItem,
  StudentAssignmentItem,
  Assignment,
  AssignmentSubmission,
  AssignmentComment,
  AssignmentAnswer,
  Role,
} from '@/types/models'

// 评论节点（树形结构）
export type CommentNode = AssignmentComment & {
  replies: AssignmentComment[]
  replyCount: number
}

export type MyCoursesParams = {
  keyword?: string
  sortBy?: 'lastLearnedAt' | 'courseCreatedAt'
  sortOrder?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export type MyCoursesResponse = {
  list: StudentCourseItem[]
  total: number
  page: number
  pageSize: number
}

export type MyAssignmentsParams = {
  keyword?: string
  sortBy?: 'createdAt' | 'deadline'
  sortOrder?: 'asc' | 'desc'
  status?: 'PENDING' | 'SUBMITTED' | 'GRADED' | 'OVERDUE' | ''
  page?: number
  pageSize?: number
}

export type MyAssignmentsResponse = {
  list: StudentAssignmentItem[]
  total: number
  page: number
  pageSize: number
}

export const useStudentStore = defineStore('student', {
  state: () => ({
    // 我的课程
    myCourses: [] as StudentCourseItem[],
    coursesTotal: 0,
    coursesPage: 1,
    coursesPageSize: 12,
    coursesLoading: false,

    // 我的作业
    myAssignments: [] as StudentAssignmentItem[],
    assignmentsTotal: 0,
    assignmentsPage: 1,
    assignmentsPageSize: 12,
    assignmentsLoading: false,

    // 当前作业详情
    currentAssignment: null as Assignment | null,
    currentSubmission: null as AssignmentSubmission | null,
    assignmentLoading: false,

    // 作业讨论
    assignmentComments: [] as CommentNode[],
    commentsLoading: false,
  }),

  actions: {
    // 获取我的课程列表
    async fetchMyCourses(params: MyCoursesParams = {}) {
      this.coursesLoading = true
      try {
        const res = await http.get('/student/courses', { params })
        const data = res.data as { code: number; message: string; data: MyCoursesResponse }
        if (data.code === 0) {
          this.myCourses = data.data.list
          this.coursesTotal = data.data.total
          this.coursesPage = data.data.page
          this.coursesPageSize = data.data.pageSize
        }
      } finally {
        this.coursesLoading = false
      }
    },

    // 获取我的作业列表
    async fetchMyAssignments(params: MyAssignmentsParams = {}) {
      this.assignmentsLoading = true
      try {
        const res = await http.get('/student/assignments', { params })
        const data = res.data as { code: number; message: string; data: MyAssignmentsResponse }
        if (data.code === 0) {
          this.myAssignments = data.data.list
          this.assignmentsTotal = data.data.total
          this.assignmentsPage = data.data.page
          this.assignmentsPageSize = data.data.pageSize
        }
      } finally {
        this.assignmentsLoading = false
      }
    },

    // 获取作业详情
    async fetchAssignmentDetail(assignmentId: string) {
      this.assignmentLoading = true
      try {
        const res = await http.get(`/student/assignments/${assignmentId}`)
        const data = res.data as {
          code: number
          message: string
          data: { assignment: Assignment; submission: AssignmentSubmission | null }
        }
        if (data.code === 0) {
          this.currentAssignment = data.data.assignment
          this.currentSubmission = data.data.submission
        }
      } finally {
        this.assignmentLoading = false
      }
    },

    // 提交作业
    async submitAssignment(assignmentId: string, answers: AssignmentAnswer[]) {
      const res = await http.post(`/student/assignments/${assignmentId}/submit`, { answers })
      const data = res.data as { code: number; message: string; data: AssignmentSubmission }
      if (data.code === 0) {
        this.currentSubmission = data.data
        return data.data
      }
      throw new Error(data.message)
    },

    // 获取作业讨论
    async fetchAssignmentComments(assignmentId: string) {
      this.commentsLoading = true
      try {
        const res = await http.get(`/student/assignments/${assignmentId}/comments`)
        const data = res.data as { code: number; message: string; data: CommentNode[] }
        if (data.code === 0) {
          this.assignmentComments = data.data
        }
      } finally {
        this.commentsLoading = false
      }
    },

    // 发表评论
    async postComment(assignmentId: string, content: string, parentId?: string) {
      const res = await http.post(`/student/assignments/${assignmentId}/comments`, {
        content,
        parentId,
      })
      const data = res.data as { code: number; message: string; data: AssignmentComment }
      if (data.code === 0) {
        if (parentId) {
          // 如果是回复，找到对应的一级评论并添加到 replies
          const parentComment = this.assignmentComments.find(c => c.id === parentId)
          if (parentComment) {
            parentComment.replies.push(data.data)
            parentComment.replyCount++
          } else {
            // 如果找不到父评论（可能是嵌套回复），重新获取评论列表
            await this.fetchAssignmentComments(assignmentId)
          }
        } else {
          // 如果是顶级评论，添加到列表开头
          this.assignmentComments.unshift({
            ...data.data,
            replies: [],
            replyCount: 0,
          })
        }
        return data.data
      }
      throw new Error(data.message)
    },

    // 清空当前作业
    clearCurrentAssignment() {
      this.currentAssignment = null
      this.currentSubmission = null
      this.assignmentComments = []
    },
  },
})
