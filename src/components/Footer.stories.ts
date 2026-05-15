import type { Meta, StoryObj } from '@storybook/vue3'
import Footer from './Footer.vue'

const meta = {
  title: 'Components/Footer',
  component: Footer,
  render: () => ({
    components: { Footer },
    template: '<div class="min-h-[240px] flex flex-col justify-end"><Footer /></div>',
  }),
} satisfies Meta<typeof Footer>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

