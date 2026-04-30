import React, { useState } from 'react'
import { loginAdmin } from '../services/adminAuth'
import { sanitizeAdminErrorMessage } from '../services/errors'
import UiIcon from './UiIcon'

const AdminLogin = ({ onLoginSuccess, onBackToUser }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      await loginAdmin({ email, password })
      onLoginSuccess()
    } catch (err) {
      setError(
        sanitizeAdminErrorMessage(
          err?.message,
          'We could not complete the admin login right now. Please try again in a moment.'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-login-container admin-login-container--mak">
      <div className="admin-login-card admin-login-card--mesa">
        <div className="admin-login-header">
          <div className="admin-login-brand-pair">
            <img src="/images/mak-logo.png" alt="Makerere University" className="admin-login-logo admin-login-logo--small" />
            <img src="/images/mesa.png" alt="MESA" className="admin-login-logo admin-login-logo--mesa" />
          </div>
          <div className="auth-chip-row auth-chip-row--center auth-chip-row--admin">
            <span className="auth-chip">
              <UiIcon name="summary" />
              <span>Admin Access</span>
            </span>
            <span className="auth-chip auth-chip--soft">
              <UiIcon name="shield" />
              <span>Secure Session</span>
            </span>
          </div>
          <span className="admin-login-kicker">MESA Election Desk</span>
          <h1>Admin Dashboard</h1>
          <p>Makerere Education Students Association (MESA) 2026</p>
        </div>

        <form onSubmit={handleSubmit} className="admin-login-form">
          <div className="admin-login-field">
            <label>Admin Email</label>
            <div className="admin-login-input-wrapper">
              <span className="admin-login-input-icon">
                <UiIcon name="email" />
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@mesa.edu"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="admin-login-field">
            <label>Password</label>
            <div className="admin-login-input-wrapper admin-login-input-wrapper--password">
              <span className="admin-login-input-icon">
                <UiIcon name="lock" />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                <UiIcon name={showPassword ? 'viewOff' : 'view'} />
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="admin-login-error">
              <span>Notice</span> {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="admin-login-button">
            <span className="button-label-with-icon">
              <UiIcon name={loading ? 'shield' : 'next'} />
              <span>{loading ? 'Authenticating...' : 'Enter dashboard'}</span>
            </span>
          </button>
        </form>

        <div className="admin-login-footer">
          <div className="security-badge-card security-badge-card--admin">
            <UiIcon name="shield" />
            <span>Authorized admin only</span>
          </div>
          <button onClick={onBackToUser} className="admin-back-link">
            <UiIcon name="prev" />
            <span>Back to voting portal</span>
          </button>
          <p>Protected MESA administration portal</p>
        </div>
      </div>
    </div>
  )
}

export default AdminLogin
