'use client';
import { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { registerUser, UserPrefs, roleDashboard, ROLES } from '@/lib/api';
import { Radio } from 'lucide-react';
import { Icon } from '@/components/ui';
import { useTheme } from '@/lib/ThemeContext';
import { AD_CATEGORY_GROUPS, LICENSED_CATEGORIES } from '@/lib/ad-categories';
import { LEGAL_VERSION } from '@/lib/legal';

// Advertiser and Broadcaster are self-serve.
// Admin is created only via the seeder — not shown here.
const ROLES_OPTIONS = [
  {
    key: ROLES.BROADCASTER,
    label: 'Broadcaster',
    icon: 'camera',
    desc: 'Manage leagues, matches & squads',
    features: ['Create & schedule matches', 'Tactical lineup builder', 'Live stream control', 'Ad campaign support'],
  },
  {
    key: ROLES.ADVERTISER,
    label: 'Advertiser',
    icon: 'advertisement',
    desc: 'Run sponsor campaigns',
    features: ['Upload video / image ads', 'Choose match slots & periods', 'Track impressions & reach', 'M-Pesa payment integration'],
  },
];
// Football is the only supported game for now; the others are shown but can't be picked.
const TYPE_OPTIONS: { value: string; label: string; enabled: boolean }[] = [
  { value: 'football',   label: 'Football',   enabled: true  },
  { value: 'volleyball', label: 'Volleyball (coming soon)', enabled: false },
  { value: 'basketball', label: 'Basketball (coming soon)', enabled: false },
  { value: 'rugby',      label: 'Rugby (coming soon)',      enabled: false },
];

export default function RegisterPage() {
  const router   = useRouter();
  const { mode } = useTheme();

  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [phone,    setPhone]    = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [role,     setRole]     = useState<string>(ROLES.BROADCASTER);
  const [game_type,     setType]     = useState('football');
  // Advertisers answer a few extra questions (step 2) before the account is created.
  const [step,          setStep]          = useState<1 | 2>(1);
  const [businessName,  setBusinessName]  = useState('');
  const [category,      setCategory]      = useState('');
  const [summary,       setSummary]       = useState('');
  const [website,       setWebsite]       = useState('');
  const [licenseNo,     setLicenseNo]     = useState('');
  const [licenseFile,   setLicenseFile]   = useState<File | null>(null);
  const [policyOk,      setPolicyOk]      = useState(false);
  const [agreed,   setAgreed]   = useState(false);
  const [marketing, setMarketing] = useState(false);   // optional, never pre-ticked
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [success,  setSuccess]  = useState('');
  const [errs,     setErrs]     = useState<Record<string, string>>({});
  const [ready,    setReady]    = useState(false);

  useEffect(() => {
    const user = UserPrefs.get();
    if (user) { router.replace(roleDashboard()); return; }
    const t = setTimeout(() => setReady(true), 60);
    return () => clearTimeout(t);
  }, [router]);

  const checks = useMemo(() => [
    { label: '8+ chars',  pass: password.length >= 8   },
    { label: 'Uppercase', pass: /[A-Z]/.test(password) },
    { label: 'Lowercase', pass: /[a-z]/.test(password) },
    { label: 'Number',    pass: /\d/.test(password)    },
  ], [password]);

  const strengthScore = checks.filter(c => c.pass).length;
  const strengthLabel = strengthScore <= 1 ? 'Weak' : strengthScore <= 3 ? 'Fair' : 'Strong';
  const strengthColor = strengthScore <= 1 ? 'var(--red)' : strengthScore <= 3 ? 'var(--gold)' : 'var(--green)';
  const passwordOk    = strengthScore >= 3 && password.length >= 8;

  const isValid = useMemo(() =>
    name.trim().length >= 2 &&
    /^[\w-.]+@([\w-]+\.)+[\w]{2,}$/.test(email) &&
    phone.trim().length >= 7 &&
    passwordOk && agreed,
    [name, email, phone, passwordOk, agreed]
  );

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim())  e.name     = 'Full name is required';
    if (!email)        e.email    = 'Email is required';
    else if (!/^[\w-.]+@([\w-]+\.)+[\w]{2,}$/.test(email)) e.email = 'Enter a valid email';
    if (!phone.trim()) e.phone    = 'Phone number is required';
    if (!passwordOk)   e.password = 'Use 8+ chars with uppercase, lowercase and a number';
    if (!agreed)       e.agreed   = 'You must accept the Terms and Privacy Policy to continue';
    setErrs(e);
    return Object.keys(e).length === 0;
  };

  const isAdvertiser = role === ROLES.ADVERTISER;
  const isBetting = LICENSED_CATEGORIES.includes(category);

  const validateStep2 = () => {
    const e: Record<string, string> = {};
    if (!businessName.trim()) e.businessName = 'Tell us the name of your business or brand';
    if (!category)            e.category     = 'Choose what you will advertise';
    if (summary.trim().length < 20) e.summary = 'Describe what you will advertise (at least 20 characters)';
    if (isBetting && !licenseNo.trim()) e.licenseNo = 'Your betting or gambling licence number is required';
    if (isBetting && !licenseFile)      e.licenseFile = 'Upload a copy of your betting or gambling licence';
    if (!policyOk)            e.policy       = 'You must accept the advertising policy';
    setErrs(prev => ({ ...prev, ...e }));
    return Object.keys(e).length === 0;
  };

  const handleRegister = async () => {
    if (isAdvertiser && step === 1) {
      // Step 1 is the account; validate it, then ask the advertiser what they will advertise.
      if (!validate()) return;
      setErrs({}); setStep(2);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!validate()) return;
    if (isAdvertiser && !validateStep2()) return;
    setLoading(true); setError(''); setSuccess('');
    try {
      let payload: Parameters<typeof registerUser>[0];
      if (isAdvertiser) {
        const form = new FormData();
        Object.entries({ name, email, phone, password, role, game_type: 'football', business_name: businessName.trim(), category, advertising_summary: summary.trim(), accept_ad_policy: '1' })
          .forEach(([k, v]) => form.append(k, String(v)));
        form.append('accepted_terms', '1'); form.append('terms_version', LEGAL_VERSION); form.append('marketing_consent', marketing ? '1' : '0');
        if (website.trim()) form.append('website', website.trim());
        if (isBetting) { form.append('license_number', licenseNo.trim()); if (licenseFile) form.append('license_file', licenseFile); }
        payload = form;
      } else {
        payload = { name, email, phone, password, role, game_type: 'football', accepted_terms: true, terms_version: LEGAL_VERSION, marketing_consent: marketing };
      }
      // The account exists but is not signed in yet: the person confirms the emailed code first.
      const res = await registerUser(payload);
      setSuccess('Account created. Check your email for a verification code…');
      router.push(`/verify-email?email=${encodeURIComponent(res.email)}`);
    } catch (e: any) {
      setError(e.message || 'Registration failed. Please try again.');
    } finally { setLoading(false); }
  };

  const fieldCls = (hasErr?: string) =>
    `relative flex items-center rounded-xl border transition-all duration-[180ms] ${hasErr ? 'border-red-500/55 bg-red-500/5' : 'border-[var(--border)] bg-[var(--field-bg)]'}`;
  const inputCls = 'w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] pl-11 pr-4 font-sans';

  const selectedRole = ROLES_OPTIONS.find(r => r.key === role);

  return (
    <div data-theme={mode} className="min-h-dvh w-full flex flex-col bg-[var(--app-bg)] text-[var(--text)]">

      {/* Mobile header */}
      <div className="flex lg:hidden items-center justify-between px-4 py-[10px] border-b border-[var(--border)] bg-[var(--topbar-bg)] backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center gap-[10px]">
          <span className="grid place-items-center rounded-[10px] w-8 h-8 shrink-0 bg-gradient-to-br from-blue-500 to-green-500">
            <img src={'/ic_launcher.png'} alt=''/>
          </span>
          <div>
            <div className="font-semibold text-sm text-[var(--text)] leading-tight">DimbaCast</div>
            <div className="text-[10px] text-[var(--muted)] leading-tight">Broadcast OS</div>
          </div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2">

        {/* Left pane: who you are. Pinned to the top so hiding a row below never moves what is above it. */}
        <div className="relative bg-[var(--surface)] flex flex-col justify-start">
          <div className="relative w-full max-w-[560px] mx-auto flex flex-col px-5 py-6 lg:px-10 lg:py-8">

            {/* Logo */}
            <Link href="/" className="hidden lg:inline-flex items-center gap-3 mb-5 no-underline w-fit">
              <span className="grid place-items-center rounded-xl w-10 h-10 shrink-0 bg-gradient-to-br from-blue-500 to-green-500">
                <img src={'/ic_launcher.png'} alt=''/>
              </span>
              <span>
                <strong className="block text-[17px] font-semibold text-[var(--text)] tracking-tight">DimbaCast</strong>
                <small className="block text-[11px] text-[var(--muted)] font-normal">Sports Broadcast OS</small>
              </span>
            </Link>

            {/* Heading */}
            <div className="mb-5 transition-[opacity,transform] duration-[450ms] ease-out" style={{ opacity: ready ? 1 : 0, transform: ready ? 'none' : 'translateY(12px)' }}>
              <h1 className="font-semibold leading-none tracking-[-0.04em] text-[var(--text)] mb-2.5" style={{ fontSize: 'clamp(26px,4.5vw,36px)' }}>
                Create workspace<span className="text-[var(--green)]">.</span>
              </h1>
              <p className="text-[13px] text-[var(--muted)] leading-relaxed">
                Broadcast-ready club operations in minutes.
              </p>
            </div>

            {/* Alerts */}
            {error && (
              <div className="flex items-start gap-2.5 mb-3.5 px-[14px] py-[10px] rounded-xl border border-red-500/30 bg-red-500/[.08] text-[var(--red)] text-[13px] font-medium leading-snug">
                <span className="mt-px shrink-0 flex"><Icon name="error" size={15} /></span>
                <span>{error}</span>
              </div>
            )}
            {success && (
              <div className="flex items-start gap-2.5 mb-3.5 px-[14px] py-[10px] rounded-xl border border-green-500/30 bg-green-500/[.08] text-[var(--green)] text-[13px] font-medium leading-snug">
                <span className="mt-px shrink-0 flex"><Icon name="check" size={15} /></span>
                <span>{success}</span>
              </div>
            )}

            <div className="flex flex-col gap-4 transition-[opacity,transform] duration-[450ms] ease-out delay-[50ms]" style={{ opacity: ready ? 1 : 0, transform: ready ? 'none' : 'translateY(14px)' }}>
              {/* ── Role selector ─────────────────────────────── */}
              <div className={isAdvertiser && step === 2 ? 'hidden' : 'flex flex-col gap-4'}>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Workspace type</label>
                <div className="grid grid-cols-2 gap-2">
                  {ROLES_OPTIONS.map(r => (
                    <button
                      key={r.key} type="button" onClick={() => setRole(r.key)}
                      className={`flex flex-col items-start p-[10px_12px] rounded-xl cursor-pointer text-left transition-all duration-[180ms] font-sans border ${
                        role === r.key
                          ? 'border-green-500/45 bg-green-500/[.08] shadow-[0_0_0_3px_rgba(34,197,94,.08)]'
                          : 'border-[var(--border)] bg-[var(--field-bg)]'
                      }`}
                    >
                      <span className={`mb-1.5 ${role === r.key ? 'text-[var(--green)]' : 'text-[var(--faint)]'}`}>
                        <Icon name={r.icon} size={16} />
                      </span>
                      <span className="text-xs font-semibold text-[var(--text)] block">{r.label}</span>
                      <span className="text-[10px] text-[var(--muted)] leading-tight mt-0.5">{r.desc}</span>
                    </button>
                  ))}
                </div>
                {/* Role feature preview */}
                {selectedRole && (
                  <div className="mt-2 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--field-bg)]">
                    <p className="text-[10px] font-semibold text-[var(--muted)] uppercase tracking-[.05em] mb-1.5">
                      {selectedRole.label} includes
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {selectedRole.features.map(f => (
                        <div key={f} className="flex items-center gap-1.5 text-[11px] text-[var(--text2)]">
                          <Icon name="check" size={11} className="text-[var(--green)] shrink-0" />
                          {f}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {selectedRole?.key == "broadcaster"&&(
              <div>
                <label htmlFor="game-type" className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Game</label>
                <div className={fieldCls()}>
                  <select id="game-type" value={game_type} onChange={e => setType(e.target.value)}
                    className="w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] px-4 font-sans">
                    {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value} disabled={!o.enabled}>{o.label}</option>)}
                  </select>
                </div>
                <p className="mt-1.5 text-xs text-[var(--muted)]">We’re focused on football for now. More games are coming.</p>
              </div>)}
              </div>

              {/* Step 2, left half */}
              {isAdvertiser && step === 2 && (
                <>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--field-bg)] p-3.5 text-[13px] text-[var(--muted)] leading-[1.55]">
                    <strong className="text-[var(--text)]">Step 2 of 2 · About your advertising.</strong> We use this to keep ads relevant and legal. It also decides who may sponsor leagues.
                  </div>
                  <div className="flex flex-col gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Business or brand name</label>
                    <div className={fieldCls(errs.businessName)}><input value={businessName} onChange={e => setBusinessName(e.target.value)} placeholder="e.g. Savanna Sports Ltd" className="w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] px-4 font-sans" /></div>
                    {errs.businessName && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.businessName}</p>}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">What will you advertise?</label>
                    <div className={fieldCls(errs.category)}>
                      <select value={category} onChange={e => setCategory(e.target.value)} className="w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] px-4 font-sans">
                        <option value="">Choose a category…</option>
                        {AD_CATEGORY_GROUPS.map(g => (
                          <optgroup key={g.group} label={g.group}>
                            {g.items.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                    {errs.category && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.category}</p>}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Website <span className="normal-case font-normal">· optional</span></label>
                    <div className={fieldCls()}><input type="url" value={website} onChange={e => setWebsite(e.target.value)} placeholder="https://" className="w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] px-4 font-sans" /></div>
                  </div>
                  {isBetting && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/[.07] p-3.5 flex flex-col gap-3">
                      <p className="m-0 text-[13px] text-[var(--text)]">Betting and gambling advertisers must provide a valid licence. You can start advertising once an admin has verified it.</p>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Licence number</label>
                        <div className={fieldCls(errs.licenseNo)}><input value={licenseNo} onChange={e => setLicenseNo(e.target.value)} className="w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] px-4 font-sans" /></div>
                        {errs.licenseNo && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.licenseNo}</p>}
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Copy of your licence (PDF, JPG or PNG, up to 10 MB)</label>
                        <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={e => setLicenseFile(e.target.files?.[0] ?? null)} className="text-[13px] text-[var(--text)]" />
                        {errs.licenseFile && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.licenseFile}</p>}
                      </div>
                    </div>
                  )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right pane: your account, terms and submit */}
        <div className="relative bg-[var(--surface)] flex flex-col justify-center">
          <div className="relative w-full max-w-[560px] mx-auto flex flex-col px-5 py-6 lg:px-10 lg:py-8">
            <div className="flex flex-col gap-4 transition-[opacity,transform] duration-[450ms] ease-out delay-[50ms]" style={{ opacity: ready ? 1 : 0, transform: ready ? 'none' : 'translateY(14px)' }}>
              {/* Account details */}
              <div className={isAdvertiser && step === 2 ? 'hidden' : 'flex flex-col gap-4'}>
              {/* Name + Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Full name</label>
                  <div className={fieldCls(errs.name)}>
                    <span className="absolute left-[14px] text-[var(--faint)] flex"><Icon name="person" size={16} /></span>
                    <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" className={inputCls} />
                  </div>
                  {errs.name && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.name}</p>}
                </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Phone number</label>
                <div className={fieldCls(errs.phone)}>
                  <span className="absolute left-[14px] text-[var(--faint)] flex"><Icon name="phone" size={16} /></span>
                  <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+254 7xx xxx xxx" className={inputCls} />
                </div>
                {errs.phone && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.phone}</p>}
              </div>
              </div>

              {/* Email */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Email address</label>
                  <div className={fieldCls(errs.email)}>
                    <span className="absolute left-[14px] text-[var(--faint)] flex"><Icon name="mail" size={16} /></span>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@club.com" className={inputCls} />
                  </div>
                  {errs.email && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.email}</p>}
                </div>

              {/* Password */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Password</label>
                <div className={fieldCls(errs.password)}>
                  <span className="absolute left-[14px] text-[var(--faint)] flex"><Icon name="lock" size={16} /></span>
                  <input
                    type={showPass ? 'text' : 'password'} value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Create secure password"
                    className="own-reveal w-full h-12 bg-transparent border-none outline-none text-[15px] text-[var(--text)] pl-11 pr-12 font-sans"
                  />
                  <button type="button" onClick={() => setShowPass(p => !p)}
                    className="absolute right-3 w-[30px] h-[30px] grid place-items-center rounded-lg text-[var(--faint)] bg-transparent border-none cursor-pointer">
                    <Icon name={showPass ? 'eye-off' : 'eye'} size={16} />
                  </button>
                </div>
                {errs.password && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.password}</p>}
                {password && (
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5">
                      <span className="text-[var(--muted)]">Strength</span>
                      <span style={{ color: strengthColor }}>{strengthLabel}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 mb-2">
                      {[0, 1, 2, 3].map(i => (
                        <span key={i} className="h-[3px] rounded-full transition-colors duration-300"
                          style={{ background: i < strengthScore ? strengthColor : 'var(--border)' }} />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {checks.map(c => (
                        <span key={c.label} className="text-[11px] flex items-center gap-1 transition-colors duration-200"
                          style={{ color: c.pass ? 'var(--green)' : 'var(--faint)' }}>
                          <Icon name={c.pass ? 'check' : 'error'} size={11} />{c.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              </div>
              {/* Step 2, right half */}
              {isAdvertiser && step === 2 && (
                <>
                  <div className="flex flex-col gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] tracking-[.05em] uppercase mb-2">Describe your products or services</label>
                    <div className={fieldCls(errs.summary)}><textarea value={summary} onChange={e => setSummary(e.target.value)} rows={3} maxLength={1000} placeholder="What will your ads promote?" className="w-full bg-transparent border-none outline-none text-[15px] text-[var(--text)] p-3 font-sans resize-y" /></div>
                    {errs.summary && <p className="mt-1.5 text-xs text-[var(--red)]">{errs.summary}</p>}
                  </div>
                  <div>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" checked={policyOk} onChange={e => setPolicyOk(e.target.checked)} className="mt-1 w-5 h-5 accent-[var(--green)]" />
                      <span className="text-[13px] text-[var(--muted)] leading-[1.55]">
                        I will only advertise what I described above. I understand that ads outside that topic can be removed without a refund, and
                        repeat or serious breaches (including unlicensed betting ads) can lead to account suspension.
                      </span>
                    </label>
                    {errs.policy && <p className="mt-1.5 ml-8 text-xs text-[var(--red)]">{errs.policy}</p>}
                  </div>
                  </div>
                  <button type="button" onClick={() => { setStep(1); setErrs({}); }} className="self-start bg-transparent border-none text-[13px] text-[var(--green)] cursor-pointer underline p-0">← Back to account details</button>
                </>
              )}

              {/* Terms */}
              <div className="self-center">
                <label className="flex items-start gap-3 cursor-pointer">
                  <button type="button" onClick={() => setAgreed(p => !p)}
                    className={`w-5 h-5 mt-px rounded-[5px] shrink-0 flex items-center justify-center border cursor-pointer transition-all duration-[180ms] font-sans ${agreed ? 'border-[var(--green)] bg-[var(--green)]' : 'border-[var(--border)] bg-[var(--field-bg)]'}`}>
                    {agreed && <Icon name="check" size={11} className="text-white" />}
                  </button>
                  <span className="text-[13px] text-[var(--muted)] leading-[1.55]">
                    I have read and agree to the{' '}
                    <Link href="/terms" target="_blank" className="text-[var(--green)] no-underline font-medium">Terms of Service</Link>
                    {' '}and the{' '}
                    <Link href="/privacy" target="_blank" className="text-[var(--green)] no-underline font-medium">Privacy Policy</Link>,
                    and I consent to DimbaCast processing my personal data as they describe.
                  </span>
                </label>
                {errs.agreed && <p className="mt-1.5 ml-8 text-xs text-[var(--red)]">{errs.agreed}</p>}
                <label className="mt-2.5 flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)}
                    className="w-5 h-5 mt-px shrink-0 accent-[var(--green)] cursor-pointer" />
                  <span className="text-[13px] text-[var(--muted)] leading-[1.55]">
                    Optional: send me product news and offers by email. You can change this any time in Settings.
                  </span>
                </label>
              </div>

              {/* Submit */}
              <button
                type="button" onClick={handleRegister} disabled={loading || !isValid}
                className="w-full h-12 rounded-xl border-none bg-[var(--green)] text-white text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(34,197,94,.28)] transition-opacity duration-200 font-sans"
                style={{ cursor: loading || !isValid ? 'not-allowed' : 'pointer', opacity: loading || !isValid ? 0.45 : 1 }}
              >
                {loading
                  ? <><span className="spinner" /> Creating workspace…</>
                  : isAdvertiser && step === 1
                    ? <>Continue <Icon name="arrow-forward" size={16} /></>
                    : <><Icon name="add-circle" size={16} /> Create DimbaCast Workspace</>
                }
              </button>
            </div>

            {/* Footer */}
            <div className="pt-6 transition-opacity duration-[600ms] ease-out delay-[200ms]" style={{ opacity: ready ? 1 : 0 }}>
              <p className="text-[13px] text-[var(--muted)] text-center mb-2.5">
                Already have an account?{' '}
                <Link href="/login" className="text-[var(--green)] font-medium no-underline">Access control room</Link>
              </p>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-[13px] text-[color:var(--text)] sm:min-w-[120px] sm:text-[14px]">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-md border border-[color:var(--border)] bg-[color:var(--field-bg)] px-2.5 sm:max-w-[320px]">
        {options.map((o: string) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}