import Link from 'next/link';
import type { Paginated, UserDto } from '@edu/shared';
import { StatusBadge } from '@/components/status-badge';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { getMe } from '@/lib/me';
import { UserActions } from './user-actions';

export const metadata = { title: 'Users · Admin' };
type Row = UserDto & { status: string; suspendedUntil: string | null; lastLoginAt: string | null };

export default async function AdminUsers({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const me = await getMe();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const qs = new URLSearchParams({ page: String(page), pageSize: '20' });
  for (const k of ['q', 'role', 'status'] as const) if (searchParams[k]) qs.set(k, searchParams[k]!);
  const data = await api<Paginated<Row>>(`/admin/users?${qs}`);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const pageHref = (p: number) => `?${new URLSearchParams({ ...Object.fromEntries(qs), page: String(p) })}`;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Users</h1>
      <form className="flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={searchParams.q} placeholder="Search name, email or phone" className="max-w-xs" />
        <Select name="role" defaultValue={searchParams.role ?? ''} className="w-40"><option value="">All roles</option><option>LEARNER</option><option>INSTRUCTOR</option><option>ADMIN</option></Select>
        <Select name="status" defaultValue={searchParams.status ?? ''} className="w-40"><option value="">All statuses</option><option>ACTIVE</option><option>SUSPENDED</option><option>BANNED</option><option>DELETED</option></Select>
        <Button type="submit" variant="secondary">Filter</Button>
      </form>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3 font-medium">User</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Joined</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr></thead>
          <tbody className="divide-y">
            {data.items.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3"><Avatar name={u.name} src={u.avatarUrl} className="h-8 w-8" /><div><p className="font-medium">{u.name}</p><p className="text-xs text-muted-foreground">{u.email ?? u.phone ?? '—'}</p></div></div>
                </td>
                <td className="px-4 py-3"><Badge variant="outline">{u.role}</Badge>{u.instructorStatus === 'PENDING' && <span className="ml-2 text-xs font-medium text-primary">Applied to teach</span>}</td>
                <td className="px-4 py-3"><StatusBadge status={u.status} />{u.suspendedUntil && <span className="ml-1 text-xs text-muted-foreground">until {formatDate(u.suspendedUntil)}</span>}</td>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(u.createdAt)}</td>
                <td className="px-4 py-3 text-right">{u.id !== me.id && u.status !== 'DELETED' && <UserActions user={u} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Page {page} of {pages} · {data.total} users</span>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline" className={page <= 1 ? 'pointer-events-none opacity-50' : ''}><Link href={pageHref(page - 1)}>Previous</Link></Button>
          <Button asChild size="sm" variant="outline" className={page >= pages ? 'pointer-events-none opacity-50' : ''}><Link href={pageHref(page + 1)}>Next</Link></Button>
        </div>
      </div>
    </div>
  );
}
