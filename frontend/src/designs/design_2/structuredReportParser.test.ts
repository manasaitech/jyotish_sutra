import { describe, expect, it } from 'vitest'
import type { StructuredReport } from '../../types/structuredReport'
import {
  getReportDomain,
  isFoodReport,
  parseCareerReport,
  parseFinanceReport,
  parseFoodReport,
  parseGeneralReport,
  parseHealthReport,
  parsePastEventsReport,
  parseRemediesReport,
  parseStrategicReport,
} from './structuredReportParser'

const SAMPLE_FOOD_REPORT: StructuredReport = {
  report: {
    header: {
      title: 'Personalized Diet & Nutrition Report',
      reportType: 'Ayurvedic Nutrition',
      generatedDate: '2026-12-30',
      birthSummary: 'Anmol Dixit, born 14 Sep 2003 at 10:50, location unknown.',
    },
    executiveSummary: '',
    sections: [
      {
        sectionId: 'food',
        title: 'Diet & Nutrition',
        summary: '',
        planetaryFactors: [],
        keyObservations: [],
        table: [
          {
            primaryFinding: 'Prakriti Nutrition Theme',
            details:
              'Pitta-dominant you feel best with cool, slightly sweet foods that calm fire. Light dairy, cucumber, melons, and moderate grains keep balance.',
            astrologicalReason:
              'Pitta dominance + Sun in Leo (10th) + Venus in 11th Virgo during Sun->Venus Dasha (Jun 2026-Jun 2027)',
            recommendedActions: [
              'Include cooling, slightly sweet foods like cucumber, melons, and dairy in daily meals',
            ],
          },
          {
            primaryFinding: 'Favorable Foods & Spices',
            details:
              'Earthy, light foods such as barley, quinoa, leafy greens, plus gentle spices like turmeric, coriander, and fennel support digestion and soothe Pitta.',
            astrologicalReason:
              'Venus in Virgo supports earthy foods; Moon in Aries adds digestive spark; Sun->Venus Dasha (Jun 2026-Jun 2027)',
            recommendedActions: [
              'Add turmeric, coriander, and fennel to meals for soothing digestion',
            ],
          },
          {
            primaryFinding: 'Foods to Limit or Avoid',
            details:
              'Hot, oily, and overly spicy items (chili, fried snacks, strong coffee) can inflame Pitta and disturb Agni.',
            astrologicalReason:
              'Mars in Aquarius (4th) can aggravate heat; Sun Dasha intensifies fire; Antardasha Venus (Jun 2026-Jun 2027)',
            recommendedActions: ['Reduce fried foods, chilies, and excessive coffee'],
          },
          {
            primaryFinding: 'Optimal Eating Window & Agni Strength',
            details:
              'Best to eat main meals before 8pm; avoid heavy dinner after 9pm. A light early breakfast and early dinner keep Agni strong.',
            astrologicalReason:
              'Moon in 6th Aries boosts midday energy; Sun->Venus Dasha (Jun 2026-Jun 2027)',
            recommendedActions: ['Eat main meals before 8pm and avoid heavy dinner after 9pm'],
          },
        ],
      },
    ],
    overallRecommendations: [],
    importantYogas: [],
    doshas: [],
    upcomingPeriods: [],
    disclaimer:
      'Astrological interpretations indicate tendencies and should not be considered medical, legal, or financial advice.',
  },
}

