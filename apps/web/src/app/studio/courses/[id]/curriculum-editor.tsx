'use client';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, FileText, GripVertical, HelpCircle, Pencil, Plus, Trash2, Video, type LucideIcon } from 'lucide-react';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { EditorCourse, EditorLesson } from '../../types';
import type { Mutate } from './builder';
import { LessonEditor } from './lesson-editor';

const ICON: Record<string, LucideIcon> = { VIDEO: Video, ARTICLE: FileText, QUIZ: HelpCircle };
const sid = (id: string) => `s:${id}`;
const lid = (id: string) => `l:${id}`;

export function CurriculumEditor({ course, setCourse, mutate, locked }: { course: EditorCourse; setCourse: Dispatch<SetStateAction<EditorCourse>>; mutate: Mutate; locked: boolean }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const [editing, setEditing] = useState<EditorLesson | null>(null);
  const [newSection, setNewSection] = useState('');

  const persist = (sections: EditorCourse['sections']) => {
    setCourse((c) => ({ ...c, sections })); // optimistic
    void mutate(`/instructor/courses/${course.id}/curriculum-order`, 'PUT', { sections: sections.map((s) => ({ id: s.id, lessonIds: s.lessons.map((l) => l.id) })) });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const a = String(active.id);
    const o = String(over.id);
    const sections = course.sections.map((s) => ({ ...s, lessons: [...s.lessons] }));

    if (a.startsWith('s:')) {
      const target = o.startsWith('s:') ? o.slice(2) : sections.find((s) => s.lessons.some((l) => l.id === o.slice(2)))?.id;
      const from = sections.findIndex((s) => s.id === a.slice(2));
      const to = sections.findIndex((s) => s.id === target);
      if (from >= 0 && to >= 0) persist(arrayMove(sections, from, to));
      return;
    }
    // lesson: may move within or across sections
    const lessonId = a.slice(2);
    const fromSection = sections.find((s) => s.lessons.some((l) => l.id === lessonId))!;
    const toSection = o.startsWith('s:') ? sections.find((s) => s.id === o.slice(2))! : sections.find((s) => s.lessons.some((l) => l.id === o.slice(2)))!;
    if (!fromSection || !toSection) return;
    const fromIdx = fromSection.lessons.findIndex((l) => l.id === lessonId);
    if (fromSection === toSection) {
      const toIdx = toSection.lessons.findIndex((l) => l.id === o.slice(2));
      if (toIdx >= 0) toSection.lessons = arrayMove(toSection.lessons, fromIdx, toIdx);
    } else {
      const [moved] = fromSection.lessons.splice(fromIdx, 1);
      const toIdx = o.startsWith('l:') ? toSection.lessons.findIndex((l) => l.id === o.slice(2)) : toSection.lessons.length;
      toSection.lessons.splice(toIdx < 0 ? toSection.lessons.length : toIdx, 0, moved!);
    }
    persist(sections);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Drag sections and lessons to reorder them. Lessons can be dragged into another section.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={course.sections.map((s) => sid(s.id))} strategy={verticalListSortingStrategy}>
          {course.sections.map((s, i) => (
            <SectionCard key={s.id} index={i} section={s} mutate={mutate} locked={locked} onEdit={setEditing} />
          ))}
        </SortableContext>
      </DndContext>
      {!locked && (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (newSection.trim() && (await mutate(`/instructor/courses/${course.id}/sections`, 'POST', { title: newSection.trim() }))) setNewSection(''); }}>
          <Input value={newSection} onChange={(e) => setNewSection(e.target.value)} placeholder="New section title" aria-label="New section title" className="max-w-sm" />
          <Button type="submit" variant="outline"><Plus className="h-4 w-4" /> Add section</Button>
        </form>
      )}
      {editing && <LessonEditor lesson={editing} onClose={() => setEditing(null)} mutate={mutate} locked={locked} />}
    </div>
  );
}

