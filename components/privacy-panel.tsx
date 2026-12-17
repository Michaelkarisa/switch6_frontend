'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Btn, Icon } from '@/components/ui';
import { Modal } from '@/components/club-modals';
import { PasswordInput } from '@/components/password-input';
import {
  UserPrefs, getPrivacyState, updateConsent, downloadMyData, getDataHandling,
  requestAccountDeletion, confirmAccountDeletion, type PrivacyState, type DataHandling,
} from '@/lib/api';
import { LEGAL_VERSION, PRIVACY_CONTACT } from '@/lib/legal';
import { openCookieSettings } from '@/lib/consent';
import { toast } from '@/lib/toast';

const touch = '!h-11 sm:!h-9';

/** Settings card: what you agreed to, how your data is handled, a copy of it, and cookie choices. */
export function PrivacyCard() {
  const [state, setState] = useState<PrivacyState | null>(null);
  const [busy, setBusy] = useState(false);
  const [showHandling, setShowHandling] = useState(false);

  useEffect(() => { getPrivacyState().then(setState).catch(() => { /* card still works without it */ }); }, []);

  const marketing = state?.consents.marketing?.granted ?? false;
  const accepted = state?.consents.terms_privacy;

  const setMarketing = async () => {
    const next = !marketing;
    setState(s => s && { ...s, consents: { ...s.consents, marketing: { granted: next, version: LEGAL_VERSION, at: new Date().toISOString() } } });
    try { await updateConsent('marketing', next, LEGAL_VERSION); toast.success(next ? 'You will get product news by email.' : 'You will no longer get product news.'); }
    catch (e: any) { setState(s => s && { ...s, consents: { ...s.consents, marketing: { granted: !next, version: LEGAL_VERSION, at: new Date().toISOString() } } }); toast.error(e?.message || 'Could not save your choice'); }
  };

  const download = async () => {
    setBusy(true);
    try { await downloadMyData(); toast.success('Your data has been downloaded.'); }
    catch (e: any) { toast.error(e?.message || 'Could not download your data'); }
    finally { setBusy(false); }
  };

  return (
    <div className="broadcast-card overflow-hidden rounded-lg">
      <div className="flex items-center gap-2 border-b border-[color:var(--border)] px-4 py-3">
        <Icon name="privacy" size={15} />
        <span className="text-[14px] font-medium text-[color:var(--text)]">Privacy &amp; data</span>
      </div>
      <div className="py-1">
        <div className="flex items-center justify-between gap-4 px-4 py-2.5">
          <div className="min-w-0">
            <div className="text-[14px] text-[color:var(--text)]">Product news by email</div>
            <div className="text-[12px] text-[color:var(--muted)]">Optional. Account and security emails are always sent.</div>
          </div>
          <button type="button" role="switch" aria-checked={marketing} aria-label="Product news by email" onClick={setMarketing} disabled={!state}
            className="relative h-[22px] w-10 shrink-0 rounded-full border-none cursor-pointer disabled:opacity-50" style={{ background: marketing ? 'var(--green)' : 'var(--border)' }}>
            <span className="absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all" style={{ left: marketing ? 21 : 3 }} />
          </button>
        </div>

        <Row title="Cookie choices" sub="Change what optional storage you allow.">
          <Btn variant="outline" className={touch} onClick={openCookieSettings}>Cookie settings</Btn>
        </Row>
        <Row title="How my data is handled" sub="What we collect, why, where it goes, how long we keep it and how it is deleted.">
          <Btn variant="outline" className={touch} icon={<Icon name="eye" size={14} />} onClick={() => setShowHandling(true)}>View</Btn>
        </Row>
        <Row title="Download my data" sub="A copy of the personal data we hold about you (JSON).">
          <Btn variant="outline" className={touch} loading={busy} icon={<Icon name="download" size={14} />} onClick={download}>Download</Btn>
        </Row>

        <div className="px-4 py-3 text-[12px] leading-relaxed text-[color:var(--muted)]">
          {accepted
            ? <>You accepted the <Link href="/terms" className="text-[color:var(--green)]">Terms</Link> and <Link href="/privacy" className="text-[color:var(--green)]">Privacy Policy</Link> (version {accepted.version}) on {new Date(accepted.at).toLocaleDateString()}. </>
            : null}
          To correct your details, edit them above. For any other request, or to complain, write to{' '}
          <a href={`mailto:${PRIVACY_CONTACT.email}`} className="text-[color:var(--green)]">{PRIVACY_CONTACT.email}</a>. You can also complain to the{' '}
          <a href={PRIVACY_CONTACT.odpcUrl} target="_blank" rel="noreferrer" className="text-[color:var(--green)]">{PRIVACY_CONTACT.odpcName}</a>.
        </div>
      </div>
      {showHandling && <DataHandlingModal onClose={() => setShowHandling(false)} />}
    </div>
  );
}

