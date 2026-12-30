import type { Report, ReportSection, TableRow } from '../../types/structuredReport'

export type FoodCategory = 'Produce' | 'Grains' | 'Spices' | 'Dairy' | 'Pantry'

export interface ExtractedFoodItem {
  id: string
  name: string
  category: FoodCategory
  note: string
}

export interface ExtractedAvoidItem {
  id: string
  name: string
  reason: string
}

export interface EatingWindowSlot {
  id: 'breakfast' | 'lunch' | 'dinner' | 'late'
  label: string
  time: string
  agni: string
  tone: 'success' | 'amber' | 'primary' | 'coral'
  guidance: string
  sampleMeal: string
}

export interface AstroPlacement {
  planet: string
  tag: string
  detail: string
}

export interface ParsedMeta {
  reportType: string
  userName: string
  birthLine: string
  location: string | null
  dashaBadge: string | null
  placements: AstroPlacement[]
}

export interface ParsedFoodReport {
  meta: ParsedMeta
  primaryDosha: string
  doshaGoal: string
  heroTakeaway: string
  favorFoods: ExtractedFoodItem[]
  categories: Array<'All' | FoodCategory>
  limitFoods: ExtractedAvoidItem[]
  limitIntro: string
  whyLimitText: string
  eatingHeaderBadge: string
  eatingWindows: EatingWindowSlot[]
  disclaimer: string
}

export interface ParsedHealthReport {
  meta: ParsedMeta
  constitutionTitle: string
  constitutionSub: string
  heroTakeaway: string
  strengthsText: string
  strengthTags: string[]
  vulnerabilityText: string
  vulnerabilityTags: string[]
  vulnerabilityTrigger: string
  dashaWindowTitle: string
  dashaWindowDetails: string
  actions: string[]
  disclaimer: string
}

export interface CareerTrack {
  id: string
  label: string
  title: string
  details: string
  reason: string | null
  action: string | null
  tags: string[]
}

export interface ParsedCareerReport {
  meta: ParsedMeta
  heroTitle: string
  heroSub: string
  heroTakeaway: string
  tracks: CareerTrack[]
  qualitiesTitle: string
  qualitiesText: string
  qualityTags: string[]
  timingTitle: string
  timingText: string
  timingReason: string | null
  actions: string[]
  yogas: Array<{ name: string; effect: string; reason: string }>
  disclaimer: string
}

export interface ParsedFinanceReport {
  meta: ParsedMeta
  wealthStyleTitle: string
  wealthStyleSub: string
  heroTakeaway: string
  earningTitle: string
  earningText: string
  earningTags: string[]
  cautionTitle: string
  cautionText: string
  cautionReason: string
  timingTitle: string
  timingText: string
  timingReason: string | null
  actions: string[]
  disclaimer: string
}

export interface ParsedRemediesReport {
  meta: ParsedMeta
  heroTitle: string
  heroSub: string
  heroTakeaway: string
  mantra: { title: string; details: string; action: string; reason: string | null }
  lifestyle: { title: string; details: string; action: string; reason: string | null }
  charity: { title: string; details: string; action: string; reason: string | null }
  extraActions: string[]
  disclaimer: string
}

export interface ParsedStrategicReport {
  meta: ParsedMeta
  verdict: string
  verdictTone: 'success' | 'amber' | 'coral'
  heroTakeaway: string
  supportingText: string
  supportingPoints: string[]
  riskText: string
  riskPoints: string[]
  windows: Array<{ id: string; label: string; details: string; action: string | null }>
  actions: string[]
  disclaimer: string
}

export interface ParsedPastEventsReport {
  meta: ParsedMeta
  heroTakeaway: string
  events: Array<{
    id: string
    category: string
    likelihood: number | null
    window: string | null
    details: string
    reason: string | null
  }>
  disclaimer: string
}

export type ReportDomain =
  | 'food'
  | 'health'
  | 'career'
  | 'finance'
  | 'remedies'
  | 'strategic_insights'
  | 'past_events'
  | 'general'

const HEALTH_SYSTEM_LEXICON: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Digestion & Agni', pattern: /\b(digest|agni|stomach|gut|acid|liver|metabol)/i },
  { label: 'Nervous System & Sleep', pattern: /\b(nervous|sleep|insomnia|anxiety|stress|mental|headache|migraine)/i },
  { label: 'Heat & Inflammation', pattern: /\b(heat|inflamm|pitta|skin|rash|fever|blood\s+pressure|heart)/i },
  { label: 'Respiratory & Immunity', pattern: /\b(respirat|breath|sinus|cough|immun|allerg|lungs|kapha)/i },
  { label: 'Joints & Musculoskeletal', pattern: /\b(joint|bone|muscle|back|knee|vata|fatigue|stamina|vitality)/i },
]

