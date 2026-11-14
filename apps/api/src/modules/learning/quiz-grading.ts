export interface GradableQuestion {
  id: string;
  points: number;
  options: { id: string; isCorrect: boolean }[];
}

export interface GradedQuestion {
  questionId: string;
  selectedOptionIds: string[];
  correctOptionIds: string[];
  isCorrect: boolean;
  pointsAwarded: number;
}

/**
 * All-or-nothing per question: the selected set must equal the correct set exactly.
 * Unknown option ids are ignored; unanswered questions score zero.
 */
export function gradeQuiz(questions: GradableQuestion[], answers: Record<string, string[]>, passingScore: number) {
  const graded: GradedQuestion[] = questions.map((q) => {
    const valid = new Set(q.options.map((o) => o.id));
    const selected = [...new Set(answers[q.id] ?? [])].filter((id) => valid.has(id)).sort();
    const correct = q.options.filter((o) => o.isCorrect).map((o) => o.id).sort();
    const isCorrect = selected.length === correct.length && selected.every((id, i) => id === correct[i]);
    return { questionId: q.id, selectedOptionIds: selected, correctOptionIds: correct, isCorrect, pointsAwarded: isCorrect ? q.points : 0 };
  });
  const total = questions.reduce((s, q) => s + q.points, 0);
  const earned = graded.reduce((s, g) => s + g.pointsAwarded, 0);
  const score = total === 0 ? 0 : Math.round((earned / total) * 100);
  return { graded, score, passed: score >= passingScore };
}
