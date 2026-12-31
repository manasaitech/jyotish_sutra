import React, { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'
import { getAuthHeader } from '../../utils/apiClient'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

// Helper to get friendly tab/page name based on pathname
const getFriendlyPageName = (pathname: string): string => {
  if (pathname === '/') return 'Home (Landing Page)'
  if (pathname === '/pricing') return 'Pricing'
  if (pathname === '/contact') return 'Contact Us'
  if (pathname === '/privacy') return 'Privacy Policy'
  if (pathname === '/terms') return 'Terms of Service'
  if (pathname === '/blogs') return 'Blog list'
  if (pathname.startsWith('/blogs/')) return 'Blog Article'
  if (pathname.startsWith('/admin/')) return 'Admin Dashboard'
  if (pathname.startsWith('/dashboard')) {
    const parts = pathname.split('/')
    const tabPart = parts[parts.length - 1]
    if (tabPart === 'dashboard' || !tabPart) {
      return 'Horoscope Overview'
    }
    const friendlyMap: Record<string, string> = {
      'overview': 'Horoscope Overview',
      'career': 'Career Prediction',
      'dasha': 'Dasha Timeline',
      'relationships': 'Relationships & Marriage',
      'marriage': 'Relationships & Marriage',
      'matching': 'Kundli Matching',
      'health': 'Health Prediction',
      'food': 'Food & Diet',
      'remedies': 'Remedies',
      'finance': 'Finance & Wealth',
      'personality': 'Personality Traits',
      'spiritual': 'Spiritual Growth',
      'doshas': 'Doshas',
      'strategic-insights': 'Life Pattern Intelligence',
      'past-events': 'Past Events',
      'wounds-trauma': 'Wounds & Trauma',
      'gifts-talents': 'Gifts & Talents',
      'soul-growth': 'Soul Growth',
    }
    return friendlyMap[tabPart.toLowerCase()] || `Dashboard Tab: ${tabPart}`
  }
  return `Page: ${pathname}`
}

// Simple browser and device detector
const getBrowserAndDevice = () => {
  const ua = navigator.userAgent
  let browser = 'Unknown Browser'
  let device = 'Desktop'

  if (ua.indexOf('Firefox') > -1) browser = 'Firefox'
  else if (ua.indexOf('SamsungBrowser') > -1) browser = 'Samsung Browser'
  else if (ua.indexOf('Opera') > -1 || ua.indexOf('OPR') > -1) browser = 'Opera'
  else if (ua.indexOf('Trident') > -1) browser = 'Internet Explorer'
  else if (ua.indexOf('Edge') > -1 || ua.indexOf('Edg') > -1) browser = 'Edge'
  else if (ua.indexOf('Chrome') > -1) browser = 'Chrome'
  else if (ua.indexOf('Safari') > -1) browser = 'Safari'

  if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) {
    if (/iPad|Tablet/i.test(ua)) device = 'Tablet'
    else device = 'Mobile'
  }

  return { browser, device }
}

// Client-side canvas-based image compression
const compressImageOnClient = (file: File, maxW = 1200, maxH = 1200, quality = 0.8): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = (event) => {
      const img = new Image()
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > maxW) {
            height = Math.round((height * maxW) / width)
            width = maxW
          }
        } else {
          if (height > maxH) {
            width = Math.round((width * maxH) / height)
            height = maxH
          }
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(file)
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob)
            } else {
              resolve(file)
            }
          },
          'image/jpeg',
          quality
        )
      }
      img.onerror = (err) => reject(err)
    }
    reader.onerror = (err) => reject(err)
  })
}