function extractPhraseTags(text: string, limit = 5): string[] {
  const clean = stripMarkdownBold(text).replace(/\.$/, '').trim()
  const colonOrLike = clean.match(
    /(?:such as|like|including|especially)\s+([^.;]+?)(?:\s+(?:suit|work|help|bring|keep|support|flourish|shine|pay|can|will|are|is|tend|often|give)\b|[.;]|$)/i
  )
  const source = colonOrLike ? colonOrLike[1] : clean
  if (colonOrLike || (!clean.includes('.') && clean.length <= 120)) {
    return source
      .split(/,|\band\b|\bor\b/i)
      .map((s) => s.trim())
      .filter((s) => s.length > 2 && s.length < 36)
      .slice(0, limit)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
  }
  return []
}

function collectActions(rows: TableRow[], overallRecommendations?: string[]): string[] {
  const seen = new Set<string>()
  const actions: string[] = []
  for (const row of rows) {
    for (const act of row.recommendedActions || []) {
      const clean = stripMarkdownBold(act)
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase())
        actions.push(clean)
      }
    }
  }
  for (const rec of overallRecommendations || []) {
    const clean = stripMarkdownBold(rec)
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase())
      actions.push(clean)
    }
  }
  return actions
}

function getDisclaimer(report: Report): string {
  return (
    report.disclaimer ||
    'Astrological interpretations indicate tendencies and should not be considered medical, legal, or financial advice.'
  )
}

export function getReportDomain(report: Report): ReportDomain {
  const sid = (report.sections?.[0]?.sectionId || '').toLowerCase()
  const rtype = (report.header?.reportType || '').toLowerCase()
  if (sid === 'food' || /diet|nutrition|ayurvedic\s+nutrition/i.test(rtype)) return 'food'
  if (sid === 'health' || /health|wellness/i.test(rtype)) return 'health'
  if (sid === 'career' || /career|profession/i.test(rtype)) return 'career'
  if (sid === 'finance' || /finance|wealth/i.test(rtype)) return 'finance'
  if (sid === 'remedies' || /remed|mitigat/i.test(rtype)) return 'remedies'
  if (sid === 'strategic_insights' || /strategic|decision\s+intelligence/i.test(rtype)) return 'strategic_insights'
  if (sid === 'past_events' || /past\s+event/i.test(rtype)) return 'past_events'
  return 'general'
}

export interface ParsedGeneralReport {
  meta: ParsedMeta
  primaryHighlightLabel: string
  primaryHighlightTitle: string
  heroTakeaway: string
  findings: Array<{
    id: string
    title: string
    details: string
    reason: string | null
    actions: string[]
  }>
  actions: string[]
  yogas: Array<{ name: string; effect: string; reason: string }>
  doshas: Array<{ name: string; severity: string; reason: string; remedy: string }>
  upcomingPeriods: Array<{ period: string; effect: string; suggestion: string }>
  disclaimer: string
}

interface LexiconEntry {
  name: string
  category: FoodCategory
  note: string
  patterns: RegExp[]
}

const FOOD_LEXICON: LexiconEntry[] = [
  { name: 'Cucumber', category: 'Produce', note: 'Hydrating & cooling', patterns: [/\bcucumbers?\b/i] },
  { name: 'Melons', category: 'Produce', note: 'Naturally sweet & soothing', patterns: [/\b(water)?melons?\b/i] },
  { name: 'Leafy Greens', category: 'Produce', note: 'Earthy, mineral-rich greens', patterns: [/\bleafy greens?\b/i, /\bspinach\b/i, /\bgreens\b/i] },
  { name: 'Pomegranate', category: 'Produce', note: 'Antioxidant & Pitta-balancing', patterns: [/\bpomegranates?\b/i] },
  { name: 'Coconut', category: 'Produce', note: 'Cools internal heat', patterns: [/\bcoconut(\s+water)?\b/i] },
  { name: 'Sweet Fruits', category: 'Produce', note: 'Balances excess heat', patterns: [/\bsweet fruits?\b/i, /\bpears?\b/i, /\bapples?\b/i, /\bgrapes?\b/i] },
  { name: 'Root Vegetables', category: 'Produce', note: 'Grounding & nourishing', patterns: [/\broot vegetables?\b/i, /\bsweet potatoes?\b/i] },
  { name: 'Barley', category: 'Grains', note: 'Cooling, earthy grain', patterns: [/\bbarley\b/i] },
  { name: 'Quinoa', category: 'Grains', note: 'Light, balanced protein grain', patterns: [/\bquinoa\b/i] },
  { name: 'Moderate Grains', category: 'Grains', note: 'Steady daily foundation', patterns: [/\bmoderate grains?\b/i, /\bwhole grains?\b/i] },
  { name: 'Oats & Rice', category: 'Grains', note: 'Soothing & easy to digest', patterns: [/\boats?\b/i, /\b(basmati\s+)?rice\b/i] },
  { name: 'Moong Dal', category: 'Grains', note: 'Light plant protein', patterns: [/\bmoong(\s+dal)?\b/i, /\bmung\s+beans?\b/i, /\blentils?\b/i] },
  { name: 'Light Dairy', category: 'Dairy', note: 'Calms digestive fire', patterns: [/\blight dairy\b/i, /\bmilk\b/i, /\bbuttermilk\b/i, /\byogurt\b/i, /\bghee\b/i, /\bdairy\b/i] },
  { name: 'Turmeric', category: 'Spices', note: 'Gentle anti-inflammatory support', patterns: [/\bturmeric\b/i] },
  { name: 'Coriander', category: 'Spices', note: 'Cools & soothes Pitta', patterns: [/\bcoriander\b/i] },
  { name: 'Fennel', category: 'Spices', note: 'Post-meal digestive calmer', patterns: [/\bfennel(\s+seeds?)?\b/i] },
  { name: 'Cumin', category: 'Spices', note: 'Supports steady Agni', patterns: [/\bcumin\b/i] },
  { name: 'Cardamom & Mint', category: 'Spices', note: 'Refreshing & calming aroma', patterns: [/\bcardamom\b/i, /\bmint\b/i] },
  { name: 'Warm Spices', category: 'Spices', note: 'Kindles sluggish digestion', patterns: [/\bginger\b/i, /\bcinnamon\b/i, /\bblack pepper\b/i] },
]

