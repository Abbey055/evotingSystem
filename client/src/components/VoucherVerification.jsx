import React, { useState } from 'react'
import { consumeVoucher, issueVoucher } from '../services/supabase'
import { sanitizeStudentErrorMessage } from '../services/errors'
import { normalizeVoucherInput } from '../services/security'
import UiIcon from './UiIcon'

const VoucherVerification = ({
  email,
  regNumber,
  deliveryNotice,
  onVerifySuccess,
  onRestart,
}) => {
  const defaultInfoMessage =
    'Your voucher request was accepted. Check inbox, spam, or promotions for the latest 6-character voucher code. Delivery can take a little time during busy periods, and only the latest code will work.'
  const [voucher, setVoucher] = useState('')
  const [infoMessage, setInfoMessage] = useState(deliveryNotice || defaultInfoMessage)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const showInfoMessage = Boolean(infoMessage)
  const shouldOfferManualResend = (message = '') =>
    /not valid for this session|already been used|issued to/i.test(String(message || ''))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!email || !regNumber) {
      setError('Session expired. Please login again.')
      setLoading(false)
      return
    }

    if (!voucher || voucher.length !== 6) {
      setError('Please enter a valid 6-character voucher code.')
      setLoading(false)
      return
    }

    try {
      await consumeVoucher(email, voucher, regNumber)
      onVerifySuccess()
    } catch (err) {
      const safeMessage = sanitizeStudentErrorMessage(
        err?.message,
        'We could not verify your voucher right now. Please try again in a moment.'
      )
      setError(
        shouldOfferManualResend(safeMessage)
          ? `${safeMessage} If needed, use "Email me a new voucher" below.`
          : safeMessage
      )
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!email || !regNumber) {
      setError('Session expired. Please login again.')
      return
    }

    setResending(true)
    setError('')
    setVoucher('')

    try {
      const delivery = await issueVoucher({ email, regNumber })
      setInfoMessage(delivery.message)
      setError('')
    } catch (err) {
      setError(
        sanitizeStudentErrorMessage(
          err?.message,
          'We could not send a new voucher right now. Please try again in a moment.'
        )
      )
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="voucher-wrapper">
      <div className="voucher-card-centered">
        <div className="logo-section">
          <div className="logos-container">
            <img src="/images/mak-logo.png" alt="Makerere University" className="login-logo" />
            <img src="/images/mesa.png" alt="MESA" className="login-logo" />
          </div>
          <div className="title-section">
            <h1>Verify Voting Voucher</h1>
            <p>Makerere Education Students Association (MESA) 2026</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {showInfoMessage && (
            <div className="info-message-card">
              <UiIcon name="ballot" />
              <div className="info-message-card-text">{infoMessage}</div>
            </div>
          )}

          <div className="form-group-modern">
            <label>
              <span className="field-label-with-icon">
                <UiIcon name="lock" />
                <span>Voucher Code</span>
              </span>
            </label>
            <div className="input-field-modern voucher-input-field">
              <span className="input-icon">CODE</span>
              <input
                type="text"
                value={voucher}
                onChange={(e) => setVoucher(normalizeVoucherInput(e.target.value))}
                placeholder="A1B2C3"
                maxLength={6}
                autoComplete="one-time-code"
                spellCheck={false}
                required
                autoFocus
              />
            </div>
          </div>

          {email && (
            <div className="email-info-card">
              <UiIcon name="email" />
              <div className="email-info-card-text">
                <span>Voucher requested for:</span> <strong>{email}</strong>
              </div>
            </div>
          )}

          {error && (
            <div className="error-message-card">
              <UiIcon name="shield" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={loading || resending} className="login-button-card">
            <span className="button-label-with-icon">
              <UiIcon name={loading ? 'check' : 'next'} />
              <span>{loading ? 'Verifying voucher...' : voucher ? 'Continue to poll' : 'Verify and continue'}</span>
            </span>
          </button>

          <button
            type="button"
            disabled={loading || resending}
            className="secondary-button-card"
            onClick={handleResend}
          >
            <span className="button-label-with-icon">
              <UiIcon name={resending ? 'check' : 'refresh'} />
              <span>
                {resending
                  ? 'Requesting another voucher...'
                  : 'Request another voucher by email'}
              </span>
            </span>
          </button>
        </form>

        <div className="login-footer-card">
          <button onClick={onRestart} className="back-link-card">
            <span className="button-label-with-icon">
              <UiIcon name="prev" />
              <span>Back to login</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default VoucherVerification
