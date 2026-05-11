/**
 * AuthScreen — login + registration flow.
 *
 * Renders one of three internal steps controlled by the React Router path:
 *   /auth/login     — phone + 6-digit PIN
 *   /auth/register  — phone → OTP → PIN
 *
 * On success the auth-api service persists tokens to the auth store and we
 * navigate back to "/" (or the location the user was redirected from).
 */

import React, { useCallback, useState } from 'react';
import { useLocation, useNavigate, NavLink, Routes, Route, Navigate } from 'react-router-dom';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';
import { authApi } from '@/services/auth-api.service';
import { ApiError } from '@/services/api-client';

// ===== Shared bits =====

const PHONE_REGEX = /^\+?[1-9]\d{6,14}$/;
const PIN_REGEX = /^\d{6}$/;
const OTP_REGEX = /^\d{4,8}$/;

function normalizePhone(raw: string): string {
  return raw.replace(/[\s()-]/g, '');
}

function readableApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.details && err.details.length > 0) {
      return err.details.map((d) => `${d.field}: ${d.message}`).join(' · ');
    }
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}

interface BackdropProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

const AuthBackdrop: React.FC<BackdropProps> = ({ title, subtitle, children }) => (
  <div className="auth-screen">
    <div className="auth-card">
      <div className="auth-header">
        <div className="auth-logo">
          <Icon name="shield" size="xl" />
        </div>
        <h1>{title}</h1>
        {subtitle ? <p className="auth-subtitle">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  </div>
);

// ===== Login =====

const LoginScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const { t } = useI18n();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = normalizePhone(phone);
    if (!PHONE_REGEX.test(normalized)) {
      setError('Please enter a valid phone number in international format (e.g. +63XXXXXXXXXX).');
      return;
    }
    if (!PIN_REGEX.test(pin)) {
      setError('Your PIN must be exactly 6 digits.');
      return;
    }
    setBusy(true);
    try {
      await authApi.login(normalized, pin);
      const dest = location.state?.from ?? '/';
      navigate(dest, { replace: true });
    } catch (err) {
      setError(readableApiError(err));
    } finally {
      setBusy(false);
    }
  }, [phone, pin, navigate, location.state]);

  return (
    <AuthBackdrop title={t('auth.login.title') || 'Welcome back'} subtitle={t('auth.login.subtitle') || 'Sign in with your phone and PIN.'}>
      <form onSubmit={onSubmit} noValidate className="auth-form">
        <label className="auth-field">
          <span>Phone number</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+63 9XX XXX XXXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </label>
        <label className="auth-field">
          <span>PIN (6 digits)</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            pattern="\d{6}"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        </label>

        {error && (
          <div className="error-banner" role="alert">
            <Icon name="warning" size="sm" />
            <span>{error}</span>
          </div>
        )}

        <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
          {busy ? <Icon name="sync" size="md" spin /> : <Icon name="login" size="md" />}
          <span>{busy ? 'Signing in…' : 'Sign in'}</span>
        </button>

        <div className="auth-footer">
          <span>New here?</span>
          <NavLink to="/auth/register">Create an account</NavLink>
        </div>
      </form>
    </AuthBackdrop>
  );
};

// ===== Register =====

type RegisterStep = 'phone' | 'otp' | 'pin';