const AVOID_LEXICON: Array<{ name: string; reason: string; patterns: RegExp[] }> = [
  { name: 'Chili', reason: 'Sharp heat inflames Pitta', patterns: [/\bchil(i|ies)\b/i, /\bred pepper\b/i] },
  { name: 'Fried Snacks', reason: 'Heavy oil disturbs Agni', patterns: [/\bfried(\s+(snacks?|foods?))?\b/i, /\bdeep[\s-]fried\b/i] },
  { name: 'Strong Coffee', reason: 'Stimulates excess heat & acidity', patterns: [/\b(strong\s+)?coffee\b/i, /\bexcessive caffeine\b/i, /\bcaffeine\b/i] },
  { name: 'Hot & Oily Items', reason: 'Aggravates internal fire', patterns: [/\bhot,?\s*oily\b/i, /\boily foods?\b/i, /\bgreasy\b/i] },
  { name: 'Overly Spicy Dishes', reason: 'Overheats digestive lining', patterns: [/\b(overly\s+)?spicy(\s+(items?|foods?|dishes?))?\b/i] },
  { name: 'Cold & Raw Excess', reason: 'Weakens slow digestive Agni', patterns: [/\bice[\s-]cold\b/i, /\bexcess raw foods?\b/i] },
  { name: 'Heavy Sugar & Dairy', reason: 'Increases Kapha heaviness', patterns: [/\bexcess sugar\b/i, /\bprocessed sweets?\b/i, /\bheavy cream\b/i] },
  { name: 'Alcohol & Stimulants', reason: 'Disrupts liver & gut heat', patterns: [/\balcohol\b/i, /\bfermented\b/i] },
]

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function stripMarkdownBold(text: string): string {
  return text.replace(/\*\*/g, '').trim()
}

function normalizeArrow(text: string): string {
  return text.replace(/->/g, ' → ').replace(/\s+/g, ' ').trim()
}

function extractDashaWindow(reasons: string[]): string | null {
  for (const raw of reasons) {
    const clean = stripMarkdownBold(raw)
    const parenMatch = clean.match(
      /([A-Z][a-z]+(?:\s*(?:->|→|-|–)\s*[A-Z][a-z]+)?\s+Dasha(?:\s*\([^)]+\))?)/i
    )
    if (parenMatch) {
      return normalizeArrow(parenMatch[1]).replace(/\(([^)]+)\)/, '· $1')
    }
    const bracketMatch = clean.match(/\[([^\]]+)\]/)
    if (bracketMatch) {
      return bracketMatch[1].trim()
    }
  }
  return null
}

function extractPlacements(rows: TableRow[]): AstroPlacement[] {
  const seen = new Set<string>()
  const placements: AstroPlacement[] = []

  for (const row of rows) {
    const reason = stripMarkdownBold(row.astrologicalReason || '')
    if (!reason) continue
    const tag = row.primaryFinding || 'Chart Factor'
    // Split on semicolon first, then '+' if needed
    const chunks = reason
      .split(/;|\s+\+\s+/)
      .map((s) => normalizeArrow(s))
      .filter((s) => s.length > 4)

    for (const chunk of chunks) {
      const key = chunk.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)

      // Separate main planet/factor phrase before "can/supports/adds/boosts/intensifies" when possible
      const splitVerb = chunk.match(
        /^([^,]+?)\s+(supports|adds|can\s+aggravate|intensifies|boosts|activates|governs|amplifies)\s+(.+)$/i
      )
      if (splitVerb) {
        placements.push({
          planet: splitVerb[1].trim(),
          tag,
          detail: `${splitVerb[2]} ${splitVerb[3]}`.trim(),
        })
      } else {
        placements.push({
          planet: chunk,
          tag,
          detail: stripMarkdownBold(row.details || ''),
        })
      }
    }
  }

  return placements
}

