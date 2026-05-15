import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useTeacherAssignments } from '@/composables/teacher/useTeacherAssignments'
import { http } from '@/lib/http'
import type { Assignment } from '@/types/models'

// Mock Element Plus message
vi.mock('element-plus', () => ({
  ElMessage: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  },
  ElMessageBox: {
    confirm: vi.fn()
  }
}))

// Mock http client
// Since http is exported as a const, we can spy on its methods
// However, axios instances are tricky to mock directly sometimes
// Let's try mocking the module if spying fails, but spying should work on the object
vi.spyOn(http, 'get')
vi.spyOn(http, 'post')
vi.spyOn(http, 'put')
vi.spyOn(http, 'delete')

describe('useTeacherAssignments', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetchAssignments should load data correctly', async () => {
    const mockData: Assignment[] = [
      { 
        id: '1', 
        courseId: 'c_0001',
        title: 'Test Assignment', 
        status: 'DRAFT', 
        totalScore: 100,
        createdAt: '',
        updatedAt: '',
        questions: [],
        assignedTo: 'ALL'
      }
    ]
    
    // Mock axios response structure
    // The interceptor might unwrap data, but let's assume it returns the full response object first
    // Check http.ts: interceptor returns config or Promise.reject(err)
    // Response interceptor: returns res. If data.code !== 0, rejects.
    // So http.get returns the axios response object.
    // However, in useTeacherAssignments: const res = await http.get(...)
    // res is typed as ApiResponse<T>.
    // Wait, axios returns { data: ... }.
    // Let's check http.ts again.
    // http.interceptors.response.use((res) => { ... return res }, ...)
    // So await http.get() returns the AxiosResponse.
    // BUT useTeacherAssignments does: const res = await http.get<ApiResponse<Assignment[]>>(...)
    // In axios, await http.get() resolves to AxiosResponse<T>.
    // So res.data is the ApiResponse.
    // Wait, let's look at useTeacherAssignments:
    // const res = await http.get<ApiResponse<Assignment[]>>(url)
    // if (res.code === 0) ...
    // This implies http.get returns the ApiResponse directly, NOT AxiosResponse.
    // But axios.create() instance returns AxiosResponse by default.
    // Unless the interceptor unwraps it.
    // In http.ts: return res. It returns the full response.
    // So useTeacherAssignments code: `const res = await http.get(...)` -> res is AxiosResponse.
    // `if (res.code === 0)` -> AxiosResponse doesn't have code. res.data has code.
    // So useTeacherAssignments might be WRONG if it expects res to be ApiResponse directly.
    // Let's check TeacherCoursesPage.vue:
    // const res = await http.get('/teacher/courses')
    // const data = res.data as ...
    // list.value = data.data
    // So existing code expects AxiosResponse.
    
    // Let's check my useTeacherAssignments code:
    // const res = await http.get<ApiResponse<Assignment[]>>(url)
    // if (res.code === 0)
    // This is WRONG. It should be res.data.code.
    
    // I need to fix useTeacherAssignments.ts first!
    // Fixed. Now test should work with mocked response structure.
    vi.spyOn(http, 'get').mockResolvedValue({
      data: {
        code: 0,
        data: mockData,
        message: 'ok'
      }
    } as any)

    const { fetchAssignments, assignments } = useTeacherAssignments()
    await fetchAssignments()

    expect(http.get).toHaveBeenCalledWith('/teacher/assignments')
    expect(assignments.value).toEqual(mockData)
  })

  it('createAssignment should post data and refresh list', async () => {
    const newAssignment = { 
      id: '2', 
      title: 'New', 
      status: 'DRAFT',
      courseId: 'c_0001',
      totalScore: 100,
      createdAt: '',
      updatedAt: '',
      questions: [],
      assignedTo: 'ALL'
    } as Assignment

    vi.spyOn(http, 'post').mockResolvedValue({
      data: {
        code: 0,
        data: newAssignment,
        message: 'ok'
      }
    } as any)
    
    // Mock fetchAssignments inside createAssignment
    vi.spyOn(http, 'get').mockResolvedValue({
      data: {
        code: 0,
        data: [newAssignment],
        message: 'ok'
      }
    } as any)

    const { createAssignment, assignments } = useTeacherAssignments()
    const result = await createAssignment({ title: 'New', courseId: 'c_0001' })

    expect(http.post).toHaveBeenCalledWith('/teacher/assignments', { title: 'New', courseId: 'c_0001' })
    expect(result).toEqual(newAssignment)
    expect(assignments.value).toContainEqual(newAssignment)
  })

  it('publishAssignment should call publish endpoint', async () => {
    vi.spyOn(http, 'post').mockResolvedValue({
      data: {
        code: 0,
        data: true,
        message: 'ok'
      }
    } as any)
     vi.spyOn(http, 'get').mockResolvedValue({
      data: {
        code: 0,
        data: [],
        message: 'ok'
      }
    } as any)

    const { publishAssignment } = useTeacherAssignments()
    const success = await publishAssignment('1')

    expect(http.post).toHaveBeenCalledWith('/teacher/assignments/1/publish', { scheduledAt: undefined })
    expect(success).toBe(true)
  })
})
