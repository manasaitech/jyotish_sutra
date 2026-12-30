import { useEffect, useState } from 'react'
import { authenticatedFetch } from '../utils/apiClient'
import type { TabType } from '../components/dashboard/TabNavigation'
import type { TabCacheItem } from '../components/dashboard/TabPanel'
import type { Message } from '../components/dashboard/TabChat'
import type { StructuredReport } from '../types/structuredReport'
import type { CareerSubTab } from '../components/dashboard/CareerSubTabNavigation'
import type { RelationshipTarget } from '../components/dashboard/RelationshipTargetSelector'
import { useAuth } from '../context/AuthContext'

interface UseTabReadingOptions {
  tab: TabType
  chartData: any
  birthData?: any
  sessionId: string
  userId?: string
  apiBaseUrl: string
  tabCacheMap?: Record<string, TabCacheItem>
  onUpdateCacheByKey?: (key: string, data: TabCacheItem) => void
  relationshipTarget?: RelationshipTarget
  careerSubTab?: CareerSubTab
  isAllowed?: boolean
}

export function getFallbackReading(tab: string, chartData: any): string {
  const asc = chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign || 'Aries'
  const moon = chartData?.metadata?.moon_sign || chartData?.moon_sign || 'Cancer'

  return `### Vedic ${tab.toUpperCase()} Reading Overview

**Ascendant Sign:** ${asc}
**Moon Sign (Rashi):** ${moon}

Based on your planetary alignments, your chart shows significant Vedic activations in key house lords governing your **${tab}** area.

- **Primary Driver:** Your Ascendant lord in ${asc} shapes your core vital approach.
- **Mind & Emotions:** Moon in ${moon} governs your psychological receptivity and inner satisfaction.

*You can ask any specific follow-up question below to explore deeper insights!*`
}

export function useTabReading({
  tab,
  chartData,
  birthData,
  sessionId,
  userId,
  apiBaseUrl,
  tabCacheMap = {},
  onUpdateCacheByKey,
  relationshipTarget = 'spouse',
  careerSubTab = 'overview',
  isAllowed = true,
}: UseTabReadingOptions) {
  const { updatePredictionCount } = useAuth()

  const profilePrefix = userId ? `${userId}_` : ''
  const cacheKey =
    tab === 'marriage'
      ? `${profilePrefix}marriage_${relationshipTarget}`
      : tab === 'career'
        ? `${profilePrefix}career_${careerSubTab}`
        : `${profilePrefix}${tab}`
  const fallbackKey = `${profilePrefix}${tab}`
  const cachedItem = tabCacheMap[cacheKey] || tabCacheMap[fallbackKey]

  const [messages, setMessages] = useState<Message[]>(cachedItem?.messages || [])
  const [initialReading, setInitialReading] = useState<string>(cachedItem?.initialReading || '')
  const [loadingInitial, setLoadingInitial] = useState<boolean>(false)
  const [loadingChat, setLoadingChat] = useState<boolean>(false)
  const [structuredData, setStructuredData] = useState<StructuredReport | null>(
    cachedItem?.structuredData || null
  )

  useEffect(() => {
    if (!isAllowed || tab === 'matching' || tab === 'doshas') return

    const existing = tabCacheMap[cacheKey] || tabCacheMap[fallbackKey]
    if (existing) {
      setInitialReading(existing.initialReading || '')
      setMessages(existing.messages || [])
      setStructuredData(existing.structuredData || null)
    } else {
      setInitialReading('')
      setMessages([])
      setStructuredData(null)
    }
    setLoadingInitial(false)
  }, [cacheKey, fallbackKey, tab, relationshipTarget, careerSubTab, tabCacheMap, isAllowed])

  const fetchTabReading = async (promptOverride?: string) => {
    setLoadingInitial(true)
    try {
      let queryMsg = promptOverride || `Provide a detailed ${tab} analysis for my horoscope.`
      if (!promptOverride) {
        if (tab === 'marriage') {
          queryMsg = `Provide a detailed ${relationshipTarget} relationship analysis for my horoscope.`
        } else if (tab === 'career' && careerSubTab === 'kala_vidya') {
          queryMsg = 'Provide a detailed 64 Kalas, Vidya & Academic Receptivity analysis for my horoscope.'
        } else if (tab === 'strategic_insights') {
          queryMsg =
            'Provide a comprehensive strategic overview of my chart — highlight the most important decisions I should be making right now, key timing windows in the next 12 months, and the overall risk/opportunity balance for career, finance, and relationships.'
        } else if (tab === 'past_events') {
          queryMsg =
            'Provide a comprehensive discovery of past life events from my chart — identify 5-7 concrete events across education, career, relationships, relocation, and property/wealth that are supported by dasha activations and yoga triggers.'
        }
      }

      const res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          user_id: userId,
          message: queryMsg,
          tab,
          is_initial: true,
          relationship_type: relationshipTarget,
          sub_tab: careerSubTab,
          birth_details: birthData,
          chart_data: chartData,
        }),
      })

      if (!res.ok) {
        if (res.status === 403) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.detail || 'Access limit reached.')
        }
        throw new Error('Failed to fetch initial reading')
      }
      const data = await res.json()

      const text = data.response || getFallbackReading(tab, chartData)
      setInitialReading(text)
      setMessages([])

      if (data.prediction_requests_used !== undefined && updatePredictionCount) {
        updatePredictionCount(data.prediction_requests_used)
      }

      let structDataObj: StructuredReport | null = null
      if (data.structured && data.structured.report) {
        structDataObj = data.structured as StructuredReport
      }
      setStructuredData(structDataObj)

      if (onUpdateCacheByKey) {
        onUpdateCacheByKey(cacheKey, {
          initialReading: text,
          messages: [],
          structuredData: structDataObj,
        })
      }
    } catch (err: any) {
      console.error('Failed to load tab reading:', err)
      alert(err.message || 'An error occurred. Please try again.')
    } finally {
      setLoadingInitial(false)
    }
  }

  const handleSendMessage = async (text: string) => {
    const userMsg: Message = {
      id: Math.random().toString(),
      sender: 'user',
      role: 'user',
      content: text,
      text,
    }

    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setLoadingChat(true)

    try {
      const res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          user_id: userId,
          message: text,
          tab,
          is_initial: false,
          relationship_type: relationshipTarget,
          sub_tab: careerSubTab,
          birth_details: birthData,
          chart_data: chartData,
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to send message')
      }
      const data = await res.json()

      if (data.prediction_requests_used !== undefined && updatePredictionCount) {
        updatePredictionCount(data.prediction_requests_used)
      }

      const assistantMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: data.response,
        text: data.response,
      }

      const finalMessages = [...updatedMessages, assistantMsg]
      setMessages(finalMessages)

      if (onUpdateCacheByKey) {
        onUpdateCacheByKey(cacheKey, { initialReading, messages: finalMessages, structuredData })
      }
    } catch (err: any) {
      console.error('Chat error:', err)
      const errorMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: err.message || 'I encountered an error while analyzing your question. Please try again.',
        text: err.message || 'I encountered an error while analyzing your question. Please try again.',
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setLoadingChat(false)
    }
  }

  return {
    messages,
    initialReading,
    loadingInitial,
    loadingChat,
    structuredData,
    fetchTabReading,
    handleSendMessage,
  }
}