export function parseBirthAndDashaMeta(report: Report): ParsedMeta {
  const rawBirth = (report.header?.birthSummary || '').trim()
  const cleaned = rawBirth
    .replace(/,?\s*location\s+unknown\.?$/i, '')
    .replace(/,?\s*unknown\.?$/i, '')
    .replace(/\.$/, '')
    .trim()

  let userName = ''
  let birthLine = cleaned
  let location: string | null = null

  const bornIdx = cleaned.search(/,\s*born\s+/i)
  if (bornIdx > 0) {
    userName = cleaned.slice(0, bornIdx).trim()
    const rest = cleaned.slice(bornIdx + 1).trim()
    const inIdx = rest.search(/\s+in\s+/i)
    if (inIdx > 0) {
      birthLine = rest.slice(0, inIdx).trim()
      location = rest.slice(inIdx + 4).trim()
    } else {
      birthLine = rest
    }
  }

  const allRows = report.sections?.flatMap((s) => s.table || []) || []
  const reasons = allRows.map((r) => r.astrologicalReason || '').filter(Boolean)
  const dashaBadge =
    extractDashaWindow(reasons) ||
    (report.upcomingPeriods?.[0]?.period ? normalizeArrow(report.upcomingPeriods[0].period) : null)

  return {
    reportType: report.header?.reportType || 'Vedic Analysis',
    userName,
    birthLine: birthLine ? birthLine.charAt(0).toUpperCase() + birthLine.slice(1) : '',
    location,
    dashaBadge,
    placements: extractPlacements(allRows),
  }
}

function findRow(rows: TableRow[], keywords: RegExp, fallbackIdx: number): TableRow | undefined {
  return (
    rows.find((r) => keywords.test(r.primaryFinding || '')) ||
    rows.find((r) => keywords.test(`${r.primaryFinding} ${r.details}`)) ||
    rows[fallbackIdx]
  )
}

function extractFavorFoods(favorRow?: TableRow, prakritiRow?: TableRow): ExtractedFoodItem[] {
  const haystack = [
    favorRow?.details || '',
    ...(favorRow?.recommendedActions || []),
    prakritiRow?.details || '',
    ...(prakritiRow?.recommendedActions || []),
  ]
    .map(stripMarkdownBold)
    .join(' ')

  const found: ExtractedFoodItem[] = []
  const seenNames = new Set<string>()

  for (const entry of FOOD_LEXICON) {
    if (entry.patterns.some((p) => p.test(haystack))) {
      seenNames.add(entry.name.toLowerCase())
      found.push({
        id: slugify(entry.name),
        name: entry.name,
        category: entry.category,
        note: entry.note,
      })
    }
  }

  // Fallback: extract "such as X, Y, and Z" / "like A, B, and C" phrases if few lexicon hits
  if (found.length < 3 && favorRow?.details) {
    const phraseMatch = favorRow.details.match(/(?:such as|like|include)\s+([^.;]+)/i)
    if (phraseMatch) {
      const tokens = phraseMatch[1]
        .split(/,|\band\b/i)
        .map((s) => s.trim())
        .filter((s) => s.length > 2 && s.length < 32)
      for (const token of tokens) {
        const title = token.charAt(0).toUpperCase() + token.slice(1)
        if (!seenNames.has(title.toLowerCase())) {
          seenNames.add(title.toLowerCase())
          found.push({
            id: slugify(title),
            name: title,
            category: 'Pantry',
            note: 'Recommended in your reading',
          })
        }
      }
    }
  }

  return found
}

function extractAvoidFoods(limitRow?: TableRow): ExtractedAvoidItem[] {
  const haystack = [limitRow?.details || '', ...(limitRow?.recommendedActions || [])]
    .map(stripMarkdownBold)
    .join(' ')

  const found: ExtractedAvoidItem[] = []
  const seen = new Set<string>()

  for (const entry of AVOID_LEXICON) {
    if (entry.patterns.some((p) => p.test(haystack))) {
      seen.add(entry.name.toLowerCase())
      found.push({
        id: slugify(entry.name),
        name: entry.name,
        reason: entry.reason,
      })
    }
  }

  // Parenthetical fallback e.g. "(chili, fried snacks, strong coffee)"
  const paren = haystack.match(/\(([^)]+)\)/)
  if (paren) {
    const items = paren[1]
      .split(/,|\band\b|\bor\b/i)
      .map((s) => s.trim())
      .filter((s) => s.length > 2 && s.length < 32)
    for (const raw of items) {
      const title = raw.charAt(0).toUpperCase() + raw.slice(1)
      if (!seen.has(title.toLowerCase())) {
        seen.add(title.toLowerCase())
        found.push({
          id: slugify(title),
          name: title,
          reason: 'Best limited during this planetary cycle',
        })
      }
    }
  }

  return found
}

