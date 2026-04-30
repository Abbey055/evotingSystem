import React, { useState } from 'react'
import { issueVoucher, hasSupabaseConfig } from '../services/supabase'
import { sanitizeStudentErrorMessage } from '../services/errors'
import {
  assertValidStudentCredentials,
  normalizeRegNumberInput,
  normalizeStudentEmailInput,
} from '../services/security'
import UiIcon from './UiIcon'

const Login = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('')
  const [regNumber, setRegNumber] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!hasSupabaseConfig) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md text-center">
          <div className="text-5xl mb-4">!</div>
          <h2 className="text-2xl font-bold text-red-600 mb-2">Configuration Needed</h2>
          <p className="text-gray-600 mb-4">Supabase is not configured.</p>
          <div className="bg-gray-100 p-4 rounded text-left text-sm">
            <p className="font-mono text-gray-700">Create .env.local file with:</p>
            <pre className="mt-2 text-xs">
{`REACT_APP_SUPABASE_URL=your_url
REACT_APP_SUPABASE_ANON_KEY=your_key`}
            </pre>
          </div>
        </div>
      </div>
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setLoading(true)
    setError('')

    try {
      const normalizedEmail = normalizeStudentEmailInput(email)
      const normalizedRegNumber = normalizeRegNumberInput(regNumber)
      assertValidStudentCredentials({ email: normalizedEmail, regNumber: normalizedRegNumber })
      const delivery = await issueVoucher({ email: normalizedEmail, regNumber: normalizedRegNumber })
      onLoginSuccess({
        email: normalizedEmail,
        regNumber: normalizedRegNumber,
        voucherNotice: delivery.message,
        voucherCode: delivery.voucherCode || '',
      })
    } catch (err) {
      setError(
        sanitizeStudentErrorMessage(
          err?.message,
          'We could not send your voucher right now. Please try again in a moment.'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-wrapper login-wrapper--mak">
      <div className="login-card-centered login-card-centered--compact auth-card-elevated">
        <div className="logo-section logo-section--auth">
          <div className="logos-container">
            <img src="/images/mak-logo.png" alt="Makerere University" className="login-logo" />
            <img src="/images/mesa.png" alt="MESA" className="login-logo" />
          </div>
          <div className="auth-chip-row auth-chip-row--center">
            <span className="auth-chip">Student Access</span>
            <span className="auth-chip auth-chip--soft">MESA 2026</span>
          </div>
          <div className="title-section">
            <h1>MESA Voting Portal</h1>
            <p>Makerere Education Students Association 2026</p>
          </div>
        </div>

        <div className="welcome-section">
          <h2>Student Login</h2>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group-modern">
            <label>Email Address</label>
            <div className="input-field-modern">
              <span className="input-icon"><UiIcon name="email" /></span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                maxLength={120}
                autoComplete="email"
                spellCheck={false}
                required
              />
            </div>
          </div>

          <div className="form-group-modern">
            <label>Registration Number</label>
            <div className="input-field-modern">
              <span className="input-icon"><UiIcon name="reg" /></span>
              <input
                type="text"
                value={regNumber}
                onChange={(e) => setRegNumber(normalizeRegNumberInput(e.target.value))}
                placeholder="Enter your registration number"
                maxLength={32}
                autoComplete="off"
                spellCheck={false}
                required
              />
            </div>
          </div>

          {error && (
            <div className="error-message-card">
              <span>Notice</span> {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="login-button-card">
            <span className="button-label-with-icon">
              <UiIcon name="send" />
              <span>
                {loading
                  ? 'Requesting voucher...'
                  : 'Request voucher by email'}
              </span>
            </span>
          </button>
        </form>

        <div className="login-footer-card">
          <div className="security-badge-card">
            <UiIcon name="shield" />
            <span>Protected</span> MESA secure voting access
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
