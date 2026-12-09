'use client';

import { useEffect, useRef, useState } from 'react';
import { useViewState, useOnChange } from '@/lib/view-state';
import { useParams } from 'next/navigation';
import { PageShell, EmptyState, SectionCard } from '@/components/ui';
import { useRoleGuard } from '@/lib/auth';
import { ROLES, getMatchReplay, type ReplayEvent } from '@/lib/api';
import { useQuery } from '@/lib/query';

const HLS_JS = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';

const LABEL: Record<string, string> = {
  goal: 'Goal', card: 'Card', yellow_card: 'Yellow card', red_card: 'Red card', substitute: 'Substitution', substitution: 'Substitution',
  foul: 'Foul', offside: 'Offside', corner: 'Corner', penalty: 'Penalty', switch: 'Camera switch', ad: 'Ad break',
};
const EMOJI: Record<string, string> = { goal: '⚽', card: '🟨', yellow_card: '🟨', red_card: '🟥', substitute: '🔁', substitution: '🔁', foul: '🚩', offside: '🚩', corner: '⛳', penalty: '🎯' };
const label = (t: string) => LABEL[t] ?? t.replace(/[_-]+/g, ' ').replace(/^\w/, c => c.toUpperCase());
const PERIOD: Record<string, string> = { before_match: 'Pre-match', first_half: '1st half', halftime: 'Half time', second_half: '2nd half', extra_time: 'Extra time', penalties: 'Penalties', fulltime: 'Full time' };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function loadHls(): Promise<any> {
  const w = window as any;
  if (w.Hls) return Promise.resolve(w.Hls);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HLS_JS; s.async = true;
    s.onload = () => resolve(w.Hls); s.onerror = () => reject(new Error('Could not load the video player.'));
    document.head.appendChild(s);
  });
}

/** Plays an HLS recording: natively on Safari/iOS, through hls.js elsewhere. */
function HlsPlayer({ src, videoRef }: { src: string; videoRef: React.RefObject<HTMLVideoElement> }) {
  const [error, setError] = useState('');
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let hls: any; let cancelled = false;
    setError('');
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else {
      loadHls().then(Hls => {
        if (cancelled) return;
        if (!Hls?.isSupported()) { setError('This browser can’t play the recording.'); return; }
        hls = new Hls();
        hls.loadSource(src); hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_: unknown, d: { fatal?: boolean }) => { if (d?.fatal) setError('The recording couldn’t be loaded. Try again in a moment.'); });
      }).catch(e => setError(e.message));
    }
    return () => { cancelled = true; hls?.destroy(); };
  }, [src, videoRef]);

  return (
    <div className="relative bg-black rounded-xl overflow-hidden aspect-video">
      <video ref={videoRef} controls playsInline className="w-full h-full" />
      {error && <div className="absolute inset-0 grid place-items-center p-4 text-center text-[13px] text-white bg-black/70">{error}</div>}
    </div>
  );
}

export default function MatchReplayPage() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const params = useParams();
  const matchId = String(params?.id ?? '');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [filter, setFilter] = useViewState(`replay:${matchId}:filter`, 'all');

  const q = useQuery(`match-replay:${matchId}`, () => getMatchReplay(matchId), { staleTime: 60_000 });
  const d = q.data;

  const types = Array.from(new Set((d?.events ?? []).map(e => e.type)));
  const events = (d?.events ?? []).filter(e => filter === 'all' || e.type === filter);
  const jump = (e: ReplayEvent) => {
    const v = videoRef.current;
    if (!v || e.recording_seconds == null) return;
    v.currentTime = Math.max(0, e.recording_seconds - 5);   // start a few seconds early so the moment isn't missed
    v.play().catch(() => {});
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <PageShell title="Match replay">
      <div className="fluid-pad flex flex-col gap-4 pb-10 max-w-5xl">
        {q.isLoading ? <div className="aspect-video rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : q.error || !d ? <EmptyState icon="error" title="We couldn’t load this replay" subtitle={q.error?.message ?? 'Not found.'} />
          : (
          <>
            <div className="flex items-center justify-center gap-4 flex-wrap text-[color:var(--text)]">
              <span className="text-[16px] font-semibold">{d.match.home.name}</span>
              <span className="text-[22px] font-bold tabular-nums">{d.match.home.score} – {d.match.away.score}</span>
              <span className="text-[16px] font-semibold">{d.match.away.name}</span>
            </div>
            <div className="text-center text-[12px] text-[color:var(--muted)] -mt-2">
              {d.match.date ? new Date(d.match.date).toLocaleString() : ''}{d.match.venue ? ` · ${d.match.venue}` : ''}
            </div>

            {d.replay_url
              ? <HlsPlayer src={d.replay_url} videoRef={videoRef} />
              : <EmptyState icon="play" title={d.match.status === 'completed' ? 'The recording isn’t ready yet' : 'No replay yet'}
                  subtitle={d.match.status === 'completed' ? 'It appears here once processing finishes. You can still see the match events below.' : 'A replay is added after the match is completed.'} />}

            <SectionCard title={`Match events${d.events.length ? ` (${d.events.length})` : ''}`}>
              {d.events.length === 0 ? <p className="text-[13px] text-[color:var(--muted)] m-0">No events were recorded for this match.</p> : (
                <>
                  <div className="flex gap-1.5 flex-wrap mb-3" role="tablist" aria-label="Filter events">
                    {['all', ...types].map(t => (
                      <button key={t} role="tab" aria-selected={filter === t} onClick={() => setFilter(t)}
                        className={`h-9 px-3 rounded-full text-[12px] cursor-pointer border ${filter === t ? 'bg-[color:var(--green)] text-white border-transparent' : 'bg-[color:var(--surface2)] text-[color:var(--text)] border-[color:var(--border)]'}`}>
                        {t === 'all' ? 'All' : label(t)}
                      </button>
                    ))}
                  </div>
                  <ul className="m-0 p-0 list-none">
                    {events.map((e, i) => {
                      const canJump = !!d.replay_url && e.recording_seconds != null;
                      return (
                        <li key={i} className="flex items-start gap-3 py-2.5 border-b last:border-b-0 border-[color:var(--border)]">
                          <span className="w-12 shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--text)]">
                            {e.minute_label ?? (e.recording_seconds != null ? clock(e.recording_seconds) : '—')}
                          </span>
                          <span className="w-6 shrink-0 text-center" aria-hidden="true">{EMOJI[e.type] ?? '•'}</span>
                          <div className="flex-1 min-w-0 text-[13px] text-[color:var(--text)]">
                            <span className="font-medium">{label(e.type)}</span>
                            {e.player ? <> · {e.player}</> : null}
                            {e.club ? <span className="text-[color:var(--muted)]"> ({e.club})</span> : null}
                            {e.assist ? <div className="text-[12px] text-[color:var(--muted)]">Assist: {e.assist}</div> : null}
                            {e.detail ? <div className="text-[12px] text-[color:var(--muted)]">{e.detail}</div> : null}
                            {e.period ? <div className="text-[11px] text-[color:var(--faint)]">{PERIOD[e.period] ?? e.period}</div> : null}
                          </div>
                          {canJump && (
                            <button onClick={() => jump(e)} aria-label={`Jump to ${label(e.type)} in the video`}
                              className="h-9 px-3 shrink-0 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[12px] text-[color:var(--text)] cursor-pointer">Watch</button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </SectionCard>
          </>
        )}
      </div>
    </PageShell>
  );
}
