'use client';

import { usePaged } from '@/lib/use-paged';
import { PagedFooter } from '@/components/pagination';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PageShell, EmptyState, Icon, Btn, MatchesListSkeleton } from '@/components/ui';
import { UserPrefs, ROLES, addClub, addLeague, type Club, type League } from '@/lib/api';
import {
  mgmt, setUi, bindOwner, loadLists, editClub, editLeague, removeClub, removeLeague, transferClub, transferLeague,
  type Result,
} from '@/lib/management-store';
import { useRoleGuard } from '@/lib/auth';
import { clearDraft, draftKeys } from '@/lib/drafts';
import { CLUB_FIELDS, clubInitial, COLOR_KEYS, hexToColor } from '@/components/club-fields';
import { EditModal, DeleteModal, TransferModal, type EditField } from '@/components/club-modals';
import { RowMenu } from '@/components/row-menu';

type Tab = 'clubs' | 'leagues';
type Action =
  | { kind: 'create'; type: 'club' | 'league'; error?: string }
  | { kind: 'edit' | 'delete' | 'transfer'; type: 'club'; item: Club; error?: string }
  | { kind: 'edit' | 'delete' | 'transfer'; type: 'league'; item: League; error?: string }
  | null;

const isYear = (v: string) => (/^\d{4}$/.test(v) ? undefined : 'Enter a 4-digit year, for example 1968.');

const isSeason = (v: string) => {
  if (!/^\d{4}(\/\d{4})?$/.test(v)) return 'Use a year like 2026, or two years like 2026/2027.';
  if (v.includes('/')) { const [x, y] = v.split('/').map(Number); if (y !== x + 1) return 'A two-year season runs into the next year, e.g. 2026/2027.'; }
  return undefined;
};

// The league's full name is the name plus the season, e.g. "Football Kenya Federation Shield Cup 2026/2027".
const LEAGUE_FIELDS: EditField[] = [
  { key: 'leaguename', label: 'League name', required: true, hint: 'without the season, e.g. Football Kenya Federation Shield Cup', maxLength: 100 },
  { key: 'season', label: 'Season', required: true, placeholder: '2026 or 2026/2027', maxLength: 9, validate: isSeason, hint: 'added to the name and short name' },
  { key: 'short_name', label: 'Short name', hint: 'optional, e.g. FKF Shield Cup', maxLength: 30 },
  { key: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'League', label: 'League' }, { value: 'Cup', label: 'Cup' }, { value: 'Friendly', label: 'Friendly' }] },
  { key: 'region', label: 'Region', required: true, placeholder: 'e.g. National, Nairobi, Coast', maxLength: 100 },
  { key: 'country', label: 'Country', placeholder: 'Kenya', maxLength: 100 },
  { key: 'tier', label: 'Division / tier', inputMode: 'numeric', maxLength: 2, hint: '1 = top division' },
  { key: 'teams_count', label: 'Number of teams', inputMode: 'numeric', maxLength: 3 },
  { key: 'start_date', label: 'Starts', type: 'date' },
  { key: 'end_date', label: 'Ends', type: 'date' },
  { key: 'description', label: 'About', type: 'textarea', maxLength: 1000 },
  { key: 'logo', label: 'League logo', type: 'image', current: 'logo_url' },
  { key: 'animated_logo', label: 'Animated logo', type: 'image', current: 'animated_logo_url', hint: 'Optional · a GIF or WebP that plays on the broadcast' },
];

/** What the league form shows for an existing league: the base names, not the stored full names. */
const leagueInitial = (l: League) => ({ ...l, leaguename: l.base_name ?? l.name ?? '', short_name: l.base_short_name ?? '' });

// jersey_color is an integer in the DB — turn it into a CSS hex when possible.
const toHex = (n?: number | null) => (typeof n === 'number' ? `#${(n & 0xffffff).toString(16).padStart(6, '0')}` : undefined);

// Empty optional fields go to the API as null; founded_year must be an integer.
const clean = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => {
    const t = v.trim();
    if (t === '') return [k, null];
    if (COLOR_KEYS.includes(k)) return [k, hexToColor(t)];   // the picker gives "#rrggbb"; the API wants an integer
    return [k, ['founded_year', 'tier', 'teams_count'].includes(k) ? Number(t) : t];
  }));

