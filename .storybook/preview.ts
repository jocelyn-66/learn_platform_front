import type { Preview } from '@storybook/vue3'
import { setup } from '@storybook/vue3'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import '../src/style.css'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/courses', component: { template: '<div />' } },
    { path: '/search', component: { template: '<div />' } },
    { path: '/user/learning', component: { template: '<div />' } },
    { path: '/user/profile', component: { template: '<div />' } },
    { path: '/user/security', component: { template: '<div />' } },
    { path: '/user/notifications', component: { template: '<div />' } },
    { path: '/teacher/dashboard', component: { template: '<div />' } },
    { path: '/teacher/courses', component: { template: '<div />' } },
    { path: '/admin/dashboard', component: { template: '<div />' } },
    { path: '/admin/users', component: { template: '<div />' } },
    { path: '/admin/courses', component: { template: '<div />' } },
    { path: '/login', component: { template: '<div />' } },
  ],
})

setup((app) => {
  app.use(createPinia())
  app.use(router)
})

void router.push('/')
void router.isReady()

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
  },
}

export default preview

