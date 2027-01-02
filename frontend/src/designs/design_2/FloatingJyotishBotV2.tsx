import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { useAuth } from '../../context/AuthContext'
import { getChatLimitForTier } from '../../config/subscriptionConfig'
import { getCurrentTier, getRemainingChats, incrementChatCount } from '../../utils/subscriptionManager'
import PredictionFeedbackCard from '../../components/chat/PredictionFeedbackCard'
import { TAB_SUGGESTIONS, type Message } from '../../components/dashboard/TabChat'
import type { TabType } from '../../components/dashboard/TabNavigation'

interface FloatingJyotishBotV2Props {
  tab?: TabType
  tabName?: string
  sessionId?: string
  userId?: string
  birthData?: any
  messages: Message[]
  onSendMessage: (text: string) => void
  loading: boolean
  onOpenPricing?: () => void
}

const BOT_POS_STORAGE_KEY = 'd2_floating_bot_pos'

function readSavedBotPos(): { right: number; bottom: number } | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(BOT_POS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (typeof parsed?.right === 'number' && typeof parsed?.bottom === 'number') {
      return clampBotCoords(parsed.right, parsed.bottom, 56, 56)
    }
  } catch {
    // Ignore storage read failures
  }
  return null
}

function clampBotCoords(
  right: number,
  bottom: number,
  elWidth: number,
  elHeight: number,
  margin = 12
): { right: number; bottom: number } {
  if (typeof window === 'undefined') return { right, bottom }
  const maxRight = Math.max(margin, window.innerWidth - elWidth - margin)
  const maxBottom = Math.max(margin, window.innerHeight - elHeight - margin)
  return {
    right: Math.min(Math.max(right, margin), maxRight),
    bottom: Math.min(Math.max(bottom, margin), maxBottom),
  }
}

