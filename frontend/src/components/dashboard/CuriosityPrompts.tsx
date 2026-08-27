/**
 * CuriosityPrompts — Freemium gating component that replaces detailed astrological
 * content with 5 curiosity-inducing questions per tab. Users can click a prompt to
 * consume one of their 3 free queries.
 */
import type { TabType } from './TabNavigation'
import { useAuth } from '../../context/AuthContext'
import { FEATURE_FLAGS } from '../../config/featureFlags'
import { getCurrentTier } from '../../utils/subscriptionManager'

interface CuriosityPromptsProps {
  tab: TabType
  onSelectPrompt: (prompt: string) => void
  onOpenPricing?: () => void
}

const TAB_CURIOSITY_PROMPTS: Record<string, { title: string; subtitle: string; prompts: string[] }> = {
  career: {
    title: 'Explore Your Career Insights',
    subtitle: 'Discover what your chart reveals about your professional path.',
    prompts: [
      'What career fields are most strongly indicated in my chart?',
      'Is my chart better suited for business, employment, or independent work?',
      'Which planetary influences are shaping my professional growth?',
      'When are the strongest periods for career advancement?',
      'What major career opportunities should I watch for?',
    ],
  },
  dasha_timeline: {
    title: 'Explore Your Dasha Timeline',
    subtitle: 'Understand the major chapters unfolding in your life.',
    prompts: [
      'Which major life chapter am I currently navigating?',
      'When does my next significant planetary period begin?',
      'What themes define the current phase of my dasha cycle?',
      'Which upcoming periods could bring the most transformation?',
      'How do my sub-periods interact with my main dasha?',
    ],
  },
  marriage: {
    title: 'Explore Your Relationship Insights',
    subtitle: 'Understand what your chart indicates about partnerships.',
    prompts: [
      'What does my chart indicate about my relationship patterns?',
      'What qualities may be important in my long-term partner?',
      'When could an important relationship phase begin?',
      'What planetary influences affect my partnerships?',
      'What should I understand about my relationship tendencies?',
    ],
  },
  matching: {
    title: 'Explore Kundli Matching Insights',
    subtitle: 'Understand compatibility factors in your chart.',
    prompts: [
      'How compatible is my chart with different personality types?',
      'What does guna matching reveal about relationship harmony?',
      'Which doshas could affect my marital compatibility?',
      'What factors strengthen partnership stability in my chart?',
      'How do planetary alignments influence my compatibility score?',
    ],
  },
  health: {
    title: 'Explore Your Health Insights',
    subtitle: 'Discover what your chart reveals about your wellbeing.',
    prompts: [
      'Which body systems are most influenced by my planetary positions?',
      'What periods could require extra attention to my wellbeing?',
      'What does my Ayurvedic constitution reveal about my health?',
      'Which planets are most connected to my physical vitality?',
      'What preventive measures does my chart suggest?',
    ],
  },
  food: {
    title: 'Explore Your Diet Insights',
    subtitle: 'Understand your Ayurvedic constitution and nutritional balance.',
    prompts: [
      'What is my Ayurvedic body type based on my chart?',
      'Which dietary patterns best support my planetary constitution?',
      'What foods could help balance my dominant dosha?',
      'How do seasonal changes interact with my nutritional needs?',
      'What does my chart indicate about my digestive tendencies?',
    ],
  },
  remedies: {
    title: 'Explore Your Remedies',
    subtitle: 'Discover remedial measures aligned with your chart.',
    prompts: [
      'Which planetary influences in my chart could benefit from remedies?',
      'What gemstones are most aligned with my chart?',
      'Which mantras could strengthen my planetary balance?',
      'What charitable activities does my horoscope recommend?',
      'Which fasting days are most beneficial based on my chart?',
    ],
  },
  finance: {
    title: 'Explore Your Finance Insights',
    subtitle: 'Understand your wealth-building potential.',
    prompts: [
      'What does my chart indicate about my wealth-building potential?',
      'Which periods could be financially significant?',
      'What are the strongest financial patterns in my horoscope?',
      'Is independent income strongly indicated?',
      'Which planetary influences affect my financial stability?',
    ],
  },
  personality: {
    title: 'Explore Your Personality Insights',
    subtitle: 'Understand the traits and strengths revealed by your chart.',
    prompts: [
      'What are the dominant personality traits revealed by my chart?',
      'How do my emotional and intellectual energies interact?',
      'What hidden strengths does my horoscope indicate?',
      'How does my ascendant shape my outward persona?',
      'What internal dynamics might my planetary positions create?',
    ],
  },
  spiritual: {
    title: 'Explore Your Spiritual Growth',
    subtitle: 'Discover your dharmic path and spiritual inclinations.',
    prompts: [
      'What spiritual path is most aligned with my chart?',
      'Which houses and planets influence my spiritual growth?',
      'What does my chart reveal about my karmic journey?',
      'When are the most spiritually receptive periods in my life?',
      'How can I deepen my meditation practice based on my chart?',
    ],
  },
  doshas: {
    title: 'Explore Your Vedic Doshas',
    subtitle: 'Understand planetary afflictions and their influence.',
    prompts: [
      'Which Vedic doshas are present in my natal chart?',
      'What is the current status of Sade Sati in my chart?',
      'How does Manglik dosha affect my horoscope?',
      'Which dosha remedies are most relevant to my chart?',
      'When do my active doshas reach their peak influence?',
    ],
  },
  strategic_insights: {
    title: 'Explore Life Pattern Intelligence',
    subtitle: 'Understand recurring patterns and strategic timing.',
    prompts: [
      'What are the most important decisions I should focus on right now?',
      'Which timing windows in the next year carry the most opportunity?',
      'What recurring life patterns does my chart reveal?',
      'How does the current risk and opportunity balance look for me?',
      'What strategic advantage does my planetary signature offer?',
    ],
  },
  past_events: {
    title: 'Explore Past Events',
    subtitle: 'Trace significant life events through your dasha timeline.',
    prompts: [
      'What significant life events can be traced in my dasha timeline?',
      'Which past periods brought the most transformation?',
      'How have past planetary activations shaped my current path?',
      'What patterns from my past are likely to repeat?',
      'Which life milestones were triggered by specific yogas?',
    ],
  },
  wounds_trauma: {
    title: 'Explore Wounds and Karmic Patterns',
    subtitle: 'Understand deep emotional and karmic influences.',
    prompts: [
      'What karmic wounds are indicated in my chart?',
      'Which past-life patterns may be influencing my present?',
      'How does family karma manifest in my horoscope?',
      'What healing opportunities does my chart reveal?',
      'Which planetary positions point to deep emotional patterns?',
    ],
  },
  gifts_talents: {
    title: 'Explore Your Innate Gifts',
    subtitle: 'Discover the talents and abilities in your chart.',
    prompts: [
      'What innate abilities are strongest in my chart?',
      'Which creative or intellectual gifts does my horoscope highlight?',
      'How do past-life talents manifest in my current abilities?',
      'What unique strengths set me apart according to my chart?',
      'Which planetary combinations amplify my natural gifts?',
    ],
  },
  soul_growth: {
    title: 'Explore Your Soul Growth',
    subtitle: 'Understand your karmic lessons and dharmic purpose.',
    prompts: [
      'What are the primary karmic lessons in my chart?',
      'What is my dharmic purpose according to my horoscope?',
      'How does my soul growth path unfold through my dashas?',
      'What spiritual milestones does my chart point toward?',
      'Which life areas are most important for my soul evolution?',
    ],
  },
}

