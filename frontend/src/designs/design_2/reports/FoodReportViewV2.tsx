import { useState, type RefObject } from 'react'
import type { FoodCategory, ParsedFoodReport } from '../structuredReportParser'
import { AstrologicalBasisDrawer, DisclaimerBar, HeroStripV2 } from './ReportSharedV2'

export default function FoodReportViewV2({
  food,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: {
  food: ParsedFoodReport
  basisExpanded: boolean
  onToggleBasis: () => void
  onOpenBasis: () => void
  basisRef: RefObject<HTMLDivElement | null>
}) {
  const [activeCategory, setActiveCategory] = useState<'All' | FoodCategory>('All')
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(
    () => new Set(food.favorFoods.slice(0, 3).map((item) => item.id))
  )
  const [activeWindowId, setActiveWindowId] = useState<'breakfast' | 'lunch' | 'dinner' | 'late'>('lunch')
  const [copiedToast, setCopiedToast] = useState<string | null>(null)

  const filteredFavor =
    activeCategory === 'All'
      ? food.favorFoods
      : food.favorFoods.filter((f) => f.category === activeCategory)

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleCopyGrocery = () => {
    const selected =
      pinnedIds.size > 0
        ? food.favorFoods.filter((f) => pinnedIds.has(f.id))
        : food.favorFoods
    const text = `Ayurvedic Diet List (${food.primaryDosha}):\n- ${selected
      .map((item) => `${item.name} (${item.category})`)
      .join('\n- ')}`
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedToast(`Copied ${selected.length} items`)
    setTimeout(() => setCopiedToast(null), 2200)
  }

  const activeWindow =
    food.eatingWindows.find((w) => w.id === activeWindowId) || food.eatingWindows[0]

  const toneStyle = (tone: 'success' | 'amber' | 'primary' | 'coral') => {
    switch (tone) {
      case 'success':
        return { bg: 'var(--d2-success-bg)', border: 'var(--d2-success-border)', text: 'var(--d2-success)' }
      case 'amber':
        return { bg: 'var(--d2-amber-bg)', border: 'var(--d2-amber-border)', text: 'var(--d2-amber)' }
      case 'coral':
        return { bg: 'var(--d2-coral-bg)', border: 'var(--d2-coral-border)', text: 'var(--d2-coral-deep)' }
      default:
        return { bg: 'var(--d2-primary-soft)', border: 'var(--d2-border)', text: 'var(--d2-primary)' }
    }
  }

  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={food.meta}
        categoryIcon="eco"
        highlightIcon="local_fire_department"
        highlightTone="amber"
        highlightLabel="Prakriti Theme"
        highlightTitle={food.primaryDosha}
        highlightSub={food.doshaGoal}
        takeaway={food.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                  style={{ color: 'var(--d2-success)' }}
                >
                  <span className="material-symbols-outlined text-base">check_circle</span>
                  <span>Favor &amp; Balance</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--d2-text-secondary)' }}>
                  Tap any item to pin it to your daily pantry checklist.
                </p>
              </div>

              {pinnedIds.size > 0 && (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
                  style={{
                    backgroundColor: 'var(--d2-success-bg)',
                    borderColor: 'var(--d2-success-border)',
                    color: 'var(--d2-success)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">shopping_basket</span>
                  <span>{pinnedIds.size} pinned</span>
                </span>
              )}
            </div>

            {food.categories.length > 2 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter favorable foods">
                {food.categories.map((cat) => {
                  const isActive = activeCategory === cat
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className="px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                      style={{
                        backgroundColor: isActive ? 'var(--d2-success)' : 'var(--d2-bg-page)',
                        borderColor: isActive ? 'var(--d2-success)' : 'var(--d2-border)',
                        color: isActive ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
                      }}
                    >
                      {cat}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {filteredFavor.map((item) => {
                const pinned = pinnedIds.has(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => togglePin(item.id)}
                    title={item.note}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer"
                    style={{
                      backgroundColor: pinned ? 'var(--d2-success)' : 'var(--d2-success-bg)',
                      borderColor: pinned ? 'var(--d2-success)' : 'var(--d2-success-border)',
                      color: pinned ? 'var(--d2-text-on-primary)' : 'var(--d2-success)',
                    }}
                  >
                    <span>{pinned ? '✓' : '+'}</span>
                    <span>{item.name}</span>
                    <span className="opacity-75 hidden sm:inline font-normal">· {item.category}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--d2-border-subtle)' }}
          >
            <span className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
              {copiedToast || 'Cooling, balanced foods nourish without aggravating heat.'}
            </span>
            <div className="flex items-center gap-2">
              {pinnedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setPinnedIds(new Set())}
                  className="text-xs font-medium px-2.5 py-1 rounded-full cursor-pointer"
                  style={{ color: 'var(--d2-text-secondary)' }}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyGrocery}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-success-bg)',
                  borderColor: 'var(--d2-success-border)',
                  color: 'var(--d2-success)',
                }}
              >
                <span className="material-symbols-outlined text-sm">content_copy</span>
                <span>{pinnedIds.size > 0 ? `Copy Pinned (${pinnedIds.size})` : 'Copy Grocery List'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <div
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--d2-coral-deep)' }}
              >
                <span className="material-symbols-outlined text-base">local_fire_department</span>
                <span>Limit or Avoid</span>
              </div>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                {food.limitIntro}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {food.limitFoods.map((item) => (
                <span
                  key={item.id}
                  title={item.reason}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border"
                  style={{
                    backgroundColor: 'var(--d2-coral-bg)',
                    borderColor: 'var(--d2-coral-border)',
                    color: 'var(--d2-coral-deep)',
                  }}
                >
                  <span>×</span>
                  <span>{item.name}</span>
                </span>
              ))}
            </div>
          </div>

          <div
            className="rounded-2xl border p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--d2-coral-bg)',
              borderColor: 'var(--d2-coral-border)',
              color: 'var(--d2-coral-deep)',
            }}
          >
            <span className="material-symbols-outlined text-base shrink-0 mt-0.5">error</span>
            <div>
              <strong className="font-semibold">Chart trigger: </strong>
              {food.whyLimitText}
            </div>
          </div>
        </div>
      </section>

      <section className="d2-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-primary)' }}
            >
              <span className="material-symbols-outlined text-base">wb_sunny</span>
              <span>Optimal Eating Window &amp; Agni Strength</span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
              Select a window to view digestive rhythm and a matching meal idea.
            </p>
          </div>

          <span
            className="text-xs font-semibold px-3 py-1 rounded-full border"
            style={{
              backgroundColor: 'var(--d2-primary-soft)',
              borderColor: 'var(--d2-border)',
              color: 'var(--d2-primary)',
            }}
          >
            {food.eatingHeaderBadge}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="tablist" aria-label="Daily eating windows">
          {food.eatingWindows.map((slot) => {
            const selected = slot.id === activeWindowId
            const s = toneStyle(slot.tone)
            return (
              <button
                key={slot.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveWindowId(slot.id)}
                className="text-left rounded-2xl p-3 border transition-all cursor-pointer"
                style={{
                  backgroundColor: s.bg,
                  borderColor: selected ? 'var(--d2-primary)' : s.border,
                  color: s.text,
                  boxShadow: selected ? '0 0 0 2px var(--d2-primary-soft)' : 'none',
                }}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide">{slot.time}</span>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.text }} />
                </div>
                <div className="text-xs font-bold">{slot.label}</div>
                <div className="text-[11px] opacity-85 mt-0.5">{slot.agni}</div>
              </button>
            )
          })}
        </div>

        <div
          className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--d2-bg-page)',
            borderColor: 'var(--d2-border)',
          }}
        >
          <div className="space-y-1.5 max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                {activeWindow.label} ({activeWindow.time})
              </span>
              <span
                className="text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-secondary)',
                }}
              >
                Agni: {activeWindow.agni}
              </span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
              {activeWindow.guidance}
            </p>
          </div>

          <div
            className="sm:max-w-xs w-full rounded-2xl border p-3.5 shrink-0"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
            }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-success)' }}>
              Balanced Meal Idea
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
              {activeWindow.sampleMeal}
            </p>
          </div>
        </div>
      </section>

      <AstrologicalBasisDrawer
        meta={food.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
      />

      <DisclaimerBar text={food.disclaimer} />
    </div>
  )
}
