'use client';
import { openCookieSettings } from '@/lib/consent';
import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { motion, MotionConfig } from 'framer-motion';
import {
  BarChart3,
  Camera,
  Check,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Globe,
  History,
  Layers,
  MapPin,
  MonitorPlay,
  Play,
  RadioTower,
  Smartphone,
  Target,
  TrendingUp,
  Users,
  Video,
  Workflow,
  HandCoins,
  Megaphone,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Icon } from '@/components/ui';
import { UserPrefs, roleDashboard, BASE_URL } from '@/lib/api';

type Tone = 'green' | 'blue' | 'gold' | 'red';
const toneColor:  Record<Tone, string> = { green: 'var(--green)', blue: 'var(--blue)', gold: 'var(--gold)', red: 'var(--red)' };
const toneBg:     Record<Tone, string> = { green: 'rgba(10,143,82,.12)', blue: 'rgba(26,95,212,.12)', gold: 'rgba(143,101,0,.12)', red: 'rgba(192,41,29,.12)' };
const toneBorder: Record<Tone, string> = { green: 'rgba(10,143,82,.30)', blue: 'rgba(26,95,212,.30)', gold: 'rgba(143,101,0,.30)', red: 'rgba(192,41,29,.30)' };

const CLUB_SIGNUP = '/register?role=broadcaster';

/* ── Content ───────────────────────────────────────────────────────────── */

const problems = [
  {
    icon: MapPin, tone: 'red' as Tone,
    title: 'Away fans stay at home',
    desc: 'Supporters watch you at your home ground. When you play away, very few can travel, so most of your fans never see you play and your away form stays invisible.',
  },
  {
    icon: Eye, tone: 'gold' as Tone,
    title: 'A full touchline isn’t evidence',
    desc: 'A good home crowd feels like an audience. But sponsors don’t invest on a feeling. They look at the numbers first, and most clubs have no numbers to show.',
  },
  {
    icon: Video, tone: 'blue' as Tone,
    title: 'Production feels out of reach',
    desc: 'Graphics designers, OBS, camera settings, muxing several cameras together. For a volunteer-run club that is a headache, so matches go unstreamed or get filmed on one shaky phone.',
  },
  {
    icon: History, tone: 'green' as Tone,
    title: 'Matches vanish at full time',
    desc: 'With no record of goals, cards, lineups and minutes, there is no history to review and no evidence to plan the next match from.',
  },
];

const chain = [
  { step: 'Fans can see you', note: 'Home, away and far away' },
  { step: 'The audience is counted', note: 'Numbers for every match' },
  { step: 'Sponsors see proof', note: 'A report you can send' },
  { step: 'The club gets funded', note: 'To grow, travel and win' },
];

const steps = [
  {
    icon: Users,
    title: 'Set up the match',
    desc: 'Add the fixture, your squad and your formation. Lineups and on-screen graphics follow from that. You don’t need a designer.',
  },
  {
    icon: Smartphone,
    title: 'Place the phones, tap Go live',
    desc: 'Put one phone on the touchline and two more at other angles. DimbaCast combines the feeds on its servers, so there is no OBS, no camera settings and no muxing.',
  },
  {
    icon: Eye,
    title: 'Fans watch. You keep the evidence.',
    desc: 'Fans follow live with the scoreboard, clock, lineups and substitutions on screen. Afterwards every event and audience number is saved to your match history.',
  },
];

