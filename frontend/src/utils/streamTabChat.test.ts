import { describe, expect, it, vi } from 'vitest'
import { streamTabChatMessage } from './streamTabChat'

describe('streamTabChatMessage word-by-word animation', () => {
  it('parses SSE tokens and animates progress incrementally word by word', async () => {
    const encoder = new TextEncoder()
    const chunks = [
      'event: token\ndata: {"text":"Hello "}\n\n',
      'event: token\ndata: {"text":"cosmic seeker, "}\n\n',
      'event: token\ndata: {"text":"your path opens."}\n\n',
      'event: done\ndata: {"response":"Hello cosmic seeker, your path opens.","prediction_requests_used":1}\n\n',
    ]

    let idx = 0
    const mockStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (idx < chunks.length) {
          controller.enqueue(encoder.encode(chunks[idx++]))
        } else {
          controller.close()
        }
      },
    })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(mockStream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      })
    )

    const progressFrames: string[] = []
    const result = await streamTabChatMessage({
      apiBaseUrl: 'http://localhost:8000',
      body: { session_id: 's1', tab: 'overview', message: 'Hi', is_initial: false },
      onProgress: (text) => progressFrames.push(text),
    })

    expect(result.response).toBe('Hello cosmic seeker, your path opens.')
    expect(result.prediction_requests_used).toBe(1)
    expect(progressFrames.length).toBeGreaterThanOrEqual(4)
    expect(progressFrames[progressFrames.length - 1]).toBe('Hello cosmic seeker, your path opens.')
    fetchSpy.mockRestore()
  })
})
