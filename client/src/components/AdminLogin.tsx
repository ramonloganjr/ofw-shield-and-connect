/**
 * Admin Login Component with MFA
 * Requirements: 18.1 - Multi-factor authentication flow
 */

import React, { useState } from 'react';

interface AdminLoginProps {
  onLoginSuccess: (adminId: string, role: string) => void;
}

const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess }) => {
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [, setTempToken] = useState<string | null>(null);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      // In production, this would call the API
      // const response = await fetch('/api/admin/login', { ... });
      
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));
      
      if (!email || !password) {
        throw new Error('Please enter email and password');
      }

      // Simulate successful credential verification
      setTempToken('temp-token-123');
      setStep('mfa');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      // In production, this would verify MFA code
      await new Promise((resolve) => setTimeout(resolve, 1000));

      if (mfaCode.length !== 6) {
        throw new Error('Please enter a valid 6-digit code');
      }

      // Simulate successful MFA verification
      onLoginSuccess('admin-123', 'admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MFA verification failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError(null);
    // In production, this would resend the MFA code
    alert('A new code has been sent to your authenticator app.');
  };

  return (
    <div className="admin-login">
      <div className="login-container">
        <div className="login-header">
          <h1>OFW Shield Admin</h1>
          <p>{step === 'credentials' ? 'Sign in to your account' : 'Enter verification code'}</p>
        </div>

        {error && <div className="error-message">{error}</div>}

        {step === 'credentials' ? (
          <form onSubmit={handleCredentialsSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@ofwshield.com"
                required
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={isLoading}>
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleMfaSubmit} className="login-form">
            <div className="mfa-info">
              <p>Enter the 6-digit code from your authenticator app.</p>
            </div>

            <div className="form-group">
              <label htmlFor="mfaCode">Verification Code</label>
              <input
                id="mfaCode"
                type="text"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                required
                autoComplete="one-time-code"
                maxLength={6}
                className="mfa-input"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={isLoading}>
              {isLoading ? 'Verifying...' : 'Verify'}
            </button>

            <div className="mfa-actions">
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  setStep('credentials');
                  setMfaCode('');
                  setTempToken(null);
                }}
              >
                ← Back to login
              </button>
              <button type="button" className="btn-link" onClick={handleResendCode}>
                Use backup code
              </button>
            </div>
          </form>
        )}

        <div className="login-footer">
          <p>Protected by multi-factor authentication</p>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
