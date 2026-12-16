import { Capacitor } from '@capacitor/core';

import {
  sendWebPhoneOtp,
  verifyWebPhoneOtp,
  resetWebPhoneOtp
} from '../services/webPhoneAuth';import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, User, Phone, ChevronRight, ChevronLeft } from 'lucide-react';
import { Logo, Button, TextField, ErrorBox, AppHeader } from '../components/ui';
import { useAuth, useUI } from '../store';
import { api, errMsg } from '../services/api';
import { getGoogleFirebaseIdToken } from '../services/googleAuth';
import { sendNativePhoneOtp, verifyNativePhoneOtp } from '../services/phoneAuth';
import { TERMS_VERSION } from '../legal/termsContent';
import { HELP_ARTICLES } from '../profile/registry';

const idRule = z.string().min(1, 'Email or phone is required').refine((v) => /^\S+@\S+\.\S+$/.test(v) || /^\+?[0-9]{8,15}$/.test(v.replace(/[\s-]/g, '')), 'Enter a valid email or phone number');
const pwRule = z.string().min(8, 'At least 8 characters');

const loginSchema = z.object({ identifier: idRule, password: z.string().min(1, 'Password is required'), remember: z.boolean().optional() });
const signupSchema = z.object({ name: z.string().min(2, 'Enter your full name'), identifier: idRule, password: pwRule, confirm: z.string(), terms: z.literal(true, { error: 'Please accept the Terms & Conditions and Privacy Policy' }) })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

const SocialRow = ({ termsAccepted }) => {
  const notify = useUI((s) => s.notify);
  const nav = useNavigate();
  const loginWithGoogle = useAuth((s) => s.loginWithGoogle);
  const [busy, setBusy] = useState(false);
  const googleSignIn = async () => {
    if (busy) return;
    if (!termsAccepted) return notify('Accept the Terms & Conditions and Privacy Policy to continue');
    setBusy(true);
    try {
      const idToken = await getGoogleFirebaseIdToken();
      await loginWithGoogle(idToken, { termsAccepted: true, termsVersion: TERMS_VERSION });
      nav('/home', { replace: true });
    } catch (error) { notify(errMsg(error)); }
    finally { setBusy(false); }
  };
  return (
    <div className="social-row">
      <button className="social" type="button" disabled={busy || !termsAccepted} aria-label="Continue with Google" onClick={googleSignIn}><svg width="26" height="26" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.7l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg></button>
    </div>
  );
};

