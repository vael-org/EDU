'use client';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { VideoPlayer } from '@/components/video-player';
import type { EditorLesson } from '../../types';
import type { Mutate } from './builder';

type Q = NonNullable<EditorLesson['quiz']>['questions'][number];
const blank = (): Q => ({ type: 'SINGLE_CHOICE', prompt: '', options: [{ text: '', isCorrect: true }, { text: '', isCorrect: false }] });

export function LessonEditor({ lesson, onClose, mutate, locked }: { lesson: EditorLesson; onClose: () => void; mutate: Mutate; locked: boolean }) {
  const [title, setTitle] = useState(lesson.title);
  const [isPreview, setPreview] = useState(lesson.isPreview);
  const [videoUrl, setVideoUrl] = useState(lesson.videoUrl ?? '');
  const [minutes, setMinutes] = useState(Math.round(lesson.durationSec / 60) || '');
  const [article, setArticle] = useState(lesson.articleBody ?? '');
  const [passing, setPassing] = useState(lesson.quiz?.passingScore ?? 70);
  const [questions, setQuestions] = useState<Q[]>(lesson.quiz?.questions.length ? lesson.quiz.questions : [blank()]);

  const save = async () => {
    const ok = await mutate(`/instructor/lessons/${lesson.id}`, 'PATCH', {
      title,
      isPreview,
      ...(lesson.type === 'VIDEO' && { videoUrl: videoUrl.trim() || null, durationSec: Number(minutes || 0) * 60 }),
      ...(lesson.type === 'ARTICLE' && { articleBody: article, durationSec: Math.max(60, Math.round(article.split(/\s+/).length / 200) * 60) }),
    });
    if (ok && lesson.type === 'QUIZ') {
      if (!(await mutate(`/instructor/lessons/${lesson.id}/quiz`, 'PUT', { passingScore: passing, questions }))) return;
    }
    if (ok) onClose();
  };

  const updateQ = (i: number, patch: Partial<Q>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Edit {lesson.type === 'VIDEO' ? 'video' : lesson.type === 'QUIZ' ? 'quiz' : 'article'}</DialogTitle>
        <DialogDescription>Changes are saved to the course when you press Save.</DialogDescription>
        <fieldset disabled={locked} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="lt">Title</Label><Input id="lt" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isPreview} onChange={(e) => setPreview(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> Free preview (visible on the course page to everyone)</label>

          {lesson.type === 'VIDEO' && (
            <>
              <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
                <div className="space-y-2"><Label htmlFor="vu">Video URL (HLS .m3u8 or MP4)</Label><Input id="vu" type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://…/master.m3u8" /></div>
                <div className="space-y-2"><Label htmlFor="vm">Minutes</Label><Input id="vm" type="number" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value === '' ? '' : Number(e.target.value))} /></div>
              </div>
              <p className="text-xs text-muted-foreground">Demo: paste a hosted stream URL. Upload with automatic 360p/720p/1080p transcoding is outside the demo scope.</p>
              {videoUrl.startsWith('http') && <VideoPlayer key={videoUrl} src={videoUrl} />}
            </>
          )}

          {lesson.type === 'ARTICLE' && (
            <div className="space-y-2"><Label htmlFor="ab">Content (Markdown)</Label><Textarea id="ab" value={article} onChange={(e) => setArticle(e.target.value)} className="min-h-[260px] font-mono text-sm" /></div>
          )}

          {lesson.type === 'QUIZ' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3"><Label htmlFor="ps">Passing score</Label><Input id="ps" type="number" min={1} max={100} value={passing} onChange={(e) => setPassing(Number(e.target.value))} className="w-24" /><span className="text-sm text-muted-foreground">%</span></div>
              {questions.map((q, i) => (
                <div key={i} className="space-y-3 rounded-lg border p-4">
                  <div className="flex gap-2">
                    <span className="mt-2 text-sm font-semibold">Q{i + 1}</span>
                    <Textarea value={q.prompt} onChange={(e) => updateQ(i, { prompt: e.target.value })} placeholder="Question" className="min-h-[60px] flex-1" aria-label={`Question ${i + 1}`} />
                    <Button variant="ghost" size="icon" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))} aria-label="Remove question" disabled={questions.length === 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <Select value={q.type} onChange={(e) => {
                    const type = e.target.value as Q['type'];
                    updateQ(i, type === 'TRUE_FALSE' ? { type, options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }] } : { type });
                  }} className="w-56" aria-label="Question type">
                    <option value="SINGLE_CHOICE">Multiple choice (one answer)</option>
                    <option value="MULTIPLE_CHOICE">Multiple choice (several answers)</option>
                    <option value="TRUE_FALSE">True / false</option>
                  </Select>
                  <div className="space-y-2">
                    {q.options.map((o, j) => (
                      <div key={j} className="flex items-center gap-2">
                        <input
                          type={q.type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                          name={`correct-${i}`}
                          checked={o.isCorrect}
                          aria-label={`Mark option ${j + 1} correct`}
                          className="h-4 w-4 accent-[hsl(var(--success))]"
                          onChange={(e) => updateQ(i, { options: q.options.map((x, k) => (q.type === 'MULTIPLE_CHOICE' ? (k === j ? { ...x, isCorrect: e.target.checked } : x) : { ...x, isCorrect: k === j })) })}
                        />
                        <Input value={o.text} disabled={q.type === 'TRUE_FALSE'} onChange={(e) => updateQ(i, { options: q.options.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })} placeholder={`Option ${j + 1}`} aria-label={`Option ${j + 1}`} />
                        {q.type !== 'TRUE_FALSE' && q.options.length > 2 && <Button variant="ghost" size="icon" aria-label="Remove option" onClick={() => updateQ(i, { options: q.options.filter((_, k) => k !== j) })}><Trash2 className="h-4 w-4" /></Button>}
                      </div>
                    ))}
                    {q.type !== 'TRUE_FALSE' && q.options.length < 6 && <Button variant="ghost" size="sm" onClick={() => updateQ(i, { options: [...q.options, { text: '', isCorrect: false }] })}><Plus className="h-3.5 w-3.5" /> Option</Button>}
                  </div>
                  <Input value={q.explanation ?? ''} onChange={(e) => updateQ(i, { explanation: e.target.value || undefined })} placeholder="Explanation shown after answering (optional)" aria-label="Explanation" />
                </div>
              ))}
              <Button variant="outline" onClick={() => setQuestions((qs) => [...qs, blank()])}><Plus className="h-4 w-4" /> Add question</Button>
            </div>
          )}
        </fieldset>
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {!locked && <Button onClick={save}>Save</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