function formatCutoffTime(raw: string): string {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i)
  if (!m) return raw.toUpperCase()
  const mins = m[2] || '00'
  return `${m[1]}:${mins} ${m[3].toUpperCase()}`
}

function buildEatingWindows(
  timingRow: TableRow | undefined,
  favorFoods: ExtractedFoodItem[],
  primaryDosha: string
): { badge: string; slots: EatingWindowSlot[] } {
  const details = stripMarkdownBold(timingRow?.details || '')
  const reason = stripMarkdownBold(timingRow?.astrologicalReason || '')
  const action = stripMarkdownBold(timingRow?.recommendedActions?.[0] || '')

  const rawMain = details.match(/before\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i)?.[1]
  const rawLate = details.match(/after\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i)?.[1]
  const mainCutoff = rawMain ? formatCutoffTime(rawMain) : '8:00 PM'
  const lateCutoff = rawLate ? formatCutoffTime(rawLate) : '9:00 PM'

  const produceItem = favorFoods.find((f) => f.category === 'Produce')?.name || 'fresh seasonal produce'
  const grainItem = favorFoods.find((f) => f.category === 'Grains')?.name || 'light whole grains'
  const spiceItem = favorFoods.find((f) => f.category === 'Spices')?.name || 'gentle digestive spices'
  const dairyItem = favorFoods.find((f) => f.category === 'Dairy')?.name || 'light warm nourishment'

  const badge = action || `Main meals before ${mainCutoff} · No heavy dinner after ${lateCutoff}`

  const middayInsight = reason
    ? `${normalizeArrow(reason.split(';')[0])}. Make midday your most nourishing meal.`
    : `Midday digestive fire (Agni) peaks cleanly here—ideal for your ${primaryDosha.toLowerCase()} constitution.`

  const slots: EatingWindowSlot[] = [
    {
      id: 'breakfast',
      label: 'Light Breakfast',
      time: '7:00 – 9:00 AM',
      agni: 'Gentle Awakening',
      tone: 'success',
      guidance: /light early breakfast/i.test(details)
        ? 'Begin with a light early breakfast to wake up Agni gently without overloading morning digestion.'
        : 'Start smoothly with easily digestible warmth suited to morning Agni.',
      sampleMeal: `${produceItem} paired with ${dairyItem.toLowerCase()} and a pinch of ${spiceItem.toLowerCase()}.`,
    },
    {
      id: 'lunch',
      label: 'Peak Agni Lunch',
      time: '12:00 – 2:30 PM',
      agni: 'Peak Strength',
      tone: 'amber',
      guidance: middayInsight,
      sampleMeal: `${grainItem} bowl with sautéed ${produceItem.toLowerCase()} and mild ${spiceItem.toLowerCase()} seasoning.`,
    },
    {
      id: 'dinner',
      label: 'Early Dinner',
      time: `Before ${mainCutoff}`,
      agni: 'Winding Down',
      tone: 'primary',
      guidance: `Complete your main evening meal before ${mainCutoff} so digestion finishes smoothly before rest.`,
      sampleMeal: `Light ${grainItem.toLowerCase()} & greens tempered gently with ${spiceItem.toLowerCase()}.`,
    },
    {
      id: 'late',
      label: 'Rest Window',
      time: `After ${lateCutoff}`,
      agni: 'Avoid Heavy Meals',
      tone: 'coral',
      guidance: `Avoid heavy meals after ${lateCutoff} to prevent sluggish or overheated overnight digestion.`,
      sampleMeal: `Warm ${spiceItem.toLowerCase()} infusion if thirsty; skip fried or stimulating foods.`,
    },
  ]

  return { badge, slots }
}

export function isFoodReport(report: Report): boolean {
  return getReportDomain(report) === 'food'
}