function PhoneLogin({ termsAccepted }) {
  const nav = useNavigate();
  const loginWithPhone = useAuth((s) => s.loginWithPhone);

  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cleanupRef = useRef(null);
  const completedRef = useRef(false);
  const consentRef = useRef(termsAccepted);
  consentRef.current = termsAccepted;

  useEffect(() => {
  return () => {
    cleanupRef.current?.();

    if (!Capacitor.isNativePlatform()) {
      resetWebPhoneOtp();
    }
  };
}, []);

  const completeLogin = async (idToken) => {
    if (!consentRef.current) { setError('Accept the terms to continue'); setBusy(false); return; }
    if (completedRef.current) return;
    completedRef.current = true;

    try {
      await loginWithPhone(idToken, { termsAccepted: true, termsVersion: TERMS_VERSION });
      await cleanupRef.current?.();
      cleanupRef.current = null;
      nav('/home', { replace: true });
    } catch (err) {
      completedRef.current = false;
      setError(err.message || 'Phone login failed');
      setBusy(false);
    }
  };

  
    const sendOtp = async () => {
      if (busy) return;
      if (!termsAccepted) { setError('Accept the Terms & Conditions and Privacy Policy to continue'); return; }

      setError('');
      setBusy(true);
      setVerificationId('');
      completedRef.current = false;

      try {
        await cleanupRef.current?.();
        cleanupRef.current = null;

        const number = phone.trim();

        if (Capacitor.isNativePlatform()) {
          // Android and iOS
          const cleanup = await sendNativePhoneOtp(number, {
            onCodeSent: (id) => {
              setVerificationId(id);
              setBusy(false);
            },

            onVerified: completeLogin,

            onError: (err) => {
              setError(err.message || 'Verification failed');
              setBusy(false);
            }
          });

          cleanupRef.current = cleanup;
        } else {
          // Chrome, Edge, Firefox and other browsers
          await sendWebPhoneOtp(number);

          setVerificationId('web');
          setBusy(false);
        }
      } catch (err) {
        setError(err.message || 'Unable to send OTP');
        setBusy(false);
      }
    };

    



  
  const verifyOtp = async () => {
    if (busy || !verificationId) return;
    if (!termsAccepted) { setError('Accept the terms first'); return; }

    setError('');
    setBusy(true);

    try {
      let idToken;

      if (Capacitor.isNativePlatform()) {
        idToken = await verifyNativePhoneOtp(
          verificationId,
          otp.trim()
        );
      } else {
        idToken = await verifyWebPhoneOtp(otp.trim());
      }

      await completeLogin(idToken);
    } catch (err) {
      setError(err.message || 'Incorrect OTP');
      completedRef.current = false;
      setBusy(false);
    }
  };


  return (
    <div className="phone-otp-section">
      <h3 style={{ textAlign: 'center' }}>
        Continue with Phone
      </h3>

      {error && (
        <p role="alert" style={{ color: '#ff7777' }}>
          {error}
        </p>
      )}

      <input
        className="phone-auth-input"
        type="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        disabled={busy || Boolean(verificationId)}
        placeholder="+919876543210"
        autoComplete="tel"
        style={{
          width: '100%',
          padding: 14,
          borderRadius: 10,
          marginBottom: 12,
          backgroundColor: 'var(--phone-input-bg)',
          color: 'var(--phone-input-text)',
          border: '1px solid var(--phone-input-border)',
          outlineColor: '#328fff',
          fontSize: 16,
          boxSizing: 'border-box'
        }}
      />
        <div
            id="phone-recaptcha-container"
            className="phone-recaptcha-container"
          />
      {!verificationId ? (
        <button
          type="button"
          onClick={sendOtp}
          disabled={busy || !termsAccepted}
          className="btn-signup"
        >
          {busy ? 'Sending...' : 'Send OTP'}
        </button>
      ) : (
        <>
          <input
            className="phone-auth-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={otp}
            onChange={(e) =>
              setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            placeholder="Enter 6-digit OTP"
            maxLength={6}
            style={{
              width: '100%',
              padding: 14,
              borderRadius: 10,
              marginBottom: 12,
              backgroundColor: 'var(--phone-input-bg)',
              color: 'var(--phone-input-text)',
              border: '1px solid var(--phone-input-border)',
              outlineColor: '#328fff',
              fontSize: 16,
              boxSizing: 'border-box'
            }}
          />

          <button
            type="button"
            className="btn-signup"
            disabled={busy || otp.length !== 6 || !termsAccepted}
            onClick={verifyOtp}
          >
            {busy ? 'Verifying...' : 'Verify OTP & Login'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await cleanupRef.current?.();
              cleanupRef.current = null;
              setVerificationId('');
              setOtp('');
              setError('');
            }}
            style={{ marginTop: 12 }}
          >
            Change Phone Number
          </button>
        </>
      )}
    </div>
  );
}


export function Login() {
  const nav = useNavigate();
  const loc = useLocation();
  const login = useAuth((s) => s.login);
  const [error, setError] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { remember: true } });
  const submit = async (v) => {
    setError('');
    if (!termsAccepted) { setError('Please accept the Terms & Conditions and Privacy Policy'); return; }
    try { await login({ identifier: v.identifier, password: v.password, termsAccepted: true, termsVersion: TERMS_VERSION }, v.remember); nav(loc.state?.from || '/home', { replace: true }); }
    catch (e) { setError(errMsg(e)); }
  };
  return (
     <div
          className="screen auth-dark"
          style={{
            padding: 'calc(56px + var(--safe-top, 0px)) 20px calc(24px + var(--safe-bottom, 0px))',
            overflowY: 'auto',
            overflowX: 'hidden',
            width: '100%',
            minHeight: 0
          }}
        >
     <div
  className="center auth-logo-area"
  style={{ marginTop: 0, marginBottom: 12 }}
>
  <Logo size={150} tagline />
</div>
      <form onSubmit={handleSubmit(submit)} noValidate style={{ marginTop: 26 }}>
        <ErrorBox>{error}</ErrorBox>
        <TextField dark icon={Mail} placeholder="Email or Phone" autoComplete="username" reg={register('identifier')} error={errors.identifier?.message} />
        <TextField dark icon={Lock} type="password" placeholder="Password" autoComplete="current-password" reg={register('password')} error={errors.password?.message} />
        <div
  style={{
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    width: '100%'
  }}
>
  <Link
    to="/forgot-password"
    className="link"
    style={{ fontSize: 15, textAlign: 'center' }}
  >
    Forgot password?
  </Link>
</div>
<div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
  <Link to="/login-help" className="link" style={{ fontSize: 14, textAlign: 'center' }}>Trouble signing in?</Link>
</div>
        <label className="smu-terms-consent">
          <input type="checkbox" checked={termsAccepted} onChange={e => setTermsAccepted(e.target.checked)} />
          <span>I have read and agree to the <Link to="/terms" onClick={e => e.stopPropagation()}>Terms &amp; Conditions</Link> and <Link to="/privacy" onClick={e => e.stopPropagation()}>Privacy Policy</Link>.</span>
        </label>
        <Button variant="login" type="submit" disabled={!termsAccepted} loading={isSubmitting}>Login</Button>
      </form>
            <div className="divider" style={{ margin: '24px 0 16px' }}>
        or continue with
      </div>

      <SocialRow termsAccepted={termsAccepted} />
      <PhoneLogin termsAccepted={termsAccepted} />

      <p className="center" style={{
        fontSize: 17,
        marginTop: 'auto',
        paddingTop: 22
      }}>
        Don’t have an account?{' '}
        <Link className="link" to="/signup">
          Sign up
        </Link>
      </p>
    </div>
  );
}