function SectionCard({ section, index, mutate, locked, onEdit }: { section: EditorCourse['sections'][number]; index: number; mutate: Mutate; locked: boolean; onEdit: (l: EditorLesson) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: sid(section.id), disabled: locked });
  const [title, setTitle] = useState(section.title);
  const [adding, setAdding] = useState<'VIDEO' | 'ARTICLE' | 'QUIZ' | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');

  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('overflow-hidden rounded-lg border bg-card shadow-sm', isDragging && 'relative z-10 opacity-80 shadow-xl')}>
      <div className="flex items-center gap-2 border-b bg-secondary/50 px-3 py-2">
        {!locked && <button type="button" {...attributes} {...listeners} className="cursor-grab rounded p-1 text-muted-foreground hover:bg-secondary active:cursor-grabbing" aria-label={`Reorder section ${section.title}`}><GripVertical className="h-4 w-4" /></button>}
        <span className="text-xs font-semibold text-muted-foreground">Section {index + 1}</span>
        <Input value={title} disabled={locked} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() && title !== section.title && mutate(`/instructor/sections/${section.id}`, 'PATCH', { title: title.trim() })} className="h-8 flex-1 border-transparent bg-transparent font-semibold hover:border-input focus-visible:bg-background" aria-label="Section title" />
        {!locked && <Button variant="ghost" size="icon" aria-label="Delete section" onClick={() => confirm(`Delete “${section.title}” and its lessons?`) && mutate(`/instructor/sections/${section.id}`, 'DELETE')}><Trash2 className="h-4 w-4" /></Button>}
      </div>
      <SortableContext items={section.lessons.map((l) => lid(l.id))} strategy={verticalListSortingStrategy}>
        <ul className="divide-y">
          {section.lessons.map((l) => <LessonRow key={l.id} lesson={l} locked={locked} onEdit={() => onEdit(l)} onDelete={() => confirm(`Delete “${l.title}”?`) && mutate(`/instructor/lessons/${l.id}`, 'DELETE')} />)}
          {section.lessons.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No lessons yet — add one below or drag one here.</li>}
        </ul>
      </SortableContext>
      {!locked && (
        <div className="border-t p-3">
          {adding ? (
            <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (lessonTitle.trim() && (await mutate('/instructor/lessons', 'POST', { sectionId: section.id, title: lessonTitle.trim(), type: adding }))) { setLessonTitle(''); setAdding(null); } }}>
              <Input autoFocus value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} placeholder={`${adding === 'VIDEO' ? 'Video' : adding === 'QUIZ' ? 'Quiz' : 'Article'} title`} className="max-w-sm" aria-label="Lesson title" />
              <Button type="submit" size="sm">Add</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(null)}>Cancel</Button>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {(['VIDEO', 'ARTICLE', 'QUIZ'] as const).map((type) => {
                const Icon = ICON[type]!;
                return <Button key={type} size="sm" variant="ghost" onClick={() => setAdding(type)}><Plus className="h-3.5 w-3.5" /><Icon className="h-3.5 w-3.5" /> {type === 'VIDEO' ? 'Video' : type === 'QUIZ' ? 'Quiz' : 'Article'}</Button>;
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LessonRow({ lesson, locked, onEdit, onDelete }: { lesson: EditorLesson; locked: boolean; onEdit: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lid(lesson.id), disabled: locked });
  const Icon = ICON[lesson.type] ?? FileText;
  const missing = (lesson.type === 'VIDEO' && !lesson.videoUrl) || (lesson.type === 'QUIZ' && !lesson.quiz?.questions.length) || (lesson.type === 'ARTICLE' && !lesson.articleBody?.trim());
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('flex items-center gap-2 bg-card px-3 py-2.5', isDragging && 'relative z-10 shadow-lg')}>
      {!locked && <button type="button" {...attributes} {...listeners} className="cursor-grab rounded p-1 text-muted-foreground hover:bg-secondary active:cursor-grabbing" aria-label={`Reorder lesson ${lesson.title}`}><GripVertical className="h-4 w-4" /></button>}
      <Icon className="h-4 w-4 text-muted-foreground" />
      <span className="flex-1 truncate text-sm">{lesson.title}</span>
      {lesson.isPreview && <span className="flex items-center gap-1 text-xs text-primary"><Eye className="h-3 w-3" /> Preview</span>}
      {missing && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">Needs content</span>}
      <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">{formatDuration(lesson.durationSec)}</span>
      <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${lesson.title}`}><Pencil className="h-4 w-4" /></Button>
      {!locked && <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`Delete ${lesson.title}`}><Trash2 className="h-4 w-4" /></Button>}
    </li>
  );
}