const RegisterScreen: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [step, setStep] = useState<RegisterStep>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitPhone = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = normalizePhone(phone);
    if (!PHONE_REGEX.test(normalized)) {
      setError('Please enter a valid phone number in international format.');
      return;
    }
    setBusy(true);
    try {
      const { registered } = await authApi.checkPhone(normalized);
      if (registered) {
        setError('This phone number is already registered. Try signing in instead.');
        return;
      }
      await authApi.sendOtp(normalized, 'registration');
      setPhone(normalized);
      setStep('otp');
    } catch (err) {
      setError(readableApiError(err));
    } finally {
      setBusy(false);
    }
  }, [phone]);

  const submitOtp = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!OTP_REGEX.test(otp)) {
      setError('Enter the code we sent to your phone (digits only).');
      return;
    }
    setBusy(true);
    try {
      await authApi.verifyOtp(phone, otp, 'registration');
      setStep('pin');
    } catch (err) {
      setError(readableApiError(err));
    } finally {
      setBusy(false);
    }
  }, [phone, otp]);

  const submitPin = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!PIN_REGEX.test(pin)) {
      setError('Choose a 6-digit PIN. Avoid sequential or repeated digits.');
      return;
    }
    if (pin !== pinConfirm) {
      setError('PINs do not match.');
      return;
    }
    setBusy(true);
    try {
      await authApi.register(phone, pin);
      navigate('/', { replace: true });
    } catch (err) {
      setError(readableApiError(err));
    } finally {
      setBusy(false);
    }
  }, [pin, pinConfirm, phone, navigate]);

  const resend = useCallback(async () => {
    if (!phone) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.resendOtp(phone, 'registration');
    } catch (err) {
      setError(readableApiError(err));
    } finally {
      setBusy(false);
    }
  }, [phone]);

  const subtitle =
    step === 'phone'
      ? 'We’ll send a one-time code to verify your number.'
      : step === 'otp'
        ? `Enter the code we sent to ${phone}.`
        : 'Choose a 6-digit PIN to secure your account.';

  return (
    <AuthBackdrop
      title={t('auth.register.title') || 'Create your account'}
      subtitle={subtitle}
    >
      <ol className="auth-stepper" aria-label="Registration steps">
        <li className={step === 'phone' ? 'current' : 'done'}>1. Phone</li>
        <li className={step === 'otp' ? 'current' : step === 'pin' ? 'done' : ''}>2. Verify</li>
        <li className={step === 'pin' ? 'current' : ''}>3. PIN</li>
      </ol>

      {step === 'phone' && (
        <form onSubmit={submitPhone} noValidate className="auth-form">
          <label className="auth-field">
            <span>Phone number</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+63 9XX XXX XXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </label>
          {error && (
            <div className="error-banner" role="alert">
              <Icon name="warning" size="sm" />
              <span>{error}</span>
            </div>
          )}
          <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
            {busy ? <Icon name="sync" size="md" spin /> : <Icon name="send" size="md" />}
            <span>{busy ? 'Sending code…' : 'Send code'}</span>
          </button>
          <div className="auth-footer">
            <span>Already have an account?</span>
            <NavLink to="/auth/login">Sign in</NavLink>
          </div>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={submitOtp} noValidate className="auth-form">
          <label className="auth-field">
            <span>Verification code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{4,8}"
              maxLength={8}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
              required
            />
          </label>
          {error && (
            <div className="error-banner" role="alert">
              <Icon name="warning" size="sm" />
              <span>{error}</span>
            </div>
          )}
          <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
            {busy ? <Icon name="sync" size="md" spin /> : <Icon name="check_circle" size="md" />}
            <span>{busy ? 'Verifying…' : 'Verify'}</span>
          </button>
          <div className="auth-footer">
            <button type="button" className="link" onClick={resend} disabled={busy}>
              Resend code
            </button>
            <button type="button" className="link" onClick={() => setStep('phone')} disabled={busy}>
              Change phone
            </button>
          </div>
        </form>
      )}

      {step === 'pin' && (
        <form onSubmit={submitPin} noValidate className="auth-form">
          <label className="auth-field">
            <span>Choose a 6-digit PIN</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
          <label className="auth-field">
            <span>Confirm PIN</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{6}"
              maxLength={6}
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
          {error && (
            <div className="error-banner" role="alert">
              <Icon name="warning" size="sm" />
              <span>{error}</span>
            </div>
          )}
          <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
            {busy ? <Icon name="sync" size="md" spin /> : <Icon name="shield" size="md" />}
            <span>{busy ? 'Creating account…' : 'Create account'}</span>
          </button>
        </form>
      )}
    </AuthBackdrop>
  );
};

// ===== Router shell =====

const AuthScreen: React.FC = () => (
  <Routes>
    <Route path="login" element={<LoginScreen />} />
    <Route path="register" element={<RegisterScreen />} />
    <Route index element={<Navigate to="login" replace />} />
    <Route path="*" element={<Navigate to="login" replace />} />
  </Routes>
);

export default AuthScreen;