export default function FloatingJyotishBotV2({
  tab = 'overview',
  tabName,
  sessionId,
  userId,
  birthData,
  messages,
  onSendMessage,
  loading,
  onOpenPricing,
}: FloatingJyotishBotV2Props) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [input, setInput] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [isMaximized, setIsMaximized] = useState(false)
  const [showPromptBubble, setShowPromptBubble] = useState(true)
  const [dragPos, setDragPos] = useState<{ right: number; bottom: number } | null>(() => readSavedBotPos())
  const [isDragging, setIsDragging] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const circleBtnRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const wasDraggedRef = useRef(false)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
    }
  }, [])

  useEffect(() => {
    if (!dragPos) return
    const handleResize = () => {
      const targetEl = isOpen && !isMaximized ? dialogRef.current : circleBtnRef.current
      const w = targetEl?.offsetWidth || (isOpen ? 400 : 56)
      const h = targetEl?.offsetHeight || (isOpen ? 490 : 56)
      setDragPos((prev) => (prev ? clampBotCoords(prev.right, prev.bottom, w, h) : null))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [dragPos !== null, isOpen, isMaximized])

  const startPointerDrag = (
    e: React.PointerEvent,
    measureEl: HTMLElement | null
  ) => {
    if (e.button !== 0 || isMaximized || !measureEl) return
    const target = e.target as HTMLElement
    // Do not intercept clicks on inner action buttons inside dialog header or bubble dismiss
    if (target.closest('button[data-no-drag="true"]')) return

    const rect = measureEl.getBoundingClientRect()
    const startX = e.clientX
    const startY = e.clientY
    const startRight = window.innerWidth - rect.right
    const startBottom = window.innerHeight - rect.bottom
    const elWidth = rect.width
    const elHeight = rect.height
    let movedBeyondThreshold = false

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX
      const dy = moveEvent.clientY - startY
      if (!movedBeyondThreshold && Math.hypot(dx, dy) > 5) {
        movedBeyondThreshold = true
        wasDraggedRef.current = true
        setIsDragging(true)
      }
      if (!movedBeyondThreshold) return
      const next = clampBotCoords(startRight - dx, startBottom - dy, elWidth, elHeight)
      setDragPos(next)
      try {
        window.sessionStorage.setItem(BOT_POS_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Ignore quota errors
      }
    }

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', cleanup)
      window.removeEventListener('pointercancel', cleanup)
      dragCleanupRef.current = null
      setIsDragging(false)
      if (movedBeyondThreshold) {
        window.setTimeout(() => {
          wasDraggedRef.current = false
        }, 60)
      }
    }

    dragCleanupRef.current?.()
    dragCleanupRef.current = cleanup
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', cleanup)
    window.addEventListener('pointercancel', cleanup)
  }

  const currentTier = getCurrentTier()
  const isExemptFromGating = tab === 'doshas' || tab === 'matching'
  const remaining =
    currentTier === 'free'
      ? Math.max(0, 3 - (user?.predictionRequestsUsed || 0))
      : getRemainingChats(currentTier)
  const totalLimit = currentTier === 'free' ? 3 : getChatLimitForTier(currentTier)
  const limitReached = !isExemptFromGating && remaining <= 0
  const activeTabName = tabName || tab.charAt(0).toUpperCase() + tab.slice(1)

  useEffect(() => {
    if (!showPromptBubble) return
    const timer = window.setTimeout(() => {
      setShowPromptBubble(false)
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [showPromptBubble])

  const hasStreamingMessage = messages.some((m) => m.isStreaming)

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: hasStreamingMessage ? 'auto' : 'smooth' })
    }
  }, [messages, loading, isOpen, hasStreamingMessage])

  const getSuggestions = () => {
    const lowerName = (tabName || '').toLowerCase()
    const lowerTab = (tab || 'overview').toLowerCase()
    const specificKeys = [
      'mother',
      'siblings',
      'boss',
      'father',
      'spouse',
      'children',
      'friends',
      'mentors',
      'inlaws',
      'kala_vidya',
    ]
    for (const key of specificKeys) {
      if (lowerName.includes(key) && TAB_SUGGESTIONS[key]) {
        return TAB_SUGGESTIONS[key]
      }
    }
    if (TAB_SUGGESTIONS[lowerTab]) {
      return TAB_SUGGESTIONS[lowerTab]
    }
    return TAB_SUGGESTIONS.overview
  }

  const suggestions = getSuggestions().slice(0, 3)

  const submitText = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    if (limitReached) {
      onOpenPricing?.()
      return
    }
    if (currentTier !== 'free') {
      incrementChatCount()
    }
    onSendMessage(trimmed)
    setInput('')
  }

  const openCompactPopup = () => {
    if (wasDraggedRef.current) {
      wasDraggedRef.current = false
      return
    }
    setIsMaximized(false)
    setIsOpen(true)
  }

  const resolvedDialogCoords =
    dragPos && !isMaximized
      ? clampBotCoords(
          dragPos.right,
          dragPos.bottom,
          typeof window !== 'undefined' ? Math.min(400, window.innerWidth - 32) : 400,
          typeof window !== 'undefined' ? Math.min(490, Math.round(window.innerHeight * 0.75)) : 490
        )
      : null

  const resetBotPosition = () => {
    setDragPos(null)
    try {
      window.sessionStorage.removeItem(BOT_POS_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }

  const portalContent = (
    <div className="d2-studio">
      {/* Circular Floating Bot Popup ("Hare Krishna 🙏" auto-hides after 5s) */}
      {!isOpen && (
        <div
          className={`fixed z-40 flex flex-col items-end sm:flex-row sm:items-center gap-2 sm:gap-2.5 ${
            dragPos ? '' : 'bottom-20 right-4 lg:bottom-6 lg:right-6'
          }`}
          style={
            dragPos
              ? {
                  right: `${dragPos.right}px`,
                  bottom: `${dragPos.bottom}px`,
                }
              : undefined
          }
        >
          {showPromptBubble && (
            <div
              className="flex items-center gap-2 pl-3 pr-2 py-2 rounded-full border transition-all"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                borderColor: 'var(--d2-border)',
                boxShadow: 'var(--d2-shadow-elevated)',
              }}
            >
              <button
                type="button"
                onClick={openCompactPopup}
                className="text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                style={{ color: 'var(--d2-text-main)' }}
              >
                <img
                  src="/logo-blue.png"
                  alt=""
                  aria-hidden="true"
                  className="w-5 h-5 object-contain rounded-full shrink-0"
                />
                <span>{user ? 'Hare Krishna 🙏' : 'Sign in to chat 🔒'}</span>
              </button>
              <button
                type="button"
                data-no-drag="true"
                onClick={() => setShowPromptBubble(false)}
                aria-label="Dismiss greeting"
                className="w-5 h-5 rounded-full flex items-center justify-center cursor-pointer text-xs"
                style={{ color: 'var(--d2-text-secondary)' }}
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>
          )}

          <button
            ref={circleBtnRef}
            type="button"
            onPointerDown={(e) => startPointerDrag(e, circleBtnRef.current)}
            onClick={openCompactPopup}
            onDoubleClick={resetBotPosition}
            aria-label="Open Jyotish AI Chatbot"
            title={`Drag to move · Double-click to reset · Ask ${activeTabName} AI`}
            className={`w-14 h-14 rounded-full flex items-center justify-center relative border-2 p-1.5 select-none ${
              isDragging
                ? 'cursor-grabbing scale-105'
                : 'cursor-grab hover:scale-105 active:scale-95 transition-transform'
            }`}
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-primary)',
              boxShadow: 'var(--d2-shadow-elevated)',
              touchAction: 'none',
            }}
          >
            <img
              src="/logo-blue.png"
              alt="JyotishaSutra AI"
              draggable={false}
              className="w-full h-full object-contain rounded-full pointer-events-none"
            />
            <span
              className="w-3.5 h-3.5 rounded-full border-2 absolute -top-0.5 -right-0.5 pointer-events-none"
              style={{
                backgroundColor: 'var(--d2-accent)',
                borderColor: 'var(--d2-bg-card)',
              }}
              aria-hidden="true"
            />
          </button>
        </div>
      )}

      {/* Compact Floating Chatbot Screen (Maximize toggleable & Draggable) */}
      {isOpen && (
        <>
          {isMaximized && (
            <div
              className="fixed inset-0 z-40"
              style={{ backgroundColor: 'rgba(31, 27, 58, 0.45)' }}
              onClick={() => setIsMaximized(false)}
            />
          )}

          <div
            ref={dialogRef}
            role="dialog"
            aria-label="Ask Jyotish AI Chatbot"
            className={`fixed z-50 rounded-[28px] border flex flex-col overflow-hidden ${
              isDragging ? '' : 'transition-all duration-200'
            } ${
              isMaximized
                ? 'inset-4 sm:inset-8 lg:inset-10 max-w-4xl mx-auto my-auto h-[84vh]'
                : `${
                    resolvedDialogCoords ? '' : 'bottom-20 right-4 lg:bottom-6 lg:right-6'
                  } w-[calc(100vw-2rem)] sm:w-[400px] h-[490px] max-h-[75vh]`
            }`}
            style={{
              backgroundColor: 'var(--d2-bg-ai)',
              borderColor: 'var(--d2-border)',
              boxShadow: 'var(--d2-shadow-elevated)',
              ...(resolvedDialogCoords
                ? {
                    right: `${resolvedDialogCoords.right}px`,
                    bottom: `${resolvedDialogCoords.bottom}px`,
                  }
                : {}),
            }}
          >
            <div
              onPointerDown={(e) => {
                if (!isMaximized) startPointerDrag(e, dialogRef.current)
              }}
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 select-none ${
                isMaximized ? '' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                borderColor: 'var(--d2-border)',
                backgroundColor: 'var(--d2-bg-card)',
                touchAction: isMaximized ? 'auto' : 'none',
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border p-1"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                  }}
                >
                  <img
                    src="/logo-blue.png"
                    alt="JyotishaSutra AI"
                    className="w-full h-full object-contain rounded-full"
                  />
                </span>
                <div className="min-w-0">
                  <h3
                    className="d2-display text-base font-bold truncate leading-tight"
                    style={{ color: 'var(--d2-text-main)' }}
                  >
                    Jyotish AI · {activeTabName}
                  </h3>
                  <p className="text-xs leading-none" style={{ color: 'var(--d2-text-secondary)' }}>
                    {user ? 'Hare Krishna 🙏' : 'Sign in required'}
                  </p>
                </div>
                {user && tab !== 'doshas' && (
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0"
                    style={{ backgroundColor: 'var(--d2-accent)', color: 'var(--d2-text-main)' }}
                  >
                    {isFinite(totalLimit) ? `${remaining}/${totalLimit}` : 'Unlimited'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={() => setIsMaximized((prev) => !prev)}
                  aria-label={isMaximized ? 'Restore chat size' : 'Maximize chat screen'}
                  title={isMaximized ? 'Minimize' : 'Maximize'}
                  className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--d2-bg-subtle)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  <span className="material-symbols-outlined text-base">
                    {isMaximized ? 'close_fullscreen' : 'open_in_full'}
                  </span>
                </button>
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={() => {
                    setIsOpen(false)
                    setIsMaximized(false)
                  }}
                  aria-label="Close chat"
                  title="Close"
                  className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  <span className="material-symbols-outlined text-base">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto d2-scroll-thin p-4 flex flex-col gap-2.5">
              {!user ? (
                <div className="my-auto text-center p-5 rounded-3xl border space-y-4"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                  }}
                >
                  <div
                    className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
                    style={{ backgroundColor: 'var(--d2-primary-soft)', color: 'var(--d2-primary)' }}
                  >
                    <span className="material-symbols-outlined text-3xl">lock</span>
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Sign In to Unlock Jyotish AI
                    </h4>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                      Your Free Kundli chart is ready! Sign in or create a free account to ask questions — your entered birth details will carry over automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="chatbot-login-cta"
                    onClick={() => {
                      setIsOpen(false)
                      setIsMaximized(false)
                      navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`)
                    }}
                    className="w-full py-3 px-4 rounded-full text-sm font-bold cursor-pointer transition-all hover:opacity-95 flex items-center justify-center gap-2"
                    style={{
                      backgroundColor: 'var(--d2-primary)',
                      color: 'var(--d2-text-on-primary)',
                      boxShadow: 'var(--d2-shadow-pill)',
                    }}
                  >
                    <span className="material-symbols-outlined text-base">login</span>
                    <span>Sign In / Sign Up</span>
                  </button>
                </div>
              ) : messages.length === 0 ? (
                <div className="space-y-2.5">
                  <div
                    className="p-3.5 rounded-2xl border text-sm"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      borderColor: 'var(--d2-border)',
                      color: 'var(--d2-text-secondary)',
                    }}
                  >
                    <span className="font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Hare Krishna! 🙏
                    </span>{' '}
                    Ask anything about your {activeTabName.toLowerCase()} reading or planetary timings.
                  </div>
                  {suggestions.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => submitText(prompt)}
                      disabled={loading}
                      className="w-full text-left px-3.5 py-2.5 rounded-2xl border text-sm font-medium cursor-pointer transition-all"
                      style={{
                        backgroundColor: 'var(--d2-bg-card)',
                        borderColor: 'var(--d2-border)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isUser = msg.sender === 'user' || msg.role === 'user'
                  const content = msg.text || msg.content || ''
                  const prevUserMsg =
                    !isUser && idx > 0
                      ? messages[idx - 1]?.text || messages[idx - 1]?.content || ''
                      : ''
                  return isUser ? (
                    <div key={msg.id || idx} className="flex justify-end">
                      <div
                        className="max-w-[85%] px-4 py-2.5 rounded-3xl rounded-tr-sm text-sm font-medium"
                        style={{
                          backgroundColor: 'var(--d2-primary)',
                          color: 'var(--d2-text-on-primary)',
                        }}
                      >
                        {content}
                      </div>
                    </div>
                  ) : (
                    <div
                      key={msg.id || idx}
                      className="p-3.5 rounded-3xl border text-sm d2-markdown space-y-2"
                      style={{
                        backgroundColor: 'var(--d2-bg-card)',
                        borderColor: 'var(--d2-border)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      <ReactMarkdown>{content}</ReactMarkdown>
                      {msg.isStreaming ? (
                        <span
                          aria-hidden="true"
                          className="inline-block w-2 h-4 ml-0.5 align-middle rounded-xs animate-pulse"
                          style={{ backgroundColor: 'var(--d2-primary)' }}
                        />
                      ) : (
                        <PredictionFeedbackCard
                          tab={tab}
                          userPrompt={prevUserMsg}
                          aiResponse={content}
                          birthData={birthData}
                          userId={userId}
                          sessionId={sessionId}
                        />
                      )}
                    </div>
                  )
                })
              )}
              {loading && !hasStreamingMessage && (
                <div
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border self-start text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-secondary)',
                  }}
                >
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: 'var(--d2-primary)' }} />
                    <span className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:150ms]" style={{ backgroundColor: 'var(--d2-primary)' }} />
                    <span className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:300ms]" style={{ backgroundColor: 'var(--d2-primary)' }} />
                  </span>
                  <span>Thinking...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {user && (
              <div
                className="p-3.5 border-t shrink-0"
                style={{ borderColor: 'var(--d2-border)', backgroundColor: 'var(--d2-bg-card)' }}
              >
                {limitReached ? (
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="w-full py-2.5 px-4 rounded-full text-sm font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--d2-primary)',
                      color: 'var(--d2-text-on-primary)',
                    }}
                  >
                    Free queries used — Upgrade to continue
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      submitText(input)
                    }}
                    className="flex items-center gap-2 rounded-full border p-1.5 pl-4"
                    style={{
                      backgroundColor: 'var(--d2-bg-page)',
                      borderColor: 'var(--d2-border)',
                    }}
                  >
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={`Ask about ${activeTabName.toLowerCase()}...`}
                      disabled={loading}
                      aria-label="Ask about your chart"
                      className="w-full bg-transparent border-0 text-sm focus:outline-none p-0 min-w-0"
                      style={{ color: 'var(--d2-text-main)' }}
                    />
                    <button
                      type="submit"
                      disabled={loading || !input.trim()}
                      aria-label="Send question"
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--d2-primary)',
                        color: 'var(--d2-text-on-primary)',
                      }}
                    >
                      <span className="material-symbols-outlined text-lg">arrow_upward</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(portalContent, document.body) : portalContent
}