const pillars = [
  {
    icon: Workflow, tone: 'blue' as Tone, title: 'Easy to set up',
    lead: 'No technical know-how, no extra kit.',
    points: ['Fixtures, squads and formations in a few taps', 'Share a saved lineup with another club’s broadcaster', 'Everything runs from your phone'],
  },
  {
    icon: Camera, tone: 'green' as Tone, title: 'Broadcast like a TV channel',
    lead: 'Up to three angles from ordinary phones.',
    points: ['You choose the angle fans see, live', 'Scoreboard and clock with 1ST, 2ND, HT, FT and ET', 'Lineups, formations and animated substitutions with jersey numbers', 'Instant replay triggers'],
  },
  {
    icon: Globe, tone: 'gold' as Tone, title: 'Reach fans wherever they are',
    lead: 'Your supporters don’t have to travel.',
    points: ['Home, away and from far away', 'A steady, multi-angle picture that feels like TV', 'Pick the stream quality that suits your data, from 480p up to 4K'],
  },
  {
    icon: BarChart3, tone: 'green' as Tone, title: 'Prove your audience',
    lead: 'Real numbers from your own matches.',
    points: ['Viewers for every match', 'Audience by platform and by minute of the match', 'Biggest and average match audience', 'Download a PDF or CSV to send a sponsor'],
  },
  {
    icon: TrendingUp, tone: 'blue' as Tone, title: 'Review and restrategize',
    lead: 'Learn from every match, then plan the next.',
    points: ['Every goal, card and substitution recorded with its minute', 'A history of all your matches', 'Reports on results, goals by minute and discipline', 'Compare periods to see if you are improving'],
  },
  {
    icon: HandCoins, tone: 'gold' as Tone, title: 'Fund the club',
    lead: 'Turn the audience you can prove into income.',
    points: ['Run your local sponsor’s ad on your own broadcasts: before kick-off, at half-time, at full time', 'Donation banners with your till, paybill or phone number, shown to fans during live matches', 'Pay and get paid by M-Pesa'],
  },
];

const sponsorSees = [
  'How many people watched each match',
  'Which platforms they watched on',
  'When in the match the audience is biggest',
  'How consistently you play and stream',
  'How often a sponsor’s ad ran and how often it was watched to the end',
];

/* ── Small pieces ──────────────────────────────────────────────────────── */

function IconBox({ icon: I, tone = 'green' }: { icon: LucideIcon; tone?: Tone }) {
  return (
    <div className="grid place-items-center rounded-lg shrink-0 w-10 h-10"
      style={{ color: toneColor[tone], border: `1px solid ${toneBorder[tone]}`, background: toneBg[tone] }}>
      <I size={20} strokeWidth={1.8} aria-hidden="true" />
    </div>
  );
}

function SectionHead({ eyebrow, title, intro, id }: { eyebrow: string; title: string; intro?: string; id: string }) {
  return (
    <div className="mb-7 max-w-[760px]">
      <div className="text-[11px] font-medium tracking-[.05em] uppercase mb-2 text-[color:var(--muted)]">{eyebrow}</div>
      <h2 id={id} className="scroll-mt-24 text-balance font-semibold leading-[1.08] tracking-[-0.03em] text-[color:var(--text)] text-[clamp(24px,3.4vw,38px)] m-0">{title}</h2>
      {intro && <p className="mt-3 mb-0 text-[15px] leading-relaxed text-[color:var(--muted)]">{intro}</p>}
    </div>
  );
}

const section = 'mx-auto w-full max-w-[1280px] px-4 py-10 sm:px-6 sm:py-14 lg:px-12';
const card = 'rounded-xl border border-[color:var(--border)] bg-[color:var(--card-bg)] shadow-[var(--shadow-card)]';

function Reveal({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }} transition={{ duration: .45 }}>
      {children}
    </motion.div>
  );
}

