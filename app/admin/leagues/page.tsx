'use client';

import { AdminResourcePage } from '@/components/admin/resource-page';
import { useRoleGuard } from '@/lib/auth';
import { ROLES } from '@/lib/api';

export default function AdminLeagues() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  return (
    <AdminResourcePage resource="leagues" title="Leagues" intro="Every league and season. The full name is the league name plus its season."
      transferKind="league" searchPlaceholder="Search leagues by name or region" nameOf={r => r.name}
      columns={[
        { header: 'League', cell: r => <span className="text-[color:var(--text)]">{r.name}</span> },
        { header: 'Season', cell: r => r.season ?? '—' }, { header: 'Type', cell: r => r.type ?? '—' },
        { header: 'Region', cell: r => r.region ?? '—' },
        { header: 'Teams', cell: r => r.teams_count ?? '—', className: 'tabular-nums' },
      ]} />
  );
}
