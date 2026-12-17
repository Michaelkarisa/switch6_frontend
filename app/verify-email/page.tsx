'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { verifyEmail, resendVerification, UserPrefs, roleDashboard } from '@/lib/api';
import { Icon } from '@/components/ui';
import { useTheme } from '@/lib/ThemeContext';

const LEN = 6;
const RESEND_SECONDS = 60;

/** Shown when the link carries no email: ask for it, send a code, then continue. */
function AskEmail() {
  const router = useRouter();
  const { mode } = useTheme();
  const [email, setEmail] = useState('');
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState('');

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (!address) return setError('Enter your email address.');
    setBusy(true); setError('');
    try {
      await resendVerification(address);
      router.replace(`/verify-email?email=${encodeURIComponent(address)}`);
    } catch (err: any) {
      setError(err?.message || 'Could not send a code.');
      setBusy(false);
    }
  };

  return (
    <div data-theme={mode} className="min-h-dvh w-full flex items-center justify-center px-4 py-10 bg-[var(--app-bg)] text-[var(--text)]">
      <form noValidate onSubmit={send} className="w-full max-w-[440px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col gap-3">
        <h1 className="font-semibold text-[26px] m-0">Verify your email</h1>
        <label className="flex flex-col gap-1 text-[13px] text-[var(--muted)]">
          Email address
          <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}
            className="h-12 rounded-xl border border-[var(--border)] bg-[var(--field-bg)] px-4 text-[15px] text-[var(--text)] outline-none focus:border-[var(--green)]" />
        </label>
        {error && <p role="alert" className="m-0 text-[13px] text-[var(--red)]">{error}</p>}
        <button type="submit" disabled={busy} className="h-12 rounded-xl border-none bg-[var(--green)] text-white text-[15px] font-semibold cursor-pointer">
          {busy ? 'Sending…' : 'Send code'}
        </button>
        <Link href="/login" className="text-center text-[13px] text-[var(--muted)]">Back to sign in</Link>
      </form>
    </div>
  );
}

