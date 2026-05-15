import { defineStore } from 'pinia'
import { http } from '@/lib/http'
import { streamAiAssistantChat, type AiAssistantStreamDone, type AiAssistantStreamMeta } from '@/lib/aiStream'
import { readJson, removeKey, writeJson } from '@/lib/storage'

export type AiAssistantRole = 'user' | 'assistant'
export type AiAssistantMessageStatus = 'sent' | 'pending' | 'streaming' | 'fallback' | 'error' | 'stopped'
export type AiAssistantHistorySource = 'backend' | 'local'

export type AiAssistantMessage = {
  id: string
  role: AiAssistantRole
  content: string
  createdAt: string
  status: AiAssistantMessageStatus
}

export type AiAssistantConversation = {
  id: string
  title: string
  messages: AiAssistantMessage[]
  createdAt: string
  updatedAt: string
  contextLabel?: string
  backendConversationId?: string | null
}

export type AiAssistantConversationSummary = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  contextLabel?: string
  messageCount: number
  lastMessagePreview: string
}

export type AiAssistantContext = {
  route: {
    name?: string
    path: string
    fullPath: string
  }
  course?: {
    id: string
    title: string
    description?: string
    about?: string
    teacherName?: string
    tags?: string[]
    totalLessons?: number
    outline?: Array<{
      title: string
      lessons: Array<{
        id: string
        title: string
        type: string
        docSubType?: string
      }>
    }>
  }
  lesson?: {
    id: string
    title: string
    type: string
    docSubType?: string
    durationSec?: number
    docMarkdown?: string
  }
  assignment?: {
    id: string
    title: string
    description?: string
    deadline?: string
    questionCount?: number
    status?: string
    questions?: Array<{
      id: string
      type: string
      content: string
      options?: string[]
      order: number
    }>
  }
}

type Position = {
  x: number
  y: number
}

type PanelSize = {
  width: number
  height: number
}

type ApiEnvelope<T> = {
  code?: number
  message?: string
  data?: T
}

type BackendConversation = {
  id?: string
  conversationId?: string
  conversation_id?: string
  title?: string
  createdAt?: string
  created_at?: string
  updatedAt?: string
  updated_at?: string
  contextLabel?: string
  context_label?: string
  messages?: BackendMessage[]
  messageCount?: number
  lastMessagePreview?: string
}

type BackendMessage = {
  id?: string
  messageId?: string
  role?: AiAssistantRole
  content?: string
  createdAt?: string
  created_at?: string
  status?: AiAssistantMessageStatus
}

const LS_PREFIX = 'lp:ai-assistant'
const DEFAULT_PANEL_SIZE: PanelSize = { width: 390, height: 560 }
const MAX_CONVERSATIONS = 30
const MAX_MESSAGES_PER_CONVERSATION = 80

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

function messagesKey(userId: string) {
  return `${LS_PREFIX}:messages:${userId}`
}

function legacyConversationKey(userId: string) {
  return `${LS_PREFIX}:conversation:${userId}`
}

function conversationsKey(userId: string) {
  return `${LS_PREFIX}:conversations:${userId}`
}

function activeConversationKey(userId: string) {
  return `${LS_PREFIX}:active-conversation:${userId}`
}

function positionKey(userId: string) {
  return `${LS_PREFIX}:position:${userId}`
}

function panelSizeKey(userId: string) {
  return `${LS_PREFIX}:panel-size:${userId}`
}

function defaultGreeting(userName?: string): AiAssistantMessage {
  return {
    id: uid('ai'),
    role: 'assistant',
    content: `你好${userName ? `，${userName}` : ''}。我是你的 AI 答疑助手，可以结合当前学习上下文回答课程、课时和作业问题。`,
    createdAt: new Date().toISOString(),
    status: 'sent',
  }
}

function fallbackAnswer() {
  return 'AI 答疑暂时失败。我已经保留了你的问题，请稍后再试。'
}

function emptyTitle() {
  return '新的答疑会话'
}

function titleFromMessage(content: string) {
  const normalized = content.replace(/\s+/g, ' ').trim()
  if (!normalized) return emptyTitle()
  return normalized.length > 20 ? `${normalized.slice(0, 20)}...` : normalized
}

function previewFromMessage(message?: AiAssistantMessage) {
  if (!message) return '暂无消息'
  const text = message.content.replace(/\s+/g, ' ').trim()
  if (!text) return message.status === 'streaming' ? '正在生成...' : '暂无消息'
  return text.length > 42 ? `${text.slice(0, 42)}...` : text
}

