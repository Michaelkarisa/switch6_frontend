'use client';

import { AdminResourcePage } from '@/components/admin/resource-page';
import { useRoleGuard } from '@/lib/auth';
import { ROLES } from '@/lib/api';

export default function AdminReferees() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  return (
    <AdminResourcePage resource="referees" title="Referees" intro="Every referee that can be assigned to a match."
      searchPlaceholder="Search referees by name or nationality" nameOf={r => r.name}
      columns={[
        { header: 'Referee', cell: r => <span className="text-[color:var(--text)]">{r.name}</span> },
        { header: 'Nationality', cell: r => r.nationality ?? '—' }, { header: 'Phone', cell: r => r.phone ?? '—' },
      ]} />
  );
}