export function SignUp() {
  const nav = useNavigate();
  const signup = useAuth((s) => s.signup);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(signupSchema), defaultValues: { terms: false } });
  // "This number already has an account": checked as soon as the person leaves the field, and again by the server when they tap Sign Up
  const [taken, setTaken] = useState(''); // '' | 'phone' | 'email'
  const idReg = register('identifier');
  const checkTaken = async (e) => {
    const v = e.target.value.trim();
    if (!idRule.safeParse(v).success) return;
    try { const r = await api.identifierAvailable(v); setTaken(r.available === false ? r.kind || 'phone' : ''); } catch { /* offline: the server still checks on submit */ }
  };
  const submit = async (v) => {
    setError('');
    if (taken) return;
    try { await signup({ name: v.name, identifier: v.identifier, password: v.password, termsAccepted: v.terms, termsVersion: TERMS_VERSION }); nav('/home', { replace: true }); }
    catch (e) {
      if (e?.response?.data?.error?.code === 'account_exists') setTaken(/email/i.test(errMsg(e)) ? 'email' : 'phone');
      else setError(errMsg(e));
    }
  };
  return (
    <div className="screen auth-light" style={{ padding: 'calc(14px + var(--safe-top)) 24px calc(18px + var(--safe-bottom))', overflowY: 'auto' }}>
      <i className="blob" style={{ width: 150, height: 300, left: -70, top: 190, background: 'linear-gradient(160deg,#d9efff,#e6f3ff)' }} />
      <i className="blob" style={{ width: 230, height: 230, right: -90, top: -70, background: 'linear-gradient(160deg,#ffe7bd,#ffd7a1)' }} />
      <i className="blob" style={{ width: 54, height: 54, right: 26, top: 130, background: 'radial-gradient(circle at 35% 30%, #c9ecff, #ffe0b0)' }} />
      <i className="blob" style={{ width: 240, height: 200, left: -110, bottom: -60, background: 'linear-gradient(160deg,#ffe3b0,#ffd29a)' }} />
      <i className="blob" style={{ width: 280, height: 220, right: -120, bottom: -90, background: 'linear-gradient(160deg,#cfe9ff,#bfe0ff)' }} />
      <button className="round-back" aria-label="Back" onClick={() => nav(-1)}><ChevronLeft size={22} /></button>
      <div className="center" style={{ marginTop: -22 }}><Logo size={108} tagline /></div>
      <h1 className="big" style={{ marginTop: 22 }}>Create Your Account</h1>
      <p className="lead">Join Send ME/U and be part of something special. It’s quick and easy!</p>
      <form onSubmit={handleSubmit(submit)} noValidate>
        <ErrorBox>{error}</ErrorBox>
        <TextField icon={User} placeholder="Full Name" autoComplete="name" reg={register('name')} error={errors.name?.message} />
        <TextField icon={Mail} placeholder="Email or Phone" autoComplete="username" reg={{ ...idReg, onChange: (e) => { setTaken(''); return idReg.onChange(e); }, onBlur: (e) => { idReg.onBlur(e); checkTaken(e); } }} error={errors.identifier?.message || (taken ? `This ${taken === 'email' ? 'email' : 'phone number'} already has an account.` : undefined)} />
        {taken && <p className="err" style={{ marginTop: -12, marginBottom: 12 }}>Please <Link className="link" to="/login">log in</Link> instead, or <Link className="link" to="/forgot-password">reset your password</Link> if you forgot it.</p>}
        <TextField icon={Lock} type="password" placeholder="Password" autoComplete="new-password" reg={register('password')} error={errors.password?.message} />
        <TextField icon={Lock} type="password" placeholder="Confirm Password" autoComplete="new-password" reg={register('confirm')} error={errors.confirm?.message} />
        <div className="smu-terms-consent"><input id="signup-terms" type="checkbox" {...register('terms')} /><label htmlFor="signup-terms">I agree to the <Link to="/terms">Terms &amp; Conditions</Link> and <Link to="/privacy">Privacy Policy</Link>.</label></div>
        {errors.terms && <p className="err" style={{ marginTop: -12, marginBottom: 12 }}>{errors.terms.message}</p>}
        <button className="btn-signup" type="submit" disabled={isSubmitting || !!taken}>Sign Up<ChevronRight size={26} /></button>
      </form>
      <div className="divider">or continue with</div>
      <SocialRow />
      <p className="center" style={{ fontSize: 15.5, marginTop: 'auto', paddingTop: 18, color: '#4b4785' }}>Already have an account? <Link className="link" to="/login">Login</Link></p>
    </div>
  );
}