function sortByUpdatedAt(conversations: AiAssistantConversation[]) {
  return [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}

function unwrapData<T>(value: ApiEnvelope<T> | T): T {
  if (value && typeof value === 'object' && 'data' in value) {
    return (value as ApiEnvelope<T>).data as T
  }
  return value as T
}

function extractList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[]
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (Array.isArray(record.list)) return record.list as T[]
    if (Array.isArray(record.items)) return record.items as T[]
    if (Array.isArray(record.conversations)) return record.conversations as T[]
    if (Array.isArray(record.messages)) return record.messages as T[]
  }
  return []
}

function createConversationRecord(userName?: string, contextLabel?: string): AiAssistantConversation {
  const now = new Date().toISOString()
  return {
    id: uid('conv'),
    title: emptyTitle(),
    messages: [defaultGreeting(userName)],
    createdAt: now,
    updatedAt: now,
    contextLabel,
    backendConversationId: null,
  }
}

function normalizeMessage(item: AiAssistantMessage | BackendMessage): AiAssistantMessage {
  const now = new Date().toISOString()
  return {
    id: item.id || ('messageId' in item ? item.messageId : undefined) || uid('msg'),
    role: item.role === 'user' ? 'user' : 'assistant',
    content: item.content || '',
    createdAt: item.createdAt || ('created_at' in item ? item.created_at : undefined) || now,
    status: item.status || 'sent',
  }
}

function normalizeConversation(item: AiAssistantConversation): AiAssistantConversation {
  const now = new Date().toISOString()
  return {
    id: item.id || uid('conv'),
    title: item.title || emptyTitle(),
    messages: Array.isArray(item.messages) ? item.messages.map(normalizeMessage).slice(-MAX_MESSAGES_PER_CONVERSATION) : [],
    createdAt: item.createdAt || now,
    updatedAt: item.updatedAt || item.createdAt || now,
    contextLabel: item.contextLabel,
    backendConversationId: item.backendConversationId ?? null,
  }
}

function mapBackendConversation(item: BackendConversation, cached?: AiAssistantConversation): AiAssistantConversation {
  const now = new Date().toISOString()
  const backendId = item.id || item.conversationId || item.conversation_id || cached?.backendConversationId || cached?.id || uid('conv')
  const backendMessages = Array.isArray(item.messages) ? item.messages.map(normalizeMessage) : null
  const cachedMessages = cached?.messages?.length ? cached.messages : []

  return {
    id: backendId,
    title: item.title || cached?.title || emptyTitle(),
    messages: (backendMessages ?? cachedMessages).slice(-MAX_MESSAGES_PER_CONVERSATION),
    createdAt: item.createdAt || item.created_at || cached?.createdAt || now,
    updatedAt: item.updatedAt || item.updated_at || cached?.updatedAt || now,
    contextLabel: item.contextLabel || item.context_label || cached?.contextLabel,
    backendConversationId: backendId,
  }
}

