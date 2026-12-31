import { describe, expect, it } from 'vitest'
import { getBrandLogoSrc, isAdminEmail, resolveEffectiveDesign } from './registry'

describe('Design Registry Fallback & Routing', () => {
  it('routes brand logo path per active design', () => {
    expect(getBrandLogoSrc('design_1')).toBe('/logo.png')
    expect(getBrandLogoSrc(undefined)).toBe('/logo.png')
    expect(getBrandLogoSrc('design_2')).toBe('/logo-blue.png')
    expect(getBrandLogoSrc('design_3')).toBe('/logo-blue.png')
  })
  it('falls back to design_2 default when value is missing or invalid', () => {
    expect(resolveEffectiveDesign(undefined)).toBe('design_2')
    expect(resolveEffectiveDesign(null)).toBe('design_2')
    expect(resolveEffectiveDesign('')).toBe('design_2')
    expect(resolveEffectiveDesign('design_999')).toBe('design_2')
  })

  it('supports all dashboard tabs for design_3', () => {
    expect(resolveEffectiveDesign('design_3')).toBe('design_3')
    expect(resolveEffectiveDesign('design_3', 'overview')).toBe('design_3')
    expect(resolveEffectiveDesign('design_3', 'year_2027')).toBe('design_3')
    expect(resolveEffectiveDesign('design_3', 'finance')).toBe('design_3')
    expect(resolveEffectiveDesign('design_3', 'doshas')).toBe('design_3')
  })

  it('supports all dashboard tabs for design_2', () => {
    expect(resolveEffectiveDesign('design_2')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'overview')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'year_2027')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'dasha_timeline')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'career')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'marriage')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'matching')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'health')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'food')).toBe('design_2')
    expect(resolveEffectiveDesign('design_2', 'remedies')).toBe('design_2')
  })

  it('recognizes admin email accurately', () => {
    expect(isAdminEmail('anmoldixit091@gmail.com')).toBe(true)
    expect(isAdminEmail('anmol dixit091@gmail.com')).toBe(true)
    expect(isAdminEmail('user@example.com')).toBe(false)
    expect(isAdminEmail(null)).toBe(false)
  })
})