/** Three phones around a pitch: the "3-camera rig" in one picture. */
function RigDiagram() {
  return (
    <svg viewBox="0 0 460 330" className="w-full h-auto" role="img"
      aria-label="Diagram of a football pitch with three phones: one on the touchline, one behind a goal and one at a corner, each covering part of the pitch.">
      {/* coverage */}
      <polygon points="236,272 124,52 348,52" fill="var(--green)" opacity=".13" />
      <polygon points="34,150 222,84 222,216" fill="var(--blue)" opacity=".15" />
      <polygon points="420,34 84,250 336,250" fill="var(--gold)" opacity=".13" />
      {/* pitch */}
      <rect x="64" y="50" width="346" height="200" rx="10" fill="rgba(10,143,82,.10)" stroke="var(--green)" strokeOpacity=".55" strokeWidth="2" />
      <line x1="237" y1="50" x2="237" y2="250" stroke="var(--green)" strokeOpacity=".45" strokeWidth="1.5" />
      <circle cx="237" cy="150" r="28" fill="none" stroke="var(--green)" strokeOpacity=".45" strokeWidth="1.5" />
      <rect x="64" y="100" width="48" height="100" fill="none" stroke="var(--green)" strokeOpacity=".45" strokeWidth="1.5" />
      <rect x="362" y="100" width="48" height="100" fill="none" stroke="var(--green)" strokeOpacity=".45" strokeWidth="1.5" />
      {/* phones */}
      {[
        { x: 226, y: 268, c: 'var(--green)' },
        { x: 10,  y: 133, c: 'var(--blue)'  },
        { x: 409, y: 14,  c: 'var(--gold)'  },
      ].map(p => (
        <g key={p.c}>
          <rect x={p.x} y={p.y} width="22" height="36" rx="5" fill="var(--card-bg)" stroke={p.c} strokeWidth="2.5" />
          <circle cx={p.x + 11} cy={p.y + 8} r="3" fill={p.c} />
        </g>
      ))}
      <g fontSize="12" fill="var(--muted)" fontFamily="inherit">
        <text x="237" y="323" textAnchor="middle">Camera 1 · Main</text>
        <text x="2" y="186" textAnchor="start" dy="16">Camera 2</text>
        <text x="2" y="186" textAnchor="start" dy="30">Goal end</text>
        <text x="398" y="22" textAnchor="end">Camera 3</text>
        <text x="398" y="37" textAnchor="end">Wide angle</text>
      </g>
    </svg>
  );
}

