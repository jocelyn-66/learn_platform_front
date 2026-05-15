import type { Meta, StoryObj } from '@storybook/vue3'
import VideoPlayer from './VideoPlayer.vue'

const meta = {
  title: 'Components/VideoPlayer',
  component: VideoPlayer,
  args: {
    title: '示例视频课时',
    src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    loading: false,
  },
  render: (args: any) => ({
    components: { VideoPlayer },
    setup() {
      return { args }
    },
    template: '<div class="max-w-[920px]"><VideoPlayer v-bind="args" /></div>',
  }),
} satisfies Meta<typeof VideoPlayer>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Loading: Story = {
  args: {
    loading: true,
  },
}

