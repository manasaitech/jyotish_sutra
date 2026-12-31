import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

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

interface WebinarRegistrationModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function WebinarRegistrationModal({
  isOpen,
  onClose,
}: WebinarRegistrationModalProps) {
  const { activeDesign } = useDesign()
  const isDesign2 = isBentoDesign(activeDesign)
  const [step, setStep] = useState<'details' | 'processing' | 'success'>('details')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [ticketNumber, setTicketNumber] = useState('')

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      setStep('details')
      setName('')
      setEmail('')
      setPhone('')
      setIsSubmitting(false)
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleStartPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !phone.trim()) {
      alert('Please fill in all contact details.')
      return
    }

    setIsSubmitting(true)

    try {
      // 1. Load Razorpay Checkout SDK
      const scriptLoaded = await loadRazorpayScript()
      if (!scriptLoaded) {
        alert('Failed to load Razorpay SDK. Please check your internet connection.')
        setIsSubmitting(false)
        return
      }

      // 2. Create Razorpay Order via backend
      const orderRes = await fetch(`${API_BASE_URL}/api/webinar/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          amount: 100.0,
        }),
      })

      if (!orderRes.ok) {
        const errData = await orderRes.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to create payment order')
      }

      const orderData = await orderRes.json()

      // 3. Configure Official Razorpay Checkout Options
      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'JyotishaSutra AI',
        description: 'Vedic Astrology Masterclass Webinar Pass (₹100)',
        order_id: orderData.order_id,
        prefill: {
          name: name.trim(),
          email: email.trim(),
          contact: phone.trim(),
        },
        theme: {
          color: '#6366f1',
        },
        modal: {
          ondismiss: function () {
            setIsSubmitting(false)
          },
        },
        handler: async function (response: any) {
          setStep('processing')
          try {
            // 4. Verify Razorpay Payment Signature and log record to Google Sheet
            const verifyRes = await fetch(`${API_BASE_URL}/api/webinar/verify-payment`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                name: name.trim(),
                email: email.trim(),
                phone: phone.trim(),
                amount: 100.0,
              }),
            })

            if (!verifyRes.ok) {
              const verifyErr = await verifyRes.json().catch(() => ({}))
              throw new Error(verifyErr.detail || 'Payment verification failed.')
            }

            const verifyData = await verifyRes.json()
            setTicketNumber(verifyData.ticket_number)
            setStep('success')
          } catch (verifyError: any) {
            console.error('Webinar payment verification error:', verifyError)
            alert(`Payment verification issue: ${verifyError.message}`)
            setStep('details')
          } finally {
            setIsSubmitting(false)
          }
        },
      }

      const rzp = new (window as any).Razorpay(options)
      rzp.open()
    } catch (err: any) {
      console.error('Webinar payment submission error:', err)
      alert(`Payment failed: ${err.message}`)
      setIsSubmitting(false)
    }
  }

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Dark overlay backdrop */}
      <div 
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />

      {/* Modal Card Container */}
      <div className="relative w-full max-w-lg bg-surface border border-outline-variant rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up text-on-surface z-10 flex flex-col max-h-[90vh]">
        
        {/* Banner Image / Header decoration */}
        <div className="bg-gradient-to-br from-[#180d29] via-[#231539] to-[#1E102F] p-6 text-center border-b border-outline-variant/60 relative">
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors cursor-pointer w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
          
          <div className="text-primary font-bold text-[10px] tracking-[0.2em] uppercase mb-1 flex items-center justify-center gap-1.5">
            <span>Vedic Astrology Masterclass</span>
            <span>✶</span>
            <span>Live Webinar</span>
          </div>
          <h3 className="font-display text-2xl font-bold text-white">Unlock Cosmic Alignment</h3>
          <p className="text-white/70 text-xs mt-1.5 font-light">
            Vedic Timing intelligence for the moments that matter
          </p>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-grow">
          
          {/* STEP 1: ENTER REGISTRATION DETAILS */}
          {step === 'details' && (
            <form onSubmit={handleStartPayment} className="space-y-5">
              <div className="text-center pb-2 border-b border-outline-variant/40 flex justify-between items-center px-1">
                <span className="text-xs font-bold text-primary bg-primary-fixed px-3 py-1 rounded-full border border-primary/20">
                  Contact Details &amp; Registration
                </span>
                <span className={isDesign2 ? 'text-xs font-extrabold text-primary bg-primary/10 px-2.5 py-0.5 rounded-md border border-primary/20' : 'text-xs font-extrabold text-amber-500 bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/20'}>
                  Pass: ₹100.00
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                    Phone / WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={isDesign2
                    ? 'w-full py-3.5 rounded-full bg-primary hover:bg-primary-container disabled:opacity-50 text-white font-extrabold text-sm uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center justify-center gap-2'
                    : 'w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-extrabold text-sm uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center justify-center gap-2'
                  }
                >
                  {isSubmitting ? (
                    <>
                      <div className={`w-4 h-4 border-2 ${isDesign2 ? 'border-white' : 'border-slate-950'} border-t-transparent rounded-full animate-spin`}></div>
                      Connecting to Razorpay...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-sm font-extrabold" style={{ fontVariationSettings: "'FILL' 1" }}>
                        lock
                      </span>
                      Pay ₹100 via Razorpay (UPI, GPay, Cards)
                    </>
                  )}
                </button>
              </div>
              
              <div className="bg-surface-variant/20 border border-outline-variant/60 rounded-xl p-3 text-center">
                <p className="text-[11px] text-on-surface-variant leading-relaxed font-sans flex items-center justify-center gap-1.5">
                  <span className={`material-symbols-outlined text-xs ${isDesign2 ? 'text-primary' : 'text-amber-500'}`}>verified_user</span>
                  Official payment gateway by <strong>Razorpay</strong>. Instant pass issue.
                </p>
              </div>
            </form>
          )}

          {/* STEP 2: PROCESSING PAYMENT */}
          {step === 'processing' && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-6">
              <div className="w-16 h-16 border-4 border-outline-variant border-t-primary rounded-full animate-spin"></div>
              <div>
                <h4 className="font-display text-xl font-bold text-on-background">Confirming Payment...</h4>
              </div>
            </div>
          )}

          {/* STEP 3: REGISTRATION SUCCESS & TICKET GENERATION */}
          {step === 'success' && (
            <div className="space-y-6 py-2">
              <div className="flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-500 rounded-full flex items-center justify-center border-2 border-emerald-500/20">
                  <span className="material-symbols-outlined text-3xl font-extrabold">check</span>
                </div>
                <h4 className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-500">Booking Confirmed!</h4>
                <p className="text-on-surface-variant text-xs max-w-sm leading-relaxed font-sans">
                  Your payment of ₹100 was verified successfully. A webinar confirmation email with calendar link has been sent to <strong className="font-semibold text-on-background">{email}</strong>.
                </p>
              </div>

              {/* Digital Webinar Pass Ticket */}
              <div className="border border-outline-variant rounded-2xl overflow-hidden bg-gradient-to-br from-primary-fixed/40 to-tertiary-fixed/30 relative">
                
                {/* Dashed separator style inside card */}
                <div className="absolute top-[48%] left-0 right-0 border-t border-dashed border-outline-variant/60 flex justify-between px-0">
                  <div className="w-3.5 h-7 bg-surface border-r border-outline-variant rounded-r-full -translate-x-[2px] -translate-y-[14px]"></div>
                  <div className="w-3.5 h-7 bg-surface border-l border-outline-variant rounded-l-full translate-x-[2px] -translate-y-[14px]"></div>
                </div>

                {/* Ticket Top Half */}
                <div className="p-5 pb-8 space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[9px] font-bold text-primary uppercase tracking-widest bg-primary-fixed border border-primary/20 px-2.5 py-0.5 rounded-full">
                        Official Pass
                      </span>
                      <h5 className="font-display text-base font-bold text-on-background mt-2">Vedic Astrology Webinar</h5>
                    </div>
                    <span className="material-symbols-outlined text-primary text-2xl">stars</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/80 tracking-wider">Attendee</p>
                      <p className="text-xs font-semibold text-on-background font-sans mt-0.5">{name}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/80 tracking-wider">Pass Code</p>
                      <p className="text-xs font-bold text-primary font-mono mt-0.5">{ticketNumber}</p>
                    </div>
                  </div>
                </div>

                {/* Ticket Bottom Half */}
                <div className="p-5 pt-8 space-y-3 font-sans">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/80 tracking-wider">Date &amp; Time</p>
                      <p className="text-xs font-semibold text-on-background mt-0.5">Sunday, Sept 6, 2026</p>
                      <p className="text-[10px] text-on-surface-variant mt-0.5">11:00 AM - 1:00 PM IST</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/80 tracking-wider">Join Link</p>
                      <a 
                        href="https://meet.google.com/nqt-djfb-qxm" 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-xs font-semibold text-primary underline mt-0.5 cursor-pointer hover:text-primary-container block truncate"
                      >
                        meet.google.com/nqt-djfb-qxm
                      </a>
                      <p className="text-[9px] text-on-surface-variant/80 mt-0.5">Google Meet Room</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={onClose}
                  className="w-full py-3.5 rounded-xl border border-outline-variant hover:bg-surface-variant/20 font-bold text-sm uppercase tracking-wider transition-all cursor-pointer text-center"
                >
                  Close Window
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
