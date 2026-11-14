'use client';
import { AlertTriangle, ArrowLeft, Eye, Loader2, Lock, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClientApiError, clientApi } from '@/lib/client-api';
import type { EditorCourse } from '../../types';
import { CurriculumEditor } from './curriculum-editor';
import { DetailsForm, PricingForm } from './details-form';
import { StudentsTab } from './students-tab';

export type Mutate = (path: string, method: string, json?: unknown, body?: FormData) => Promise<boolean>;

export function Builder({ initial, categories }: { initial: EditorCourse; categories: { id: string; nameEn: string }[] }) {
  const [course, setCourse] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[] | null>(null);
  const locked = course.status === 'PENDING_REVIEW';

  /** Every builder mutation returns the full course, so the UI never drifts from the server. */
  const mutate: Mutate = async (path, method, json, body) => {
    setSaving(true);
    try {
      setCourse(await clientApi<EditorCourse>(path, { method, json, body }));
      return true;
    } catch (e) {
      if (e instanceof ClientApiError && e.code === 'COURSE_NOT_READY') setProblems((e.details as { problems: string[] }).problems);
      else toast.error(e instanceof ClientApiError ? e.message : 'Something went wrong');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/studio/courses" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All courses</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3"><h1 className="truncate text-2xl font-bold tracking-tight">{course.title}</h1><StatusBadge status={course.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">{course.lessonCount} lessons · {Math.round(course.totalDurationSec / 60)} min {saving && <span className="ml-2 inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Saving…</span>}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link href={`/courses/${course.slug}`} target="_blank"><Eye className="h-4 w-4" /> Preview</Link></Button>
          {['DRAFT', 'REJECTED', 'UNPUBLISHED'].includes(course.status) && (
            <Button onClick={async () => { if (await mutate(`/instructor/courses/${course.id}/submit`, 'POST')) toast.success('Submitted for review. We will notify you when it is approved.'); }} disabled={saving}>
              <Send className="h-4 w-4" /> Submit for review
            </Button>
          )}
        </div>
      </div>

      {course.status === 'REJECTED' && course.rejectionReason && (
        <div className="flex gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100">
          <AlertTriangle className="h-5 w-5 shrink-0" /><div><p className="font-semibold">Changes requested by the reviewer</p><p>{course.rejectionReason}</p></div>
        </div>
      )}
      {locked && (
        <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <Lock className="h-5 w-5 shrink-0" /> This course is waiting for review and is read-only until a decision is made.
        </div>
      )}

      <Tabs defaultValue="curriculum">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="pricing">Pricing</TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
        </TabsList>
        <TabsContent value="curriculum"><CurriculumEditor course={course} setCourse={setCourse} mutate={mutate} locked={locked} /></TabsContent>
        <TabsContent value="details"><DetailsForm course={course} categories={categories} mutate={mutate} locked={locked} /></TabsContent>
        <TabsContent value="pricing"><PricingForm course={course} mutate={mutate} locked={locked} /></TabsContent>
        <TabsContent value="students"><StudentsTab courseId={course.id} /></TabsContent>
      </Tabs>

      <Dialog open={!!problems} onOpenChange={(o) => !o && setProblems(null)}>
        <DialogContent>
          <DialogTitle>Almost there</DialogTitle>
          <DialogDescription>Fix these before submitting for review:</DialogDescription>
          <ul className="space-y-2 text-sm">{problems?.map((p) => <li key={p} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> {p}</li>)}</ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