function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <div className="text-[14px] text-[color:var(--text)]">{title}</div>
        <div className="text-[12px] text-[color:var(--muted)]">{sub}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** The full account of how each kind of data is handled, straight from the API so it cannot drift from what the system does. */
function DataHandlingModal({ onClose }: { onClose: () => void }) {
  const [d, setD] = useState<DataHandling | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { getDataHandling().then(setD).catch(e => setErr(e?.message || 'Could not load this right now.')); }, []);

  return (
    <Modal title="How your data is handled" onClose={onClose}>
      {err && <p role="alert" className="m-0 text-[13px] text-[color:var(--red)]">{err}</p>}
      {!d && !err && <p className="m-0 text-[13px] text-[color:var(--muted)]">Loading…</p>}
      {d && (
        <div className="flex flex-col gap-4 text-[13px] text-[color:var(--muted)] leading-relaxed">
          <p className="m-0">Under the {d.law}. Controller: {d.controller}. Version {d.version}.</p>
          <Block title="Transported">{d.transport}</Block>
          <Block title="Transformed">{d.transformation}</Block>
          <div>
            <div className="text-[13px] font-semibold text-[color:var(--text)] mb-2">Each kind of data</div>
            <div className="flex flex-col gap-2.5">
              {d.categories.map(c => (
                <div key={c.data} className="rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-3">
                  <div className="text-[13px] font-medium text-[color:var(--text)]">{c.data}</div>
                  <dl className="m-0 mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
                    <dt className="font-medium">Why</dt><dd className="m-0">{c.purpose} ({c.basis})</dd>
                    <dt className="font-medium">Who gets it</dt><dd className="m-0">{c.recipients}</dd>
                    <dt className="font-medium">Kept</dt><dd className="m-0">{c.retention}</dd>
                    <dt className="font-medium">Disposed</dt><dd className="m-0">{c.disposal}</dd>
                  </dl>
                </div>
              ))}
            </div>
          </div>
          <Block title="Your rights">{d.your_rights}</Block>
        </div>
      )}
      <div className="flex justify-end pt-1"><Btn variant="outline" className={touch} onClick={onClose}>Close</Btn></div>
    </Modal>
  );
}