describe('structuredReportParser', () => {
  it('identifies food reports and extracts pantry, avoid list, Agni windows, and clean metadata', () => {
    expect(isFoodReport(SAMPLE_FOOD_REPORT.report)).toBe(true)

    const parsed = parseFoodReport(SAMPLE_FOOD_REPORT.report)
    expect(parsed.meta.userName).toBe('Anmol Dixit')
    expect(parsed.meta.birthLine).toBe('Born 14 Sep 2003 at 10:50')
    expect(parsed.meta.location).toBeNull()
    expect(parsed.meta.dashaBadge).toContain('Sun → Venus Dasha')

    expect(parsed.primaryDosha).toBe('Pitta-Dominant')
    const favorNames = parsed.favorFoods.map((f) => f.name)
    expect(favorNames).toEqual(
      expect.arrayContaining(['Cucumber', 'Melons', 'Leafy Greens', 'Barley', 'Quinoa', 'Turmeric', 'Coriander', 'Fennel'])
    )

    const avoidNames = parsed.limitFoods.map((a) => a.name)
    expect(avoidNames).toEqual(expect.arrayContaining(['Chili', 'Fried Snacks', 'Strong Coffee']))

    expect(parsed.eatingWindows).toHaveLength(4)
    expect(parsed.eatingWindows[2].time).toBe('Before 8:00 PM')
    expect(parsed.eatingWindows[3].time).toBe('After 9:00 PM')
    expect(parsed.eatingWindows[1].guidance).toContain('Moon in 6th Aries')
    expect(parsed.meta.placements.length).toBeGreaterThanOrEqual(4)
  })

  it('parses general structured reports cleanly without duplicating guidance items', () => {
    const careerReport: StructuredReport = {
      report: {
        header: {
          title: 'Career & Path',
          reportType: 'Career Guidance',
          generatedDate: '2026-12-30',
          birthSummary: 'Anmol Dixit, born 14 Sep 2003 at 10:50 in Jaipur.',
        },
        executiveSummary: 'Strong 10th-house leadership energy favors advisory roles.',
        sections: [
          {
            sectionId: 'career',
            title: 'Career & Professional Path',
            summary: '',
            planetaryFactors: [],
            keyObservations: [],
            table: [
              {
                primaryFinding: 'Top Career Direction',
                details: 'Systems architecture and technical advisory roles bring rapid recognition.',
                astrologicalReason: 'Sun & Mercury in 10th Leo; Sun->Venus Dasha (Jun 2026-Jun 2027)',
                recommendedActions: ['Lead technical architecture reviews weekly'],
              },
            ],
          },
        ],
        overallRecommendations: ['Lead technical architecture reviews weekly', 'Mentor junior engineers'],
        importantYogas: [{ name: 'Budhaditya Yoga', effect: 'Sharp analytical judgment', reason: 'Sun+Mercury' }],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: 'Indicative astrological guidance only.',
      },
    }

    expect(isFoodReport(careerReport.report)).toBe(false)
    const parsed = parseGeneralReport(careerReport.report)
    expect(parsed.meta.location).toBe('Jaipur')
    expect(parsed.findings).toHaveLength(1)
    expect(parsed.actions).toEqual([
      'Lead technical architecture reviews weekly',
      'Mentor junior engineers',
    ])
    expect(parsed.yogas).toHaveLength(1)
  })

  it('routes and parses Health, Career, Finance, Remedies, Strategic Insights, and Past Events reports cleanly', () => {
    const healthReport: StructuredReport = {
      report: {
        header: { title: 'Health', reportType: 'Health & Wellness', generatedDate: '2026-12-30', birthSummary: 'Anmol Dixit, born 14 Sep 2003 at 10:50.' },
        executiveSummary: '',
        sections: [{
          sectionId: 'health',
          title: 'Health & Wellness',
          summary: '',
          planetaryFactors: [],
          keyObservations: [],
          table: [
            { primaryFinding: 'Constitution & Health Themes', details: 'Pitta-dominant nervous vitality with strong stamina.', astrologicalReason: 'Sun in Leo (10th); Sun->Venus Dasha (Jun 2026-Jun 2027)', recommendedActions: ['Keep regular sleep hours'] },
            { primaryFinding: 'Strongest Physiological Vulnerability', details: 'Stomach acidity and inflammation when stressed.', astrologicalReason: 'Mars in Aquarius (4th)', recommendedActions: ['Avoid skipped meals'] },
            { primaryFinding: 'Protective Factors & Strengths', details: 'Strong natural digestion recovery and immunity.', astrologicalReason: 'Jupiter in 10th Leo', recommendedActions: ['Morning brisk walks'] },
            { primaryFinding: 'Current / Upcoming Dasha Activation', details: 'Calm steady routines thrive through Jun 2027.', astrologicalReason: 'Venus Antardasha', recommendedActions: ['Hydrate steadily'] },
          ],
        }],
        overallRecommendations: [],
        importantYogas: [],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: 'Health disclaimer.',
      },
    }
    expect(getReportDomain(healthReport.report)).toBe('health')
    const parsedHealth = parseHealthReport(healthReport.report)
    expect(parsedHealth.constitutionTitle).toBe('Pitta Constitution')
    expect(parsedHealth.vulnerabilityTags).toEqual(expect.arrayContaining(['Digestion & Agni', 'Heat & Inflammation']))
    expect(parsedHealth.actions).toHaveLength(4)

    const careerStruct: StructuredReport = {
      report: {
        header: { title: 'Career', reportType: 'Career & Professional Path', generatedDate: '2026-12-30', birthSummary: 'Anmol Dixit, born 14 Sep 2003 at 10:50.' },
        executiveSummary: '',
        sections: [{
          sectionId: 'career',
          title: 'Career & Professional Path',
          summary: '',
          planetaryFactors: [],
          keyObservations: [],
          table: [
            { primaryFinding: 'Top Career Direction 1', details: 'Roles such as product architecture, consulting, and strategy suit you.', astrologicalReason: 'Sun+Mercury in 10th', recommendedActions: ['Lead cross-team specs'] },
            { primaryFinding: 'Top Career Direction 2', details: 'Independent advisory or creative technology leadership.', astrologicalReason: 'Venus in 11th', recommendedActions: ['Build visible portfolio'] },
            { primaryFinding: 'Strongest Professional Qualities', details: 'Clear communication, analytical speed, and composure.', astrologicalReason: 'Budhaditya Yoga', recommendedActions: ['Present monthly demos'] },
            { primaryFinding: 'Current Career Phase & Timing', details: 'Jun 2026-Jun 2027 opens high-visibility promotion doors.', astrologicalReason: 'Sun->Venus Dasha', recommendedActions: ['Pitch key initiative'] },
          ],
        }],
        overallRecommendations: [],
        importantYogas: [],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: 'Career disclaimer.',
      },
    }
    expect(getReportDomain(careerStruct.report)).toBe('career')
    const parsedCareer = parseCareerReport(careerStruct.report)
    expect(parsedCareer.tracks).toHaveLength(2)
    expect(parsedCareer.tracks[0].tags).toEqual(expect.arrayContaining(['Product architecture', 'Consulting', 'Strategy']))

    const remediesStruct: StructuredReport = {
      report: {
        header: { title: 'Remedies', reportType: 'Remedies & Mitigations', generatedDate: '2026-12-30', birthSummary: '' },
        executiveSummary: '',
        sections: [{
          sectionId: 'remedies',
          title: 'Remedies',
          summary: '',
          planetaryFactors: [],
          keyObservations: [],
          table: [
            { primaryFinding: 'Primary Spiritual Remedy (Mantra)', details: 'Chant Gayatri Mantra 11 times at sunrise.', astrologicalReason: 'Sun Mahadasha', recommendedActions: ['Morning sunrise chant'] },
            { primaryFinding: 'Lifestyle & Routine Practices', details: 'Quiet evening walk without screens.', astrologicalReason: 'Venus Antardasha', recommendedActions: ['15-min dusk walk'] },
            { primaryFinding: 'Practical Actions & Charity (Daana)', details: 'Donate cooling rice or white sweets on Fridays.', astrologicalReason: '11th Venus', recommendedActions: ['Friday charity'] },
          ],
        }],
        overallRecommendations: [],
        importantYogas: [],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: '',
      },
    }
    expect(getReportDomain(remediesStruct.report)).toBe('remedies')
    expect(parseRemediesReport(remediesStruct.report).mantra.action).toBe('Morning sunrise chant')

    const financeStruct: StructuredReport = {
      report: {
        header: { title: 'Finance', reportType: 'Finance & Wealth', generatedDate: '2026-12-30', birthSummary: '' },
        executiveSummary: '',
        sections: [{
          sectionId: 'finance',
          title: 'Finance',
          summary: '',
          planetaryFactors: [],
          keyObservations: [],
          table: [
            { primaryFinding: 'Strongest Wealth Pattern', details: 'Steady compounding via salaried consulting and advisory.', astrologicalReason: '2nd & 11th lords', recommendedActions: ['Automate index SIPs'] },
            { primaryFinding: 'Income & Earning Strengths', details: 'Skills such as strategic advisory and leadership pay well.', astrologicalReason: 'Venus in 11th', recommendedActions: ['Negotiate equity upside'] },
            { primaryFinding: 'Main Financial Caution or Risk', details: 'Avoid impulsive speculative trades during Mars transits.', astrologicalReason: '8th Saturn', recommendedActions: ['Keep 6-month reserve'] },
            { primaryFinding: 'Important Financial Timing Period', details: 'Jun 2026-Jun 2027 supports network-driven gains.', astrologicalReason: 'Sun->Venus Dasha', recommendedActions: ['Review portfolio quarterly'] },
          ],
        }],
        overallRecommendations: [],
        importantYogas: [],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: '',
      },
    }
    expect(getReportDomain(financeStruct.report)).toBe('finance')
    expect(parseFinanceReport(financeStruct.report).actions).toHaveLength(4)

    const strategicStruct: StructuredReport = {
      report: {
        header: { title: 'Strategy', reportType: 'Strategic Insights', generatedDate: '2026-12-30', birthSummary: '' },
        executiveSummary: '',
        sections: [{
          sectionId: 'strategic_insights',
          title: 'Strategic Insights',
          summary: '',
          planetaryFactors: [],
          keyObservations: [],
          table: [
            { primaryFinding: 'Strategic Verdict — Proceed with Caution', details: 'Favorable long-term timing; stage commitments gradually.', astrologicalReason: 'Sun->Venus', recommendedActions: ['Start with pilot scope'] },
            { primaryFinding: 'Key Supporting Factors', details: 'Strong 10th house Sun. Helpful 11th house Venus gains.', astrologicalReason: 'Dasha support', recommendedActions: ['Leverage mentors'] },
            { primaryFinding: 'Risk Factors', details: '8th-house Saturn asks for patience with timelines.', astrologicalReason: 'Saturn transit', recommendedActions: ['Add 20% buffer'] },
            { primaryFinding: 'Next 3 Months', details: 'Ideal for discovery and planning.', astrologicalReason: 'Venus sub-period', recommendedActions: ['Finalize specs'] },
          ],
        }],
        overallRecommendations: [],
        importantYogas: [],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: '',
      },
    }
    expect(getReportDomain(strategicStruct.report)).toBe('strategic_insights')
    const parsedStrategic = parseStrategicReport(strategicStruct.report)
    expect(parsedStrategic.verdictTone).toBe('amber')
    expect(parsedStrategic.windows).toHaveLength(1)

    const pastEventsStruct: StructuredReport = {
      report: {
        header: { title: 'Events', reportType: 'Past Events', generatedDate: '2026-12-30', birthSummary: '' },
        executiveSummary: '',
        sections: [{
          sectionId: 'past_events',
          title: 'Past Events',
          summary: '',
          planetaryFactors: [],
          keyObservations: [],
          table: [
            { primaryFinding: 'Education Milestone', details: '2021–2024 breakthrough (88% likelihood score) in technical degree.', astrologicalReason: 'Jupiter period', recommendedActions: [] },
          ],
        }],
        overallRecommendations: [],
        importantYogas: [],
        doshas: [],
        upcomingPeriods: [],
        disclaimer: '',
      },
    }
    expect(getReportDomain(pastEventsStruct.report)).toBe('past_events')
    const parsedPast = parsePastEventsReport(pastEventsStruct.report)
    expect(parsedPast.events[0].likelihood).toBe(88)
    expect(parsedPast.events[0].window).toBe('2021–2024')
  })
})
