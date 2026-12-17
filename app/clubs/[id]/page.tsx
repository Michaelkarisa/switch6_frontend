'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { usePaged } from '@/lib/use-paged';
import { PagedFooter } from '@/components/pagination';
import { PageShell, EmptyState, SectionCard, Btn, Icon, StatCardSkeleton } from '@/components/ui';
import Link from 'next/link';
import { ROLES, UserPrefs, setClubEditPolicy } from '@/lib/api';
import { mgmt, bindOwner, loadClub, addMember, editClub } from '@/lib/management-store';
import { useRoleGuard } from '@/lib/auth';
import { clearDraft, draftKeys } from '@/lib/drafts';
import { Stat, FormPills, MatchLine, PageHeader } from '@/components/stats-ui';
import { AddMemberModal, EditModal } from '@/components/club-modals';
import { CLUB_FIELDS, clubInitial, cleanClubValues } from '@/components/club-fields';
import { ClubAccessCard } from '@/components/club-access-card';

const btn = '!h-11 sm:!h-9';

export default function ClubView() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const { id } = useParams<{ id: string }>();

  // Served from the store when already loaded (e.g. returning from another page) — no refetch.
  const data = mgmt.use(st => st.clubOverviews[id]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<{ role: 'player' | 'manager'; error?: string } | null>(null);

  useEffect(() => {
    const user = UserPrefs.get();
    if (user) bindOwner(user.id);
    setError('');
    loadClub(id).catch(e => setError(e.message || 'Club not found'));
  }, [id]);

  const refresh = async () => {
    setRefreshing(true); setError('');
    try { await loadClub(id, true); } catch (e: any) { setError(e.message || 'Refresh failed.'); }
    finally { setRefreshing(false); }
  };

  const loading = !data && !error;

  // Optimistic: the new person shows up (and the counts change) right away.
  // If the server refuses, the modal reopens with everything still filled in, plus the error.
  const handleAdd = (role: 'player' | 'manager', payload: Record<string, unknown>, files: { profile_image?: File }) => {
    addMember(id, role, payload, { quiet: true, files }).then(r => {
      if (r.ok) clearDraft(draftKeys.member(id));
      else setAdding({ role, error: r.message });
    });
  };

  const club = data?.club;
  const canEdit = club?.can_edit !== false;   // false = a broadcaster the owner has not allowed to edit: view only
  const perf = data?.performance;
  const upcoming = data ? Math.max(0, data.matches_total - (perf?.played ?? 0)) : 0;

  const pagedPlayers = usePaged(data?.players ?? [], `club:${id}:players`, 15);

  return (
    <PageShell title={club?.name ?? 'Club'}>
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5"><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /></div>
        ) : error || !data || !club || !perf ? (
          <>
            <PageHeader backHref="/clubs/manage" title="Club not available" />
            <EmptyState icon="error" title="We couldn’t open this club" subtitle={error || 'It may have been deleted or moved to another owner.'} />
            {error && <div className="flex justify-center"><Btn className="!h-11 sm:!h-9" loading={refreshing} icon={<Icon name="refresh" size={14} />} onClick={refresh}>Try again</Btn></div>}
          </>
        ) : (
          <>
            <PageHeader backHref="/clubs/manage"
              subtitle={[club.city, club.stadium].filter(Boolean).join(' · ')}>
              {/* Primary action first on phones (thumb reach / visual order), rightmost on desktop. */}
              {canEdit && (
                <>
                  <Btn className={`${btn} order-1 flex-1 sm:flex-none sm:order-3`} icon={<Icon name="add-circle" size={14} />} onClick={() => setAdding({ role: 'player' })}>Add player</Btn>
                  <Btn variant="outline" className={`${btn} order-2 flex-1 sm:flex-none sm:order-2`} icon={<Icon name="add-circle" size={14} />} onClick={() => setAdding({ role: 'manager' })}>Add manager</Btn>
                  <Btn variant="outline" className={`${btn} order-2 flex-1 sm:flex-none sm:order-1`} icon={<Icon name="edit" size={14} />} onClick={() => setEditing(true)}>Edit club</Btn>
                </>
              )}
              <Btn variant="ghost" className={`${btn} order-3 sm:order-1 !w-11 sm:!w-auto !px-0 sm:!px-3.5`} loading={refreshing} icon={<Icon name="refresh" size={14} />} onClick={refresh}>
                <span className="sr-only sm:not-sr-only">Refresh</span>
              </Btn>
            </PageHeader>

            {!canEdit && (
              <div role="note" className="flex items-start gap-2.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] px-3.5 py-3 text-[13px] text-[color:var(--muted)]">
                <Icon name="eye" size={16} className="mt-px shrink-0" />
                <span><strong className="font-semibold text-[color:var(--text)]">View only.</strong> The owner of this club has not allowed you to edit it, so you can see its details but not change them.</span>
              </div>
            )}

            {/* Five tiles, grouped: squad · matches · results · goals · form */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Stat label="Squad" value={data.players_count}
                sub={`player${data.players_count !== 1 ? 's' : ''} · ${data.managers_count} manager${data.managers_count !== 1 ? 's' : ''}`} />
              <Stat label="Matches played" value={perf.played} sub={upcoming ? `${upcoming} upcoming` : 'none upcoming'} />
              <Stat label="Won · drawn · lost" value={`${perf.won} · ${perf.drawn} · ${perf.lost}`} tone="green"
                sub={`${perf.win_rate}% win rate · ${perf.points} pts`} />
              <Stat label="Goals for – against" value={`${perf.goals_for} – ${perf.goals_against}`}
                sub={`Goal difference ${perf.goal_difference > 0 ? '+' : ''}${perf.goal_difference}`} />
              <Stat label="Recent form" className="col-span-2 lg:col-span-1"><div className="mt-2"><FormPills form={perf.form} /></div></Stat>
            </div>

            {club.is_owner && (
              <ClubAccessCard key={`${club.edit_policy}:${(data.editors ?? []).length}`} clubId={club.id}
                policy={club.edit_policy ?? 'owner'} editors={data.editors ?? []} onSaved={() => loadClub(id, true)} />
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title="Players" subtitle={`${data.players_count} registered`} noPad>
                {data.players.length === 0 ? (
                  <div className="p-4 flex flex-col items-start gap-2 text-[13px] text-[color:var(--muted)]">
                    No players yet.
                    {canEdit && <Btn variant="outline" className={btn} icon={<Icon name="add-circle" size={14} />} onClick={() => setAdding({ role: 'player' })}>Add the first player</Btn>}
                  </div>
                ) : pagedPlayers.rows.map(p => (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)]">
                    <span className="w-7 text-[13px] font-bold tabular-nums text-[color:var(--text)]">{p.jersey_number ?? '–'}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] text-[color:var(--text)] truncate">{p.name}</div>
                      <div className="text-[12px] text-[color:var(--muted)]">{[p.position, p.nationality].filter(Boolean).join(' · ')}</div>
                    </div>
                    {p.age != null && <span className="text-[12px] text-[color:var(--muted)]">{p.age} yrs</span>}
                    <Link href={`/players/${p.id}`} aria-label={`View ${p.name}`} title="View player"
                      className="w-11 h-11 sm:w-8 sm:h-8 shrink-0 grid place-items-center rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface2)]">
                      <Icon name="eye" size={16} />
                    </Link>
                  </div>
                ))}
                <PagedFooter paged={pagedPlayers} noun="players" />
              </SectionCard>

              <SectionCard title="Club managers" subtitle={`${data.managers_count} assigned`} noPad>
                {data.managers.length === 0 ? (
                  <div className="p-4 flex flex-col items-start gap-2 text-[13px] text-[color:var(--muted)]">
                    No managers yet.
                    {canEdit && <Btn variant="outline" className={btn} icon={<Icon name="add-circle" size={14} />} onClick={() => setAdding({ role: 'manager' })}>Add the first manager</Btn>}
                  </div>
                ) : data.managers.map(m => (
                  <div key={m.id} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)]">
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] text-[color:var(--text)] truncate">{m.name}</div>
                      {m.phone && <div className="text-[12px] text-[color:var(--muted)]">{m.phone}</div>}
                    </div>
                    {m.nationality && <span className="text-[12px] text-[color:var(--muted)]">{m.nationality}</span>}
                  </div>
                ))}
              </SectionCard>
            </div>

            <SectionCard title="Match history" subtitle="Most recent first" noPad>
              {data.recent_matches.length === 0
                ? <div className="p-4 text-[13px] text-[color:var(--muted)]">This club hasn’t played any matches yet.</div>
                : data.recent_matches.map(m => <MatchLine key={m.id} m={m} />)}
            </SectionCard>
          </>
        )}
      </div>

      {canEdit && editing && club && (
        <EditModal
          title="Edit club"
          fields={CLUB_FIELDS}
          initial={clubInitial(club as any)}
          draftKey={draftKeys.edit('club', club.id)}
          onClose={() => setEditing(false)}
          onSave={(values, files) => {
            editClub(club.id, cleanClubValues(values), { quiet: true, files }).then(() => { clearDraft(draftKeys.edit('club', club.id)); refresh(); });
          }} />
      )}

      {canEdit && adding && club && (
        <AddMemberModal clubName={club.name} initialRole={adding.role} error={adding.error}
          draftKey={draftKeys.member(id)} onAdd={handleAdd} onClose={() => setAdding(null)} />
      )}
    </PageShell>
  );
}
