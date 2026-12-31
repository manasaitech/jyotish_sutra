import { useState } from 'react'
import {
  NORTH_INDIAN_HOUSES,
  getHouseSignNumber,
  PLANET_INFO_MAP,
} from '../../utils/kundliGeometry'
import { formatPlanetWithHindi } from '../../utils/hindiMapping'
import { extractLuckyInfo, formatDashaStrip, shortSignName } from './Design2Layout'

const WIDE_HOUSE_POLYGONS: Record<number, string> = {
  1: '260,6 387,85.5 260,165 133,85.5',
  2: '6,6 260,6 133,85.5',
  3: '6,6 133,85.5 6,165',
  4: '6,165 133,85.5 260,165 133,244.5',
  5: '6,165 133,244.5 6,324',
  6: '6,324 133,244.5 260,324',
  7: '260,165 387,244.5 260,324 133,244.5',
  8: '260,324 387,244.5 514,324',
  9: '387,244.5 514,165 514,324',
  10: '260,165 387,85.5 514,165 387,244.5',
  11: '387,85.5 514,6 514,165',
  12: '260,6 514,6 387,85.5',
}

const WIDE_HOUSE_CENTERS: Record<
  number,
  { signX: number; signY: number; planetX: number; planetY: number }
> = {
  1: { signX: 260, signY: 36, planetX: 260, planetY: 102 },
  2: { signX: 133, signY: 26, planetX: 133, planetY: 56 },
  3: { signX: 30, signY: 85.5, planetX: 74, planetY: 85.5 },
  4: { signX: 52, signY: 165, planetX: 148, planetY: 165 },
  5: { signX: 30, signY: 244.5, planetX: 74, planetY: 244.5 },
  6: { signX: 133, signY: 304, planetX: 133, planetY: 274 },
  7: { signX: 260, signY: 294, planetX: 260, planetY: 228 },
  8: { signX: 387, signY: 304, planetX: 387, planetY: 274 },
  9: { signX: 490, signY: 244.5, planetX: 446, planetY: 244.5 },
  10: { signX: 468, signY: 165, planetX: 372, planetY: 165 },
  11: { signX: 490, signY: 85.5, planetX: 446, planetY: 85.5 },
  12: { signX: 387, signY: 26, planetX: 387, planetY: 56 },
}

interface KundliCardV2Props {
  chartData: any
  birthData?: any
  computed?: any
  showGrahaTable?: boolean
  onToggleGrahaTable?: () => void
}

