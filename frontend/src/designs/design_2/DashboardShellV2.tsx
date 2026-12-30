import type { UserProfile } from '../../types/profile'
import type { TabType } from '../../components/dashboard/TabNavigation'
import TabPanel, { type TabCacheItem } from '../../components/dashboard/TabPanel'
import OnboardingTour from '../../components/dashboard/OnboardingTour'
import Design2Layout from './Design2Layout'

interface DashboardShellV2Props {
  activeTab: TabType
  chartData: any
  computed?: any
  birthData: any
  sessionId: string
  userId: string
  apiBaseUrl: string
  profiles?: UserProfile[]
  activeProfileId?: string
  onOpenProfile?: () => void
  onOpenPricing?: () => void
  tabCache: Record<string, TabCacheItem>
  onUpdateCacheByKey: (key: string, item: TabCacheItem) => void
  historyLoaded: boolean
}

export default function DashboardShellV2({
  activeTab,
  chartData,
  computed,
  birthData,
  sessionId,
  userId,
  apiBaseUrl,
  profiles = [],
  activeProfileId,
  onOpenProfile,
  onOpenPricing,
  tabCache,
  onUpdateCacheByKey,
  historyLoaded,
}: DashboardShellV2Props) {
  return (
    <Design2Layout
      activeTab={activeTab}
      chartData={chartData}
      computed={computed}
      birthData={birthData}
      apiBaseUrl={apiBaseUrl}
      profiles={profiles}
      activeProfileId={activeProfileId}
      onOpenProfile={onOpenProfile}
      onOpenPricing={onOpenPricing}
      viewportLocked={false}
    >
      <div className="w-full space-y-6">
        <TabPanel
          key={`${activeProfileId}-${activeTab}`}
          tab={activeTab}
          chartData={chartData}
          computed={computed}
          birthData={birthData}
          sessionId={sessionId}
          userId={userId}
          apiBaseUrl={apiBaseUrl}
          tabCacheMap={tabCache}
          onUpdateCacheByKey={onUpdateCacheByKey}
          onOpenPricing={onOpenPricing}
          profiles={profiles}
          historyLoaded={historyLoaded}
        />
      </div>
      <OnboardingTour />
    </Design2Layout>
  )
}
