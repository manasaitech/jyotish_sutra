import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

interface WebinarRegistrationModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function WebinarRegistrationModal({
  isOpen,
  onClose,
}: WebinarRegistrationModalProps) {
  const [step, setStep] = useState<'details' | 'payment' | 'processing' | 'success'>('details')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card'>('upi')
  const [upiId, setUpiId] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [ticketNumber, setTicketNumber] = useState('')

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      setStep('details')
      setName('')
      setEmail('')
      setPhone('')
      setUpiId('')
      setCardNumber('')
      setCardExpiry('')
      setCardCvv('')
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleDetailsSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !phone.trim()) {
      alert('Please fill in all details.')
      return
    }
    setStep('payment')
  }

  const handleSimulatePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (paymentMethod === 'upi' && !upiId.trim()) {
      alert('Please enter your UPI ID.')
      return
    }
    if (paymentMethod === 'card' && (!cardNumber.trim() || !cardExpiry.trim() || !cardCvv.trim())) {
      alert('Please fill in your card details.')
      return
    }

    setStep('processing')
    const generatedTicket = 'JS-WEB-' + Math.floor(100000 + Math.random() * 900000)
    setTicketNumber(generatedTicket)

    try {
      // Record payment & register user in Google Sheet via backend API
      const res = await fetch(`${API_BASE_URL}/api/webinar/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          payment_method: paymentMethod,
          ticket_number: generatedTicket,
          amount: 1.0,
          status: 'SUCCESS',
        }),
      })

      if (!res.ok) {
        console.warn('Backend webinar registration warning:', res.statusText)
      }
    } catch (err) {
      console.error('Failed to submit webinar registration to backend:', err)
    }

    // Delay slightly for smooth transition
    setTimeout(() => {
      setStep('success')
    }, 1200)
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
            <form onSubmit={handleDetailsSubmit} className="space-y-5">
              <div className="text-center pb-2 border-b border-outline-variant/40">
                <span className="text-xs font-bold text-primary bg-primary-fixed px-3 py-1 rounded-full border border-primary/20">
                  Step 1: Contact Details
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
                  className="w-full py-3.5 rounded-xl bg-primary hover:bg-primary-container text-white font-bold text-sm uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center justify-center gap-2"
                >
                  Proceed to Payment (₹1)
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              </div>
              
              <p className="text-[11px] text-center text-on-surface-variant/70 leading-normal font-sans">
                By proceeding, you will receive a secure pass and calendar invite via email.
              </p>
            </form>
          )}

          {/* STEP 2: SIMULATED PAYMENT SCREEN */}
          {step === 'payment' && (
            <form onSubmit={handleSimulatePayment} className="space-y-5">
              <div className="text-center pb-2 border-b border-outline-variant/40">
                <span className="text-xs font-bold text-primary bg-primary-fixed px-3 py-1 rounded-full border border-primary/20">
                  Step 2: Secured Checkout
                </span>
              </div>

              <div className="bg-primary-fixed/40 border border-primary/20 rounded-xl p-4 flex justify-between items-center">
                <div>
                  <p className="text-[10px] uppercase font-bold text-on-surface-variant/80 tracking-wider">Webinar Registration Pass</p>
                  <p className="text-sm font-bold text-on-background mt-0.5">Attendee: {name}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-primary">Total Amount</p>
                  <p className="text-xl font-display font-bold text-primary">₹1.00</p>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`py-3 rounded-xl border font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    paymentMethod === 'upi'
                      ? 'border-primary bg-primary-fixed text-primary'
                      : 'border-outline-variant hover:bg-surface-variant/20 text-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">qr_code_2</span>
                  UPI / GPay
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`py-3 rounded-xl border font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    paymentMethod === 'card'
                      ? 'border-primary bg-primary-fixed text-primary'
                      : 'border-outline-variant hover:bg-surface-variant/20 text-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">credit_card</span>
                  Card Payment
                </button>
              </div>

              {/* UPI Form */}
              {paymentMethod === 'upi' && (
                <div className="space-y-4 animate-fade-in">
                  <div>
                    <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                      Enter UPI ID (VPA)
                    </label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="e.g. mobile@ybl or name@okaxis"
                      className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                    />
                  </div>
                  <div className="bg-surface-variant/20 border border-outline-variant/60 rounded-xl p-3 text-center">
                    <p className="text-[11px] text-on-surface-variant leading-relaxed font-sans">
                      Mock payment: type any UPI ID (e.g. <code className="bg-primary-fixed text-primary font-bold px-1 rounded">test@upi</code>) and click complete to simulate success.
                    </p>
                  </div>
                </div>
              )}

              {/* Card Form */}
              {paymentMethod === 'card' && (
                <div className="space-y-4 animate-fade-in">
                  <div>
                    <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                      Card Number
                    </label>
                    <input
                      type="text"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4111 2222 3333 4444"
                      className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                        CVV / CVN
                      </label>
                      <input
                        type="password"
                        required
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="123"
                        maxLength={4}
                        className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm transition-all"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="px-4 py-3.5 rounded-xl border border-outline-variant hover:bg-surface-variant/20 text-on-surface-variant font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-grow py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-sm font-extrabold" style={{ fontVariationSettings: "'FILL' 1" }}>
                    lock
                  </span>
                  Pay ₹1 Securely
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: PROCESSING MOCK PAYMENT */}
          {step === 'processing' && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-6">
              <div className="w-16 h-16 border-4 border-outline-variant border-t-primary rounded-full animate-spin"></div>
              <div>
                <h4 className="font-display text-xl font-bold text-on-background">Verifying Payment Details</h4>
                <p className="text-on-surface-variant text-sm mt-2 max-w-xs leading-relaxed font-sans">
                  Connecting with banking gateway &amp; recording registration. Please do not refresh or close this window...
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: REGISTRATION SUCCESS & TICKET GENERATION */}
          {step === 'success' && (
            <div className="space-y-6 py-2">
              <div className="flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-500 rounded-full flex items-center justify-center border-2 border-emerald-500/20">
                  <span className="material-symbols-outlined text-3xl font-extrabold">check</span>
                </div>
                <h4 className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-500">Booking Confirmed!</h4>
                <p className="text-on-surface-variant text-xs max-w-sm leading-relaxed font-sans">
                  Your payment of ₹1 was processed successfully. A webinar confirmation email with calendar link has been sent to <strong className="font-semibold text-on-background">{email}</strong>.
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
                      <p className="text-xs font-semibold text-primary underline mt-0.5 cursor-pointer hover:text-primary-container">
                        zoom.us/join/webinar
                      </p>
                      <p className="text-[9px] text-on-surface-variant/80 mt-0.5">Passcode required</p>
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
