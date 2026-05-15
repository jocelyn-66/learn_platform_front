import type { Meta, StoryObj } from '@storybook/vue3'
import CourseCard from './CourseCard.vue'

const meta = {
  title: 'Components/CourseCard',
  component: CourseCard,
  args: {
    course: {
      id: 'c_0001',
      title: '从 0 到 1：前端工程化',
      coverUrl: 'https://picsum.photos/seed/c_0001/640/360',
      description: '用 Vite + Vue3 + TypeScript 搭建高质量前端工程。',
      type: 'PUBLIC',
      status: 'PUBLISHED',
      tags: ['vite', 'vue', 'ts'],
      teacherId: 'u_teacher_001',
      teacherName: '讲师一号',
      updatedAt: new Date().toISOString(),
    },
  },
  render: (args: any) => ({
    components: { CourseCard },
    setup() {
      return { args }
    },
    template: '<div class="max-w-[360px]"><CourseCard v-bind="args" /></div>',
  }),
} satisfies Meta<typeof CourseCard>

export default meta
type Story = StoryObj<typeof meta>

export const PublicCourse: Story = {}

export const PrivateCourse: Story = {
  args: {
    course: {
      id: 'c_0003',
      title: '高效掌握：私有课程示例',
      coverUrl: 'https://picsum.photos/seed/c_0003/640/360',
      description: '详情可见，学习需邀请码加入。',
      type: 'PRIVATE',
      status: 'PUBLISHED',
      tags: ['private', 'invite'],
      teacherId: 'u_teacher_002',
      teacherName: '讲师二号',
      updatedAt: new Date().toISOString(),
    },
  },
}

