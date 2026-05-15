import type { Meta, StoryObj } from '@storybook/vue3'
import Header from './Header.vue'
import { useAuthStore } from '@/stores/auth'

const meta = {
  title: 'Components/Header',
  component: Header,
  render: () => ({
    components: { Header },
    template: '<Header />',
  }),
} satisfies Meta<typeof Header>

export default meta
type Story = StoryObj<typeof meta>

export const LoggedOut: Story = {}

export const LoggedIn: Story = {
  render: () => ({
    components: { Header },
    setup() {
      const auth = useAuthStore()
      auth.token = 'mock-token:student1'
      auth.user = { id: 'u_student1', name: '学员一号', roles: ['Student'] }
      localStorage.setItem('lp:token', JSON.stringify(auth.token))
      localStorage.setItem('lp:user', JSON.stringify(auth.user))
      return {}
    },
    template: '<Header />',
  }),
}

