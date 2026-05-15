import { readJson } from '@/lib/storage'

const LS_TOKEN = 'lp:token'

export type AiAssistantStreamPayload = {
  message: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  context: unknown
  conversationId?: string | null
}

export type AiAssistantStreamMeta = {
  conversationId?: string
  title?: string
  messageId?: string
}

export type AiAssistantStreamDone = AiAssistantStreamMeta & {
  answer?: string
  message?: string
}

export type AiAssistantStreamError = {
  message?: string
  error?: string
}

export type AiAssistantStreamHandlers = {
  onMeta?: (meta: AiAssistantStreamMeta) => void
  onDelta?: (delta: string) => void
  onDone?: (done: AiAssistantStreamDone) => void
  onError?: (error: AiAssistantStreamError) => void
}

function parseMaybeJson(value: string): unknown {
  const trimmed = value.trim()
  if (!trimmed) return ''

  try {
    return JSON.parse(trimmed)
  } catch {
    return trimmed
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function toStringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

function readEventName(rawEvent: string, data: unknown) {
  const record = asRecord(data)
  return toStringValue(record?.event) || toStringValue(record?.type) || rawEvent || 'message'
}

function readDelta(data: unknown) {
  if (typeof data === 'string') return data
  const record = asRecord(data)
  return (
    toStringValue(record?.delta) ||
    toStringValue(record?.content) ||
    toStringValue(record?.text) ||
    toStringValue(record?.message) ||
    ''
  )
}

function readMeta(data: unknown): AiAssistantStreamMeta {
  const record = asRecord(data)
  if (!record) return {}
  return {
    conversationId: toStringValue(record.conversationId) || toStringValue(record.conversation_id),
    title: toStringValue(record.title),
    messageId: toStringValue(record.messageId) || toStringValue(record.message_id),
  }
}

function readError(data: unknown): AiAssistantStreamError {
  if (typeof data === 'string') return { message: data }
  const record = asRecord(data)
  if (!record) return { message: 'AI 流式响应异常' }
  return {
    message: toStringValue(record.message),
    error: toStringValue(record.error),
  }
}

function dispatchSseBlock(block: string, handlers: AiAssistantStreamHandlers) {
  const lines = block.split(/\r?\n/)
  let eventName = 'message'
  const dataLines: string[] = []

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue

    const separatorIndex = line.indexOf(':')
    const field = separatorIndex >= 0 ? line.slice(0, separatorIndex) : line
    const rawValue = separatorIndex >= 0 ? line.slice(separatorIndex + 1) : ''
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue

    if (field === 'event') eventName = value
    if (field === 'data') dataLines.push(value)
  }

  const rawData = dataLines.join('\n')
  if (!rawData) return
  if (rawData === '[DONE]') {
    handlers.onDone?.({})
    return
  }

  const data = parseMaybeJson(rawData)
  const finalEventName = readEventName(eventName, data)

  if (finalEventName === 'meta') {
    handlers.onMeta?.(readMeta(data))
    return
  }

  if (finalEventName === 'delta' || finalEventName === 'message') {
    const delta = readDelta(data)
    if (delta) handlers.onDelta?.(delta)
    return
  }

  if (finalEventName === 'done') {
    handlers.onDone?.({
      ...readMeta(data),
      answer: toStringValue(asRecord(data)?.answer),
      message: toStringValue(asRecord(data)?.message),
    })
    return
  }

  if (finalEventName === 'error') {
    const error = readError(data)
    handlers.onError?.(error)
    throw new Error(error.message || error.error || 'AI 流式响应异常')
  }
}

async function readHttpErrorMessage(response: Response) {
  try {
    const text = await response.text()
    if (!text) return ''
    const data = JSON.parse(text) as { message?: string }
    return data.message || ''
  } catch {
    return ''
  }
}

export async function streamAiAssistantChat(
  payload: AiAssistantStreamPayload,
  handlers: AiAssistantStreamHandlers,
  signal?: AbortSignal,
) {
  const token = readJson<string | null>(LS_TOKEN, null)
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch('/api/ai/assistant/chat/stream', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  })

  if (!response.ok) {
    const message = await readHttpErrorMessage(response)
    throw new Error(message || `AI 流式接口请求失败：${response.status}`)
  }

  if (!response.body) {
    throw new Error('当前浏览器不支持流式响应读取')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split(/\r?\n\r?\n/)
    buffer = blocks.pop() ?? ''

    for (const block of blocks) {
      dispatchSseBlock(block, handlers)
    }
  }

  buffer += decoder.decode()
  if (buffer.trim()) {
    dispatchSseBlock(buffer, handlers)
  }
}