const actionBtn =
  'w-9 h-9 grid place-items-center rounded-lg border-none cursor-pointer bg-transparent text-[color:var(--muted)] hover:bg-[color:var(--surface2)] hover:text-[color:var(--text)] transition-colors';

export default function ClubManagement() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const router = useRouter();

  // Cached in the store: coming back shows data instantly (no refetch) and restores tab + search.
  const clubs = mgmt.use(st => st.clubs);
  const leagues = mgmt.use(st => st.leagues);
  const { tab, search } = mgmt.use(st => st.ui);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<Action>(null);

  useEffect(() => {
    const user = UserPrefs.get();
    if (!user) { router.replace('/login'); return; }
    bindOwner(user.id);
    loadLists().catch(e => setError(e.message || 'Could not load your clubs and leagues.'));
  }, [router]);

  const refresh = async () => {
    setRefreshing(true); setError('');
    try { await loadLists(true); } catch (e: any) { setError(e.message || 'Refresh failed.'); }
    finally { setRefreshing(false); }
  };

  const ready = clubs !== null && leagues !== null;
  const clubList = clubs ?? [];
  const leagueList = leagues ?? [];

  const q = search.trim().toLowerCase();
  const shownClubs = useMemo(
    () => clubList.filter(c => !q || [c.name, c.city, c.stadium].some(v => v?.toLowerCase().includes(q))),
    [clubList, q]);
  const shownLeagues = useMemo(
    () => leagueList.filter(l => !q || [l.name, l.short_name, l.type].some(v => v?.toLowerCase().includes(q))),
    [leagueList, q]);

  const pagedClubs = usePaged(shownClubs, 'manage:clubs', 10, [q]);
  const pagedLeagues = usePaged(shownLeagues, 'manage:leagues', 10, [q]);

  const close = () => setAction(null);
  // On success the draft is discarded; on failure the same modal reopens with the draft intact + the error.
  const settle = (key: string, reopen: NonNullable<Action>) => (r: Result) => {
    if (r.ok) clearDraft(key);
    else setAction({ ...reopen, error: r.message } as Action);
  };

  const shown = tab === 'clubs' ? shownClubs : shownLeagues;
  const total = tab === 'clubs' ? clubList.length : leagueList.length;
  const open = (kind: 'edit' | 'delete' | 'transfer', type: 'club' | 'league', item: Club | League) =>
    setAction({ kind, type, item } as Action);

  const count = (n: number) => (ready ? ` (${n})` : '');

  return (
    <PageShell title="Clubs & Leagues">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0" aria-live="polite">
              {ready
                ? `${clubList.length} club${clubList.length !== 1 ? 's' : ''} · ${leagueList.length} league${leagueList.length !== 1 ? 's' : ''} you manage`
                : error ? 'Could not load' : 'Loading…'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" className="!h-11 sm:!h-9" loading={refreshing} icon={<Icon name="refresh" size={14} />} onClick={refresh}>Refresh</Btn>
            <Btn className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={14} />} onClick={() => setAction({ kind: 'create', type: tab === 'clubs' ? 'club' : 'league' })}>
              {tab === 'clubs' ? 'Add club' : 'Add league'}
            </Btn>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div role="tablist" aria-label="Show" className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl self-start">
            {(['clubs', 'leagues'] as Tab[]).map(t => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setUi({ tab: t })}
                className={`whitespace-nowrap px-4 h-11 sm:h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none capitalize transition-colors ${tab === t ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'}`}>
                {t}{count(t === 'clubs' ? clubList.length : leagueList.length)}
              </button>
            ))}
          </div>
          <div className="relative flex items-center">
            <span className="absolute left-3 text-[color:var(--muted)] pointer-events-none"><Icon name="search" size={14} /></span>
            <input type="search" value={search} onChange={e => setUi({ search: e.target.value })}
              aria-label={`Search ${tab}`} placeholder={`Search ${tab}`}
              className="h-11 sm:h-9 w-full pl-9 pr-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] sm:text-[13px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25 sm:w-64" />
          </div>
        </div>

        <div role="tabpanel" aria-label={tab}>
          {error && !ready ? (
            <div className="flex flex-col items-center">
              <EmptyState icon="error" title="Couldn’t load your clubs and leagues" subtitle={error} />
              <Btn className="!h-11 sm:!h-9" loading={refreshing} icon={<Icon name="refresh" size={14} />} onClick={refresh}>Try again</Btn>
            </div>
          ) : !ready ? (
            <MatchesListSkeleton />
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center">
              <EmptyState icon={tab === 'clubs' ? 'squad' : 'soccer'}
                title={total === 0 ? `You haven’t created any ${tab} yet` : `No ${tab} match “${search.trim()}”`}
                subtitle={total === 0 ? `${tab === 'clubs' ? 'Clubs' : 'Leagues'} you author will appear here.` : 'Check the spelling or clear the search.'} />
              {total > 0 && <Btn variant="outline" className="!h-11 sm:!h-9" onClick={() => setUi({ search: '' })}>Clear search</Btn>}
            </div>
          ) : (
            <ul className="flex flex-col gap-2 m-0 p-0 list-none">
              {tab === 'clubs'
                ? pagedClubs.rows.map(c => (
                  <Row key={c.id} badge={c.name} color={toHex(c.jersey_color)} title={c.name}
                    subtitle={[c.city, c.stadium].filter(Boolean).join(' · ') || 'No details yet'}
                    meta={c.players_count != null ? `${c.players_count} player${c.players_count !== 1 ? 's' : ''}` : undefined}
                    viewHref={`/clubs/${c.id}`} kind="club"
                    onEdit={() => open('edit', 'club', c)} onTransfer={() => open('transfer', 'club', c)} onDelete={() => open('delete', 'club', c)} />
                ))
                : pagedLeagues.rows.map(l => (
                  <Row key={l.id} badge={l.name} title={l.name ?? 'Untitled league'}
                    subtitle={[l.short_name, l.type].filter(Boolean).join(' · ') || 'League'}
                    meta={l.matches_count != null ? `${l.matches_count} match${l.matches_count !== 1 ? 'es' : ''}` : undefined}
                    viewHref={`/leagues/${l.id}`} kind="league"
                    onEdit={() => open('edit', 'league', l)} onTransfer={() => open('transfer', 'league', l)} onDelete={() => open('delete', 'league', l)} />
                ))}
            </ul>
          )}
          <PagedFooter paged={tab === 'clubs' ? pagedClubs : pagedLeagues} noun={tab === 'clubs' ? 'clubs' : 'leagues'} />
        </div>
      </div>

      {action?.kind === 'create' && (
        <EditModal
          title={action.type === 'club' ? 'Add a club' : 'Add a league'}
          fields={action.type === 'club' ? CLUB_FIELDS : LEAGUE_FIELDS}
          initial={{}}
          submitLabel={action.type === 'club' ? 'Create club' : 'Create league'}
          draftKey={`create:${action.type}`}
          error={action.error}
          onClose={close}
          onSave={(values, files) => {
            const a = action;
            const body = clean(values);
            const run = a.type === 'club'
              ? addClub(body, files)
              : addLeague(body, files);
            run.then(() => { clearDraft(`create:${a.type}`); return loadLists(true); })
               .catch((e: any) => setAction({ kind: 'create', type: a.type, error: e?.message || 'Could not create it. Please try again.' }));
          }} />
      )}

      {action?.kind === 'edit' && (
        <EditModal
          title={`Edit ${action.type}`}
          fields={action.type === 'club' ? CLUB_FIELDS : LEAGUE_FIELDS}
          initial={action.type === 'league' ? leagueInitial(action.item) : clubInitial(action.item as any)}
          draftKey={draftKeys.edit(action.type, action.item.id)}
          error={action.error}
          onClose={close}
          onSave={(values, files) => {
            const a = action;
            const run = a.type === 'club'
              ? editClub(a.item.id, clean(values), { quiet: true, files })
              : editLeague(a.item.id, clean(values), { quiet: true, files });
            run.then(settle(draftKeys.edit(a.type, a.item.id), a));
          }} />
      )}

      {action?.kind === 'delete' && (
        <DeleteModal kind={action.type} name={action.item.name ?? 'this item'} onClose={close}
          blocked={action.type === 'league' && (action.item.matches_count ?? 0) > 0
            ? `“${action.item.name}” has ${action.item.matches_count} match${action.item.matches_count === 1 ? '' : 'es'}, so it can’t be deleted. Delete or move those matches first.`
            : undefined}
          onConfirm={() => {
            if (action.type === 'club') removeClub(action.item.id);
            else removeLeague(action.item.id);
          }} />
      )}

      {action?.kind === 'transfer' && (
        <TransferModal kind={action.type} name={action.item.name ?? 'this item'} onClose={close}
          draftKey={draftKeys.transfer(action.type, action.item.id)}
          error={action.error}
          onTransfer={owner => {
            // Ownership = author_id. The item leaves your list immediately and returns if the server refuses.
            const a = action;
            const run = a.type === 'club'
              ? transferClub(a.item.id, owner.id, owner.name, { quiet: true })
              : transferLeague(a.item.id, owner.id, owner.name, { quiet: true });
            run.then(settle(draftKeys.transfer(a.type, a.item.id), a));
          }} />
      )}
    </PageShell>
  );
}

