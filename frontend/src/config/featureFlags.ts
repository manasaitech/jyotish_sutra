/**
 * Feature Flags Configuration
 * Controls feature availability and tab visibility across JyotishaSutra AI.
 */

export interface FeatureFlags {
  enableOverviewTab: boolean
  enableYear2027Tab: boolean
  enableCareerTab: boolean
  enableDashaTimelineTab: boolean
  enableMarriageTab: boolean
  enableMatchingTab: boolean
  enableHealthTab: boolean
  enableFoodTab: boolean
  enableRemediesTab: boolean
  enableFinanceTab: boolean
  enablePersonalityTab: boolean
  enableSpiritualTab: boolean
  enableDoshasTab: boolean
  enableStrategicInsightsTab: boolean
  enablePastEventsTab: boolean
  enableWoundsTraumaTab: boolean
  enableGiftsTalentsTab: boolean
  enableSoulGrowthTab: boolean
  enableDownloadPdf: boolean
  freePredictionLimitEnabled: boolean
}

export const FEATURE_FLAGS: FeatureFlags = {
  enableOverviewTab: true,
  enableYear2027Tab: true, // ✅ Enabled "Know Your Year: Aapka 2027 Kaisa Rahega" tab
  enableCareerTab: true,
  enableDashaTimelineTab: true, // ✅ Enabled Vimshottari Dasha Timeline tab
  enableMarriageTab: true,
  enableMatchingTab: true,    // ✅ Enabled Kundli Matching (Gun Milan) tab
  enableHealthTab: true,
  enableFoodTab: true,
  enableRemediesTab: true,    // ✅ Enabled Remedies tab
  enableFinanceTab: true,
  enablePersonalityTab: true, // ✅ Enabled Personality tab
  enableSpiritualTab: false,   // ❌ Disabled via feature flag per request
  enableDoshasTab: true,       // ✅ Enabled Dosha Analysis tab
  enableStrategicInsightsTab: true, // ✅ Enabled Strategic Insights tab
  enablePastEventsTab: false,        // ❌ Disabled Past Events Discovery tab
  enableWoundsTraumaTab: true,      // ✅ Enabled Wounds & Trauma tab
  enableGiftsTalentsTab: true,      // ✅ Enabled Gifts & Talents tab
  enableSoulGrowthTab: true,        // ✅ Enabled Soul Growth tab
  enableDownloadPdf: false,         // ❌ Flagged off for now per user request
  freePredictionLimitEnabled: true, // Enables enforcement of the 3-request free prediction limit
}


/** Check if a specific tab ID is enabled by feature flags */
export function isTabEnabled(tabId: string): boolean {
  switch (tabId) {
    case 'overview':
      return FEATURE_FLAGS.enableOverviewTab
    case 'year_2027':
      return FEATURE_FLAGS.enableYear2027Tab
    case 'career':
      return FEATURE_FLAGS.enableCareerTab
    case 'dasha_timeline':
      return FEATURE_FLAGS.enableDashaTimelineTab
    case 'marriage':
      return FEATURE_FLAGS.enableMarriageTab
    case 'matching':
      return FEATURE_FLAGS.enableMatchingTab
    case 'health':
      return FEATURE_FLAGS.enableHealthTab
    case 'food':
      return FEATURE_FLAGS.enableFoodTab
    case 'remedies':
      return FEATURE_FLAGS.enableRemediesTab
    case 'finance':
      return FEATURE_FLAGS.enableFinanceTab
    case 'personality':
      return FEATURE_FLAGS.enablePersonalityTab
    case 'spiritual':
      return FEATURE_FLAGS.enableSpiritualTab
    case 'doshas':
      return FEATURE_FLAGS.enableDoshasTab
    case 'strategic_insights':
      return FEATURE_FLAGS.enableStrategicInsightsTab
    case 'past_events':
      return FEATURE_FLAGS.enablePastEventsTab
    case 'wounds_trauma':
      return FEATURE_FLAGS.enableWoundsTraumaTab
    case 'gifts_talents':
      return FEATURE_FLAGS.enableGiftsTalentsTab
    case 'soul_growth':
      return FEATURE_FLAGS.enableSoulGrowthTab
    default:
      return true
  }
}
