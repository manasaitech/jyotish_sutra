import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { LOGO_BASE64, LOGO_BLUE_BASE64 } from '../../assets/logoBase64'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'

interface ExpertConsultationModalProps {
  isOpen: boolean
  onClose: () => void
  initialPlan?: 'single' | 'full'
  defaultQueryType?: string
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export default function ExpertConsultationModal({
  isOpen,
  onClose,
  initialPlan = 'single',
  defaultQueryType = 'Career & Profession',
}: ExpertConsultationModalProps) {
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)
  const [selectedPlan, setSelectedPlan] = useState<'single' | 'full'>(initialPlan)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [queryType, setQueryType] = useState(defaultQueryType)
  const [date, setDate] = useState('')
  const [timeSlot, setTimeSlot] = useState('10:00 AM - 1:00 PM')
  const [question, setQuestion] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [bookingSuccess, setBookingSuccess] = useState<{ bookingId: string; paymentId: string } | null>(null)

  useEffect(() => {
    if (initialPlan) {
      setSelectedPlan(initialPlan)
    }
  }, [initialPlan, isOpen])

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  if (!isOpen) return null

  const price = selectedPlan === 'single' ? 251 : 3001
  const durationText = selectedPlan === 'single' ? '10 - 15 Minutes' : '40 Mins - 1 Hour'

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !phone.trim()) {
      alert('Please enter your Name and WhatsApp / Phone number.')
      return
    }

    setIsSubmitting(true)

    try {
      const scriptLoaded = await loadRazorpayScript()
      if (!scriptLoaded) {
        alert('Failed to load Razorpay SDK. Please check your internet connection.')
        setIsSubmitting(false)
        return
      }

      const backendUrl =
        import.meta.env.VITE_BACKEND_URL ||
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'http://localhost:8000'
          : 'https://jyotishasutrabackend.onrender.com')

      // 1. Create Razorpay order on backend
      const orderRes = await fetch(`${backendUrl}/api/billing/create-consultation-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: selectedPlan }),
      })

      if (!orderRes.ok) {
        const errData = await orderRes.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to create payment order')
      }

      const orderData = await orderRes.json()

      // 2. Configure Razorpay Checkout Options
      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'JyotishaSutra AI',
        description: `1-on-1 Expert Consultation (${selectedPlan === 'single' ? '₹251' : '₹3001'})`,
        image: isBento ? LOGO_BLUE_BASE64 : LOGO_BASE64,
        order_id: orderData.order_id,
        prefill: {
          name: name.trim(),
          contact: phone.trim(),
          email: email.trim(),
        },
        modal: {
          ondismiss: function () {
            setIsSubmitting(false)
          },
        },
        handler: async function (response: any) {
          try {
            // 3. Verify Payment and Dispatch Emails on backend
            const verifyRes = await fetch(`${backendUrl}/api/billing/verify-consultation`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                plan: selectedPlan,
                name: name.trim(),
                phone: phone.trim(),
                email: email.trim() || undefined,
                topic: queryType,
                date: date || 'As per availability',
                time_slot: timeSlot,
                question: question.trim(),
              }),
            })

            if (!verifyRes.ok) {
              const verifyErr = await verifyRes.json().catch(() => ({}))
              throw new Error(verifyErr.detail || 'Payment verification failed.')
            }

            const verifyData = await verifyRes.json()
            setBookingSuccess({
              bookingId: verifyData.booking_id,
              paymentId: response.razorpay_payment_id,
            })
          } catch (verifyError: any) {
            console.error('Verification error:', verifyError)
            alert(`Payment verification issue: ${verifyError.message}`)
          } finally {
            setIsSubmitting(false)
          }
        },
      }

      const rzp = new (window as any).Razorpay(options)
      rzp.open()
    } catch (err: any) {
      console.error('Booking submission error:', err)
      alert(`Booking failed: ${err.message}`)
      setIsSubmitting(false)
    }
  }

  const inputClass = isBento
    ? 'd2-modal-input w-full px-3.5 py-2.5 text-xs font-medium'
    : 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none'

  return createPortal(
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md animate-fade-in overflow-y-auto ${
        isBento ? 'bg-slate-950/55' : 'bg-black/70'
      }`}
    >
      <div
        className={`relative w-full max-w-xl overflow-hidden max-h-[90vh] flex flex-col my-auto ${
          isBento
            ? 'rounded-[1.75rem] border'
            : 'bg-[#FFFDF9] border border-amber-300 rounded-3xl shadow-2xl'
        }`}
        style={
          isBento
            ? {
                backgroundColor: 'var(--d2-bg-card)',
                borderColor: 'var(--d2-border)',
                boxShadow: 'var(--d2-shadow-elevated)',
                color: 'var(--d2-text-main)',
              }
            : undefined
        }
      >
        {/* Header — Adapts between Design 1 Saffron & Design 2/3 Royal Blue + Gold/Yellow */}
        <div
          className={`p-5 sm:p-6 relative shrink-0 shadow-md ${
            isBento
              ? 'text-white'
              : 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white'
          }`}
          style={
            isBento
              ? {
                  background: 'linear-gradient(135deg, var(--d2-primary) 0%, var(--d2-primary-hover) 100%)',
                }
              : undefined
          }
        >
          <button
            onClick={onClose}
            className={`absolute top-4 right-4 text-white/85 hover:text-white w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              isBento ? 'bg-white/15 hover:bg-white/25' : 'bg-black/20 hover:bg-black/40'
            }`}
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>

          <div className="flex items-center gap-3.5">
            <img
              src="https://issdelhi.org/wp-content/uploads/2025/04/Picsart_25-04-24_18-23-26-960-e1753593240470.webp"
              alt="Mr. Sanoj Kumar (Guruji)"
              className={`w-14 h-14 rounded-2xl object-cover shadow-md shrink-0 ${
                isBento ? 'border-2' : 'border-2 border-amber-300/90'
              }`}
              style={isBento ? { borderColor: 'var(--d2-accent)' } : undefined}
            />
            <div>
              <div
                className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full mb-1 ${
                  isBento ? '' : 'bg-amber-400/25 text-amber-100 border border-amber-300/40'
                }`}
                style={
                  isBento
                    ? {
                        backgroundColor: 'var(--d2-accent)',
                        color: 'var(--d2-text-main)',
                      }
                    : undefined
                }
              >
                <span>DRDO Scientist • 10+ Yrs Exp</span>
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                1-on-1 Consultation with Mr. Sanoj Kumar
              </h3>
              <p
                className={`text-xs font-medium ${isBento ? '' : 'text-amber-100/90'}`}
                style={isBento ? { color: 'var(--d2-primary-soft)' } : undefined}
              >
                Vedic Astrology & Palmistry Expert
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className={`p-5 sm:p-6 overflow-y-auto space-y-5 flex-grow ${isBento ? 'd2-scroll-thin' : ''}`}>
          {bookingSuccess ? (
            <div className="text-center py-6 space-y-4 animate-fade-in-up">
              <div
                className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto border-2 ${
                  isBento ? '' : 'bg-emerald-100 text-emerald-700 border-emerald-300'
                }`}
                style={
                  isBento
                    ? {
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                        borderColor: 'var(--d2-success-border)',
                      }
                    : undefined
                }
              >
                <span className="material-symbols-outlined text-3xl">check_circle</span>
              </div>
              <h4
                className={`font-display text-2xl font-bold ${isBento ? '' : 'text-slate-800'}`}
                style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
              >
                Appointment Requested!
              </h4>
              <p
                className={`text-xs sm:text-sm max-w-md mx-auto leading-relaxed ${
                  isBento ? '' : 'text-slate-600'
                }`}
                style={isBento ? { color: 'var(--d2-text-secondary)' } : undefined}
              >
                Your booking request{' '}
                <strong
                  className={`font-mono font-bold ${isBento ? '' : 'text-orange-950'}`}
                  style={isBento ? { color: 'var(--d2-primary)' } : undefined}
                >
                  {bookingSuccess.bookingId}
                </strong>{' '}
                for ₹{price} ({durationText}) has been verified & recorded!
              </p>
              <div
                className={`p-4 rounded-2xl border text-left text-xs space-y-1.5 font-medium max-w-md mx-auto ${
                  isBento ? '' : 'bg-amber-50 border-orange-200 text-amber-950'
                }`}
                style={
                  isBento
                    ? {
                        backgroundColor: 'var(--d2-bg-subtle)',
                        borderColor: 'var(--d2-border)',
                        color: 'var(--d2-text-main)',
                      }
                    : undefined
                }
              >
                <p>👤 <strong>Expert:</strong> Mr. Sanoj Kumar (Guruji)</p>
                <p>📋 <strong>Plan:</strong> ₹{price} ({selectedPlan === 'single' ? 'Single Focused Query' : 'Comprehensive Life Guidance'})</p>
                <p>
                  💳 <strong>Razorpay Payment ID:</strong>{' '}
                  <span
                    className={`font-mono font-bold ${isBento ? '' : 'text-orange-900'}`}
                    style={isBento ? { color: 'var(--d2-primary)' } : undefined}
                  >
                    {bookingSuccess.paymentId}
                  </span>
                </p>
                <p>🎯 <strong>Category:</strong> {queryType}</p>
                <p>📞 <strong>Your Contact:</strong> {phone}</p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
                <a
                  href={`https://wa.me/919999999999?text=Namaste%20Guruji,%20I%20have%20booked%20an%20expert%20consultation%20(Ref:%20${bookingSuccess.bookingId},%20Payment:%20${bookingSuccess.paymentId})%20for%20₹${price}.%20My%20Name:%20${encodeURIComponent(name)}.`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center justify-center gap-2 text-white font-bold px-5 py-3 text-xs shadow-md transition-all no-underline ${
                    isBento ? 'rounded-full hover:opacity-95' : 'bg-emerald-600 hover:bg-emerald-700 rounded-xl'
                  }`}
                  style={isBento ? { backgroundColor: 'var(--d2-success)' } : undefined}
                >
                  <span className="material-symbols-outlined text-base">chat</span>
                  <span>Connect on WhatsApp</span>
                </a>
                <button
                  onClick={onClose}
                  className={`font-bold px-5 py-3 text-xs transition-all cursor-pointer ${
                    isBento
                      ? 'rounded-full border hover:opacity-90'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl'
                  }`}
                  style={
                    isBento
                      ? {
                          backgroundColor: 'var(--d2-bg-subtle)',
                          borderColor: 'var(--d2-border)',
                          color: 'var(--d2-text-main)',
                        }
                      : undefined
                  }
                >
                  Close Window
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBooking} className="space-y-4">
              {/* Plan Selection Toggle */}
              <div>
                <label
                  className={`block text-xs font-bold uppercase tracking-wider mb-2 ${
                    isBento ? '' : 'text-slate-600'
                  }`}
                  style={isBento ? { color: 'var(--d2-text-secondary)' } : undefined}
                >
                  Select Consultation Plan
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Option 1: ₹251 */}
                  <button
                    type="button"
                    onClick={() => setSelectedPlan('single')}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isBento
                        ? ''
                        : selectedPlan === 'single'
                          ? 'bg-orange-500/10 border-orange-500 ring-2 ring-orange-500/30'
                          : 'bg-slate-50 border-slate-200 hover:border-amber-300'
                    }`}
                    style={
                      isBento
                        ? selectedPlan === 'single'
                          ? {
                              backgroundColor: 'var(--d2-bg-subtle)',
                              borderColor: 'var(--d2-primary)',
                              boxShadow: '0 0 0 2px var(--d2-primary-soft)',
                            }
                          : {
                              backgroundColor: 'var(--d2-bg-card)',
                              borderColor: 'var(--d2-border)',
                            }
                        : undefined
                    }
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span
                        className={`font-bold text-sm ${isBento ? '' : 'text-slate-800'}`}
                        style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                      >
                        Single Query
                      </span>
                      <span
                        className={`font-mono font-extrabold text-base ${
                          isBento ? '' : 'text-orange-600'
                        }`}
                        style={isBento ? { color: 'var(--d2-primary)' } : undefined}
                      >
                        ₹251
                      </span>
                    </div>
                    <p
                      className={`text-[11px] font-medium leading-snug ${
                        isBento ? '' : 'text-slate-600'
                      }`}
                      style={isBento ? { color: 'var(--d2-text-secondary)' } : undefined}
                    >
                      10–15 Mins • 1 Specific Topic (Career, Marriage, Health, etc.)
                    </p>
                  </button>

                  {/* Option 2: ₹3001 */}
                  <button
                    type="button"
                    onClick={() => setSelectedPlan('full')}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative overflow-hidden ${
                      isBento
                        ? ''
                        : selectedPlan === 'full'
                          ? 'bg-orange-500/10 border-orange-500 ring-2 ring-orange-500/30'
                          : 'bg-slate-50 border-slate-200 hover:border-amber-300'
                    }`}
                    style={
                      isBento
                        ? selectedPlan === 'full'
                          ? {
                              backgroundColor: 'var(--d2-bg-subtle)',
                              borderColor: 'var(--d2-primary)',
                              boxShadow: '0 0 0 2px var(--d2-primary-soft)',
                            }
                          : {
                              backgroundColor: 'var(--d2-bg-card)',
                              borderColor: 'var(--d2-border)',
                            }
                        : undefined
                    }
                  >
                    <div
                      className={`absolute top-0 right-0 text-[9px] font-bold px-2.5 py-0.5 rounded-bl-xl uppercase ${
                        isBento ? '' : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
                      }`}
                      style={
                        isBento
                          ? {
                              backgroundColor: 'var(--d2-accent)',
                              color: 'var(--d2-text-main)',
                            }
                          : undefined
                      }
                    >
                      Popular
                    </div>
                    <div className="flex justify-between items-start mb-1">
                      <span
                        className={`font-bold text-sm ${isBento ? '' : 'text-slate-800'}`}
                        style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                      >
                        Full Life Reading
                      </span>
                      <span
                        className={`font-mono font-extrabold text-base ${
                          isBento ? '' : 'text-orange-600'
                        }`}
                        style={isBento ? { color: 'var(--d2-primary)' } : undefined}
                      >
                        ₹3001
                      </span>
                    </div>
                    <p
                      className={`text-[11px] font-medium leading-snug ${
                        isBento ? '' : 'text-slate-600'
                      }`}
                      style={isBento ? { color: 'var(--d2-text-secondary)' } : undefined}
                    >
                      40 Mins – 1 Hour • Multi-Domain + Palmistry & Remedies
                    </p>
                  </button>
                </div>
              </div>

              {/* Form Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    className={`block text-[11px] font-bold mb-1 uppercase ${
                      isBento ? '' : 'text-slate-700'
                    }`}
                    style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                  >
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    className={`block text-[11px] font-bold mb-1 uppercase ${
                      isBento ? '' : 'text-slate-700'
                    }`}
                    style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                  >
                    WhatsApp / Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label
                  className={`block text-[11px] font-bold mb-1 uppercase ${
                    isBento ? '' : 'text-slate-700'
                  }`}
                  style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                >
                  Email Address (For Instant Email Receipt)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rahul.sharma@example.com (optional)"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    className={`block text-[11px] font-bold mb-1 uppercase ${
                      isBento ? '' : 'text-slate-700'
                    }`}
                    style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                  >
                    Primary Topic
                  </label>
                  <select
                    value={queryType}
                    onChange={(e) => setQueryType(e.target.value)}
                    className={isBento ? inputClass : `${inputClass} bg-white`}
                  >
                    <option value="Career & Profession">Career & Profession</option>
                    <option value="Marriage & Relationships">Marriage & Relationships</option>
                    <option value="Health & Vitality">Health & Vitality</option>
                    <option value="Finance & Investments">Finance & Investments</option>
                    <option value="Palmistry & Remedies">Palmistry & Remedies</option>
                    <option value="Comprehensive Life Guidance">Comprehensive Multi-Query</option>
                  </select>
                </div>
                <div>
                  <label
                    className={`block text-[11px] font-bold mb-1 uppercase ${
                      isBento ? '' : 'text-slate-700'
                    }`}
                    style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                  >
                    Preferred Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label
                  className={`block text-[11px] font-bold mb-1 uppercase ${
                    isBento ? '' : 'text-slate-700'
                  }`}
                  style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                >
                  Preferred Time Slot
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {['10:00 AM - 1:00 PM', '2:00 PM - 5:00 PM', '6:00 PM - 9:00 PM'].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setTimeSlot(slot)}
                      className={`py-2 px-2.5 border text-[11px] font-semibold text-center transition-all cursor-pointer ${
                        isBento
                          ? 'rounded-full'
                          : `rounded-xl ${
                              timeSlot === slot
                                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-orange-500 font-bold'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-amber-300'
                            }`
                      }`}
                      style={
                        isBento
                          ? timeSlot === slot
                            ? {
                                background: 'linear-gradient(135deg, var(--d2-primary) 0%, var(--d2-primary-hover) 100%)',
                                color: 'var(--d2-text-on-primary)',
                                borderColor: 'var(--d2-primary)',
                                boxShadow: 'var(--d2-shadow-pill)',
                                fontWeight: 700,
                              }
                            : {
                                backgroundColor: 'var(--d2-bg-subtle)',
                                color: 'var(--d2-text-main)',
                                borderColor: 'var(--d2-border)',
                              }
                          : undefined
                      }
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  className={`block text-[11px] font-bold mb-1 uppercase ${
                    isBento ? '' : 'text-slate-700'
                  }`}
                  style={isBento ? { color: 'var(--d2-text-main)' } : undefined}
                >
                  Key Question for Guruji (Optional)
                </label>
                <textarea
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Mention any specific concern or birth detail notes..."
                  className={inputClass}
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full text-white font-extrabold py-3.5 text-sm transition-all cursor-pointer flex items-center justify-center gap-2 mt-2 ${
                  isBento
                    ? 'rounded-full hover:opacity-95'
                    : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 rounded-2xl shadow-md shadow-orange-500/25'
                }`}
                style={
                  isBento
                    ? {
                        background: 'linear-gradient(135deg, var(--d2-primary) 0%, var(--d2-primary-hover) 100%)',
                        boxShadow: 'var(--d2-shadow-pill)',
                      }
                    : undefined
                }
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Processing Secure Payment...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-lg">payment</span>
                    <span>Proceed to Payment (₹{price})</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