function VerifyEmail() {
  const router = useRouter();
  const params = useSearchParams();
  const { mode } = useTheme();
  const email = params.get('email') ?? '';

  const [digits, setDigits]     = useState<string[]>(Array(LEN).fill(''));
  const [loading, setLoading]   = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError]       = useState('');
  const [info, setInfo]         = useState('');
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);   // a code was just sent when we arrive here
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const code = digits.join('');

  useEffect(() => {
    if (UserPrefs.get()) { router.replace(roleDashboard()); return; }
    refs.current[0]?.focus();
  }, [router, email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submit = useCallback(async (value: string) => {
    if (value.length !== LEN || loading) return;
    setLoading(true); setError(''); setInfo('');
    try {
      await verifyEmail({ email, code: value });
      setInfo('Email verified. Opening your workspace…');
      router.push(roleDashboard());
    } catch (e: any) {
      setError(e.message || 'Verification failed. Please try again.');
      setDigits(Array(LEN).fill(''));
      refs.current[0]?.focus();
      setLoading(false);
    }
  }, [email, loading, router]);

  const setAt = (i: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) return;
    // A paste (or autofill) of the whole code lands in one box: spread it across all of them.
    const next = [...digits];
    clean.slice(0, LEN - i).split('').forEach((d, k) => { next[i + k] = d; });
    setDigits(next);
    const focusAt = Math.min(i + clean.length, LEN - 1);
    refs.current[focusAt]?.focus();
    if (next.every(Boolean)) submit(next.join(''));
  };

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...digits];
      if (next[i]) next[i] = '';
      else if (i > 0) { next[i - 1] = ''; refs.current[i - 1]?.focus(); }
      setDigits(next);
    } else if (e.key === 'ArrowLeft' && i > 0)        refs.current[i - 1]?.focus();
    else if (e.key === 'ArrowRight' && i < LEN - 1)   refs.current[i + 1]?.focus();
    else if (e.key === 'Enter')                        submit(code);
  };

  const resend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true); setError(''); setInfo('');
    try {
      const r = await resendVerification(email);
      setCooldown(r.resend_in ?? RESEND_SECONDS);
      setInfo('A new code is on its way.');
      setDigits(Array(LEN).fill(''));
      refs.current[0]?.focus();
    } catch (e: any) {
      const wait = Number(e?.data?.retry_after);
      if (wait > 0) setCooldown(wait);
      setError(e.message || 'Could not send a new code.');
    } finally { setResending(false); }
  };

  if (!email) return <AskEmail />;

  return (
    <div data-theme={mode} className="min-h-dvh w-full flex items-center justify-center px-4 py-10 bg-[var(--app-bg)] text-[var(--text)]">
      <div className="w-full max-w-[440px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-[clamp(22px,5vw,36px)] relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-40 pointer-events-none bg-[radial-gradient(ellipse_90%_60%_at_50%_-10%,rgba(34,197,94,.10),transparent)]" />
        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-3 mb-6 no-underline">
            <span className="grid place-items-center rounded-xl w-10 h-10 shrink-0 bg-gradient-to-br from-blue-500 to-green-500">
              <img src="/ic_launcher.png" alt="" />
            </span>
            <span className="text-[17px] font-semibold text-[var(--text)] tracking-tight">DimbaCast</span>
          </Link>

          <h1 className="font-semibold leading-none tracking-[-0.04em] mb-2.5" style={{ fontSize: 'clamp(24px,4.5vw,32px)' }}>
            Verify your email<span className="text-[var(--green)]">.</span>
          </h1>
          <p className="text-[13px] text-[var(--muted)] leading-relaxed mb-5">
            We sent a 6-digit code to <strong className="text-[var(--text)] break-all">{email}</strong>. Enter it below to finish setting up your account.
          </p>

          {error && (
            <div className="flex items-start gap-2.5 mb-3.5 px-[14px] py-[10px] rounded-xl border border-red-500/30 bg-red-500/[.08] text-[var(--red)] text-[13px] font-medium leading-snug">
              <span className="mt-px shrink-0 flex"><Icon name="error" size={15} /></span><span>{error}</span>
            </div>
          )}
          {info && (
            <div className="flex items-start gap-2.5 mb-3.5 px-[14px] py-[10px] rounded-xl border border-green-500/30 bg-green-500/[.08] text-[var(--green)] text-[13px] font-medium leading-snug">
              <span className="mt-px shrink-0 flex"><Icon name="check" size={15} /></span><span>{info}</span>
            </div>
          )}

          <div className="flex justify-between gap-2 mb-5">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={el => { refs.current[i] = el; }}
                value={d}
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                maxLength={LEN}
                aria-label={`Digit ${i + 1}`}
                disabled={loading}
                onChange={e => setAt(i, e.target.value)}
                onKeyDown={e => onKeyDown(i, e)}
                onFocus={e => e.currentTarget.select()}
                className={`w-full min-w-0 h-14 text-center text-[22px] font-semibold rounded-xl border outline-none font-sans text-[var(--text)] transition-all duration-150 bg-[var(--field-bg)] ${d ? 'border-green-500/50' : 'border-[var(--border)]'} focus:border-[var(--green)] focus:shadow-[0_0_0_3px_rgba(34,197,94,.12)]`}
              />
            ))}
          </div>

          <button type="button" onClick={() => submit(code)} disabled={loading || code.length !== LEN}
            className="w-full h-12 rounded-xl border-none bg-[var(--green)] text-white text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(34,197,94,.30)] transition-opacity duration-200 font-sans"
            style={{ cursor: loading || code.length !== LEN ? 'not-allowed' : 'pointer', opacity: loading || code.length !== LEN ? 0.45 : 1 }}>
            {loading ? <><span className="spinner" /> Verifying…</> : <><Icon name="shield" size={16} /> Verify email</>}
          </button>

          <p className="text-[13px] text-[var(--muted)] text-center mt-5">
            Didn’t get it?{' '}
            <button type="button" onClick={resend} disabled={cooldown > 0 || resending}
              className="bg-transparent border-none p-0 font-sans text-[13px] font-medium text-[var(--green)]"
              style={{ cursor: cooldown > 0 || resending ? 'not-allowed' : 'pointer', opacity: cooldown > 0 || resending ? 0.55 : 1 }}>
              {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
          </p>
          <p className="text-[12px] text-[var(--faint)] text-center mt-2">
            The code expires in 10 minutes. Wrong address? <Link href="/register" className="text-[var(--green)] no-underline">Start again</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={null}><VerifyEmail /></Suspense>;
}
