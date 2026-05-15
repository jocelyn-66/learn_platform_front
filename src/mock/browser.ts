import { setupWorker } from 'msw/browser'
import { handlers } from '@/mock/handlers'
import { ensureSeed } from '@/mock/seed'

const worker = setupWorker(...handlers)

export async function startMockWorker() {
  ensureSeed()
  await worker.start({
    onUnhandledRequest: 'bypass',
    quiet: true,
  })
}

