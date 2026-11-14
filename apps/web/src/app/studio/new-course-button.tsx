'use client';
import { Loader2, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ClientApiError, clientApi } from '@/lib/client-api';

export function NewCourseButton({ categories }: { categories: { id: string; nameEn: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog>
      <DialogTrigger asChild><Button><Plus className="h-4 w-4" /> New course</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle>Create a course</DialogTitle>
        <DialogDescription>You can change everything later. Courses stay private until an admin approves them.</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              const c = await clientApi<{ id: string }>('/instructor/courses', {
                method: 'POST',
                json: { title: f.get('title'), categoryId: f.get('categoryId') || undefined, level: f.get('level'), language: f.get('language') },
              });
              router.push(`/studio/courses/${c.id}`);
            } catch (err) {
              toast.error(err instanceof ClientApiError ? err.message : 'Could not create the course');
              setBusy(false);
            }
          }}
        >
          <div className="space-y-2"><Label htmlFor="title">Working title</Label><Input id="title" name="title" required minLength={5} maxLength={120} placeholder="e.g. Excel for Accountants" /></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-3"><Label htmlFor="categoryId">Category</Label><Select id="categoryId" name="categoryId">{categories.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}</Select></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="level">Level</Label><Select id="level" name="level" defaultValue="BEGINNER"><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option><option value="ALL_LEVELS">All levels</option></Select></div>
            <div className="space-y-2"><Label htmlFor="language">Language</Label><Select id="language" name="language"><option value="EN">English</option><option value="MY">Myanmar</option></Select></div>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Create course</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
