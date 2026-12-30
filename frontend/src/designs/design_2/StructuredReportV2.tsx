import { useRef, useState } from 'react'
import type { StructuredReport } from '../../types/structuredReport'
import {
  getReportDomain,
  parseCareerReport,
  parseFinanceReport,
  parseFoodReport,
  parseGeneralReport,
  parseHealthReport,
  parsePastEventsReport,
  parseRemediesReport,
  parseStrategicReport,
} from './structuredReportParser'
import FoodReportViewV2 from './reports/FoodReportViewV2'
import {
  CareerReportViewV2,
  FinanceReportViewV2,
  GeneralReportViewV2,
  HealthReportViewV2,
  PastEventsReportViewV2,
  RemediesReportViewV2,
  StrategicReportViewV2,
} from './reports/DomainReportsV2'

interface StructuredReportV2Props {
  report: StructuredReport
}

export default function StructuredReportV2({ report }: StructuredReportV2Props) {
  const basisSectionRef = useRef<HTMLDivElement>(null)
  const [basisExpanded, setBasisExpanded] = useState(false)

  const r = report?.report
  if (!r) return null

  const handleOpenBasis = () => {
    setBasisExpanded(true)
    setTimeout(() => {
      basisSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 60)
  }

  const sharedDrawerProps = {
    basisExpanded,
    onToggleBasis: () => setBasisExpanded((prev) => !prev),
    onOpenBasis: handleOpenBasis,
    basisRef: basisSectionRef,
  }

  switch (getReportDomain(r)) {
    case 'food':
      return <FoodReportViewV2 food={parseFoodReport(r)} {...sharedDrawerProps} />
    case 'health':
      return <HealthReportViewV2 health={parseHealthReport(r)} {...sharedDrawerProps} />
    case 'career':
      return <CareerReportViewV2 career={parseCareerReport(r)} {...sharedDrawerProps} />
    case 'finance':
      return <FinanceReportViewV2 finance={parseFinanceReport(r)} {...sharedDrawerProps} />
    case 'remedies':
      return <RemediesReportViewV2 remedies={parseRemediesReport(r)} {...sharedDrawerProps} />
    case 'strategic_insights':
      return <StrategicReportViewV2 strategic={parseStrategicReport(r)} {...sharedDrawerProps} />
    case 'past_events':
      return <PastEventsReportViewV2 pastEvents={parsePastEventsReport(r)} {...sharedDrawerProps} />
    default:
      return <GeneralReportViewV2 general={parseGeneralReport(r)} {...sharedDrawerProps} />
  }
}
