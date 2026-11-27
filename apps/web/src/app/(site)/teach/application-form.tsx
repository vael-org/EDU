'use client';
import { Check, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  APPLICATION_FIELDS,
  APPLICATION_STEPS,
  type ApplicationDraft,
  type ApplicationFileDto,
  type ApplicationFileKind,
  type ApplicationRequirement,
  BIO_MIN_WORDS,
  bioHasContactOrPrice,
  FILE_LIMITS,
  fieldLabel,
  missingForSubmit,
  type MyApplicationDto,
  wordCount,
} from '@edu/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { cn } from '@/lib/utils';

const AGREEMENTS: Record<string, string> = { acceptTerms: 'Instructor terms', acceptPrivacy: 'Privacy agreement', confirmTrue: 'Information is true' };
const requirementLabel = (r: ApplicationRequirement) => AGREEMENTS[r] ?? fieldLabel(r);
const stepOf = (r: ApplicationRequirement) => (r in AGREEMENTS ? 6 : (APPLICATION_FIELDS.find((x) => x.key === r)?.step ?? 6));
const fileUrl = (f: ApplicationFileDto) => (f.url.startsWith('http') ? f.url : `/api/v1${f.url}`);
const errorText = (e: unknown) => {
  if (!(e instanceof ClientApiError)) return 'Something went wrong. Try again.';
  const fields = (e.details as { fields?: { path: string; message: string }[] } | undefined)?.fields;
  return fields?.length ? fields.map((x) => `${fieldLabel(x.path.split('.')[0]!)}: ${x.message}`).join(' · ') : e.message;
};

