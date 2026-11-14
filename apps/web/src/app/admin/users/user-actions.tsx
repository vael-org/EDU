'use client';
import { MoreHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { UserDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ClientApiError, clientApi } from '@/lib/client-api';

export function UserActions({ user }: { user: UserDto & { status: string } }) {
  const router = useRouter();
  const run = async (path: string, json?: unknown, msg = 'Done') => {
    try {
      await clientApi(`/admin/users/${user.id}/${path}`, { method: 'POST', json });
      toast.success(msg);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Failed');
    }
  };
  const withReason = (path: string, extra: Record<string, unknown> = {}, msg?: string) => {
    const reason = prompt('Reason (recorded in the audit log)');
    if (reason && reason.trim().length >= 3) void run(path, { reason, ...extra }, msg);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${user.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent>
        {user.instructorStatus === 'PENDING' && (
          <>
            <DropdownMenuItem onSelect={() => run('instructor/approve', undefined, 'Instructor approved')}>Approve instructor</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => withReason('instructor/reject', {}, 'Application rejected')}>Reject application</DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {(['LEARNER', 'INSTRUCTOR', 'ADMIN'] as const).filter((r) => r !== user.role).map((r) => (
          <DropdownMenuItem key={r} onSelect={() => run('role', { role: r }, `Role changed to ${r}`)}>Make {r.toLowerCase()}</DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={() => run('reset-password', undefined, 'Password reset code sent')}>Reset password</DropdownMenuItem>
        <DropdownMenuSeparator />
        {user.status === 'ACTIVE' ? (
          <>
            <DropdownMenuItem onSelect={() => withReason('suspend', { until: new Date(Date.now() + 7 * 86_400_000).toISOString() }, 'Suspended for 7 days')}>Suspend 7 days</DropdownMenuItem>
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => withReason('ban', {}, 'User banned')}>Ban</DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onSelect={() => run('restore', undefined, 'User restored')}>Restore</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