export default function FeedbackWidget() {
  const { user } = useAuth()
  const { activeDesign } = useDesign()
  const location = useLocation()

  const [isOpen, setIsOpen] = useState(false)
  const [category, setCategory] = useState('General Feedback')
  const [feedbackText, setFeedbackText] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const [screenshot, setScreenshot] = useState<File | null>(null)
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null)
  
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (screenshotPreview) {
        URL.revokeObjectURL(screenshotPreview)
      }
    }
  }, [screenshotPreview])

  // Allow design_2 sidebar / mobile menu to open feedback modal directly
  useEffect(() => {
    const handler = () => setIsOpen(true)
    window.addEventListener('jyotishasutra:open-feedback', handler)
    return () => window.removeEventListener('jyotishasutra:open-feedback', handler)
  }, [])

  const isDesign2Dashboard =
    isBentoDesign(activeDesign) && location.pathname.startsWith('/dashboard')

  // Don't render floating widget if user is not authenticated
  if (!user) return null

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null)
    const file = e.target.files?.[0]
    if (!file) return

    // Validate type
    const allowedFormats = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp']
    if (!allowedFormats.includes(file.type)) {
      setFileError('Only PNG, JPEG, JPG, and WebP images are allowed.')
      return
    }

    // Validate size (5MB limit)
    const maxSizeBytes = 5 * 1024 * 1024
    if (file.size > maxSizeBytes) {
      setFileError('Screenshot exceeds the 5MB file-size limit.')
      return
    }

    try {
      // Compress client-side
      const compressedBlob = await compressImageOnClient(file)
      const compressedFile = new File([compressedBlob], file.name, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      })

      setScreenshot(compressedFile)
      if (screenshotPreview) {
        URL.revokeObjectURL(screenshotPreview)
      }
      setScreenshotPreview(URL.createObjectURL(compressedFile))
    } catch (err) {
      console.warn('Client-side compression failed, uploading original:', err)
      setScreenshot(file)
      if (screenshotPreview) {
        URL.revokeObjectURL(screenshotPreview)
      }
      setScreenshotPreview(URL.createObjectURL(file))
    }
  }

  const handleRemoveScreenshot = () => {
    setScreenshot(null)
    if (screenshotPreview) {
      URL.revokeObjectURL(screenshotPreview)
      setScreenshotPreview(null)
    }
    setFileError(null)
  }

  const handleClose = () => {
    setIsOpen(false)
    setCategory('General Feedback')
    setFeedbackText('')
    handleRemoveScreenshot()
    setSubmitStatus('idle')
    setIsSubmitting(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!feedbackText.trim() || isSubmitting) return

    setIsSubmitting(true)
    setSubmitStatus('idle')

    try {
      const { browser, device } = getBrowserAndDevice()
      const friendlyTab = getFriendlyPageName(location.pathname)

      const formData = new FormData()
      formData.append('category', category)
      formData.append('feedback', feedbackText.trim())
      formData.append('tab', friendlyTab)
      formData.append('route', window.location.href)
      formData.append('browser', browser)
      formData.append('device', device)

      if (screenshot) {
        formData.append('screenshot', screenshot)
      }

      const authHeader = await getAuthHeader()
      
      const response = await fetch(`${API_BASE_URL}/api/app-feedback`, {
        method: 'POST',
        headers: {
          ...authHeader,
        },
        body: formData,
      })

      if (!response.ok) {
        throw new Error('Failed to submit feedback')
      }

      setSubmitStatus('success')
      setFeedbackText('')
      handleRemoveScreenshot()
    } catch (err) {
      console.error('Feedback submission error:', err)
      setSubmitStatus('error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Keyboard trap for closing modal on Esc
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      handleClose()
    }
  }

  return (
    <>
      {/* Floating Button (hidden on design_2 dashboard so it never overlaps inputs/bottom nav; accessible from sidebar) */}
      {!isDesign2Dashboard && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-[49] flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-primary hover:bg-primary-container text-white font-bold text-xs sm:text-sm shadow-lg hover:shadow-xl transition-all scale-100 hover:scale-105 active:scale-95 cursor-pointer border border-primary/20"
          title="Send feedback or report a bug"
        >
          <span className="material-symbols-outlined text-lg sm:text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>
            rate_review
          </span>
          <span>Feedback</span>
        </button>
      )}

      {/* Modal Overlay */}
      {isOpen && (
        <div
          onKeyDown={handleKeyDown}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in"
        >
          <div className="glass border border-outline-variant/60 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-left space-y-5 animate-scale-in max-h-[90vh] overflow-y-auto custom-scrollbar">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-2xl">rate_review</span>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-primary">App Feedback</h3>
              </div>
              <button
                onClick={handleClose}
                className="text-on-surface-variant/70 hover:text-rose-600 transition-colors p-1.5 rounded-lg hover:bg-surface-variant/30 cursor-pointer"
                title="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            {submitStatus === 'success' ? (
              /* Success State */
              <div className="text-center py-6 space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 mx-auto flex items-center justify-center text-emerald-600">
                  <span className="material-symbols-outlined text-3xl font-bold">check</span>
                </div>
                <div className="space-y-2">
                  <h4 className="text-lg font-bold text-on-surface">Thank you for your feedback!</h4>
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                    Your feedback has been submitted successfully and will help us improve Jyotisha Sutra.
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="w-full py-3 bg-primary hover:bg-primary-container text-white rounded-2xl font-bold text-xs sm:text-sm transition-all cursor-pointer shadow-md mt-4"
                >
                  Dismiss
                </button>
              </div>
            ) : (
              /* Form State */
              <form onSubmit={handleSubmit} className="space-y-4">
                {submitStatus === 'error' && (
                  <div className="bg-rose-500/10 border border-rose-500/20 p-3.5 rounded-2xl text-xs text-rose-800 font-semibold leading-relaxed flex items-start gap-2">
                    <span className="material-symbols-outlined text-xs mt-0.5 shrink-0">error</span>
                    <div>
                      We couldn't submit your feedback right now. Please try again.
                      <button
                        type="button"
                        onClick={handleSubmit}
                        className="underline ml-1 cursor-pointer hover:text-rose-950 font-bold"
                      >
                        Try Again
                      </button>
                    </div>
                  </div>
                )}

                {/* Auto-populated details note */}
                <div className="bg-primary-fixed/40 border border-primary/10 p-3 rounded-2xl text-[11px] text-on-primary-fixed font-medium leading-normal">
                  📝 Submitting as <strong>{user.displayName}</strong> ({user.email}). Tab details and page location are recorded automatically.
                </div>

                {/* Category Dropdown */}
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-primary block">
                    Feedback Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-surface border border-outline-variant/60 rounded-2xl px-4 py-3 text-xs sm:text-sm text-primary focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary cursor-pointer font-semibold"
                  >
                    <option>General Feedback</option>
                    <option>Bug Report</option>
                    <option>Incorrect Prediction</option>
                    <option>UI/Design Issue</option>
                    <option>Feature Request</option>
                    <option>Performance Issue</option>
                    <option>Other</option>
                  </select>
                </div>

                {/* Feedback Message */}
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-primary block">
                    Your Feedback *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder="Tell us what happened or how we can improve Jyotisha Sutra..."
                    className="w-full bg-surface border border-outline-variant/60 rounded-2xl px-4 py-3.5 text-xs sm:text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all font-medium placeholder:text-on-surface-variant/40 resize-none"
                  />
                </div>

                {/* Screenshot Attachment */}
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-primary block">
                    Screenshot
                  </label>
                  
                  {screenshotPreview ? (
                    <div className="relative inline-block border border-outline-variant/80 rounded-2xl overflow-hidden bg-surface-variant/20 p-1">
                      <img
                        src={screenshotPreview}
                        alt="Preview"
                        className="max-h-24 sm:max-h-28 object-contain rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={handleRemoveScreenshot}
                        className="absolute top-2 right-2 bg-slate-900/80 hover:bg-rose-600 text-white rounded-full p-1 transition-colors flex items-center justify-center cursor-pointer"
                        title="Remove image"
                      >
                        <span className="material-symbols-outlined text-sm font-bold">close</span>
                      </button>
                      <p className="text-[10px] text-on-surface-variant/80 px-2 py-1 truncate max-w-[200px]">
                        {screenshot?.name}
                      </p>
                    </div>
                  ) : (
                    <div>
                      <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-outline-variant hover:bg-surface-variant/30 text-on-surface-variant font-semibold text-xs transition-all cursor-pointer">
                        <span className="material-symbols-outlined text-base">attach_file</span>
                        <span>📎 Attach Screenshot</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg, image/webp"
                          className="hidden"
                          onChange={handleFileChange}
                        />
                      </label>
                      <p className="text-[10px] text-on-surface-variant/60 mt-1">
                        Accepts PNG, JPG, JPEG, WebP (Max 5MB). Images are optimized.
                      </p>
                    </div>
                  )}

                  {fileError && (
                    <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                      <span className="material-symbols-outlined text-xs">error</span>
                      {fileError}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-3 border-t border-outline-variant/30">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={isSubmitting}
                    className="flex-1 py-3 border border-outline-variant hover:bg-surface-variant/30 text-on-surface-variant rounded-2xl font-semibold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!feedbackText.trim() || isSubmitting}
                    className="flex-1 py-3 bg-primary hover:bg-primary-container text-white rounded-2xl font-bold text-xs sm:text-sm transition-all cursor-pointer shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="material-symbols-outlined text-base animate-spin">autorenew</span>
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-base">send</span>
                        <span>Submit Feedback</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