export function ApplicationForm({ initial, categories, accountEmail }: { initial: MyApplicationDto; categories: { id: string; name: string }[]; accountEmail: string | null }) {
  const router = useRouter();
  const [app, setApp] = useState(initial);
  const [data, setData] = useState<ApplicationDraft>({ email: accountEmail ?? '', country: 'NL', teachLanguage: 'NL_EN', trader: 'BUSINESS', portfolioMode: 'LINK', sampleMode: 'LINK', ...initial.application });
  const [step, setStep] = useState(0);
  // Steps open in order (1, then 2, then 3…): the furthest step reached so far. A sent-back or rejected
  // application has been through every step already, so all are open.
  const [maxStep, setMaxStep] = useState(() => {
    if (initial.status === 'CHANGES_REQUESTED' || initial.status === 'REJECTED') return APPLICATION_STEPS.length - 1;
    const firstMissing = Math.min(...initial.missing.map(stepOf), APPLICATION_STEPS.length - 1);
    return Number.isFinite(firstMissing) ? firstMissing : 0;
  });
  const [stepError, setStepError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const comments = app.comments ?? {};

  // Leaving with unsaved typing (back, closing the tab, a link) asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof ApplicationDraft>(k: K, v: ApplicationDraft[K]) => {
    setData((d) => ({ ...d, [k]: v }));
    setDirty(true);
    setStepError('');
  };
  /** What this step still needs (same rule as the submit check, limited to the step's own fields). */
  const missingInStep = (s: number) => missingForSubmit(data, app.files).filter((r) => stepOf(r) === s && !(r in AGREEMENTS));

  const save = async () => {
    if (!dirty) return true;
    setBusy('save');
    try {
      const res = await clientApi<MyApplicationDto>('/me/instructor-application', { method: 'PUT', json: data });
      setApp(res);
      setDirty(false);
      setSavedAt(new Date());
      return true;
    } catch (e) {
      toast.error(errorText(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const go = async (to: number) => {
    if (to > maxStep) return;
    if (await save()) {
      setStep(to);
      setStepError('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  /** "Save and continue": the step's required fields first, then the next step opens. */
  const next = async () => {
    const need = missingInStep(step);
    if (need.length) {
      setStepError(`Please add: ${need.map((r) => requirementLabel(r).toLowerCase()).join(', ')}.`);
      return;
    }
    if (!(await save())) return;
    const to = step + 1;
    setMaxStep((m) => Math.max(m, to));
    setStep(to);
    setStepError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const refresh = async () => setApp(await clientApi<MyApplicationDto>('/me/instructor-application'));
  const submit = async () => {
    if (!(await save())) return;
    setBusy('submit');
    try {
      await clientApi<MyApplicationDto>('/me/instructor-application/submit', { method: 'POST' });
      router.push('/teach/status');
    } catch (e) {
      toast.error(errorText(e));
      await refresh().catch(() => undefined);
      setBusy(null);
    }
  };

  const missingByStep = new Set(app.missing.map(stepOf));
  const commentedSteps = new Set(Object.keys(comments).filter((k) => k !== '_general').map((k) => APPLICATION_FIELDS.find((x) => x.key === k)?.step ?? 6));
  const field = (k: keyof ApplicationDraft | ApplicationRequirement) => ({ comment: comments[k as string] });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Instructor application</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Save as you go and come back any time. Fields marked <Tag v="public" /> become your portfolio after the EDU team approves you. Fields marked <Tag v="private" /> are only for the review and never shown to learners.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          {app.status && <Link href="/teach/status" className="text-primary hover:underline">Application status</Link>}
          <span aria-live="polite">{busy === 'save' ? 'Saving…' : dirty ? 'Unsaved changes' : savedAt ? `Draft saved ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : app.status ? 'Draft saved' : 'Not saved yet'}</span>
          <Button variant="outline" size="sm" onClick={() => void save()} disabled={!dirty || !!busy}>Save draft</Button>
        </div>
      </div>

      {app.status === 'CHANGES_REQUESTED' && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-semibold">The EDU team asked for changes.</p>
          <p>Look for the comments at the fields below (steps marked with a dot), fix them and submit again.</p>
          {comments._general && <p className="mt-2">“{comments._general}”</p>}
        </div>
      )}
      {app.status === 'REJECTED' && (
        <div role="status" className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
          <p className="font-semibold">Your previous application was not approved.</p>
          {app.rejectionReason && <p>Reason: {app.rejectionReason}</p>}
          <p className="mt-1">You can change it and apply again. Applications that aren't approved are deleted after 4 weeks.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        <nav aria-label="Application steps" className="flex gap-1 overflow-x-auto lg:flex-col">
          {APPLICATION_STEPS.map((label, i) => {
            const locked = i > maxStep;
            const done = i < maxStep && i !== step && !missingByStep.has(i);
            return (
              <button
                key={label}
                type="button"
                onClick={() => void go(i)}
                disabled={locked || !!busy}
                aria-current={i === step ? 'step' : undefined}
                className={cn(
                  'flex min-h-11 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-left text-sm',
                  i === step ? 'bg-accent font-semibold' : locked ? 'cursor-not-allowed text-muted-foreground' : 'hover:bg-secondary',
                )}
              >
                <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold', i === step || done ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground')}>
                  {done ? <Check className="h-3.5 w-3.5" aria-label="complete" /> : i + 1}
                </span>
                <span>{label}</span>
                {commentedSteps.has(i) && <span className="ml-auto h-2 w-2 rounded-full bg-amber-500" aria-label="has comments" />}
              </button>
            );
          })}
        </nav>

        <Card className="space-y-6 overflow-hidden p-5 sm:p-6">
          <div className="-mx-5 -mt-5 h-1 bg-secondary sm:-mx-6 sm:-mt-6" role="progressbar" aria-label="Application progress" aria-valuemin={1} aria-valuemax={APPLICATION_STEPS.length} aria-valuenow={step + 1}>
            <div className="h-full bg-primary transition-all" style={{ width: `${Math.round(((step + 1) / APPLICATION_STEPS.length) * 100)}%` }} />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">{step + 1}. {APPLICATION_STEPS[step]}</h2>
            <span className="shrink-0 text-xs text-muted-foreground">Step {step + 1} of {APPLICATION_STEPS.length}</span>
          </div>

          {step === 0 && (
            <Grid>
              <F label="Legal first name *" id="fn" v="private" {...field('firstName')}><Input id="fn" autoComplete="given-name" value={data.firstName ?? ''} onChange={(e) => set('firstName', e.target.value)} /></F>
              <F label="Legal last name *" id="ln" v="private" {...field('lastName')}><Input id="ln" autoComplete="family-name" value={data.lastName ?? ''} onChange={(e) => set('lastName', e.target.value)} /></F>
              <F label="Email *" id="em" v="private" {...field('email')}><Input id="em" type="email" autoComplete="email" value={data.email ?? ''} onChange={(e) => set('email', e.target.value)} /></F>
              <F label="Phone" id="tel" v="private" {...field('phone')}><Input id="tel" type="tel" autoComplete="tel" value={data.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></F>
              <F label="Country *" id="cty" v="private" {...field('country')}>
                <Select id="cty" value={data.country ?? ''} onChange={(e) => set('country', e.target.value as ApplicationDraft['country'])}>
                  <option value="NL">Netherlands</option><option value="BE">Belgium</option><option value="DE">Germany</option><option value="OTHER_EU">Other EU country</option><option value="NON_EU">Outside the EU</option>
                </Select>
              </F>
              <F label="City" id="city" v="private" {...field('city')}><Input id="city" autoComplete="address-level2" value={data.city ?? ''} onChange={(e) => set('city', e.target.value)} /></F>
            </Grid>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <Grid>
                <F label="Display name *" id="dn" v="public" hint="Can differ from your legal name" {...field('displayName')}><Input id="dn" value={data.displayName ?? ''} onChange={(e) => set('displayName', e.target.value)} /></F>
                <F label="Profile photo *" id="photo" v="public" hint={`Your face, well lit. ${FILE_LIMITS.PHOTO.types}, max 5 MB.`} {...field('photo')}>
                  <Files kind="PHOTO" files={app.files} onChange={refresh} busy={busy} setBusy={setBusy} accept="image/jpeg,image/png,image/webp" />
                </F>
              </Grid>
              <F label="Headline *" id="hl" v="public" hint={`${(data.headline ?? '').length}/80 · e.g. UX designer teaching Figma for beginners`} {...field('headline')}>
                <Input id="hl" maxLength={80} value={data.headline ?? ''} onChange={(e) => set('headline', e.target.value)} />
              </F>
              <F
                label="Bio *"
                id="bio"
                v="public"
                hint={`${wordCount(data.bio)} words · minimum ${BIO_MIN_WORDS} · no prices, contact details or links${bioHasContactOrPrice(data.bio) ? ' · remove the price, contact detail or link' : ''}`}
                {...field('bio')}
              >
                <Textarea id="bio" rows={7} value={data.bio ?? ''} onChange={(e) => set('bio', e.target.value)} placeholder="Who you are, your experience, and what learners will gain from your courses" />
              </F>
              <fieldset>
                <legend className="text-sm font-medium">Languages you speak <Tag v="public" /></legend>
                <div className="mt-2 flex flex-wrap gap-4">
                  {(['NL', 'EN', 'OTHER'] as const).map((l) => (
                    <label key={l} className="flex min-h-11 items-center gap-2 text-sm">
                      <input type="checkbox" className="h-4 w-4" checked={(data.languages ?? []).includes(l)} onChange={(e) => set('languages', e.target.checked ? [...(data.languages ?? []), l] : (data.languages ?? []).filter((x) => x !== l))} />
                      {{ NL: 'Dutch', EN: 'English', OTHER: 'Other' }[l]}
                    </label>
                  ))}
                </div>
                <Comment text={comments.languages} />
              </fieldset>
              <Grid>
                <F label="Website" id="web" v="public" {...field('website')}><Input id="web" type="url" placeholder="https://" value={data.website ?? ''} onChange={(e) => set('website', e.target.value)} /></F>
                <F label="LinkedIn" id="li" v="public" {...field('linkedin')}><Input id="li" type="url" placeholder="https://linkedin.com/in/…" value={data.linkedin ?? ''} onChange={(e) => set('linkedin', e.target.value)} /></F>
              </Grid>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Portfolio <Tag v="public" /> <span className="font-normal text-muted-foreground">— choose one</span></legend>
                <Choice name="pm" value={data.portfolioMode ?? 'LINK'} onChange={(v) => set('portfolioMode', v as 'LINK' | 'FILE')} options={[['LINK', 'Links to my work'], ['FILE', 'Upload a portfolio file']]} />
                {(data.portfolioMode ?? 'LINK') === 'LINK' ? (
                  <LinesInput id="pf" label="One link per line (Behance, GitHub, YouTube…), up to 8" value={data.portfolioLinks ?? []} onChange={(v) => set('portfolioLinks', v)} />
                ) : (
                  <Files kind="PORTFOLIO" files={app.files} onChange={refresh} busy={busy} setBusy={setBusy} accept="application/pdf,image/jpeg,image/png,image/webp" hint={`${FILE_LIMITS.PORTFOLIO.types}, max 20 MB`} />
                )}
                <Comment text={comments.portfolio} />
              </fieldset>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <Grid>
                <F label="Years of professional experience *" id="yrs" v="public" {...field('years')}>
                  <Input id="yrs" type="number" inputMode="numeric" min={0} max={70} value={data.years ?? ''} onChange={(e) => set('years', e.target.value === '' ? null : Math.max(0, Math.min(70, Math.round(Number(e.target.value)))))} />
                </F>
                <F label="Current role and organisation" id="cur" v="public" {...field('currentRole')}><Input id="cur" placeholder="e.g. Senior designer at a studio" value={data.currentRole ?? ''} onChange={(e) => set('currentRole', e.target.value)} /></F>
              </Grid>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Work experience <Tag v="public" /></legend>
                {(data.experience ?? []).map((x, i) => (
                  <div key={i} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_1fr_140px_auto] sm:items-end">
                    {(['role', 'organisation', 'period'] as const).map((k) => (
                      <div key={k} className="space-y-1">
                        <Label htmlFor={`x${i}${k}`}>{{ role: 'Role', organisation: 'Organisation', period: 'Period' }[k]}</Label>
                        <Input id={`x${i}${k}`} placeholder={k === 'period' ? '2019 – now' : undefined} value={x[k]} onChange={(e) => set('experience', (data.experience ?? []).map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)))} />
                      </div>
                    ))}
                    <Button type="button" variant="ghost" size="sm" aria-label={`Remove experience ${i + 1}`} onClick={() => set('experience', (data.experience ?? []).filter((_, j) => j !== i))}>Remove</Button>
                  </div>
                ))}
                {(data.experience ?? []).length < 10 && (
                  <Button type="button" variant="outline" size="sm" onClick={() => set('experience', [...(data.experience ?? []), { role: '', organisation: '', period: '' }])}>+ Add experience</Button>
                )}
                <Comment text={comments.experience} />
              </fieldset>
              <Grid>
                <F label="Highest degree or training" id="deg" v="public" {...field('degree')}><Input id="deg" value={data.degree ?? ''} onChange={(e) => set('degree', e.target.value)} /></F>
                <F label="Institution" id="ins" v="public" {...field('institution')}><Input id="ins" value={data.institution ?? ''} onChange={(e) => set('institution', e.target.value)} /></F>
              </Grid>
              <F label="Certifications" id="cer" v="public" hint="One per line. Upload proof in step 5." {...field('certifications')}><Textarea id="cer" rows={3} value={data.certifications ?? ''} onChange={(e) => set('certifications', e.target.value)} /></F>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <Grid>
                <F label="Main category *" id="cat" v="public" {...field('categoryId')}>
                  <Select id="cat" value={data.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value)}>
                    <option value="">Choose…</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </F>
                <F label="Teaching language *" id="tl" v="public" {...field('teachLanguage')}>
                  <Select id="tl" value={data.teachLanguage ?? 'NL_EN'} onChange={(e) => set('teachLanguage', e.target.value as ApplicationDraft['teachLanguage'])}>
                    <option value="NL">Dutch</option><option value="EN">English</option><option value="NL_EN">Dutch and English</option>
                  </Select>
                </F>
              </Grid>
              <F label="Areas of expertise *" id="ex" v="public" hint="Comma separated, e.g. Figma, UX research, Prototyping" {...field('expertise')}>
                <ListInput id="ex" value={data.expertise ?? []} onChange={(v) => set('expertise', v)} />
              </F>
              <fieldset>
                <legend className="text-sm font-medium">Teaching experience <Tag v="private" /></legend>
                <Choice name="lvl" value={data.teachingLevel ?? ''} onChange={(v) => set('teachingLevel', v as ApplicationDraft['teachingLevel'])} options={[['NONE', 'No teaching yet'], ['SOME', 'Some teaching'], ['PROFESSIONAL', 'Professional teacher']]} />
                <Comment text={comments.teachingLevel} />
              </fieldset>
              <F label="First course title *" id="ct" v="private" {...field('courseTitle')}><Input id="ct" value={data.courseTitle ?? ''} onChange={(e) => set('courseTitle', e.target.value)} /></F>
              <F label="Course outline and who it is for" id="cd" v="private" {...field('courseOutline')}><Textarea id="cd" rows={4} value={data.courseOutline ?? ''} onChange={(e) => set('courseOutline', e.target.value)} /></F>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Sample lesson * <Tag v="private" /> <span className="font-normal text-muted-foreground">— 3–5 minutes teaching one concept; choose one</span></legend>
                <Choice name="sm" value={data.sampleMode ?? 'LINK'} onChange={(v) => set('sampleMode', v as 'LINK' | 'UPLOAD')} options={[['LINK', 'Video link'], ['UPLOAD', 'Upload a video']]} />
                {(data.sampleMode ?? 'LINK') === 'LINK' ? (
                  <div className="space-y-1">
                    <Label htmlFor="sv">Link to your sample video</Label>
                    <Input id="sv" type="url" placeholder="Unlisted YouTube, Vimeo or a cloud link" value={data.sampleLink ?? ''} onChange={(e) => set('sampleLink', e.target.value)} />
                  </div>
                ) : (
                  <Files kind="SAMPLE_VIDEO" files={app.files} onChange={refresh} busy={busy} setBusy={setBusy} accept="video/mp4,video/webm,video/quicktime" hint={`${FILE_LIMITS.SAMPLE_VIDEO.types}, max 100 MB`} />
                )}
                <Comment text={comments.sample} />
              </fieldset>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <p className="text-sm text-muted-foreground">For the review only <Tag v="private" />. Files are deleted if your application isn't approved.</p>
              <F label="CV (PDF) *" id="cv" v="private" {...field('cv')}>
                <Files kind="CV" files={app.files} onChange={refresh} busy={busy} setBusy={setBusy} accept="application/pdf" hint="PDF, max 10 MB" />
              </F>
              <F label="Certificates" id="cf" v="private" {...field('certificateFiles')}>
                <Files kind="CERTIFICATE" files={app.files} onChange={refresh} busy={busy} setBusy={setBusy} accept="application/pdf,image/jpeg,image/png,image/webp" hint={`${FILE_LIMITS.CERTIFICATE.types}, max 10 MB each, up to 5`} />
              </F>
              <p className="rounded-md bg-secondary p-3 text-sm">Identity document and bank details are <strong>not</strong> asked here. They are needed later, for payouts.</p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <fieldset>
                <legend className="text-sm font-medium">I teach as * <Tag v="private" /></legend>
                <Choice name="tr" value={data.trader ?? 'BUSINESS'} onChange={(v) => set('trader', v as ApplicationDraft['trader'])} options={[['BUSINESS', 'Business (KvK registered)'], ['PRIVATE', 'Private individual']]} />
                <Comment text={comments.trader} />
              </fieldset>
              {(data.trader ?? 'BUSINESS') === 'BUSINESS' && (
                <Grid>
                  <F label="Business name" id="bn" v="private" {...field('businessName')}><Input id="bn" value={data.businessName ?? ''} onChange={(e) => set('businessName', e.target.value)} /></F>
                  <F label="KvK number" id="kvk" v="private" hint="8 digits" {...field('kvk')}><Input id="kvk" inputMode="numeric" maxLength={8} value={data.kvk ?? ''} onChange={(e) => set('kvk', e.target.value.replace(/\D/g, ''))} /></F>
                  <F label="VAT number" id="vat" v="private" {...field('vat')}><Input id="vat" placeholder="NL…B01" value={data.vat ?? ''} onChange={(e) => set('vat', e.target.value)} /></F>
                  <label className="flex min-h-11 items-center gap-2 self-end text-sm"><input type="checkbox" className="h-4 w-4" checked={!!data.kor} onChange={(e) => set('kor', e.target.checked)} /> I use the small business scheme (KOR)</label>
                </Grid>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <Summary title="Public after approval" rows={APPLICATION_FIELDS.filter((x) => x.visibility === 'public')} data={data} files={app.files} categories={categories} />
                <Summary title="Private · EDU team only" rows={APPLICATION_FIELDS.filter((x) => x.visibility === 'private')} data={data} files={app.files} categories={categories} />
              </div>
              <div className="space-y-2">
                {([
                  ['acceptTerms', <>I accept the instructor terms, including the 30% platform commission.</>],
                  ['acceptPrivacy', <>EDU may publish my <strong>public</strong> fields after approval and use my private details only for this review. If I am not approved, my application is deleted after 4 weeks.</>],
                  ['confirmTrue', <>The information I gave is true and the work samples are my own.</>],
                ] as const).map(([k, text]) => (
                  <label key={k} className="flex gap-3 rounded-md border p-3 text-sm">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={!!data[k]} onChange={(e) => set(k, e.target.checked)} />
                    <span>{text}</span>
                  </label>
                ))}
              </div>
              {app.missing.length > 0 && (
                <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  <p className="font-medium">Still missing before you can submit:</p>
                  <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    {app.missing.map((m) => <li key={m}><button type="button" className="underline" onClick={() => void go(stepOf(m))}>{requirementLabel(m)}</button></li>)}
                  </ul>
                </div>
              )}
              {app.submitsLeftToday === 0 && <p className="text-sm text-destructive">You have submitted 3 times today. You can submit again tomorrow.</p>}
            </div>
          )}

          {stepError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{stepError}</p>}
          <div className="flex justify-between gap-3 border-t pt-5">
            <Button type="button" variant="outline" disabled={step === 0 || !!busy} onClick={() => void go(step - 1)}>Back</Button>
            {step < 6 ? (
              <Button type="button" disabled={!!busy} onClick={() => void next()}>Save and continue</Button>
            ) : (
              <Button type="button" disabled={!!busy || (app.missing.length > 0 && !dirty) || app.submitsLeftToday === 0} onClick={() => void submit()}>
                {busy === 'submit' && <Loader2 className="h-4 w-4 animate-spin" />}Submit application
              </Button>
            )}
          </div>
        </Card>

        <aside aria-label="Portfolio preview" className="lg:sticky lg:top-20 lg:self-start">
          <Card className="space-y-3 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Live preview · public portfolio</p>
            <div className="flex items-center gap-3">
              <Avatar name={data.displayName || '?'} src={(() => { const ph = app.files.find((f) => f.kind === 'PHOTO'); return ph ? fileUrl(ph) : null; })()} className="h-14 w-14" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{data.displayName || 'Your display name'}</p>
                <p className="text-sm text-muted-foreground">{data.headline || 'Your headline'}</p>
              </div>
            </div>
            {!!data.expertise?.length && <div className="flex flex-wrap gap-1.5">{data.expertise.map((x) => <Badge key={x} variant="secondary">{x}</Badge>)}</div>}
            <p className="text-xs text-muted-foreground">
              {[categories.find((c) => c.id === data.categoryId)?.name, data.years != null ? `${data.years} years experience` : null].filter(Boolean).join(' · ')}
            </p>
            <p className="line-clamp-6 text-sm">{data.bio || 'Your bio appears here.'}</p>
            <p className="border-t pt-3 text-xs text-muted-foreground">The EDU team may polish wording before publishing; you'll see any change on your portfolio page.</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Tag({ v }: { v: 'public' | 'private' }) {
  return <span className={cn('ml-1 inline-flex rounded px-1.5 py-0.5 align-middle text-[11px] font-semibold uppercase', v === 'public' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300')}>{v}</span>;
}

function Comment({ text }: { text?: string }) {
  if (!text) return null;
  return <p role="note" className="mt-2 rounded-md border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"><span className="font-semibold">EDU team:</span> {text}</p>;
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 sm:grid-cols-2">{children}</div>;
}

function F({ label, id, v, hint, comment, children }: { label: string; id: string; v: 'public' | 'private'; hint?: string; comment?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}<Tag v={v} /></Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <Comment text={comment} />
    </div>
  );
}

function Choice({ name, value, onChange, options }: { name: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
      {options.map(([v, label]) => (
        <label key={v} className="flex min-h-11 items-center gap-2 text-sm">
          <input type="radio" name={name} className="h-4 w-4" checked={value === v} onChange={() => onChange(v)} /> {label}
        </label>
      ))}
    </div>
  );
}

/** Comma-separated tags; parsed when the field loses focus so typing a comma isn't eaten. */
function ListInput({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return <Input id={id} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => onChange([...new Set(text.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 15))} />;
}

function LinesInput({ id, label, value, onChange }: { id: string; label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join('\n'));
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} rows={3} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => onChange(text.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8))} />
    </div>
  );
}

function Files({ kind, files, onChange, busy, setBusy, accept, hint }: {
  kind: ApplicationFileKind;
  files: ApplicationFileDto[];
  onChange: () => Promise<void>;
  busy: string | null;
  setBusy: (v: string | null) => void;
  accept: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const mine = files.filter((f) => f.kind === kind);
  const limit = FILE_LIMITS[kind];
  const upload = async (file: File) => {
    if (file.size > limit.maxBytes) return toast.error(`The file is larger than ${Math.round(limit.maxBytes / 1024 / 1024)} MB.`);
    setBusy(`file:${kind}`);
    try {
      const body = new FormData();
      body.append('file', file);
      await clientApi(`/me/instructor-application/files/${kind}`, { method: 'POST', body });
      await onChange();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };
  const remove = async (id: string) => {
    setBusy(`file:${kind}`);
    try {
      await clientApi(`/me/instructor-application/files/${id}`, { method: 'DELETE' });
      await onChange();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-2">
      {mine.map((f) => (
        <div key={f.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <a href={fileUrl(f)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-primary hover:underline">{f.name}</a>
          <span className="shrink-0 text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
          <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${f.name}`} disabled={!!busy} onClick={() => void remove(f.id)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      {(limit.maxCount === 1 || mine.length < limit.maxCount) && (
        <>
          <input ref={input} id={`file-${kind}`} type="file" accept={accept} className="sr-only" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
          <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => input.current?.click()}>
            {busy === `file:${kind}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {mine.length && limit.maxCount === 1 ? 'Replace file' : 'Upload file'}
          </Button>
        </>
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Summary({ title, rows, data, files, categories }: { title: string; rows: readonly { key: string; label: string }[]; data: ApplicationDraft; files: ApplicationFileDto[]; categories: { id: string; name: string }[] }) {
  const value = (k: string): string => {
    if (k === 'categoryId') return categories.find((c) => c.id === data.categoryId)?.name ?? '';
    const fileKinds: Record<string, ApplicationFileKind> = { photo: 'PHOTO', cv: 'CV', certificateFiles: 'CERTIFICATE' };
    if (fileKinds[k]) return files.filter((f) => f.kind === fileKinds[k]).map((f) => f.name).join(', ');
    if (k === 'portfolio') return data.portfolioMode === 'FILE' ? files.filter((f) => f.kind === 'PORTFOLIO').map((f) => f.name).join(', ') : (data.portfolioLinks ?? []).join(', ');
    if (k === 'sample') return data.sampleMode === 'UPLOAD' ? files.filter((f) => f.kind === 'SAMPLE_VIDEO').map((f) => f.name).join(', ') : (data.sampleLink ?? '');
    if (k === 'bio') return data.bio ? `${wordCount(data.bio)} words` : '';
    if (k === 'experience') return (data.experience ?? []).filter((x) => x.role).map((x) => x.role).join(', ');
    const v = (data as Record<string, unknown>)[k];
    return Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v === null || v === undefined ? '' : String(v);
  };
  return (
    <div className="rounded-md border p-4">
      <p className="mb-2 text-sm font-semibold">{title}</p>
      <dl className="space-y-1.5 text-sm">
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-[130px_minmax(0,1fr)] gap-2">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="truncate">{value(r.key) || '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