function Block({ title, children }: { title: string; children: string[] }) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-[color:var(--text)] mb-1.5">{title}</div>
      <ul className="m-0 pl-4 flex flex-col gap-1">{children.map(t => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

/* ── Delete account ─────────────────────────────────────────────────────────── */

export function DangerZone() {
  const [open, setOpen] = useState(false);
  const [blockers, setBlockers] = useState<string[]>([]);
  useEffect(() => { getPrivacyState().then(s => setBlockers(s.delete_blockers ?? [])).catch(() => {}); }, []);

  return (
    <div className="rounded-lg border border-red-500/40 bg-[color:var(--surface)] overflow-hidden">
      <div className="flex items-center gap-2 border-b border-red-500/30 px-4 py-3 text-[color:var(--red)]">
        <Icon name="warning" size={15} />
        <span className="text-[14px] font-medium">Delete account</span>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-[13px] text-[color:var(--muted)] leading-relaxed max-w-[640px]">
          Permanently deletes your account and the personal data tied to it. This cannot be undone. We will ask for your password, then email a
          confirmation code. Some records are kept without your name where the law requires it (for example payments); see the{' '}
          <Link href="/privacy#retention" className="text-[color:var(--green)]">Privacy Policy</Link>.
          {blockers.length > 0 && (
            <ul className="m-0 mt-2 pl-4 text-[color:var(--red)]">{blockers.map(b => <li key={b}>{b}</li>)}</ul>
          )}
        </div>
        <Btn variant="danger" className={`${touch} shrink-0`} disabled={blockers.length > 0} icon={<Icon name="delete" size={14} />} onClick={() => setOpen(true)}>Delete my account</Btn>
      </div>
      {open && <DeleteAccountModal onClose={() => setOpen(false)} />}
    </div>
  );
}

function DeleteAccountModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const email = UserPrefs.get()?.email ?? 'your email';
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  const countdown = (secs: number) => {
    setWait(secs);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setWait(w => { if (w <= 1) { if (timer.current) clearInterval(timer.current); return 0; } return w - 1; }), 1000);
  };

  const sendCode = async () => {
    if (!password) { setError('Enter your password to continue.'); return; }
    setBusy(true); setError('');
    try { const r = await requestAccountDeletion(password); countdown(r.resend_in); setStep('code'); }
    catch (e: any) { setError(e?.message || 'Could not send the code.'); }
    finally { setBusy(false); }
  };

  const confirm = async () => {
    if (!/^\d{6}$/.test(code)) { setError('Enter the 6-digit code from the email.'); return; }
    setBusy(true); setError('');
    try {
      await confirmAccountDeletion(code);
      UserPrefs.clear();
      try { document.cookie = 'dimbacast-role=; Max-Age=0; path=/'; localStorage.removeItem('dimbacast-role'); } catch { /* ignore */ }
      router.replace('/login?deleted=1');
    } catch (e: any) { setError(e?.message || 'Could not delete the account.'); setBusy(false); }
  };

  return (
    <Modal title={step === 'password' ? 'Delete your account' : 'Check your email'} onClose={busy ? () => {} : onClose} onSubmit={step === 'password' ? sendCode : confirm}>
      {step === 'password' ? (
        <>
          <p className="m-0 text-[13px] text-[color:var(--muted)] leading-relaxed">
            Step 1 of 2. To make sure this is really you, enter your current password. We will then email a code to <strong className="text-[color:var(--text)]">{email}</strong>.
          </p>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[color:var(--text2)]">Current password</span>
            <PasswordInput value={password} onChange={setPassword} autoComplete="current-password"
              className="h-10 w-full rounded-md border border-[color:var(--border)] bg-[color:var(--field-bg)] pl-2.5 text-[14px] text-[color:var(--text)]" />
          </label>
        </>
      ) : (
        <>
          <p className="m-0 text-[13px] text-[color:var(--muted)] leading-relaxed">
            Step 2 of 2. We emailed a 6-digit code to <strong className="text-[color:var(--text)]">{email}</strong>. It expires in 10 minutes.
            Entering it deletes your account permanently.
          </p>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[color:var(--text2)]">Confirmation code</span>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
              className="h-11 w-full rounded-md border border-[color:var(--border)] bg-[color:var(--field-bg)] px-3 text-center text-[20px] tracking-[.5em] tabular-nums text-[color:var(--text)]" />
          </label>
          <button type="button" disabled={wait > 0 || busy} onClick={sendCode}
            className="self-start border-none bg-transparent p-0 text-[13px] text-[color:var(--green)] cursor-pointer disabled:text-[color:var(--muted)] disabled:cursor-default">
            {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          </button>
        </>
      )}
      {error && <p role="alert" className="m-0 text-[13px] font-medium text-[color:var(--red)]">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="outline" className={touch} disabled={busy} onClick={onClose}>Cancel</Btn>
        <Btn variant="danger" type="submit" className={touch} loading={busy} icon={<Icon name="delete" size={14} />}>
          {step === 'password' ? 'Send code' : 'Delete my account'}
        </Btn>
      </div>
    </Modal>
  );
}