function Row({ badge, color, title, subtitle, meta, viewHref, kind, onEdit, onTransfer, onDelete }: {
  badge?: string; color?: string; title: string; subtitle: string; meta?: string; viewHref: string; kind: 'club' | 'league';
  onEdit: () => void; onTransfer: () => void; onDelete: () => void;
}) {
  return (
    <li className="broadcast-card rounded-lg flex items-center gap-1 pr-1 sm:pr-3 transition-colors hover:border-green-500/30">
      {/* The whole left side is the "View" target — the most common action gets the biggest hit area. */}
      <Link href={viewHref} aria-label={`View ${title}`}
        className="group flex flex-1 min-w-0 items-center gap-3 pl-3 pr-2 py-3 sm:pl-4 no-underline rounded-lg">
        <div className="w-10 h-10 rounded-lg bg-[color:var(--surface3)] border-2 border-[color:var(--border)] flex items-center justify-center font-semibold text-sm text-[color:var(--text)] shrink-0"
          style={color ? { borderColor: color } : undefined} aria-hidden="true">
          {badge?.[0]?.toUpperCase() ?? '?'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-[14px] text-[color:var(--text)] truncate group-hover:underline">{title}</div>
          <div className="text-[12px] text-[color:var(--muted)] truncate">
            {meta && <span className="sm:hidden">{meta} · </span>}{subtitle}
          </div>
        </div>
        {meta && <span className="hidden sm:inline text-[13px] text-[color:var(--muted)] whitespace-nowrap">{meta}</span>}
        <span className="hidden sm:block text-[color:var(--muted)]" aria-hidden="true"><Icon name="chevron-right" size={16} /></span>
      </Link>

      {/* Desktop: direct, labelled-on-hover icon buttons. Delete is set apart to prevent mis-clicks. */}
      <div className="hidden sm:flex items-center gap-0.5 pl-2 border-l border-[color:var(--border)]">
        <button type="button" onClick={onEdit} title={`Edit ${kind}`} aria-label={`Edit ${title}`} className={actionBtn}><Icon name="edit" size={15} /></button>
        <button type="button" onClick={onTransfer} title="Transfer ownership" aria-label={`Transfer ownership of ${title}`} className={actionBtn}><Icon name="transfer" size={15} /></button>
        <span className="w-px h-5 mx-1 bg-[color:var(--border)]" aria-hidden="true" />
        <button type="button" onClick={onDelete} title={`Delete ${kind}`} aria-label={`Delete ${title}`}
          className={`${actionBtn} hover:!bg-red-500/10 hover:!text-[color:var(--red)]`}><Icon name="delete" size={15} /></button>
      </div>

      {/* Phone: one 44px button, labelled actions. */}
      <div className="sm:hidden">
        <RowMenu label={`Actions for ${title}`} items={[
          { label: `Edit ${kind}`, onSelect: onEdit, icon: <Icon name="edit" size={16} /> },
          { label: 'Transfer ownership', onSelect: onTransfer, icon: <Icon name="transfer" size={16} /> },
          { label: `Delete ${kind}`, onSelect: onDelete, danger: true, icon: <Icon name="delete" size={16} /> },
        ]} />
      </div>
    </li>
  );
}