/** Decorative bars for the illustrative examples. */
function MiniBars({ values, labels, color = 'var(--green)' }: { values: number[]; labels: string[]; color?: string }) {
  const max = Math.max(...values);
  return (
    <div className="flex items-end gap-1.5 h-24" aria-hidden="true">
      {values.map((v, i) => (
        <div key={labels[i]} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
          <div className="w-full rounded-t" style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: color, opacity: .85 }} />
          <span className="text-[9px] text-[color:var(--muted)] whitespace-nowrap">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Page ──────────────────────────────────────────────────────────────── */

export default function WelcomePage() {
  const [ready, setReady] = useState(false);
  const [isAnyDownloading, setDownloading] = useState(false);
  const [authLabel, setAuthLabel] = useState('Sign in');
  const [authHref, setAuthHref] = useState('/login');
  const [activeSection, setActiveSection] = useState('');

  useEffect(() => { const t = setTimeout(() => setReady(true), 80); return () => clearTimeout(t); }, []);

  useEffect(() => {
    const user = UserPrefs.get();
    if (user) { setAuthLabel('Dashboard'); setAuthHref(roleDashboard()); }
    else { setAuthLabel('Sign in'); setAuthHref('/login'); }
  }, []);

  // Highlight the nav link of the section currently in view.
  useEffect(() => {
    const ids = ['problem-section', 'how', 'tools-section', 'evidence-section'];
    const els = ids.map(id => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const visible = new Map<string, number>();
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => e.isIntersecting ? visible.set(e.target.id, e.intersectionRatio) : visible.delete(e.target.id));
      const best = [...visible.entries()].sort((a, b) => b[1] - a[1])[0];
      setActiveSection(best ? best[0] : '');
    }, { rootMargin: '-80px 0px -45% 0px', threshold: [0, .1, .25, .5, .75, 1] });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [ready]);

  // One universal APK serves both 32-bit and 64-bit phones, so there is nothing to choose.
  const onDownload = async () => {
    setDownloading(true);
    try {
      const fileName = 'DimbaCast.apk';
      const res = await fetch(`${BASE_URL}/download/${fileName}`);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
    } finally {
      setDownloading(false);
    }
  };

  const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-lg no-underline text-[14px] font-medium text-white h-11 px-5 bg-[color:var(--green)] hover:opacity-90 transition-opacity';
  const secondaryBtn = 'inline-flex items-center justify-center gap-2 rounded-lg no-underline text-[14px] font-normal h-11 px-5 bg-[color:var(--surface2)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--green)]/40 transition-colors';

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative w-full min-h-screen bg-[color:var(--bg)] text-[color:var(--text)]">
      <div className="fixed inset-0 pointer-events-none z-0 bg-[color:var(--app-bg)]" />

      {/* Nav */}
      <header className="sticky top-0 z-50 flex items-center justify-between gap-4 backdrop-blur-lg h-[60px] border-b border-[color:var(--border)] bg-[color:var(--topbar-bg)] px-4 sm:h-[72px] sm:px-6 lg:px-12">
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 no-underline">
          <div className="grid place-items-center rounded-lg shrink-0 w-8 h-8 bg-gradient-to-br from-blue-600 to-green-600 sm:w-[38px] sm:h-[38px]">
            <img src={'/ic_launcher.png'} alt="" />
          </div>
          <div>
            <strong className="block text-[16px] font-semibold tracking-tight text-[color:var(--text)] sm:text-[18px]">DimbaCast</strong>
            <span className="hidden text-[11px] font-normal text-[color:var(--muted)] sm:block">Football for grassroots clubs</span>
          </div>
        </Link>
        <nav aria-label="Page sections" className="hidden lg:flex items-center gap-6 text-[13px]">
          {[['#problem-section', 'The problem', 'problem-section'], ['#how', 'How it works', 'how'], ['#tools-section', 'Tools', 'tools-section'], ['#evidence-section', 'For sponsors', 'evidence-section']].map(([href, label, id]) => {
            const active = activeSection === id;
            return (
              <a key={href} href={href} aria-current={active ? 'true' : undefined}
                className={`no-underline transition-colors border-b-2 py-1 ${active ? 'text-[color:var(--text)] font-medium border-[color:var(--green)]' : 'text-[color:var(--muted)] border-transparent hover:text-[color:var(--text)]'}`}>{label}</a>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <Link href={authHref}
            className="inline-flex items-center justify-center rounded-lg no-underline text-[13px] font-medium h-8 px-3 bg-[color:var(--surface2)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--green)]/40 transition-colors sm:h-[38px] sm:px-3.5">
            {authLabel}
          </Link>
          <Link href={CLUB_SIGNUP}
            className="inline-flex items-center justify-center rounded-lg no-underline text-[13px] font-medium text-white h-8 px-3 bg-[color:var(--green)] hover:opacity-90 transition-opacity sm:h-[38px] sm:px-3.5">
            Get started
          </Link>
        </div>
      </header>

      <main className="relative z-10">

        {/* ── Hero ── */}
        <section className={section} aria-labelledby="hero-title">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)] lg:items-center lg:gap-[clamp(24px,4vw,56px)]">
            <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: ready ? 1 : 0, y: ready ? 0 : 24 }} transition={{ duration: .5 }}>
              <div className="inline-flex items-center gap-2 rounded-full mb-4 text-[11px] font-medium tracking-[.06em] uppercase px-2.5 py-1.5 border border-green-500/25 bg-green-500/[.07] text-[color:var(--green)]">
                Football streaming for grassroots clubs
              </div>

              <h1 id="hero-title" className="text-balance font-semibold leading-[1] tracking-[-0.04em] text-[color:var(--text)] text-[clamp(32px,5.2vw,60px)] m-0">
                Your club has fans.{' '}
                <em className="not-italic block" style={{ background: 'linear-gradient(90deg,var(--green),var(--blue))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>
                  Now you can prove it.
                </em>
              </h1>
              <p className="mt-5 font-normal leading-relaxed text-[color:var(--muted)] text-[clamp(15px,2vw,18px)] max-w-[620px]">
                DimbaCast turns three phones into a live multi-camera broadcast with TV-style graphics. Fans can watch you at home, away and from far away,
                and after every match you have the numbers sponsors want to see.
              </p>
              <div className="flex items-center gap-3 mt-7 flex-wrap">
                <Link href={CLUB_SIGNUP} className={primaryBtn}><Play size={16} fill="currentColor" aria-hidden="true" /> Start streaming your club</Link>
                <a href="#how" className={secondaryBtn}>See how it works</a>
              </div>
              <ul className="m-0 mt-6 p-0 list-none flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[color:var(--text2)]">
                {['No OBS', 'No graphics designer', 'No camera settings'].map(t => (
                  <li key={t} className="flex items-center gap-1.5"><Check size={15} color="var(--green)" aria-hidden="true" /> {t}</li>
                ))}
              </ul>
            </motion.div>

            <motion.aside aria-label="The match-day kit"
              initial={{ opacity: 0, scale: .98 }} animate={{ opacity: ready ? 1 : 0, scale: ready ? 1 : .98 }} transition={{ duration: .5, delay: .08 }}
              className="rounded-xl p-4 sm:p-5 border border-[color:var(--border)] bg-[color:var(--card-bg)] shadow-[var(--shadow-xl)]">
              <div className="pb-3 mb-3 border-b border-[color:var(--border)]">
                <div className="text-[11px] font-medium tracking-[.05em] uppercase text-[color:var(--muted)]">Your match-day kit</div>
                <h2 className="text-[18px] font-semibold leading-tight mt-1 tracking-[-0.03em] text-[color:var(--text)] sm:text-[20px] m-0">Three phones. One broadcast.</h2>
              </div>
              <RigDiagram />
              <ul className="m-0 mt-3 p-0 list-none flex flex-col gap-2 text-[13px] text-[color:var(--text2)]">
                <li className="flex items-start gap-2"><Smartphone size={15} color="var(--green)" className="mt-0.5 shrink-0" aria-hidden="true" /> One phone is enough to start. Add two more for three angles.</li>
                <li className="flex items-start gap-2"><Layers size={15} color="var(--green)" className="mt-0.5 shrink-0" aria-hidden="true" /> DimbaCast mixes the feeds and adds the graphics for you.</li>
              </ul>
            </motion.aside>
          </div>
        </section>

        {/* ── The problem ── */}
        <section id="problem-section" className={`${section} scroll-mt-20`} aria-labelledby="problem">
          <Reveal>
            <SectionHead id="problem" eyebrow="The problem" title="Grassroots clubs are only visible to the people standing on the touchline."
              intro="Most clubs have real supporters. But nobody can see them, count them, or show them to the people who could fund the club." />
          </Reveal>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {problems.map(({ icon, tone, title, desc }) => (
              <Reveal key={title}>
                <article className={`${card} p-4 sm:p-5 h-full`}>
                  <IconBox icon={icon} tone={tone} />
                  <h3 className="text-[17px] font-semibold leading-tight mt-3 mb-2 text-[color:var(--text)] tracking-[-0.02em]">{title}</h3>
                  <p className="text-[14px] leading-relaxed text-[color:var(--muted)] m-0">{desc}</p>
                </article>
              </Reveal>
            ))}
          </div>

          <Reveal className="mt-6">
            <div className={`${card} p-5 sm:p-7`}>
              <h3 className="text-[18px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[color:var(--text)] m-0">Why this decides whether you get sponsors</h3>
              <p className="mt-2 mb-5 text-[14px] sm:text-[15px] leading-relaxed text-[color:var(--muted)] max-w-[800px]">
                To attract a sponsor you need an active, attractive audience they want to be seen by, and proof that it exists. Companies look at the numbers, then decide
                whether investing in your club is worth it. Being visible creates the audience. Counting it creates the proof.
              </p>
              <ol className="m-0 p-0 list-none grid gap-2 sm:grid-cols-4" aria-label="How clubs get sponsors">
                {chain.map((c, i) => (
                  <li key={c.step} className="relative rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-3.5">
                    <span className="text-[11px] font-mono text-[color:var(--green)]">0{i + 1}</span>
                    <strong className="block text-[14px] text-[color:var(--text)] mt-0.5">{c.step}</strong>
                    <span className="block text-[12px] text-[color:var(--muted)] mt-0.5">{c.note}</span>
                    {i < chain.length - 1 && <ChevronRight size={16} color="var(--faint)" className="hidden sm:block absolute -right-[13px] top-1/2 -translate-y-1/2 z-10" aria-hidden="true" />}
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>
        </section>

        {/* ── The solution ── */}
        <section id="how" className={`${section} scroll-mt-20`} aria-labelledby="solution">
          <Reveal>
            <SectionHead id="solution" eyebrow="The solution" title="A football studio that fits in your hand."
              intro="DimbaCast is a sports-focused broadcast and match-data tool. It starts with football and is built to adapt to each ball game. You set up the match, go live and keep the record, all from your phone." />
          </Reveal>
          <ol className="m-0 p-0 list-none grid gap-3 md:grid-cols-3 sm:gap-4">
            {steps.map(({ icon, title, desc }, i) => (
              <li key={title}>
                <Reveal className="h-full">
                  <div className={`${card} p-4 sm:p-5 h-full`}>
                    <div className="flex items-center gap-3 mb-3">
                      <IconBox icon={icon} tone="green" />
                      <span className="text-[12px] font-mono text-[color:var(--muted)]">Step {i + 1}</span>
                    </div>
                    <h3 className="text-[17px] font-semibold leading-tight mb-2 text-[color:var(--text)] tracking-[-0.02em] m-0">{title}</h3>
                    <p className="text-[14px] leading-relaxed text-[color:var(--muted)] m-0">{desc}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </section>

        {/* ── Tools ── */}
        <section id="tools-section" className={`${section} scroll-mt-20`} aria-labelledby="tools">
          <Reveal>
            <SectionHead id="tools" eyebrow="The tools" title="Everything a club needs to be seen, counted and backed."
              intro="Each tool answers one of the problems above." />
          </Reveal>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
            {pillars.map(({ icon, tone, title, lead, points }) => (
              <Reveal key={title} className="h-full">
                <article className={`${card} p-4 sm:p-5 h-full flex flex-col`}>
                  <IconBox icon={icon} tone={tone} />
                  <h3 className="text-[17px] font-semibold leading-tight mt-3 mb-1 text-[color:var(--text)] tracking-[-0.02em]">{title}</h3>
                  <p className="text-[13px] text-[color:var(--text2)] mt-0 mb-3">{lead}</p>
                  <ul className="m-0 p-0 list-none flex flex-col gap-2 text-[13px] leading-snug text-[color:var(--muted)]">
                    {points.map(p => (
                      <li key={p} className="flex items-start gap-2"><Check size={14} color={toneColor[tone]} className="mt-0.5 shrink-0" aria-hidden="true" /> <span>{p}</span></li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ── Evidence for sponsors ── */}
        <section id="evidence-section" className={`${section} scroll-mt-20`} aria-labelledby="evidence">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
            <Reveal>
              <SectionHead id="evidence" eyebrow="Show sponsors, don’t tell them" title="Some clubs have a great home crowd and nothing to show for it."
                intro="After every match DimbaCast gives you the evidence in a report you can send to a sponsor, as a PDF or a spreadsheet." />
              <h3 className="text-[14px] font-semibold text-[color:var(--text)] m-0 mb-3">What a sponsor can see</h3>
              <ul className="m-0 p-0 list-none flex flex-col gap-2.5">
                {sponsorSees.map(s => (
                  <li key={s} className="flex items-start gap-2.5 text-[14px] text-[color:var(--text2)]"><Check size={16} color="var(--green)" className="mt-0.5 shrink-0" aria-hidden="true" /> {s}</li>
                ))}
              </ul>
              <div className="mt-6"><Link href={CLUB_SIGNUP} className={primaryBtn}>Start collecting your numbers</Link></div>
            </Reveal>

            <Reveal>
              <figure className={`${card} p-4 sm:p-5 m-0`} aria-label="Example match audience report">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[color:var(--text)]"><FileText size={16} color="var(--green)" aria-hidden="true" /> Match audience report</div>
                  <span className="text-[10px] font-medium uppercase tracking-[.05em] rounded-full px-2 py-1 border border-[color:var(--border)] text-[color:var(--muted)]">Example</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 mb-4">
                  {[['Biggest match audience', '1,240'], ['Average per match', '860'], ['Matches with an audience', '14'], ['Ad completion rate', '72%']].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-3">
                      <div className="text-[10px] uppercase tracking-[.05em] text-[color:var(--muted)]">{k}</div>
                      <div className="text-[22px] font-semibold tracking-[-0.02em] text-[color:var(--text)] tabular-nums">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] text-[color:var(--muted)] mb-1">Average live audience by match minute</div>
                <MiniBars values={[40, 55, 70, 62, 80, 95, 88]} labels={['0–15', '16–30', '31–45', '46–60', '61–75', '76–90', '90+']} />
                <figcaption className="mt-3 text-[11px] leading-snug text-[color:var(--muted)]">
                  An illustration of the layout. Your real numbers come from your own matches.
                </figcaption>
              </figure>
            </Reveal>
          </div>
        </section>

        {/* ── Review & restrategize ── */}
        <section id="review-section" className={section} aria-labelledby="review">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
            <Reveal className="lg:order-2">
              <SectionHead id="review" eyebrow="Get better every match" title="Review your performance, then plan the next match with evidence."
                intro="Every event you record during a match is kept. Over a season that becomes a history you can learn from, not just a memory." />
              <ul className="m-0 p-0 list-none flex flex-col gap-3">
                {[
                  { icon: History, t: 'A history of every match', d: 'Lineups, goals, cards and substitutions, all with the minute they happened.' },
                  { icon: Target, t: 'Spot the pattern', d: 'If most goals against come late in the game, you know to work on fitness and substitutions.' },
                  { icon: TrendingUp, t: 'Check you are improving', d: 'Compare this month with last month, or this league with another.' },
                ].map(({ icon, t, d }) => (
                  <li key={t} className="flex items-start gap-3">
                    <IconBox icon={icon} tone="blue" />
                    <div><strong className="block text-[14px] text-[color:var(--text)]">{t}</strong><span className="text-[13px] leading-snug text-[color:var(--muted)]">{d}</span></div>
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal className="lg:order-1">
              <figure className={`${card} p-4 sm:p-5 m-0`} aria-label="Example chart of goals by match minute">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="text-[14px] font-semibold text-[color:var(--text)]">When do goals happen?</div>
                  <span className="text-[10px] font-medium uppercase tracking-[.05em] rounded-full px-2 py-1 border border-[color:var(--border)] text-[color:var(--muted)]">Example</span>
                </div>
                <MiniBars color="var(--blue)" values={[3, 4, 6, 5, 7, 14, 9]} labels={['0–15', '16–30', '31–45', '46–60', '61–75', '76–90', '90+']} />
                <figcaption className="mt-3 text-[12px] leading-snug text-[color:var(--muted)]">
                  In this example the late spike tells the coach where to focus. DimbaCast shows the same view for your own club.
                </figcaption>
              </figure>
            </Reveal>
          </div>
        </section>

        {/* ── Plans ── */}
        <section className="mx-auto w-full max-w-[1280px] px-4 pb-10 sm:px-6 sm:pb-12 lg:px-12" aria-labelledby="plans">
          <div className={`${card} p-4 sm:p-6`}>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
              <MonitorPlay size={26} color="var(--green)" className="shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-medium tracking-[.05em] uppercase mb-1 text-[color:var(--muted)]">Plans</div>
                <h2 id="plans" className="text-balance font-semibold leading-tight tracking-[-0.03em] text-[color:var(--text)] text-[clamp(18px,2.5vw,26px)] m-0">Choose a stream quality that suits your data, pay by M-Pesa</h2>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5 md:w-auto md:shrink-0">
                {[
                  { val: '480p', sub: 'Included' },
                  { val: '720p', sub: 'Add-on' },
                  { val: '1080p', sub: 'Add-on' },
                  { val: '4K', sub: 'Add-on' },
                ].map(({ val, sub }) => (
                  <div key={sub + val} className="rounded-lg p-2.5 sm:p-3 border border-[color:var(--border)] bg-[color:var(--surface2)]">
                    <strong className="block text-[17px] font-semibold leading-none tracking-[-0.02em] font-mono sm:text-[20px] text-[color:var(--green)]">{val}</strong>
                    <span className="block text-[10px] font-normal mt-1 text-[color:var(--muted)] sm:text-xs sm:mt-1.5">{sub}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── CTA + Download ── */}
        <section className="mx-auto w-full max-w-[1280px] px-4 pb-10 sm:px-6 sm:pb-12 lg:px-12" aria-labelledby="cta">
          <div className="rounded-xl border border-green-500/18 bg-[color:var(--card-bg)] overflow-hidden">
            <div className="flex flex-col md:flex-row">

              <div className="flex-1 p-6 sm:p-8 lg:p-[clamp(24px,5vw,44px)] text-center">
                <RadioTower size={30} color="var(--green)" className="mx-auto mb-3 sm:mb-4 sm:w-[34px] sm:h-[34px]" aria-hidden="true" />
                <h2 id="cta" className="font-semibold leading-tight mb-3 tracking-[-0.03em] text-[color:var(--text)] text-[clamp(20px,3vw,32px)] m-0">Put your club on the map</h2>
                <p className="text-sm font-normal leading-relaxed mx-auto mb-6 mt-3 text-[color:var(--muted)] max-w-[540px]">
                  Create your club account, set up your next match, and go live. Your first broadcast is the start of the record you can show sponsors.
                </p>
                <div className="flex items-center justify-center gap-3 flex-wrap">
                  <Link href={CLUB_SIGNUP} className={primaryBtn}>Create your club account</Link>
                  <Link href="/terms" className={secondaryBtn}>View terms</Link>
                </div>
              </div>

              <div className="border-t md:border-t-0 md:border-l border-[color:var(--border)]" />

              <div className="flex-1 p-6 sm:p-8 lg:p-[clamp(24px,5vw,44px)] text-center">
                <Download size={30} color="var(--green)" className="mx-auto mb-3 sm:mb-4 sm:w-[34px] sm:h-[34px]" aria-hidden="true" />
                <h2 className="font-semibold leading-tight mb-3 tracking-[-0.03em] text-[color:var(--text)] text-[clamp(20px,3vw,32px)] m-0">Broadcasting from your phone?</h2>
                <p className="text-sm font-normal leading-relaxed mx-auto mb-6 mt-3 text-[color:var(--muted)] max-w-[540px]">
                  The DimbaCast app is a dedicated broadcasting tool for streaming matches from a smartphone. For the best picture, we recommend at least
                  4GB RAM, a Snapdragon or MediaTek chipset, and a rear camera capable of 720p@30fps or better.
                </p>
                <div className="mb-1 max-w-[260px] mx-auto">
                  <button
                    onClick={onDownload}
                    disabled={isAnyDownloading}
                    className="w-full flex items-center justify-center gap-2 rounded-lg text-white font-medium text-[13px] cursor-pointer border-none transition-all h-9 bg-[color:var(--green)] disabled:opacity-70 disabled:cursor-not-allowed hover:opacity-90"
                  >
                    {isAnyDownloading ? <span className="spinner" /> : <Icon name="download" size={15} />}
                    {isAnyDownloading ? 'Downloading…' : 'Download broadcaster app'}
                  </button>
                  <p className="text-[11px] text-[color:var(--muted)] mt-2 mb-0">Android · works on all phones</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Brands: a later market ── */}
        <section className="mx-auto w-full max-w-[1280px] px-4 pb-14 sm:px-6 lg:px-12" aria-labelledby="brands">
          <div className="rounded-xl border border-dashed border-[color:var(--border)] p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
            <Megaphone size={22} color="var(--gold)" className="shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <h2 id="brands" className="text-[15px] font-semibold text-[color:var(--text)] m-0">Are you a brand or advertiser?</h2>
              <p className="text-[13px] leading-snug text-[color:var(--muted)] mt-1 mb-0">
                Sponsorship slots open up as more clubs come online and build their audiences. Register your interest now and you can start once there is an audience worth reaching.
              </p>
            </div>
            <Link href="/register?role=advertiser" className="inline-flex items-center justify-center rounded-lg no-underline text-[13px] font-medium h-9 px-3.5 bg-[color:var(--surface2)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--gold)]/50 transition-colors shrink-0">
              Register interest
            </Link>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[color:var(--border)] px-4 py-6 sm:px-6 lg:px-12">
        <div className="mx-auto max-w-[1280px] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[color:var(--muted)]">
          <span>DimbaCast · Football streaming and match data for grassroots clubs</span>
          <span className="flex gap-4">
            <Link href="/terms" className="text-[color:var(--muted)] hover:text-[color:var(--text)]">Terms</Link>
            <Link href="/privacy" className="text-[color:var(--muted)] hover:text-[color:var(--text)]">Privacy</Link>
            <button type="button" onClick={openCookieSettings} className="border-none bg-transparent p-0 cursor-pointer text-[12px] text-[color:var(--muted)] hover:text-[color:var(--text)]">Cookie settings</button>
          </span>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}
