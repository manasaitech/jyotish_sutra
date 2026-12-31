export type LanguageMode = 'en' | 'hinglish'

export interface BilingualText {
  en: string
  hinglish: string
}

export interface BilingualList {
  en: string[]
  hinglish: string[]
}

export interface PlaceSuggestion {
  display_name: string
  city: string
  pincode: string
  lat: number
  lon: number
  timezone_name: string
  timezone_offset: number
}

export interface Year2027TopPrediction {
  category: string
  icon: string
  window: BilingualText
  title: BilingualText
  description: BilingualText
}

export interface Year2027MonthItem {
  month_index: number
  month_name: string
  short_name: string
  score: number
  energy_rating: number
  status: 'high_growth' | 'steady' | 'caution'
  tagline: BilingualText
  predictions: BilingualList
  astro_reason: BilingualText
  remedy: BilingualText
  active_dasha: string
  sankranti: {
    date: string
    sign: string
    natal_house: number
  }
  gochar_houses: {
    jupiter: number
    jupiter_from_moon: number
    saturn: number
    saturn_from_moon: number
  }
  fast_transits: {
    mars: { sign: string; natal_house: number }
    mercury: { sign: string; natal_house: number }
    venus: { sign: string; natal_house: number }
  }
  retrogrades: Array<{
    planet: string
    label: string
    start: string
    end: string
    days_count: number
  }>
  eclipses: Array<{
    kind: string
    date: string
    sign: string
    natal_house: number
    moon_house: number
  }>
  bhinna_ashtakavarga: {
    avg_bindu: number
    sun_bindu: number
    jupiter_bindu: number
    saturn_bindu: number
    sarva_bindu: number
    note: BilingualText
  }
}

export interface Year2027MacroPlanet {
  id: string
  planet: string
  badge: string
  title: BilingualText
  subtitle: BilingualText
  summary: BilingualText
}

export interface Year2027CardSpot {
  label: BilingualText
  text: BilingualText
  tone?: 'win' | 'alert' | 'focus' | string
}

export interface Year2027CardRecap {
  kicker: BilingualText
  hook_line: BilingualText
  spots: Year2027CardSpot[]
  action_tip: BilingualText
}

export interface Year2027AspectItem {
  id: 'career' | 'relationship' | 'finance' | 'health' | string
  order: number
  icon: string
  title: BilingualText
  score: number
  status: 'high_growth' | 'steady' | 'caution'
  best_window: BilingualText
  hook: BilingualText
  what_happens: BilingualText
  card_recap?: Year2027CardRecap
  detailed_reading?: BilingualText[]
  highlighted_points?: BilingualText[]
  bullet_points?: BilingualText[]
  gain_focus: BilingualText
  caution_note: BilingualText
  planetary_math: BilingualText
}

export interface Year2027ConclusionGain {
  field: BilingualText
  period: BilingualText
  summary: BilingualText
}

export interface Year2027ConclusionCaution {
  area: BilingualText
  period: BilingualText
  summary: BilingualText
}

export interface Year2027Conclusion {
  year_outlook: BilingualText
  card_recap?: Year2027CardRecap
  detailed_reading?: BilingualText[]
  highlighted_points?: BilingualText[]
  gains: Year2027ConclusionGain[]
  cautions: Year2027ConclusionCaution[]
  closing_note: BilingualText
}

export interface Year2027EssentialPlanet {
  id: string
  planet: string
  sign: string
  degree: number
  house: number
  house_from_moon: number
  dignity: string
  natal_bav: number | null
}

export interface CachedYear2027ReportItem {
  report_id: string
  profile_key: string
  full_name: string
  dob: string
  tob: string
  place_name: string
  created_at: string
  report: Year2027ReportData
}

export interface Year2027ReportData {
  year: number
  generated_at: string
  focus_area: string
  reasoning_source?: 'llm' | 'deterministic_engine' | string
  from_cache?: boolean
  profile_key?: string
  credits_remaining?: number
  natal: {
    full_name: string
    first_name: string
    dob: string
    tob: string
    unknown_time: boolean
    place_name: string
    latitude: number
    longitude: number
    timezone_name: string
    timezone_offset: number
    ayanamsa: string
    ayanamsa_deg: number
    lagna: string
    lagna_hindi: string
    moon_sign: string
    moon_sign_hindi: string
    nakshatra: string
    pada: number
    nakshatra_lord: string
  }
  hero: {
    headline: BilingualText
    subheadline: BilingualText
    vibe_score: number
    vibe_label: BilingualText
    top_3_predictions: Year2027TopPrediction[]
    golden_month: {
      month_index: number
      month_name: string
      score: number
      tagline: BilingualText
      reason: BilingualText
    }
    caution_month: {
      month_index: number
      month_name: string
      score: number
      tagline: BilingualText
      reason: BilingualText
    }
  }
  overview?: {
    hook_headline: BilingualText
    summary: BilingualText
    card_recap?: Year2027CardRecap
    detailed_reading?: BilingualText[]
    highlighted_points?: BilingualText[]
    bullet_points?: BilingualText[]
    mathematical_basis: BilingualText
  }
  aspects?: Year2027AspectItem[]
  conclusion?: Year2027Conclusion
  essential_planets?: Year2027EssentialPlanet[]
  varshaphala: {
    solar_return_date: string
    varsha_lagna: string
    muntha_sign: string
    muntha_house: number
    varshesh: string
    varshesh_label: string
    strength_score: number
    summary: BilingualText
  }
  sade_sati: {
    active: boolean
    label: string
    label_hinglish: string
    shifted_mid_year: boolean
  }
  dasha_2027: {
    segments: Array<{
      mahadasha: string
      antardasha: string
      combination: string
      start: string
      end: string
    }>
    primary: {
      mahadasha: string
      antardasha: string
      combination: string
      start: string
      end: string
    }
  }
  macro_planets: Year2027MacroPlanet[]
  months: Year2027MonthItem[]
  eclipses_2027: Array<{
    kind: string
    date: string
    sign: string
    degree: number
    natal_house: number
    moon_house: number
  }>
}