export function ForgotPassword() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ identifier: idRule })) });
  const submit = async (v) => {
    setError('');
    try { await api.forgot(v); notify('Reset code sent'); nav(`/reset-password?id=${encodeURIComponent(v.identifier)}`); }
    catch (e) { setError(errMsg(e)); }
  };
  return (
    <div className="screen soft-screen" style={{ padding: '0 22px' }}>
      <AppHeader back="/login" title="Forgot Password" />
      <div className="center" style={{ margin: '10px 0 20px' }}><Logo size={90} /></div>
      <p className="muted" style={{ marginBottom: 18 }}>Enter your email or phone and we'll send you a code to reset your password.</p>
      <form onSubmit={handleSubmit(submit)} noValidate>
        <ErrorBox>{error}</ErrorBox>
        <TextField icon={Mail} placeholder="Email or Phone" reg={register('identifier')} error={errors.identifier?.message} />
        <Button type="submit" loading={isSubmitting}>Send reset code</Button>
      </form>
    </div>
  );
}

const resetSchema = z.object({ code: z.string().length(6, 'Enter the 6-digit code'), password: pwRule, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

// Public help page for people who cannot sign in (the Help Center itself is behind the login).
export function LoginHelp() {
  return (
    <div className="screen soft-screen" style={{ padding: '0 22px 28px' }}>
      <AppHeader back="/login" title="Trouble signing in?" />
      <div className="center" style={{ margin: '10px 0 16px' }}><Logo size={80} /></div>
      {HELP_ARTICLES.map(([a, b]) => <details key={a} className="yp-faq"><summary>{a}</summary><p>{b}</p></details>)}
      <div style={{ marginTop: 18 }}><Link className="link" to="/forgot-password">Reset my password</Link></div>
    </div>
  );
}

export function ResetPassword() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const notify = useUI((s) => s.notify);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetSchema) });
  const [cool, setCool] = useState(30);
  useEffect(() => { if (cool <= 0) return; const t = setTimeout(() => setCool((c) => c - 1), 1000); return () => clearTimeout(t); }, [cool]);
  const resend = async () => {
    setError('');
    try { await api.forgot({ identifier: params.get('id') }); notify('A new code was sent'); setCool(30); }
    catch (e) { setError(errMsg(e)); }
  };
  const submit = async (v) => {
    setError('');
    try { await api.reset({ identifier: params.get('id'), code: v.code, password: v.password }); notify('Password updated. Please log in.'); nav('/login', { replace: true }); }
    catch (e) { setError(errMsg(e)); }
  };
  return (
    <div className="screen soft-screen" style={{ padding: '0 22px' }}>
      <AppHeader back="/forgot-password" title="Reset Password" />
      <div className="center" style={{ margin: '10px 0 20px' }}><Logo size={90} /></div>
      <form onSubmit={handleSubmit(submit)} noValidate>
        <ErrorBox>{error}</ErrorBox>
        <TextField icon={Mail} placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} reg={register('code', { setValueAs: (x) => String(x || '').replace(/\D/g, '') })} error={errors.code?.message} />
        <TextField icon={Lock} type="password" placeholder="New password" reg={register('password')} error={errors.password?.message} />
        <TextField icon={Lock} type="password" placeholder="Confirm new password" reg={register('confirm')} error={errors.confirm?.message} />
        <Button type="submit" loading={isSubmitting}>Update password</Button>
      </form>
      <p className="muted" style={{ textAlign: 'center', marginTop: 16, fontSize: 14 }}>
        Didn&apos;t get the code? Check Spam or Promotions.{' '}
        <button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, font: 'inherit' }} disabled={cool > 0} onClick={resend}>{cool > 0 ? `Resend code in ${cool}s` : 'Resend code'}</button>
      </p>
      <p style={{ textAlign: 'center', marginTop: 6 }}><Link className="link" style={{ fontSize: 14 }} to="/login-help">Need more help?</Link></p>
    </div>
  );
}
