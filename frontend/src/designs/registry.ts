import type { TabType } from '../components/dashboard/TabNavigation'

export type DesignId = 'design_1' | 'design_2' | 'design_3'

export interface DesignRegistryEntry {
  id: DesignId
  label: string
  description: string
  built: boolean
  /** Tabs implemented in this design; unbuilt tabs automatically render in design_1 */
  supportedTabs: TabType[] | 'all'
}

export const DEFAULT_DESIGN_ID: DesignId = 'design_2'

export const DESIGN_REGISTRY: Record<DesignId, DesignRegistryEntry> = {
  design_1: {
    id: 'design_1',
    label: 'Design 1 — Classic Vedic (Live)',
    description: 'Original Kesari & Sandalwood experience.',
    built: true,
    supportedTabs: 'all',
  },
  design_2: {
    id: 'design_2',
    label: 'Design 2 — Bright Bento Studio',
    description: 'Bright, smooth, roundish experience across landing page, Home, and all dashboard tabs.',
    built: true,
    supportedTabs: 'all',
  },
  design_3: {
    id: 'design_3',
    label: 'Design 3 — Blue, White & Yellow',
    description: 'Exact Bento Studio layout with a dedicated Azure Blue, Crisp White & Sunburst Yellow palette.',
    built: true,
    supportedTabs: 'all',
  },
}

/** Whether the design uses the smooth Bento Studio component family (design_2 or design_3) */
export function isBentoDesign(candidate: string | null | undefined): boolean {
  return candidate === 'design_2' || candidate === 'design_3'
}

/** Return the design-appropriate brand logo path (/logo-blue.png for design_2/design_3, /logo.png for design_1) */
export function getBrandLogoSrc(candidate: string | null | undefined): string {
  return isBentoDesign(candidate) ? '/logo-blue.png' : '/logo.png'
}

/** Shared admin email check matching backend ADMIN_EMAIL (and legacy spaced variant) */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false
  const normalized = email.trim().toLowerCase()
  return normalized === 'anmoldixit091@gmail.com' || normalized === 'anmol dixit091@gmail.com'
}

/**
 * Resolve the effective design for a given candidate ID and optional active tab.
 * Always falls back to design_1 if missing, invalid, unbuilt, or if the tab is not yet built.
 */
export function resolveEffectiveDesign(candidate: string | null | undefined, tab?: TabType): DesignId {
  if (!candidate || !(candidate in DESIGN_REGISTRY)) {
    return DEFAULT_DESIGN_ID
  }
  const entry = DESIGN_REGISTRY[candidate as DesignId]
  if (!entry.built) {
    return DEFAULT_DESIGN_ID
  }
  if (tab && entry.supportedTabs !== 'all' && !entry.supportedTabs.includes(tab)) {
    return DEFAULT_DESIGN_ID
  }
  return entry.id
}
