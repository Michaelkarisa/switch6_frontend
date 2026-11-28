'use client';

import { useRef, useState } from 'react';
import { Icon, Btn } from '@/components/ui';
import { WizardShell, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { ROLES, AD_FORMATS, isBroadcaster, type AdFormat } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { wizard, setWizard, validateCreative, IMAGE_MAX_MB, VIDEO_MAX_SECONDS } from '@/lib/ad-wizard';

const inputCls =
  'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[15px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';

/** Step 1 — what is the ad? A name and the creative. Nothing else. */
export default function NewAdCreative() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const s = wizard.use(st => st);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    setError(''); setChecking(true);
    const r = await validateCreative(file, s.adFormat);
    setChecking(false);
    if (!r.ok) { setError(r.error); return; }
    if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
    setWizard({ file: r.file, previewUrl: r.url, mediaType: r.mediaType, videoSeconds: r.videoSeconds, width: r.width, height: r.height });
  };

  /** A different format means different size rules, so the old file has to be re-checked: clear it. */
  const chooseFormat = (format: AdFormat) => {
    if (format === s.adFormat) return;
    if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
    setError('');
    setWizard({ adFormat: format, file: null, previewUrl: null, mediaType: null, videoSeconds: null, width: null, height: null, type: null, slots: [], basket: [], leagueBasket: [] });
  };
  const spec = AD_FORMATS[s.adFormat];

  const titleOk = s.title.trim().length > 0;
  const ready = titleOk && !!s.file;
  const titleError = titleTouched && !titleOk ? 'Give your ad a name so you can find it later.' : '';

  const next = (
    <NextBtn href={STEP_HREF.type} disabled={!ready || checking}>
      Next: campaign type <span aria-hidden="true">→</span>
    </NextBtn>
  );

  return (
    <WizardShell step="creative" title="What are you advertising?" subtitle="Pick a format, name your ad and upload what viewers will see."
      back={{ href: '/advertisement', label: 'Cancel' }} next={next}
      hint={!ready ? (!titleOk ? 'Add a name to continue.' : 'Upload your creative to continue.') : undefined}>

      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-[color:var(--text)]">Ad name</span>
        <input className={inputCls} value={s.title} maxLength={255} placeholder="e.g. Weekend promo"
          onChange={e => setWizard({ title: e.target.value })} onBlur={() => setTitleTouched(true)}
          aria-invalid={!!titleError} aria-describedby={titleError ? 'title-err' : undefined} />
        {titleError && <span id="title-err" role="alert" className="text-[12px] text-[color:var(--red)]">{titleError}</span>}
      </label>

      <div role="radiogroup" aria-label="Ad format" className="grid gap-2 sm:grid-cols-3">
        {(Object.keys(AD_FORMATS) as AdFormat[])
          // Banners are donation cards for broadcasters (made in the banner designer). Advertisers have no banners.
          .filter(f => f !== 'banner')
          .map(f => (
          <button key={f} type="button" role="radio" aria-checked={s.adFormat === f} onClick={() => chooseFormat(f)}
            className={`text-left rounded-xl border-2 p-3 cursor-pointer transition-colors ${s.adFormat === f ? 'border-[color:var(--green)] bg-green-500/[0.07]' : 'border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--green)]/40'}`}>
            <span className="block text-[14px] font-semibold text-[color:var(--text)]">{AD_FORMATS[f].label}</span>
            <span className="block text-[12px] text-[color:var(--muted)] mt-0.5">{AD_FORMATS[f].hint}</span>
          </button>
        ))}
      </div>
      {isBroadcaster() && (
        <p className="text-[12px] text-[color:var(--muted)] m-0 -mt-2">
          Want to show your till or paybill? <a href="/advertisement/new/banner" className="text-[color:var(--green)] underline">Design a payment banner</a> instead.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-[color:var(--text)]">Creative</span>

        {s.file && s.previewUrl ? (
          <div className="broadcast-card rounded-xl p-3 flex flex-col gap-3">
            <div className="rounded-lg overflow-hidden bg-black/80 grid place-items-center max-h-72">
              {s.mediaType === 'video'
                // eslint-disable-next-line jsx-a11y/media-has-caption
                ? <video src={s.previewUrl} controls className="max-h-72 w-full" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={s.previewUrl} alt={s.altText || 'Ad preview'} className="max-h-72 object-contain" />}
            </div>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[color:var(--text)] truncate">{s.file.name}</div>
                <div className="text-[12px] text-[color:var(--muted)]">
                  {s.mediaType === 'video' ? `Video · ${s.videoSeconds}s` : spec.label} · {s.width}×{s.height} · {(s.file.size / 1048576).toFixed(1)} MB
                </div>
              </div>
              <Btn variant="secondary" loading={checking} icon={<Icon name="refresh" size={14} />} onClick={() => inputRef.current?.click()}>Replace</Btn>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => inputRef.current?.click()} disabled={checking}
            className="rounded-xl border-2 border-dashed border-[color:var(--border)] bg-[color:var(--surface)] hover:border-green-500/50 transition-colors cursor-pointer px-4 py-10 flex flex-col items-center gap-2 text-center disabled:opacity-60">
            {checking ? <span className="spinner text-[color:var(--green)]" aria-hidden="true" /> : <Icon name="add-circle" size={26} />}
            <span className="text-[15px] font-semibold text-[color:var(--text)]">{checking ? 'Checking your file…' : s.adFormat === 'video' ? 'Choose a video' : 'Choose an image'}</span>
            <span className="text-[12px] text-[color:var(--muted)]">
              {spec.label}: {spec.ideal} · {s.adFormat === 'video' ? `up to ${VIDEO_MAX_SECONDS}s` : `up to ${IMAGE_MAX_MB} MB`}
            </span>
          </button>
        )}

        <input ref={inputRef} type="file" hidden accept={s.adFormat === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/png,image/jpeg,image/webp'}
          onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        {error && <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">{error}</p>}
      </div>

      {s.mediaType === 'image' && (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-[color:var(--text)]">Description for screen readers <span className="font-normal text-[color:var(--muted)]">· optional</span></span>
          <input className={inputCls} value={s.altText} maxLength={255} placeholder="What does the image show?"
            onChange={e => setWizard({ altText: e.target.value })} />
        </label>
      )}
    </WizardShell>
  );
}
