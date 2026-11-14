'use client';
import { ImageUp } from 'lucide-react';
import { toast } from 'sonner';
import { CourseCover } from '@/components/course-cover';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/format';
import type { EditorCourse } from '../../types';
import type { Mutate } from './builder';

const lines = (v: FormDataEntryValue | null) => String(v ?? '').split('\n').map((s) => s.trim()).filter(Boolean);

export function DetailsForm({ course, categories, mutate, locked }: { course: EditorCourse; categories: { id: string; nameEn: string }[]; mutate: Mutate; locked: boolean }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card className="p-6">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const ok = await mutate(`/instructor/courses/${course.id}`, 'PATCH', {
              title: f.get('title'),
              subtitle: String(f.get('subtitle') || '') || null,
              description: f.get('description'),
              categoryId: f.get('categoryId') || null,
              level: f.get('level'),
              language: f.get('language'),
              outcomes: lines(f.get('outcomes')),
              requirements: lines(f.get('requirements')),
            });
            if (ok) toast.success('Course details saved');
          }}
        >
          <fieldset disabled={locked} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="title">Title</Label><Input id="title" name="title" defaultValue={course.title} required minLength={5} maxLength={120} /></div>
            <div className="space-y-2"><Label htmlFor="subtitle">Subtitle</Label><Input id="subtitle" name="subtitle" defaultValue={course.subtitle ?? ''} maxLength={200} /></div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2"><Label htmlFor="categoryId">Category</Label><Select id="categoryId" name="categoryId" defaultValue={course.categoryId ?? ''}><option value="">Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}</Select></div>
              <div className="space-y-2"><Label htmlFor="level">Level</Label><Select id="level" name="level" defaultValue={course.level}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option><option value="ALL_LEVELS">All levels</option></Select></div>
              <div className="space-y-2"><Label htmlFor="language">Language</Label><Select id="language" name="language" defaultValue={course.language}><option value="EN">English</option><option value="MY">Myanmar</option></Select></div>
            </div>
            <div className="space-y-2"><Label htmlFor="description">Description (Markdown)</Label><Textarea id="description" name="description" defaultValue={course.description} className="min-h-[180px]" /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="outcomes">What learners will learn (one per line)</Label><Textarea id="outcomes" name="outcomes" defaultValue={course.outcomes.join('\n')} className="min-h-[120px]" /></div>
              <div className="space-y-2"><Label htmlFor="requirements">Requirements (one per line)</Label><Textarea id="requirements" name="requirements" defaultValue={course.requirements.join('\n')} className="min-h-[120px]" /></div>
            </div>
            <Button type="submit">Save details</Button>
          </fieldset>
        </form>
      </Card>
      <Card className="h-fit space-y-3 p-5">
        <p className="text-sm font-semibold">Course image</p>
        <div className="overflow-hidden rounded-lg"><CourseCover title={course.title} slug={course.slug} icon={course.category?.icon} src={course.thumbnailUrl} /></div>
        {!locked && (
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-secondary">
            <ImageUp className="h-4 w-4" /> Upload image (16:9)
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const body = new FormData();
              body.set('file', file);
              if (await mutate(`/instructor/courses/${course.id}/thumbnail`, 'POST', undefined, body)) toast.success('Image updated');
            }} />
          </label>
        )}
        <p className="text-xs text-muted-foreground">Without an image, a cover is generated from the category.</p>
      </Card>
    </div>
  );
}

export function PricingForm({ course, mutate, locked }: { course: EditorCourse; mutate: Mutate; locked: boolean }) {
  return (
    <Card className="max-w-xl p-6">
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const isFree = f.get('isFree') === 'on';
          const ok = await mutate(`/instructor/courses/${course.id}`, 'PATCH', {
            isFree,
            priceUsd: isFree ? 0 : Math.round(Number(f.get('usd') || 0) * 100),
            priceMmk: isFree ? 0 : Math.round(Number(f.get('mmk') || 0)),
          });
          if (ok) toast.success('Pricing saved');
        }}
      >
        <fieldset disabled={locked} className="space-y-5">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="isFree" defaultChecked={course.isFree} className="h-4 w-4" /> Free course</label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="usd">Price in US Dollars</Label><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span><Input id="usd" name="usd" type="number" step="0.01" min={0} defaultValue={(course.priceUsd / 100).toFixed(2)} className="pl-7" /></div></div>
            <div className="space-y-2"><Label htmlFor="mmk">Price in Myanmar Kyat</Label><div className="relative"><Input id="mmk" name="mmk" type="number" step="500" min={0} defaultValue={course.priceMmk} className="pr-10" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">Ks</span></div></div>
          </div>
          <p className="rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">
            You receive 70% of each sale (platform fee 30%). At the current price you earn {formatMoney(Math.floor(course.priceUsd * 0.7), 'USD')} or {formatMoney(Math.floor(course.priceMmk * 0.7), 'MMK')} per student.
          </p>
          <Button type="submit">Save pricing</Button>
        </fieldset>
      </form>
    </Card>
  );
}