export function parseFoodReport(report: Report): ParsedFoodReport {
  const meta = parseBirthAndDashaMeta(report)
  const section: ReportSection | undefined = report.sections?.[0]
  const rows = section?.table || []

  const prakritiRow = findRow(rows, /prakriti|dosha|constitution/i, 0)
  const favorRow = findRow(rows, /favorable|favor|soothe|beneficial/i, 1)
  const limitRow = findRow(rows, /limit|avoid|reduce/i, 2)
  const timingRow = findRow(rows, /eating\s+window|agni|timing|meal/i, 3)

  const prakritiText = `${prakritiRow?.details || ''} ${prakritiRow?.astrologicalReason || ''} ${report.executiveSummary || ''}`
  const doshaMatch = prakritiText.match(/\b(Pitta-Vata|Vata-Pitta|Pitta-Kapha|Kapha-Pitta|Vata-Kapha|Tridoshic|Pitta|Vata|Kapha)(?:-dominant|\s+dominance|\s+dominant)?\b/i)
  const primaryDosha = doshaMatch
    ? `${doshaMatch[1].replace(/\b\w/g, (c) => c.toUpperCase())}-Dominant`
    : prakritiRow?.primaryFinding || 'Balanced Prakriti'

  const doshaGoal = /pitta/i.test(primaryDosha)
    ? 'Goal: Cool & calm inner fire'
    : /vata/i.test(primaryDosha)
      ? 'Goal: Warm, moist & ground energy'
      : /kapha/i.test(primaryDosha)
        ? 'Goal: Light, warm & stimulate Agni'
        : 'Goal: Balanced digestive harmony'

  const heroTakeaway = stripMarkdownBold(
    prakritiRow?.details || report.executiveSummary || section?.summary || ''
  )

  const favorFoods = extractFavorFoods(favorRow, prakritiRow)
  const presentCategories = Array.from(new Set(favorFoods.map((f) => f.category)))
  const categories: Array<'All' | FoodCategory> = ['All', ...presentCategories]

  const limitFoods = extractAvoidFoods(limitRow)
  const limitIntro = stripMarkdownBold(
    limitRow?.details || 'Heavy, overly irritating, or extreme-temperature foods can disturb your digestive rhythm.'
  )

  const limitReasonClean = limitRow?.astrologicalReason
    ? normalizeArrow(stripMarkdownBold(limitRow.astrologicalReason).replace(/Sun(?:\s*->|\s*→|-)Venus\s+Dasha[^)]*\)?/gi, '').replace(/[;+]\s*$/, ''))
    : ''
  const limitActionClean = stripMarkdownBold(limitRow?.recommendedActions?.[0] || '')
  const whyLimitText =
    [limitReasonClean, limitActionClean].filter(Boolean).join(' — ') ||
    'Moderating aggravating items protects steady digestion throughout this Dasha.'

  const { badge: eatingHeaderBadge, slots: eatingWindows } = buildEatingWindows(
    timingRow,
    favorFoods,
    primaryDosha
  )

  return {
    meta,
    primaryDosha,
    doshaGoal,
    heroTakeaway,
    favorFoods,
    categories,
    limitFoods,
    limitIntro,
    whyLimitText,
    eatingHeaderBadge,
    eatingWindows,
    disclaimer:
      report.disclaimer ||
      'Astrological interpretations indicate tendencies and should not be considered medical, legal, or financial advice.',
  }
}

export function parseGeneralReport(report: Report): ParsedGeneralReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const firstRow = rows[0]
  const primaryHighlightLabel = section?.title || meta.reportType
  const primaryHighlightTitle = firstRow?.primaryFinding || 'Core Chart Theme'
  const heroTakeaway = stripMarkdownBold(
    report.executiveSummary || section?.summary || firstRow?.details || ''
  )

  const findings = rows.map((row, idx) => ({
    id: `finding-${idx}`,
    title: row.primaryFinding || `Insight ${idx + 1}`,
    details: stripMarkdownBold(row.details || ''),
    reason: row.astrologicalReason ? normalizeArrow(stripMarkdownBold(row.astrologicalReason)) : null,
    actions: (row.recommendedActions || []).map(stripMarkdownBold).filter(Boolean),
  }))

  const actions = collectActions(rows, report.overallRecommendations)

  return {
    meta,
    primaryHighlightLabel,
    primaryHighlightTitle,
    heroTakeaway,
    findings,
    actions,
    yogas: report.importantYogas || [],
    doshas: (report.doshas || []).map((d) => ({
      name: d.name,
      severity: d.severity,
      reason: d.reason,
      remedy: d.recommendedRemedy,
    })),
    upcomingPeriods: report.upcomingPeriods || [],
    disclaimer: getDisclaimer(report),
  }
}

export function parseHealthReport(report: Report): ParsedHealthReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const constitutionRow = findRow(rows, /constitution|health\s+theme|prakriti/i, 0)
  const vulnRow = findRow(rows, /vulnerab|sensitiv|caution|risk/i, 1)
  const protectRow = findRow(rows, /protective|strength|resilien/i, 2)
  const windowRow = findRow(rows, /dasha|activation|window|timing/i, 3)

  const combinedText = `${constitutionRow?.details || ''} ${constitutionRow?.astrologicalReason || ''}`
  const doshaMatch = combinedText.match(/\b(Pitta-Vata|Vata-Pitta|Pitta-Kapha|Kapha-Pitta|Vata-Kapha|Tridoshic|Pitta|Vata|Kapha)\b/i)
  const constitutionTitle = doshaMatch
    ? `${doshaMatch[1].replace(/\b\w/g, (c) => c.toUpperCase())} Constitution`
    : constitutionRow?.primaryFinding || 'Holistic Vitality'

  const vulnText = stripMarkdownBold(vulnRow?.details || '')
  const vulnerabilityTags = HEALTH_SYSTEM_LEXICON
    .filter((entry) => entry.pattern.test(vulnText))
    .map((entry) => entry.label)

  const strengthsText = stripMarkdownBold(protectRow?.details || '')
  const strengthTags = HEALTH_SYSTEM_LEXICON
    .filter((entry) => entry.pattern.test(strengthsText))
    .map((entry) => entry.label)

  return {
    meta,
    constitutionTitle,
    constitutionSub: 'Non-diagnostic Vedic wellness outlook',
    heroTakeaway: stripMarkdownBold(constitutionRow?.details || report.executiveSummary || section?.summary || ''),
    strengthsText,
    strengthTags: strengthTags.length > 0 ? strengthTags : extractPhraseTags(strengthsText, 4),
    vulnerabilityText: vulnText,
    vulnerabilityTags: vulnerabilityTags.length > 0 ? vulnerabilityTags : extractPhraseTags(vulnText, 4),
    vulnerabilityTrigger: stripMarkdownBold(
      [vulnRow?.astrologicalReason ? normalizeArrow(vulnRow.astrologicalReason) : '', vulnRow?.recommendedActions?.[0] || '']
        .filter(Boolean)
        .join(' — ')
    ),
    dashaWindowTitle: windowRow?.primaryFinding || 'Current Health Cycle',
    dashaWindowDetails: stripMarkdownBold(windowRow?.details || ''),
    actions: collectActions(rows, report.overallRecommendations),
    disclaimer: getDisclaimer(report),
  }
}

