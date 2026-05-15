import type { Meta, StoryObj } from '@storybook/vue3'
import ProgressRing from './ProgressRing.vue'

const meta = {
  title: 'Components/ProgressRing',
  component: ProgressRing,
  args: {
    value: 62,
    label: '当前课时',
  },
  render: (args: any) => ({
    components: { ProgressRing },
    setup() {
      return { args }
    },
    template: '<div class="app-card inline-flex p-6"><ProgressRing v-bind="args" /></div>',
  }),
} satisfies Meta<typeof ProgressRing>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Complete: Story = {
  args: {
    value: 100,
    label: '完成',
  },
}

