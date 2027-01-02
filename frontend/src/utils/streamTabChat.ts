import { authenticatedFetch } from './apiClient'

export interface StreamTabChatOptions {
  apiBaseUrl: string
  body: Record<string, unknown>
  onProgress: (revealedText: string) => void
  signal?: AbortSignal
}

export interface StreamTabChatResult {
  response: string
  session_count?: number
  prediction_requests_used?: number
  structured?: any
}

/**
 * Splits incoming text chunks into smooth word units and drips them onto the UI
 * one word at a time (ChatGPT-style typing animation), draining faster only if
 * a large backlog builds up from cached or fallback responses.
 */
function createWordTypewriter(
  onProgress: (text: string) => void,
  signal?: AbortSignal
) {
  let pending = ''
  let revealed = ''
  let streamEnded = false
  let timerId: number | null = null
  let resolveDrain: (() => void) | null = null

  const finishIfDrained = () => {
    if (streamEnded && pending.length === 0) {
      if (timerId !== null) {
        globalThis.clearInterval(timerId)
        timerId = null
      }
      if (resolveDrain) {
        const done = resolveDrain
        resolveDrain = null
        done()
      }
    }
  }

  const popNextWords = (count: number): string => {
    let out = ''
    for (let i = 0; i < count && pending.length > 0; i += 1) {
      // Match leading whitespace + next word + single trailing space if present
      const match = pending.match(/^(\s*\S+(?:[ \t]+)?)/)
      if (match) {
        const token = match[1]
        // Hold trailing incomplete word if stream hasn't ended and no trailing whitespace yet
        if (!streamEnded && token.length === pending.length && !/\s$/.test(token)) {
          break
        }
        out += token
        pending = pending.slice(token.length)
      } else {
        out += pending
        pending = ''
        break
      }
    }
    return out
  }

  const step = () => {
    if (signal?.aborted) {
      pending = ''
      streamEnded = true
      finishIfDrained()
      return
    }
    if (pending.length === 0) {
      finishIfDrained()
      return
    }

    const approxQueuedWords = pending.split(/\s+/).length
    let wordsPerTick = 1
    if (approxQueuedWords > 160) wordsPerTick = 4
    else if (approxQueuedWords > 90) wordsPerTick = 3
    else if (approxQueuedWords > 45) wordsPerTick = 2

    const nextChunk = popNextWords(wordsPerTick)
    if (nextChunk) {
      revealed += nextChunk
      onProgress(revealed)
    } else if (streamEnded && pending.length > 0) {
      revealed += pending
      pending = ''
      onProgress(revealed)
    }

    finishIfDrained()
  }

  const ensureTimer = () => {
    if (timerId === null) {
      timerId = globalThis.setInterval(step, 26)
    }
  }

  return {
    push(chunk: string) {
      if (!chunk || signal?.aborted) return
      pending += chunk
      ensureTimer()
    },
    end(finalFullText?: string): Promise<void> {
      if (finalFullText && finalFullText.length > revealed.length + pending.length) {
        const combinedLen = revealed.length + pending.length
        pending += finalFullText.slice(combinedLen)
      }
      streamEnded = true
      if (pending.length === 0) {
        finishIfDrained()
        return Promise.resolve()
      }
      ensureTimer()
      return new Promise<void>((resolve) => {
        resolveDrain = resolve
      })
    },
    cancel() {
      pending = ''
      streamEnded = true
      if (timerId !== null) {
        globalThis.clearInterval(timerId)
        timerId = null
      }
      if (resolveDrain) {
        const done = resolveDrain
        resolveDrain = null
        done()
      }
    },
  }
}

export async function streamTabChatMessage({
  apiBaseUrl,
  body,
  onProgress,
  signal,
}: StreamTabChatOptions): Promise<StreamTabChatResult> {
  const typewriter = createWordTypewriter(onProgress, signal)

  try {
    let res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })

    // Backward-compatible fallback if streaming route is unavailable
    if (res.status === 404 || res.status === 405) {
      res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      })
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}))
      throw new Error(errData.detail || 'Failed to send message')
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    if (!contentType.includes('text/event-stream') || !res.body) {
      const data = (await res.json()) as StreamTabChatResult
      const text = String(data.response || '')
      if (text) {
        typewriter.push(text)
      }
      await typewriter.end(text)
      return data
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let donePayload: StreamTabChatResult | null = null
    let accumulated = ''

    const processEventBlock = (rawBlock: string) => {
      const lines = rawBlock.split(/\r?\n/)
      let eventName = 'message'
      const dataLines: string[] = []
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart())
        }
      }
      if (dataLines.length === 0) return
      const payloadStr = dataLines.join('\n')
      let parsed: any
      try {
        parsed = JSON.parse(payloadStr)
      } catch {
        return
      }

      if (eventName === 'token' && typeof parsed?.text === 'string') {
        accumulated += parsed.text
        typewriter.push(parsed.text)
      } else if (eventName === 'done') {
        donePayload = parsed as StreamTabChatResult
      } else if (eventName === 'error') {
        throw new Error(parsed?.detail || 'Streaming error occurred')
      }
    }

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() || ''
      for (const block of blocks) {
        if (block.trim()) processEventBlock(block)
      }
    }

    if (buffer.trim()) {
      processEventBlock(buffer)
    }

    const resolvedDone = donePayload as StreamTabChatResult | null
    const finalText = String(resolvedDone?.response ?? accumulated)
    await typewriter.end(finalText)

    return (
      resolvedDone || {
        response: finalText,
      }
    )
  } catch (err) {
    typewriter.cancel()
    throw err
  }
}

export function upsertStreamingAssistantMessage<
  T extends { id?: string; sender?: 'user' | 'assistant'; role?: 'user' | 'assistant'; text?: string; content?: string; isStreaming?: boolean }
>(prev: T[], streamId: string, text: string, isStreaming: boolean): T[] {
  const nextMsg = {
    id: streamId,
    sender: 'assistant',
    role: 'assistant',
    content: text,
    text,
    isStreaming,
  } as T
  const idx = prev.findIndex((m) => m.id === streamId)
  if (idx >= 0) {
    const copy = [...prev]
    copy[idx] = nextMsg
    return copy
  }
  return [...prev, nextMsg]
}