export function parseCareerReport(report: Report): ParsedCareerReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const dir1 = findRow(rows, /direction\s*1|primary\s+career/i, 0)
  const dir2 = findRow(rows, /direction\s*2|secondary|business|alternative/i, 1)
  const qualRow = findRow(rows, /qualit|strength|aptitude|skill/i, 2)
  const timingRow = findRow(rows, /phase|timing|window|breakthrough/i, 3)

  const tracks: CareerTrack[] = [dir1, dir2]
    .filter((r): r is TableRow => Boolean(r))
    .map((row, i) => ({
      id: `track-${i + 1}`,
      label: i === 0 ? 'Primary Path' : 'Secondary Path',
      title: (row.primaryFinding || `Path ${i + 1}`).replace(
        /^Top\s+Career\s+Direction\s*\d*\s*[—–\-:]\s*/i,
        ''
      ),
      details: stripMarkdownBold(row.details || ''),
      reason: row.astrologicalReason ? normalizeArrow(stripMarkdownBold(row.astrologicalReason)) : null,
      action: row.recommendedActions?.[0] ? stripMarkdownBold(row.recommendedActions[0]) : null,
      tags: extractPhraseTags(row.details || '', 4),
    }))

  const qualText = stripMarkdownBold(qualRow?.details || '')
  const timingText = stripMarkdownBold(timingRow?.details || '')

  const cleanHeroTitle = tracks[0]?.title || '10th-House Momentum'

  return {
    meta,
    heroTitle: cleanHeroTitle,
    heroSub: 'Amatyakaraka & Karma alignment',
    heroTakeaway: stripMarkdownBold(
      report.executiveSummary ||
        section?.summary ||
        timingText ||
        tracks[0]?.details ||
        ''
    ),
    tracks,
    qualitiesTitle: qualRow?.primaryFinding || 'Strongest Professional Qualities',
    qualitiesText: qualText,
    qualityTags: extractPhraseTags(qualText, 5),
    timingTitle: timingRow?.primaryFinding || 'Current Career Phase',
    timingText,
    timingReason: timingRow?.astrologicalReason ? normalizeArrow(stripMarkdownBold(timingRow.astrologicalReason)) : null,
    actions: collectActions(rows, report.overallRecommendations),
    yogas: report.importantYogas || [],
    disclaimer: getDisclaimer(report),
  }
}

export function parseFinanceReport(report: Report): ParsedFinanceReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const patternRow = findRow(rows, /wealth\s+pattern|strongest\s+wealth/i, 0)
  const earnRow = findRow(rows, /income|earning|asset|strength/i, 1)
  const cautionRow = findRow(rows, /caution|risk|leak|loss/i, 2)
  const timingRow = findRow(rows, /timing|period|window/i, 3)

  const earnText = stripMarkdownBold(earnRow?.details || '')

  return {
    meta,
    wealthStyleTitle: patternRow?.primaryFinding || 'Wealth Accumulation Style',
    wealthStyleSub: '2nd & 11th House Dhana Profile',
    heroTakeaway: stripMarkdownBold(patternRow?.details || report.executiveSummary || section?.summary || ''),
    earningTitle: earnRow?.primaryFinding || 'Income & Earning Strengths',
    earningText: earnText,
    earningTags: extractPhraseTags(earnText, 4),
    cautionTitle: cautionRow?.primaryFinding || 'Financial Caution',
    cautionText: stripMarkdownBold(cautionRow?.details || ''),
    cautionReason: stripMarkdownBold(
      [cautionRow?.astrologicalReason ? normalizeArrow(cautionRow.astrologicalReason) : '', cautionRow?.recommendedActions?.[0] || '']
        .filter(Boolean)
        .join(' — ')
    ),
    timingTitle: timingRow?.primaryFinding || 'Key Financial Window',
    timingText: stripMarkdownBold(timingRow?.details || ''),
    timingReason: timingRow?.astrologicalReason ? normalizeArrow(stripMarkdownBold(timingRow.astrologicalReason)) : null,
    actions: collectActions(rows, report.overallRecommendations),
    disclaimer: getDisclaimer(report),
  }
}

