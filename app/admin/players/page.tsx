'use client';

import { AdminResourcePage } from '@/components/admin/resource-page';
import { useRoleGuard } from '@/lib/auth';
import { ROLES } from '@/lib/api';

export default function AdminPlayers() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  return (
    <AdminResourcePage resource="players" title="Players" intro="Every player and the club they play for."
      searchPlaceholder="Search players by name or nationality" nameOf={r => r.name}
      columns={[
        { header: 'Player', cell: r => <span className="text-[color:var(--text)]">{r.jersey_number != null ? `#${r.jersey_number} ` : ''}{r.name}</span> },
        { header: 'Club', cell: r => r.club?.name ?? '—' }, { header: 'Position', cell: r => r.position ?? '—' },
        { header: 'Nationality', cell: r => r.nationality ?? '—' },
        { header: 'Photo', cell: r => (r.profile_url ? 'Yes' : <span className="text-amber-600">Missing</span>) },
      ]} />
  );
}
