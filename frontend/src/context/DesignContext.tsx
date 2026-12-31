import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import {
  DEFAULT_DESIGN_ID,
  getBrandLogoSrc,
  resolveEffectiveDesign,
  type DesignId,
} from '../designs/registry'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

export interface AvailableDesignOption {
  id: DesignId
  label: string
  built: boolean
}

interface DesignContextValue {
  activeDesign: DesignId
  configuredDesign: DesignId
  isPreview: boolean
  isAdmin: boolean
  designReady: boolean
  availableDesigns: AvailableDesignOption[]
  refreshDesignConfig: () => Promise<void>
}

const DesignContext = createContext<DesignContextValue>({
  activeDesign: DEFAULT_DESIGN_ID,
  configuredDesign: DEFAULT_DESIGN_ID,
  isPreview: false,
  isAdmin: false,
  designReady: false,
  availableDesigns: [],
  refreshDesignConfig: async () => {},
})

export function DesignProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth()
  const [activeDesign, setActiveDesign] = useState<DesignId>(DEFAULT_DESIGN_ID)
  const [configuredDesign, setConfiguredDesign] = useState<DesignId>(DEFAULT_DESIGN_ID)
  const [isPreview, setIsPreview] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [designReady, setDesignReady] = useState(false)
  const [availableDesigns, setAvailableDesigns] = useState<AvailableDesignOption[]>([])

  const fetchDesignConfig = useCallback(async () => {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 5000)

    try {
      const searchParams = new URLSearchParams(window.location.search)
      const previewParam = searchParams.get('design')

      const endpoint = new URL(`${API_BASE_URL}/api/config/design`)
      if (previewParam) {
        endpoint.searchParams.set('preview', previewParam)
      }

      const headers: Record<string, string> = { Accept: 'application/json' }
      if (user?.token) {
        headers.Authorization = `Bearer ${user.token}`
      }

      const res = await fetch(endpoint.toString(), {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: controller.signal,
      })

      if (!res.ok) {
        throw new Error(`Design config fetch returned ${res.status}`)
      }

      const data = await res.json()
      const resolved = resolveEffectiveDesign(data?.active_design)
      const configured = (data?.configured_design in { design_1: 1, design_2: 1, design_3: 1 }
        ? data.configured_design
        : resolved) as DesignId

      setActiveDesign(resolved)
      setConfiguredDesign(configured)
      setIsPreview(Boolean(data?.is_preview))
      setIsAdmin(Boolean(data?.is_admin))
      if (Array.isArray(data?.available_designs)) {
        setAvailableDesigns(data.available_designs)
      }
    } catch (err) {
      console.warn(`[DesignContext] Falling back to ${DEFAULT_DESIGN_ID}:`, err)
      setActiveDesign(DEFAULT_DESIGN_ID)
      setConfiguredDesign(DEFAULT_DESIGN_ID)
      setIsPreview(false)
    } finally {
      window.clearTimeout(timeoutId)
      setDesignReady(true)
    }
  }, [user?.token])

  useEffect(() => {
    // Sync data-design attribute on <html> and browser tab favicon so design tokens apply smoothly across all routes
    if (designReady) {
      document.documentElement.setAttribute('data-design', activeDesign)
      const logoHref = getBrandLogoSrc(activeDesign)
      document.querySelectorAll('link[rel="icon"]').forEach((link) => {
        const el = link as HTMLLinkElement
        if (el.href.endsWith('/logo.png') || el.href.endsWith('/logo-blue.png')) {
          el.href = logoHref
        }
      })
    }
  }, [activeDesign, designReady])

  useEffect(() => {
    // Wait for Firebase auth resolution before fetching so ?design= admin previews carry the token
    if (authLoading) return
    fetchDesignConfig()
  }, [authLoading, fetchDesignConfig])

  return (
    <DesignContext.Provider
      value={{
        activeDesign,
        configuredDesign,
        isPreview,
        isAdmin,
        designReady,
        availableDesigns,
        refreshDesignConfig: fetchDesignConfig,
      }}
    >
      {children}
    </DesignContext.Provider>
  )
}

export function useDesign() {
  return useContext(DesignContext)
}