export function parseRemediesReport(report: Report): ParsedRemediesReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const mantraRow = findRow(rows, /mantra|spiritual\s+remed/i, 0)
  const lifestyleRow = findRow(rows, /lifestyle|routine|daily/i, 1)
  const charityRow = findRow(rows, /charity|daana|practical/i, 2)

  const toPillar = (row: TableRow | undefined, fallbackTitle: string) => ({
    title: row?.primaryFinding || fallbackTitle,
    details: stripMarkdownBold(row?.details || ''),
    action: stripMarkdownBold(row?.recommendedActions?.[0] || ''),
    reason: row?.astrologicalReason ? normalizeArrow(stripMarkdownBold(row.astrologicalReason)) : null,
  })

  const extraActions = collectActions(rows.slice(3), report.overallRecommendations)

  return {
    meta,
    heroTitle: 'Balanced Planetary Remedies',
    heroSub: 'Sattvic Mantras, Lifestyle & Daana',
    heroTakeaway: stripMarkdownBold(report.executiveSummary || section?.summary || mantraRow?.details || ''),
    mantra: toPillar(mantraRow, 'Primary Spiritual Mantra'),
    lifestyle: toPillar(lifestyleRow, 'Daily Lifestyle Practice'),
    charity: toPillar(charityRow, 'Charity & Daana'),
    extraActions,
    disclaimer: getDisclaimer(report),
  }
}

export function parseStrategicReport(report: Report): ParsedStrategicReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const verdictRow = findRow(rows, /verdict/i, 0)
  const supportRow = findRow(rows, /supporting|favorable/i, 1)
  const riskRow = findRow(rows, /risk|challenge|caution/i, 2)
  const timingRows = rows.slice(3)

  const verdictText = stripMarkdownBold(
    `${verdictRow?.primaryFinding || ''} ${verdictRow?.details || ''}`
  )
  const verdictTone: 'success' | 'amber' | 'coral' =
    /delay|avoid|high\s+risk/i.test(verdictText)
      ? 'coral'
      : /caution|moderate|wait/i.test(verdictText)
        ? 'amber'
        : 'success'

  const splitBullets = (txt: string) =>
    stripMarkdownBold(txt)
      .split(/\. (?=[A-Z])|;\s+/)
      .map((s) => s.replace(/\.$/, '').trim())
      .filter((s) => s.length > 5)

  return {
    meta,
    verdict: verdictRow?.primaryFinding || 'Strategic Verdict',
    verdictTone,
    heroTakeaway: stripMarkdownBold(verdictRow?.details || report.executiveSummary || ''),
    supportingText: stripMarkdownBold(supportRow?.details || ''),
    supportingPoints: splitBullets(supportRow?.details || ''),
    riskText: stripMarkdownBold(riskRow?.details || ''),
    riskPoints: splitBullets(riskRow?.details || ''),
    windows: timingRows.map((row, idx) => ({
      id: `window-${idx}`,
      label: row.primaryFinding || `Window ${idx + 1}`,
      details: stripMarkdownBold(row.details || ''),
      action: row.recommendedActions?.[0] ? stripMarkdownBold(row.recommendedActions[0]) : null,
    })),
    actions: collectActions(rows, report.overallRecommendations),
    disclaimer: getDisclaimer(report),
  }
}

export function parsePastEventsReport(report: Report): ParsedPastEventsReport {
  const meta = parseBirthAndDashaMeta(report)
  const section = report.sections?.[0]
  const rows = section?.table || []

  const events = rows.map((row, idx) => {
    const details = stripMarkdownBold(row.details || '')
    const scoreMatch =
      details.match(/\b(\d{2,3})\s*%/i) ||
      details.match(/\b(\d{2,3})\s*\/\s*100\b/i) ||
      details.match(/(?:likelihood|score)\s*[:\-]?\s*(\d{2,3})\b/i)
    const likelihood = scoreMatch ? Math.min(100, parseInt(scoreMatch[1], 10)) : null
    const windowMatch = details.match(/\b((?:19|20)\d{2}(?:\s*(?:–|-|to)\s*(?:19|20)\d{2})?)\b/i)
    return {
      id: `event-${idx}`,
      category: row.primaryFinding || `Life Event ${idx + 1}`,
      likelihood,
      window: windowMatch ? windowMatch[1] : null,
      details,
      reason: row.astrologicalReason ? normalizeArrow(stripMarkdownBold(row.astrologicalReason)) : null,
    }
  })

  return {
    meta,
    heroTakeaway: stripMarkdownBold(report.executiveSummary || section?.summary || 'Major chart-activated milestones traced along your Vimshottari Dasha timeline.'),
    events,
    disclaimer: getDisclaimer(report),
  }
}