export default function CuriosityPrompts({
  tab,
  onSelectPrompt,
  onOpenPricing,
}: CuriosityPromptsProps) {
  const { user } = useAuth()
  const currentTier = getCurrentTier()
  const isPaid = currentTier === 'standard' || currentTier === 'pro'
  const queriesUsed = user?.predictionRequestsUsed || 0
  const queriesRemaining = Math.max(0, 3 - queriesUsed)
  const isExhausted = !isPaid && FEATURE_FLAGS.freePredictionLimitEnabled && queriesRemaining <= 0

  const config = TAB_CURIOSITY_PROMPTS[tab]
  if (!config) return null

  return (
    <div className="celestial-card p-6 sm:p-8 rounded-3xl animate-fade-in-up">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-primary-fixed rounded-2xl flex items-center justify-center text-primary font-bold shadow-xs shrink-0">
          <span
            className="material-symbols-outlined text-2xl"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            auto_awesome
          </span>
        </div>
        <div>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-primary">
            {config.title}
          </h3>
          <p className="text-xs text-on-surface-variant">{config.subtitle}</p>
        </div>
      </div>

      {/* Remaining Queries Indicator */}
      {FEATURE_FLAGS.freePredictionLimitEnabled && !isPaid && (
        <div className="mb-5">
          <p
            className={`text-xs font-semibold uppercase tracking-wider font-sans ${
              isExhausted ? 'text-rose-500' : 'text-primary'
            }`}
          >
            {isExhausted
              ? 'Free insights exhausted'
              : `${queriesRemaining} free insight${queriesRemaining === 1 ? '' : 's'} remaining`}
          </p>
        </div>
      )}

      {/* Exhausted State: Payment CTA */}
      {isExhausted ? (
        <div className="bg-primary/10 border border-primary/25 rounded-2xl p-6 text-center space-y-4 max-w-md mx-auto">
          <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 mx-auto flex items-center justify-center text-primary shadow-xs">
            <span
              className="material-symbols-outlined text-2xl"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              lock
            </span>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-on-background font-display">
              You've used your 3 free insights
            </p>
            <p className="text-xs text-on-surface-variant leading-relaxed font-sans">
              Unlock the complete Jyotisha Sutra analysis to continue exploring your chart.
            </p>
          </div>
          <button
            onClick={onOpenPricing}
            className="w-full px-6 py-3 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-md tracking-wider uppercase"
          >
            Upgrade Plan
          </button>
        </div>
      ) : (
        /* Prompts List */
        <div className="space-y-2.5">
          {config.prompts.map((prompt, i) => (
            <button
              key={i}
              onClick={() => onSelectPrompt(prompt)}
              className="w-full text-left px-4 py-3.5 rounded-xl border border-outline-variant/60 bg-surface hover:bg-primary-fixed/50 hover:border-primary/30 transition-all cursor-pointer group flex items-start gap-3"
            >
              <span className="text-xs font-bold text-primary mt-0.5 shrink-0 w-5 h-5 flex items-center justify-center rounded-full bg-primary/10 border border-primary/20">
                {i + 1}
              </span>
              <span className="text-sm text-on-surface font-medium leading-relaxed group-hover:text-primary transition-colors">
                {prompt}
              </span>
              <span className="material-symbols-outlined text-base text-on-surface-variant/50 group-hover:text-primary ml-auto shrink-0 mt-0.5 transition-colors">
                arrow_forward
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
