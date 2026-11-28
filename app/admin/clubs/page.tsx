'use client';

import { CLUB_FIELDS, clubInitial, cleanClubValues } from '@/components/club-fields';
import { AdminResourcePage } from '@/components/admin/resource-page';
import { useRoleGuard } from '@/lib/auth';
import { ROLES } from '@/lib/api';

export default function AdminClubs() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  return (
    <AdminResourcePage resource="clubs" title="Clubs" intro="Every club on the platform. Delete duplicates or restore one removed by mistake."
      transferKind="club" editor={{ fields: CLUB_FIELDS.filter(f => f.type !== 'image'), initial: clubInitial, body: cleanClubValues }} searchPlaceholder="Search clubs by name or city" nameOf={r => r.name}
      columns={[
        { header: 'Club', cell: r => <span className="text-[color:var(--text)]">{r.name}{r.display_name ? <span className="text-[color:var(--muted)]"> · {r.display_name}</span> : null}</span> },
        { header: 'City', cell: r => r.city ?? '—' }, { header: 'Stadium', cell: r => r.stadium ?? '—' },
        { header: 'Founded', cell: r => r.founded_year ?? '—', className: 'tabular-nums' },
        { header: 'Logo', cell: r => (r.logo_url ? 'Yes' : <span className="text-amber-600">Missing</span>) },
      ]} />
  );
}
