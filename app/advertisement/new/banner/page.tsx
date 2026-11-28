'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageShell, Icon, Btn } from '@/components/ui';
import { toast } from '@/lib/toast';
import { invalidateQueries } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { ROLES, createBanner, type BannerKind } from '@/lib/api';
import {
  BANNER_W, BANNER_H, BANNER_KINDS, checkBannerDetails, drawBannerCard, bannerToBlob, type BannerCardData,
} from '@/lib/banner';

const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[15px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25 aria-[invalid=true]:border-red-500/60';

/**
 * Donation banner: a landscape (4:3), passport-size M-Pesa payment card (Till, Paybill or phone number) that is shown to
 * the audience during the broadcaster's own live matches so they can donate. It is free and goes live immediately.
 * The preview is the same canvas drawing that is uploaded, so what you see is what the audience gets.
 */
export default function NewBannerPage() {
  useRoleGuard([ROLES.BROADCASTER]);
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BannerKind>('till');
  const [number, setNumber] = useState('');
  const [account, setAccount] = useState('');
  const [accountName, setAccountName] = useState('');
  const [tagline, setTagline] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');

  const def = BANNER_KINDS.find(k => k.id === kind)!;
  const check = useMemo(() => checkBannerDetails(kind, number, account), [kind, number, account]);

  const numberError = touched && !check.ok && check.field === 'number' ? check.message : '';
  const accountError = touched && !check.ok && check.field === 'account' ? check.message : '';
  const titleError = touched && !title.trim() ? 'Give the banner a short headline.' : '';
  const nameError = touched && !accountName.trim() ? 'Enter the name donors will see on M-Pesa.' : '';

  // Live preview. Until the details are valid it shows what has been typed, or an example.
  const preview: BannerCardData = {
    title: title.trim() || 'Your headline',
    kind,
    number: check.ok ? check.number : (number.replace(/\D/g, '') || def.placeholder.replace(/\D/g, '')),
    account: kind === 'paybill' ? (account.trim() || 'ACCOUNT') : null,
    accountName: accountName.trim() || 'Name on M-Pesa',
    tagline,
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewKey = JSON.stringify(preview);
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) drawBannerCard(ctx, preview);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setServerError('');
    if (!check.ok || !title.trim() || !accountName.trim() || busy) return;

    setBusy(true);
    try {
      const png = await bannerToBlob({ ...preview, number: check.number, account: check.account });
      const form = new FormData();
      form.append('title', title.trim());
      form.append('kind', kind);
      form.append('number', check.number);
      if (check.account) form.append('account', check.account);
      form.append('account_name', accountName.trim());
      if (tagline.trim()) form.append('tagline', tagline.trim());
      form.append('file', new File([png], 'banner.png', { type: 'image/png' }));

      await createBanner(form);
      ['ads', 'dashboard'].forEach(invalidateQueries);
      toast.success('Banner created. It will show on your live matches.');
      router.push('/advertisement');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not create the banner. Please try again.');
      setBusy(false);
    }
  };

  return (
    <PageShell title="Donation banner">
      <div className="fluid-pad pb-10">
        <div className="mb-4">
          <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">New donation banner</h1>
          <p className="text-[13px] text-[color:var(--muted)] mt-1 mb-0 max-w-xl">
            A 4:3 M-Pesa payment card your audience sees during your own live matches, so they can donate to you. It is free on
            every plan and goes live straight away.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="grid gap-6 md:grid-cols-[minmax(0,1fr)_340px] items-start">
          <div className="flex flex-col gap-4 max-w-xl">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[color:var(--text2)]">Headline</span>
              <input value={title} onChange={e => setTitle(e.target.value)} maxLength={60} placeholder="Support Gor Mahia FC"
                aria-invalid={!!titleError} className={inputCls} />
              {titleError && <span role="alert" className="text-[12px] text-[color:var(--red)]">{titleError}</span>}
            </label>

            <fieldset className="border-0 p-0 m-0 flex flex-col gap-1.5">
              <legend className="text-[12px] font-medium text-[color:var(--text2)] mb-1.5">How should people pay?</legend>
              <div className="grid grid-cols-3 gap-2">
                {BANNER_KINDS.map(k => (
                  <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => { setKind(k.id); setServerError(''); }}
                    className={[
                      'min-h-[48px] px-2 rounded-lg border text-[13px] font-medium transition cursor-pointer',
                      kind === k.id ? 'border-green-500/50 bg-green-500/10 text-[color:var(--green)]'
                                    : 'border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text2)] hover:text-[color:var(--text)]',
                    ].join(' ')}>
                    {k.label}
                  </button>
                ))}
              </div>
              <span className="text-[12px] text-[color:var(--muted)]">{def.help}</span>
            </fieldset>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[color:var(--text2)]">{def.numberLabel}</span>
              <input value={number} onChange={e => setNumber(e.target.value)} inputMode="tel" autoComplete="off" maxLength={20}
                placeholder={def.placeholder} aria-invalid={!!numberError} className={`${inputCls} font-mono`} />
              {numberError && <span role="alert" className="text-[12px] text-[color:var(--red)]">{numberError}</span>}
            </label>

            {kind === 'paybill' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[color:var(--text2)]">Account number donors should enter</span>
                <input value={account} onChange={e => setAccount(e.target.value)} maxLength={20} autoComplete="off"
                  placeholder="DONATE" aria-invalid={!!accountError} className={`${inputCls} font-mono`} />
                {accountError && <span role="alert" className="text-[12px] text-[color:var(--red)]">{accountError}</span>}
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[color:var(--text2)]">Name M-Pesa shows donors when they pay</span>
              <input value={accountName} onChange={e => setAccountName(e.target.value)} maxLength={40} placeholder="Gor Mahia Football Club"
                aria-invalid={!!nameError} className={inputCls} />
              <span className="text-[12px] text-[color:var(--muted)]">Donors check this name before they send, so it must match exactly.</span>
              {nameError && <span role="alert" className="text-[12px] text-[color:var(--red)]">{nameError}</span>}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[color:var(--text2)]">Short message (optional)</span>
              <input value={tagline} onChange={e => setTagline(e.target.value)} maxLength={40} placeholder="Every shilling keeps us playing" className={inputCls} />
            </label>

            {serverError && <p role="alert" className="m-0 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/[.08] text-[13px] text-[color:var(--red)]">{serverError}</p>}

            <div className="flex gap-2 pt-1">
              <Btn variant="ghost" className="!h-11" onClick={() => router.push('/advertisement')} disabled={busy}>Cancel</Btn>
              <Btn type="submit" className="!h-11" loading={busy} icon={<Icon name="add-circle" size={15} />}>Create banner</Btn>
            </div>
          </div>

          <aside className="md:sticky md:top-4 flex flex-col items-center gap-2" aria-label="Banner preview">
            <canvas ref={canvasRef} width={BANNER_W} height={BANNER_H} role="img"
              aria-label={`Banner preview: ${def.short}, ${preview.number}`}
              style={{ width: 'min(100%, 360px)', aspectRatio: '4 / 3' }} className="rounded-[14px] shadow-lg" />
            <p className="text-[12px] text-[color:var(--muted)] text-center m-0 max-w-[240px]">
              Passport-size card, placed on your stream during your live matches.
            </p>
          </aside>
        </form>
      </div>
    </PageShell>
  );
}