export default function KundliCardV2({
  chartData,
  birthData,
  computed,
  showGrahaTable: controlledShowGrahaTable,
  onToggleGrahaTable,
}: KundliCardV2Props) {
  const [internalShowGrahaTable, setInternalShowGrahaTable] = useState(false)
  const showGrahaTable =
    controlledShowGrahaTable !== undefined ? controlledShowGrahaTable : internalShowGrahaTable
  const handleToggleGrahaTable = () => {
    if (onToggleGrahaTable) {
      onToggleGrahaTable()
    } else {
      setInternalShowGrahaTable((prev) => !prev)
    }
  }
  const [hoveredHouse, setHoveredHouse] = useState<number | null>(null)
  const [pinnedHouse, setPinnedHouse] = useState<number | null>(null)
  const [showAyanamshaTip, setShowAyanamshaTip] = useState(false)

  const ascSign = chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign || 'Aries'
  const moonSign = chartData?.metadata?.moon_sign || chartData?.moon_sign || 'Cancer'
  const nakshatra = chartData?.metadata?.nakshatra || chartData?.nakshatra || 'Pushya'
  const pada = chartData?.metadata?.pada || chartData?.pada || 1
  const dashaLabel = formatDashaStrip(chartData, birthData)
  const lucky = extractLuckyInfo(computed, chartData)

  const isLagnaExcluded =
    ascSign?.toLowerCase().includes('excluded') ||
    ascSign?.toLowerCase().includes('estimated') ||
    chartData?.mode === 'prashna' ||
    chartData?.mode === 'partial'

  const planets = chartData?.raw_positions || chartData?.planets || {}

  const housePlanets: Record<number, Array<{ key: string; data: any }>> = {}
  for (let h = 1; h <= 12; h++) {
    housePlanets[h] = []
  }

  Object.entries(planets).forEach(([pName, pData]: [string, any]) => {
    const houseNum = Number(pData?.house) || 1
    if (housePlanets[houseNum]) {
      housePlanets[houseNum].push({ key: pName.toLowerCase(), data: pData })
    }
  })

  const activeHouse = hoveredHouse ?? pinnedHouse
  const activeHouseInfo = activeHouse ? NORTH_INDIAN_HOUSES[activeHouse] : null
  const activeHousePlanets = activeHouse ? housePlanets[activeHouse] || [] : []

  const vitals = [
    {
      label: 'Lagna',
      value: shortSignName(ascSign),
      icon: 'north_east',
      iconBg: 'var(--d2-primary-soft)',
      iconColor: 'var(--d2-primary)',
      highlight: false,
    },
    {
      label: 'Moon',
      value: shortSignName(moonSign),
      icon: 'dark_mode',
      iconBg: 'var(--d2-bg-card)',
      iconColor: 'var(--d2-primary)',
      highlight: false,
    },
    {
      label: 'Nakshatra',
      value: `${nakshatra} (${pada})`,
      icon: 'auto_awesome',
      iconBg: 'var(--d2-success-bg)',
      iconColor: 'var(--d2-success)',
      highlight: false,
    },
    {
      label: 'Dasha',
      value: dashaLabel,
      icon: 'schedule',
      iconBg: 'var(--d2-accent)',
      iconColor: 'var(--d2-text-main)',
      highlight: true,
    },
  ]

  return (
    <section
      className="d2-card p-4 xl:p-5 flex flex-col justify-between gap-2.5 h-full min-h-0"
      aria-label="Lagna Chart"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2
            className="d2-display text-xl sm:text-2xl font-bold leading-tight truncate"
            style={{ color: 'var(--d2-text-main)' }}
          >
            Lagna Chart
          </h2>
          <p className="text-[11px] font-medium mt-0.5 truncate" style={{ color: 'var(--d2-text-secondary)' }}>
            Sidereal Lahiri · H1 = {shortSignName(ascSign)}
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleGrahaTable}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border"
          style={{
            backgroundColor: showGrahaTable ? 'var(--d2-primary)' : 'var(--d2-bg-card)',
            color: showGrahaTable ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
            borderColor: 'var(--d2-border)',
          }}
        >
          <span className="material-symbols-outlined text-sm leading-none" style={{ color: showGrahaTable ? 'var(--d2-text-on-primary)' : 'var(--d2-primary)' }}>
            {showGrahaTable ? 'grid_view' : 'table_chart'}
          </span>
          <span>{showGrahaTable ? 'Lagna Chart' : '9 Grahas'}</span>
        </button>
      </div>

      {/* Main Chart OR 9 Grahas Table — clean borderless full-bleed wide rectangular chart */}
      {!showGrahaTable ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative w-full">
          <div className="w-full h-full max-h-[310px] xl:max-h-[345px] min-h-[245px] relative flex items-center justify-center">
            <svg
              viewBox="4 4 512 322"
              preserveAspectRatio="none"
              className={`w-full h-full select-none transition-all duration-200 ${
                isLagnaExcluded ? 'blur-md opacity-45' : ''
              }`}
              aria-label="D1 North Indian Kundli Chart"
            >
                <defs>
                  <clipPath id="d2-kundli-clip">
                    <rect x="6" y="6" width="508" height="318" rx="14" />
                  </clipPath>
                </defs>

                {/* Crisp white inner canvas */}
                <rect
                  x="6"
                  y="6"
                  width="508"
                  height="318"
                  rx="14"
                  fill="var(--d2-bg-card)"
                />

                <g clipPath="url(#d2-kundli-clip)">
                  {/* Interactive 12-House Polygons with harmonious semantic tints at rest + hover/pin highlight */}
                  {Object.entries(WIDE_HOUSE_POLYGONS).map(([hStr, points]) => {
                    const hNum = Number(hStr)
                    const isHighlighted = activeHouse === hNum
                    const isPinned = pinnedHouse === hNum
                    const planetsHere = housePlanets[hNum] || []
                    const hasStrong = planetsHere.some(
                      (p) => p.data?.dignity === 'exalted' || p.data?.dignity === 'own'
                    )
                    const hasSensitive = planetsHere.some(
                      (p) =>
                        p.data?.dignity === 'debilitated' ||
                        p.key === 'saturn' ||
                        p.key === 'rahu' ||
                        p.key === 'ketu'
                    )

                    let fillColor = 'transparent'
                    let baseOpacity = 0

                    if (hNum === 1) {
                      fillColor = 'var(--d2-primary-soft)'
                      baseOpacity = 0.72
                    } else if (hasStrong) {
                      fillColor = 'var(--d2-tile-gold-bg)'
                      baseOpacity = 0.62
                    } else if (hasSensitive) {
                      fillColor = 'var(--d2-tile-blush-bg)'
                      baseOpacity = 0.6
                    } else if (planetsHere.length > 0) {
                      fillColor = 'var(--d2-bg-subtle)'
                      baseOpacity = 0.55
                    }

                    if (isHighlighted && baseOpacity === 0) {
                      fillColor = 'var(--d2-primary-soft)'
                    }

                    const fillOpacity = isHighlighted
                      ? Math.max(baseOpacity, 0.9)
                      : baseOpacity

                    return (
                      <polygon
                        key={`poly-${hNum}`}
                        points={points}
                        fill={fillColor}
                        fillOpacity={fillOpacity}
                        stroke={isHighlighted ? 'var(--d2-coral)' : 'none'}
                        strokeWidth={isPinned ? '2.4' : isHighlighted ? '2' : '0'}
                        strokeLinejoin="round"
                        onMouseEnter={() => setHoveredHouse(hNum)}
                        onMouseLeave={() => setHoveredHouse(null)}
                        onClick={() => setPinnedHouse((prev) => (prev === hNum ? null : hNum))}
                        className="cursor-pointer transition-all duration-200"
                      />
                    )
                  })}

                  {/* Internal Chart Grid Lines (clipped cleanly inside rounded box) */}
                  <g pointerEvents="none">
                    <line
                      x1="6"
                      y1="6"
                      x2="514"
                      y2="324"
                      stroke="var(--d2-coral)"
                      strokeOpacity="0.52"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="514"
                      y1="6"
                      x2="6"
                      y2="324"
                      stroke="var(--d2-coral)"
                      strokeOpacity="0.52"
                      strokeWidth="1.5"
                    />
                    <polygon
                      points="260,6 514,165 260,324 6,165"
                      fill="none"
                      stroke="var(--d2-coral)"
                      strokeOpacity="0.62"
                      strokeWidth="1.6"
                    />
                  </g>
                </g>

                {/* Clean chart perimeter matching internal diamond grid */}
                <rect
                  x="6"
                  y="6"
                  width="508"
                  height="318"
                  rx="14"
                  fill="none"
                  stroke="var(--d2-coral)"
                  strokeOpacity="0.58"
                  strokeWidth="1.6"
                  pointerEvents="none"
                />

              {Object.entries(WIDE_HOUSE_CENTERS).map(([hStr, houseInfo]) => {
                const hNum = Number(hStr)
                const signNum = getHouseSignNumber(hNum, ascSign)
                const planetsInHouse = housePlanets[hNum] || []
                const isHighlighted = activeHouse === hNum

                return (
                  <g
                    key={hNum}
                    pointerEvents="none"
                  >
                    <text
                      x={houseInfo.signX}
                      y={houseInfo.signY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="13"
                      fontWeight={isHighlighted ? '800' : '600'}
                      fill={isHighlighted ? 'var(--d2-primary)' : 'var(--d2-text-secondary)'}
                    >
                      {signNum}
                    </text>

                    {hNum === 1 && (
                      <g transform={`translate(${houseInfo.planetX}, ${planetsInHouse.length > 0 ? houseInfo.planetY - 22 : houseInfo.planetY})`}>
                        <rect
                          x="-22"
                          y="-12"
                          width="44"
                          height="24"
                          rx="11"
                          fill="var(--d2-primary)"
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="12"
                          fontWeight="800"
                          fill="#FFFFFF"
                        >
                          Asc
                        </text>
                      </g>
                    )}

                    {planetsInHouse.length > 0 && (
                      <g transform={`translate(${houseInfo.planetX}, ${hNum === 1 ? houseInfo.planetY + 12 : houseInfo.planetY})`}>
                        {planetsInHouse.map((p, idx) => {
                          const info = PLANET_INFO_MAP[p.key] || {
                            short: p.key.slice(0, 2).toUpperCase(),
                          }
                          const total = planetsInHouse.length
                          const spacing = total >= 3 ? 30 : 34
                          const offsetX = (idx - (total - 1) / 2) * spacing
                          const isCoralPlanet = p.key === 'mars' || p.key === 'venus' || p.key === 'sun'
                          const isMintPlanet = p.key === 'saturn' || p.key === 'mercury' || p.key === 'jupiter'

                          return (
                            <g key={p.key} transform={`translate(${offsetX}, 0)`}>
                              <circle
                                r="14"
                                fill={p.key === 'sun' ? 'var(--d2-accent-soft)' : 'var(--d2-bg-card)'}
                                stroke={
                                  isHighlighted
                                    ? 'var(--d2-primary)'
                                    : isCoralPlanet
                                      ? 'var(--d2-coral)'
                                      : isMintPlanet
                                        ? 'var(--d2-success)'
                                        : 'var(--d2-primary)'
                                }
                                strokeWidth="1.6"
                              />
                              <text
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontSize="11.5"
                                fontWeight="800"
                                fill="var(--d2-text-main)"
                              >
                                {info.short}
                              </text>
                            </g>
                          )
                        })}
                      </g>
                    )}
                  </g>
                )
              })}
            </svg>

            {/* Interactive hover / click-to-pin caption inside bottom edge of chart frame */}
            {activeHouseInfo && !isLagnaExcluded && (
              <div
                className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full border text-xs font-semibold whitespace-nowrap pointer-events-none"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  borderColor: pinnedHouse === activeHouse ? 'var(--d2-primary)' : 'var(--d2-border)',
                  color: 'var(--d2-text-main)',
                  boxShadow: 'var(--d2-shadow-card)',
                }}
              >
                {activeHouseInfo.name}
                {activeHousePlanets.length > 0
                  ? ` · ${activeHousePlanets.map((p) => p.key.slice(0, 2).toUpperCase()).join(', ')}`
                  : ''}
                {pinnedHouse === activeHouse ? ' (Pinned)' : ''}
              </div>
            )}

            {isLagnaExcluded && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center rounded-[26px] backdrop-blur-xs"
                style={{ backgroundColor: 'rgba(255, 253, 247, 0.85)' }}
              >
                <span
                  className="material-symbols-outlined text-3xl mb-1.5"
                  style={{ color: 'var(--d2-primary)' }}
                >
                  schedule
                </span>
                <p className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  Exact Birth Time Needed
                </p>
                <p className="text-xs mt-1" style={{ color: 'var(--d2-text-secondary)' }}>
                  Lagna chart is hidden without birth time, but you can still ask Jyotish AI.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto d2-scroll-thin pr-1">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr
                className="border-b text-xs uppercase tracking-wide sticky top-0"
                style={{
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-secondary)',
                  backgroundColor: 'var(--d2-bg-card)',
                }}
              >
                <th className="py-2 font-semibold">Graha</th>
                <th className="py-2 font-semibold">Rashi</th>
                <th className="py-2 font-semibold text-right">House</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--d2-border-subtle)' }}>
              {Object.entries(planets).map(([pName, pData]: [string, any]) => {
                const dignity = pData?.dignity
                const isStrong = dignity === 'exalted' || dignity === 'own'
                const isWeak = dignity === 'debilitated'
                return (
                  <tr key={pName} style={{ borderColor: 'var(--d2-border-subtle)' }}>
                    <td
                      className="py-1.5 font-semibold text-sm"
                      style={{ color: 'var(--d2-text-main)' }}
                    >
                      {formatPlanetWithHindi(pName).split(' (')[0]}
                      {pData?.retrograde && (
                        <span
                          className="ml-1.5 px-1.5 py-0.5 rounded text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--d2-accent-soft)',
                            color: 'var(--d2-text-main)',
                          }}
                        >
                          R
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 text-sm" style={{ color: 'var(--d2-text-secondary)' }}>
                      {pData?.sign || '—'}{' '}
                      {typeof pData?.degree === 'number' ? `(${pData.degree.toFixed(1)}°)` : ''}
                    </td>
                    <td className="py-1.5 text-right text-sm font-semibold">
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold"
                        style={{
                          backgroundColor: isStrong
                            ? 'var(--d2-success-bg)'
                            : isWeak
                              ? 'var(--d2-accent-soft)'
                              : 'var(--d2-bg-subtle)',
                          color: isStrong ? 'var(--d2-success)' : 'var(--d2-text-main)',
                        }}
                      >
                        H{pData?.house || '?'}
                        {dignity && dignity !== 'neutral' && dignity !== 'Direct'
                          ? ` · ${dignity}`
                          : ''}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Chart Details directly below the chart */}
      <div className="grid grid-cols-2 gap-2.5 shrink-0">
        <div
          className="px-3.5 py-2.5 rounded-2xl border min-w-0"
          style={{
            backgroundColor: 'var(--d2-bg-subtle)',
            borderColor: 'var(--d2-border-subtle)',
          }}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-text-secondary)' }}>
            Birth Details
          </div>
          <div className="text-xs sm:text-sm font-bold truncate mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
            {birthData?.dateOfBirth || '—'}
            {birthData?.timeOfBirth ? ` · ${birthData.timeOfBirth}` : ''}
          </div>
        </div>

        <div
          className="px-3.5 py-2.5 rounded-2xl border min-w-0"
          style={{
            backgroundColor: 'var(--d2-tile-blush-bg)',
            borderColor: 'var(--d2-coral-border)',
          }}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-tile-blush-sub)' }}>
            Lucky & Element
          </div>
          <div className="text-xs sm:text-sm font-bold truncate mt-0.5" style={{ color: 'var(--d2-tile-blush-ink)' }}>
            {lucky.color} · #{lucky.number} · {String(lucky.day || '').slice(0, 3)} · {lucky.element}
          </div>
        </div>
      </div>

      {/* Compact Horizontal Lagna / Moon / Nakshatra / Dasha Pills */}
      <div className="grid grid-cols-2 gap-2 shrink-0">
        {vitals.map((v) => (
          <div
            key={v.label}
            className="px-2.5 sm:px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-1.5 transition-all"
            style={{
              backgroundColor: v.highlight ? 'var(--d2-accent-soft)' : 'var(--d2-bg-subtle)',
              borderColor: v.highlight ? 'var(--d2-accent-border)' : 'var(--d2-border-subtle)',
            }}
          >
            <span
              className="text-xs font-medium shrink-0"
              style={{ color: v.highlight ? 'var(--d2-tile-gold-sub)' : 'var(--d2-text-secondary)' }}
            >
              {v.label}
            </span>
            <span
              className="text-xs sm:text-sm font-bold truncate text-right"
              style={{ color: 'var(--d2-text-main)' }}
            >
              {v.value}
            </span>
          </div>
        ))}
      </div>

      {/* Footer with secondary Ayanamsha tooltip */}
      <div
        className="pt-1.5 border-t flex items-center justify-between gap-2 text-xs shrink-0 relative"
        style={{
          borderColor: 'var(--d2-border-subtle)',
          color: 'var(--d2-text-secondary)',
        }}
      >
        <button
          type="button"
          onClick={() => setShowAyanamshaTip((prev) => !prev)}
          onMouseEnter={() => setShowAyanamshaTip(true)}
          onMouseLeave={() => setShowAyanamshaTip(false)}
          className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer hover:underline"
          style={{ color: 'var(--d2-text-secondary)' }}
        >
          <span>Sidereal Lahiri</span>
          <span className="material-symbols-outlined text-sm">info</span>
        </button>

        {showAyanamshaTip && (
          <div
            role="tooltip"
            className="absolute bottom-8 left-0 z-20 p-3 rounded-2xl border text-xs max-w-[260px]"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
              color: 'var(--d2-text-main)',
              boxShadow: 'var(--d2-shadow-elevated)',
            }}
          >
            Calculated using Swiss Ephemeris Sidereal Lahiri Ayanamsha (Chitra Paksha) with exact
            birth coordinates.
          </div>
        )}

        <span
          className="px-2.5 py-0.5 rounded-full text-xs font-bold"
          style={{
            backgroundColor: 'var(--d2-primary-soft)',
            color: 'var(--d2-primary)',
          }}
        >
          {birthData?.placeName || 'Saved chart'}
        </span>
      </div>
    </section>
  )
}