export const useAiAssistantStore = defineStore('aiAssistant', {
  state: () => ({
    open: false,
    sending: false,
    conversationsLoading: false,
    messagesLoading: false,
    historySource: 'local' as AiAssistantHistorySource,
    activeUserId: null as string | null,
    activeConversationId: null as string | null,
    conversations: [] as AiAssistantConversation[],
    position: { x: 0, y: 0 } as Position,
    panelSize: { ...DEFAULT_PANEL_SIZE } as PanelSize,
    streamController: null as AbortController | null,
    streamingMessageId: null as string | null,
  }),
  getters: {
    currentConversation(state): AiAssistantConversation | null {
      return state.conversations.find((item) => item.id === state.activeConversationId) ?? null
    },
    messages(): AiAssistantMessage[] {
      return this.currentConversation?.messages ?? []
    },
    conversationSummaries(state): AiAssistantConversationSummary[] {
      return sortByUpdatedAt(state.conversations).map((conversation) => {
        const visibleMessages = conversation.messages.filter((message) => message.status !== 'pending')
        const lastMessage = visibleMessages[visibleMessages.length - 1]
        return {
          id: conversation.id,
          title: conversation.title,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
          contextLabel: conversation.contextLabel,
          messageCount: conversation.messages.length,
          lastMessagePreview: previewFromMessage(lastMessage),
        }
      })
    },
    lastMessages(): Array<{ role: AiAssistantRole; content: string }> {
      return this.messages
        .filter((message) => message.status !== 'pending' && message.status !== 'streaming')
        .slice(-12)
        .map((message) => ({
          role: message.role,
          content: message.content,
        }))
    },
  },
  actions: {
    initForUser(userId: string, userName?: string) {
      if (this.activeUserId === userId && this.conversations.length > 0) {
        if (this.historySource !== 'backend' && !this.conversationsLoading) {
          void this.syncConversationsFromBackend(userName)
        }
        return
      }

      this.activeUserId = userId
      this.historySource = 'local'
      this.position = readJson<Position>(positionKey(userId), {
        x: Math.max(16, window.innerWidth - 96),
        y: Math.max(96, window.innerHeight - 144),
      })
      this.panelSize = readJson<PanelSize>(panelSizeKey(userId), DEFAULT_PANEL_SIZE)

      const saved = readJson<AiAssistantConversation[]>(conversationsKey(userId), [])
      this.conversations = Array.isArray(saved) ? saved.map(normalizeConversation) : []

      if (this.conversations.length === 0) {
        const legacyMessages = readJson<AiAssistantMessage[]>(messagesKey(userId), [])
        if (legacyMessages.length > 0) {
          const now = new Date().toISOString()
          this.conversations = [
            {
              id: uid('conv'),
              title: '历史答疑会话',
              messages: legacyMessages.map(normalizeMessage).slice(-MAX_MESSAGES_PER_CONVERSATION),
              createdAt: legacyMessages[0]?.createdAt ?? now,
              updatedAt: legacyMessages[legacyMessages.length - 1]?.createdAt ?? now,
              backendConversationId: readJson<string | null>(legacyConversationKey(userId), null),
            },
          ]
          removeKey(messagesKey(userId))
          removeKey(legacyConversationKey(userId))
        }
      }

      if (this.conversations.length === 0) {
        this.conversations = [createConversationRecord(userName)]
      }

      const savedActiveId = readJson<string | null>(activeConversationKey(userId), null)
      const activeExists = savedActiveId && this.conversations.some((item) => item.id === savedActiveId)
      this.activeConversationId = activeExists ? savedActiveId : sortByUpdatedAt(this.conversations)[0]?.id ?? null
      this.persistConversations()
      this.persistActiveConversation()
      void this.syncConversationsFromBackend(userName)
    },
    persistConversations() {
      if (!this.activeUserId) return
      const normalized = sortByUpdatedAt(this.conversations)
        .slice(0, MAX_CONVERSATIONS)
        .map((conversation) => ({
          ...conversation,
          messages: conversation.messages.slice(-MAX_MESSAGES_PER_CONVERSATION),
        }))
      this.conversations = normalized
      if (this.activeConversationId && !normalized.some((item) => item.id === this.activeConversationId)) {
        this.activeConversationId = normalized[0]?.id ?? null
      }
      writeJson(conversationsKey(this.activeUserId), normalized)
    },
    persistActiveConversation() {
      if (!this.activeUserId) return
      writeJson(activeConversationKey(this.activeUserId), this.activeConversationId)
    },
    updateConversation(
      conversationId: string,
      updater: (conversation: AiAssistantConversation) => AiAssistantConversation,
    ) {
      this.conversations = this.conversations.map((conversation) =>
        conversation.id === conversationId ? updater(conversation) : conversation,
      )
      this.persistConversations()
    },
    updateCurrentConversation(updater: (conversation: AiAssistantConversation) => AiAssistantConversation) {
      if (!this.activeConversationId) return
      this.updateConversation(this.activeConversationId, updater)
    },
    replaceMessage(conversationId: string, message: AiAssistantMessage) {
      this.updateConversation(conversationId, (conversation) => ({
        ...conversation,
        messages: conversation.messages.map((item) => (item.id === message.id ? { ...message } : item)),
        updatedAt: new Date().toISOString(),
      }))
    },
    setPosition(position: Position) {
      this.position = position
      if (!this.activeUserId) return
      writeJson(positionKey(this.activeUserId), position)
    },
    setPanelSize(size: PanelSize) {
      this.panelSize = size
      if (!this.activeUserId) return
      writeJson(panelSizeKey(this.activeUserId), size)
    },
    setOpen(open: boolean) {
      this.open = open
    },
    toggleOpen() {
      this.open = !this.open
    },
    async syncConversationsFromBackend(userName?: string) {
      if (!this.activeUserId || this.conversationsLoading) return

      this.conversationsLoading = true
      try {
        const res = await http.get('/ai/assistant/conversations')
        const data = unwrapData<unknown>(res.data)
        const list = extractList<BackendConversation>(data)
        const cached = this.conversations

        if (list.length > 0) {
          const mapped = list.map((item) => {
            const backendId = item.id || item.conversationId || item.conversation_id
            const hit = cached.find((conversation) => conversation.backendConversationId === backendId || conversation.id === backendId)
            return mapBackendConversation(item, hit)
          })
          const unsyncedLocal = cached.filter((conversation) => {
            if (conversation.backendConversationId) return false
            const hasUserContent = conversation.messages.some((message) => message.role === 'user')
            return hasUserContent || conversation.id === this.activeConversationId
          })
          this.conversations = [
            ...unsyncedLocal,
            ...mapped.filter((conversation) => !unsyncedLocal.some((local) => local.id === conversation.id)),
          ]
        } else if (this.conversations.length === 0) {
          this.conversations = [createConversationRecord(userName)]
        }

        this.historySource = 'backend'
        const savedActiveId = readJson<string | null>(activeConversationKey(this.activeUserId), null)
        const activeExists = savedActiveId && this.conversations.some((item) => item.id === savedActiveId)
        this.activeConversationId = activeExists ? savedActiveId : sortByUpdatedAt(this.conversations)[0]?.id ?? null
        this.persistConversations()
        this.persistActiveConversation()

        if (this.activeConversationId) {
          void this.loadConversationMessages(this.activeConversationId, userName)
        }
      } catch {
        this.historySource = 'local'
      } finally {
        this.conversationsLoading = false
      }
    },
    async loadConversationMessages(conversationId: string, userName?: string) {
      const conversation = this.conversations.find((item) => item.id === conversationId)
      const backendConversationId = conversation?.backendConversationId
      if (!backendConversationId || this.messagesLoading) return

      this.messagesLoading = true
      try {
        const res = await http.get(`/ai/assistant/conversations/${backendConversationId}/messages`)
        const data = unwrapData<unknown>(res.data)
        const messages = extractList<BackendMessage>(data).map(normalizeMessage)
        this.updateConversation(conversationId, (item) => ({
          ...item,
          messages: messages.length > 0 ? messages.slice(-MAX_MESSAGES_PER_CONVERSATION) : [defaultGreeting(userName)],
          updatedAt: messages[messages.length - 1]?.createdAt ?? item.updatedAt,
        }))
      } catch {
        this.historySource = 'local'
      } finally {
        this.messagesLoading = false
      }
    },
    createConversation(userName?: string, contextLabel?: string) {
      const conversation = createConversationRecord(userName, contextLabel)
      this.conversations = [conversation, ...this.conversations]
      this.activeConversationId = conversation.id
      this.persistConversations()
      this.persistActiveConversation()

      return conversation.id
    },
    async createBackendConversation(conversationId: string, userName?: string, contextLabel?: string) {
      try {
        const res = await http.post('/ai/assistant/conversations', {
          title: emptyTitle(),
          contextLabel,
        })
        const data = unwrapData<BackendConversation>(res.data)
        const mapped = mapBackendConversation(data, this.conversations.find((item) => item.id === conversationId))
        this.updateConversation(conversationId, (conversation) => ({
          ...conversation,
          id: mapped.id,
          title: mapped.title || conversation.title,
          contextLabel: mapped.contextLabel || conversation.contextLabel,
          backendConversationId: mapped.backendConversationId,
          messages: conversation.messages.length > 0 ? conversation.messages : [defaultGreeting(userName)],
        }))
        this.activeConversationId = mapped.id
        this.persistActiveConversation()
      } catch {
        this.historySource = 'local'
      }
    },
    switchConversation(conversationId: string) {
      if (!this.conversations.some((conversation) => conversation.id === conversationId)) return
      this.activeConversationId = conversationId
      this.persistActiveConversation()
      void this.loadConversationMessages(conversationId)
    },
    deleteConversation(conversationId: string, userName?: string) {
      const target = this.conversations.find((conversation) => conversation.id === conversationId)
      const wasActive = this.activeConversationId === conversationId
      this.conversations = this.conversations.filter((conversation) => conversation.id !== conversationId)

      if (this.conversations.length === 0) {
        const conversation = createConversationRecord(userName)
        this.conversations = [conversation]
        this.activeConversationId = conversation.id
      } else if (wasActive) {
        this.activeConversationId = sortByUpdatedAt(this.conversations)[0]?.id ?? null
      }

      this.persistConversations()
      this.persistActiveConversation()

      if (target?.backendConversationId) {
        void http.delete(`/ai/assistant/conversations/${target.backendConversationId}`).catch(() => {
          this.historySource = 'local'
        })
      }
    },
    clearCurrentConversation(userName?: string) {
      if (!this.activeConversationId) {
        this.createConversation(userName)
        return
      }
      const now = new Date().toISOString()
      this.updateCurrentConversation((conversation) => ({
        ...conversation,
        title: emptyTitle(),
        messages: [defaultGreeting(userName)],
        updatedAt: now,
        backendConversationId: this.historySource === 'backend' ? conversation.backendConversationId : null,
      }))
    },
    stopStreaming() {
      this.streamController?.abort()
    },
    async sendMessage(payload: {
      userId: string
      userName?: string
      message: string
      context: AiAssistantContext
      contextLabel?: string
    }) {
      const content = payload.message.trim()
      if (!content || this.sending) return

      this.initForUser(payload.userId, payload.userName)
      if (!this.activeConversationId) {
        this.createConversation(payload.userName, payload.contextLabel)
      }
      const targetConversationId = this.activeConversationId
      if (!targetConversationId) return

      const userMessage: AiAssistantMessage = {
        id: uid('user'),
        role: 'user',
        content,
        createdAt: new Date().toISOString(),
        status: 'sent',
      }
      const assistantMessage: AiAssistantMessage = {
        id: uid('ai'),
        role: 'assistant',
        content: '',
        createdAt: new Date().toISOString(),
        status: 'streaming',
      }
      const now = new Date().toISOString()
      const activeBeforeSend = this.conversations.find((conversation) => conversation.id === targetConversationId)
      const shouldRename =
        !activeBeforeSend ||
        activeBeforeSend.title === emptyTitle() ||
        activeBeforeSend.messages.filter((message) => message.role === 'user').length === 0

      this.updateConversation(targetConversationId, (conversation) => ({
        ...conversation,
        title: shouldRename ? titleFromMessage(content) : conversation.title,
        contextLabel: payload.contextLabel ?? conversation.contextLabel,
        messages: [...conversation.messages, userMessage, assistantMessage].slice(-MAX_MESSAGES_PER_CONVERSATION),
        updatedAt: now,
      }))

      const messagesForApi =
        this.conversations
          .find((conversation) => conversation.id === targetConversationId)
          ?.messages.filter((message) => message.status !== 'pending' && message.status !== 'streaming')
          .slice(-12)
          .map((message) => ({ role: message.role, content: message.content })) ?? []

      const controller = new AbortController()
      this.streamController = controller
      this.streamingMessageId = assistantMessage.id
      this.sending = true
      let streamedContent = ''
      let streamErrorMessage = ''

      const applyMeta = (meta: AiAssistantStreamMeta | AiAssistantStreamDone) => {
        if (!meta.conversationId && !meta.title) return
        this.updateConversation(targetConversationId, (conversation) => ({
          ...conversation,
          title: meta.title || conversation.title,
          backendConversationId: meta.conversationId || conversation.backendConversationId,
        }))
        if (meta.conversationId) this.historySource = 'backend'
      }

      try {
        const backendConversationId = activeBeforeSend?.backendConversationId ?? null
        await streamAiAssistantChat(
          {
            message: content,
            messages: messagesForApi,
            context: payload.context,
            conversationId: backendConversationId,
          },
          {
            onMeta: applyMeta,
            onDelta: (delta) => {
              streamedContent += delta
              assistantMessage.content = streamedContent
              assistantMessage.status = 'streaming'
              this.replaceMessage(targetConversationId, assistantMessage)
            },
            onDone: (done) => {
              applyMeta(done)
              const finalAnswer = done.answer || done.message
              if (!streamedContent && finalAnswer) {
                streamedContent = finalAnswer
                assistantMessage.content = finalAnswer
              }
            },
            onError: (error) => {
              streamErrorMessage = error.message || error.error || ''
              throw new Error(error.message || error.error || 'AI 流式响应异常')
            },
          },
          controller.signal,
        )

        assistantMessage.content = streamedContent || '我暂时没有生成有效回答，请换个问法再试一次。'
        assistantMessage.status = 'sent'
      } catch (error) {
        const aborted = error instanceof DOMException ? error.name === 'AbortError' : controller.signal.aborted
        if (aborted) {
          assistantMessage.content = streamedContent || '已停止生成。'
          assistantMessage.status = 'stopped'
        } else {
          assistantMessage.content = streamErrorMessage ? `AI 答疑生成失败：${streamErrorMessage}` : fallbackAnswer()
          assistantMessage.status = 'fallback'
          this.historySource = 'local'
        }
      } finally {
        this.replaceMessage(targetConversationId, assistantMessage)
        this.sending = false
        this.streamController = null
        this.streamingMessageId = null
      }
    },
  },
})
