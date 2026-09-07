import React, { useState } from 'react'

interface PolicyUpdateModalProps {
  onAgree: () => Promise<void>
}

export const PolicyUpdateModal: React.FC<PolicyUpdateModalProps> = ({ onAgree }) => {
  const [checked, setChecked] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!checked) {
      setError('Please check the box to accept the updated Terms and Privacy Policy before continuing.')
      return
    }

    try {
      setSubmitting(true)
      setError(null)
      await onAgree()
    } catch (err: any) {
      setError(err.message || 'Failed to submit agreement. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in font-sans">
      <div className="w-full max-w-lg bg-surface border border-outline-variant rounded-3xl p-6 sm:p-8 shadow-2xl relative space-y-6">
        
        {/* ICON & TITLE */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shrink-0">
            <span className="material-symbols-outlined text-2xl">gavel</span>
          </div>
          <div>
            <h3 className="text-xl font-bold font-serif text-on-surface leading-tight">
              Updated Terms & Privacy Policy
            </h3>
            <p className="text-xs text-on-surface-variant">
              Please review and accept our updated policies to continue.
            </p>
          </div>
        </div>

        {/* DETAILS BODY */}
        <div className="p-4 bg-surface-variant/30 rounded-2xl border border-outline-variant/50 space-y-3 text-xs text-on-surface-variant leading-relaxed">
          <p>
            We have updated our{' '}
            <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary font-bold hover:underline">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary font-bold hover:underline">
              Privacy Policy
            </a>{' '}
            to provide better transparency, data privacy protections, and enhanced service capabilities.
          </p>
          <p>
            To continue using JyotishaSutra AI, please manually confirm your agreement below.
          </p>
        </div>

        {/* ERROR ALERT */}
        {error && (
          <div className="p-3 bg-error-container/20 border border-error/30 text-error rounded-xl text-xs flex items-center gap-2">
            <span className="material-symbols-outlined text-base shrink-0">error</span>
            <span>{error}</span>
          </div>
        )}

        {/* MANUAL CHECKBOX */}
        <label className="flex items-start gap-3 cursor-pointer text-xs text-on-surface font-medium leading-normal p-2 rounded-xl hover:bg-surface-variant/20 transition-colors select-none">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => {
              setChecked(e.target.checked)
              if (e.target.checked) setError(null)
            }}
            className="mt-0.5 w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary accent-primary shrink-0 cursor-pointer"
          />
          <span>
            I have read and manually agree to the updated{' '}
            <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary font-bold hover:underline">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary font-bold hover:underline">
              Privacy Policy
            </a>.
          </span>
        </label>

        {/* ACTION BUTTON */}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full py-3.5 px-5 bg-primary hover:bg-primary-container text-white font-bold text-sm rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {submitting ? (
            <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            'I Agree & Accept Updated Policies'
          )}
        </button>
      </div>
    </div>
  )
}
