import type { DesignId } from '../../designs/registry'
import { getBrandLogoSrc } from '../../designs/registry'
import type { LanguageMode, Year2027ReportData } from './types'

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''

  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      line = test
    } else {
      if (line) lines.push(line)
      line = word
      if (lines.length === maxLines - 1) break
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line)
  }
  return lines
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function generate2027StoryCardDataUrl(
  report: Year2027ReportData,
  lang: LanguageMode,
  designId: DesignId
): Promise<string> {
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  // Palette adapted seamlessly per activeDesign
  const palette =
    designId === 'design_1'
      ? {
          bgTop: '#FFF8EE',
          bgBottom: '#FCEFD9',
          heroGradA: '#EA580C',
          heroGradB: '#B45309',
          primary: '#C2410C',
          accent: '#F59E0B',
          accentText: '#1F1B3A',
          cardBg: '#FFFFFF',
          cardBorder: '#F3D2A2',
          ink: '#2D2118',
          muted: '#6E5A49',
          goldBg: '#FFF4D6',
        }
      : designId === 'design_3'
        ? {
            bgTop: '#F8FBFF',
            bgBottom: '#E0F2FE',
            heroGradA: '#2563EB',
            heroGradB: '#1D4ED8',
            primary: '#2563EB',
            accent: '#FACC15',
            accentText: '#0F172A',
            cardBg: '#FFFFFF',
            cardBorder: '#DBEAFE',
            ink: '#0F172A',
            muted: '#475569',
            goldBg: '#FEF9C3',
          }
        : {
            bgTop: '#FFFDF7',
            bgBottom: '#EFF6FF',
            heroGradA: '#2563EB',
            heroGradB: '#1D4ED8',
            primary: '#2563EB',
            accent: '#FFC83D',
            accentText: '#0F172A',
            cardBg: '#FFFFFF',
            cardBorder: '#D6E4F7',
            ink: '#0F172A',
            muted: '#475569',
            goldBg: '#FFF6D6',
          }

  // 1. Soft Background Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, W, H)
  bgGrad.addColorStop(0, palette.bgTop)
  bgGrad.addColorStop(1, palette.bgBottom)
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  // Subtle decorative celestial rings
  ctx.save()
  ctx.strokeStyle = `${palette.primary}14`
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(W - 80, 180, 260, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(100, H - 180, 320, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // 2. Top Brand Row
  const logoImg = await loadImage(getBrandLogoSrc(designId))
  if (logoImg) {
    roundRectPath(ctx, 64, 72, 92, 92, 24)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.strokeStyle = palette.cardBorder
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.drawImage(logoImg, 74, 82, 72, 72)
  }

  ctx.fillStyle = palette.primary
  ctx.font = 'bold italic 44px Georgia, serif'
  ctx.fillText('JyotishaSutra AI', 180, 118)

  ctx.fillStyle = palette.muted
  ctx.font = '700 24px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    lang === 'hinglish' ? 'KNOW YOUR YEAR · AAPKA 2027 KAISA RAHEGA' : 'KNOW YOUR YEAR · 2027 ANNUAL FORECAST',
    180,
    154
  )

  // 3. Hero Card (Name, Moon Sign, Vibe Score)
  const heroGrad = ctx.createLinearGradient(64, 210, W - 64, 580)
  heroGrad.addColorStop(0, palette.heroGradA)
  heroGrad.addColorStop(1, palette.heroGradB)
  roundRectPath(ctx, 64, 210, W - 128, 370, 44)
  ctx.fillStyle = heroGrad
  ctx.fill()

  // Moon sign pill (dynamically sized cleanly before score box)
  const moonText = `${report.natal.moon_sign} (${report.natal.moon_sign_hindi}) Moon · ${report.natal.lagna} Lagna`
  ctx.font = '800 24px system-ui, sans-serif'
  const pillWidth = Math.min(620, Math.max(360, ctx.measureText(moonText).width + 48))
  roundRectPath(ctx, 108, 248, pillWidth, 52, 26)
  ctx.fillStyle = palette.accent
  ctx.fill()
  ctx.fillStyle = palette.accentText
  ctx.fillText(moonText, 132, 282)

  // Score badge on right
  roundRectPath(ctx, W - 304, 248, 196, 150, 32)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '900 68px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(report.hero.vibe_score.toFixed(1), W - 206, 336)
  ctx.font = '700 22px system-ui, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.88)'
  ctx.fillText('/ 10 VIBE SCORE', W - 206, 376)
  ctx.textAlign = 'left'

  // User Greeting & Headline
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 39px Georgia, serif'
  const hLines = wrapLines(ctx, report.hero.headline[lang], W - 430, 4)
  hLines.forEach((ln, idx) => {
    ctx.fillText(ln, 108, 358 + idx * 48)
  })

  // 4. Golden & Caution Spotlight Row
  const gY = 616
  roundRectPath(ctx, 64, gY, (W - 152) / 2, 190, 36)
  ctx.fillStyle = palette.goldBg
  ctx.fill()
  ctx.strokeStyle = palette.accent
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.fillStyle = palette.accentText
  ctx.font = '800 22px system-ui, sans-serif'
  ctx.fillText(lang === 'hinglish' ? 'GOLDEN MONTH #1' : 'LUCKIEST GOLDEN MONTH', 98, gY + 52)
  ctx.font = 'bold 40px Georgia, serif'
  ctx.fillText(report.hero.golden_month.month_name, 98, gY + 106)
  ctx.font = '600 24px system-ui, sans-serif'
  ctx.fillStyle = palette.muted
  ctx.fillText(`${report.hero.golden_month.score}/100 Momentum`, 98, gY + 150)

  const cX = 64 + (W - 152) / 2 + 24
  roundRectPath(ctx, cX, gY, (W - 152) / 2, 190, 36)
  ctx.fillStyle = palette.cardBg
  ctx.fill()
  ctx.strokeStyle = palette.cardBorder
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.fillStyle = palette.primary
  ctx.font = '800 22px system-ui, sans-serif'
  ctx.fillText(lang === 'hinglish' ? 'SAVDHAAN MAHINA' : 'MINDFUL CAUTION MONTH', cX + 34, gY + 52)
  ctx.fillStyle = palette.ink
  ctx.font = 'bold 40px Georgia, serif'
  ctx.fillText(report.hero.caution_month.month_name, cX + 34, gY + 106)
  ctx.fillStyle = palette.muted
  ctx.font = '600 24px system-ui, sans-serif'
  ctx.fillText(`Varshesh: ${report.varshaphala.varshesh_label}`, cX + 34, gY + 150)

  // 5. Top 3 Predictions Card
  ctx.fillStyle = palette.ink
  ctx.font = 'bold 42px Georgia, serif'
  ctx.fillText(
    lang === 'hinglish' ? '2027 Ki Top 3 Predictions' : 'Top 3 Major 2027 Milestones',
    68,
    884
  )

  let yCursor = 924
  report.hero.top_3_predictions.slice(0, 3).forEach((pred, i) => {
    roundRectPath(ctx, 64, yCursor, W - 128, 250, 36)
    ctx.fillStyle = palette.cardBg
    ctx.fill()
    ctx.strokeStyle = palette.cardBorder
    ctx.lineWidth = 3
    ctx.stroke()

    // Window badge
    roundRectPath(ctx, 100, yCursor + 34, 240, 44, 22)
    ctx.fillStyle = palette.primary
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '800 22px system-ui, sans-serif'
    ctx.fillText(`#${i + 1} · ${pred.window[lang]}`, 122, yCursor + 63)

    // Title
    ctx.fillStyle = palette.ink
    ctx.font = 'bold 34px system-ui, sans-serif'
    const tLines = wrapLines(ctx, pred.title[lang], W - 208, 2)
    tLines.forEach((line, lIdx) => {
      ctx.fillText(line, 100, yCursor + 120 + lIdx * 42)
    })

    // Description
    ctx.fillStyle = palette.muted
    ctx.font = '500 24px system-ui, sans-serif'
    const dLines = wrapLines(ctx, pred.description[lang], W - 208, 2)
    dLines.forEach((line, lIdx) => {
      ctx.fillText(line, 100, yCursor + 194 + lIdx * 31)
    })

    yCursor += 276
  })

  // 6. Footer Pill
  roundRectPath(ctx, 64, H - 150, W - 128, 88, 44)
  ctx.fillStyle = palette.ink
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '700 28px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Check Your 2027 Horoscope at jyotishasutra.com/2027', W / 2, H - 96)

  return canvas.toDataURL('image/png')
}
