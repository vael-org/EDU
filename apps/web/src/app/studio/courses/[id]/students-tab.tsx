'use client';
import { useEffect, useState } from 'react';
import { MessageButton } from '@/components/message-instructor-button';
import { ReportButton } from '@/components/report-button';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { clientApi } from '@/lib/client-api';
import { formatDate } from '@/lib/format';

interface Student { id: string; name: string; avatarUrl: string | null; contact: string | null; progressPercent: number; paid: boolean; enrolledAt: string; completedAt: string | null }

export function StudentsTab({ courseId }: { courseId: string }) {
  const [rows, setRows] = useState<Student[] | null>(null);
  useEffect(() => { void clientApi<Student[]>(`/instructor/courses/${courseId}/students`).then(setRows).catch(() => setRows([])); }, [courseId]);
  if (!rows) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No students yet.</p>;
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-secondary/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Student</th><th className="px-4 py-3 font-medium">Enrolled</th><th className="w-56 px-4 py-3 font-medium">Progress</th><th className="px-4 py-3" /></tr></thead>
        <tbody className="divide-y">
          {rows.map((s) => (
            <tr key={s.id}>
              <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar name={s.name} src={s.avatarUrl} className="h-8 w-8" /><div><p className="font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{s.contact}</p></div></div></td>
              <td className="px-4 py-3 text-muted-foreground">{formatDate(s.enrolledAt)}</td>
              <td className="px-4 py-3"><div className="flex items-center gap-3"><Progress value={s.progressPercent} /><span className="w-10 text-right text-xs tabular-nums">{s.progressPercent}%</span></div></td>
              <td className="px-4 py-3"><div className="flex justify-end gap-1">{s.paid && <MessageButton learnerId={s.id} size="sm" variant="outline" label="Message" />}<ReportButton targetType="USER" targetId={s.id} iconOnly /></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
