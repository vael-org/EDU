import { gradeQuiz } from './quiz-grading';

const questions = [
  { id: 'q1', points: 1, options: [{ id: 'a', isCorrect: true }, { id: 'b', isCorrect: false }] },
  { id: 'q2', points: 1, options: [{ id: 'c', isCorrect: true }, { id: 'd', isCorrect: true }, { id: 'e', isCorrect: false }] },
  { id: 'q3', points: 2, options: [{ id: 'f', isCorrect: false }, { id: 'g', isCorrect: true }] },
];

describe('gradeQuiz', () => {
  it('scores a perfect attempt 100 and passes', () => {
    const r = gradeQuiz(questions, { q1: ['a'], q2: ['d', 'c'], q3: ['g'] }, 70);
    expect(r).toMatchObject({ score: 100, passed: true });
  });

  it('requires every correct option on multiple-choice questions', () => {
    const r = gradeQuiz(questions, { q1: ['a'], q2: ['c'], q3: ['g'] }, 70);
    expect(r.graded[1]!.isCorrect).toBe(false);
    expect(r.score).toBe(75); // 3 of 4 points
    expect(r.passed).toBe(true);
  });

  it('weights by points and fails below the passing score', () => {
    const r = gradeQuiz(questions, { q1: ['a'], q2: ['c', 'd'], q3: ['f'] }, 70);
    expect(r.score).toBe(50);
    expect(r.passed).toBe(false);
  });

  it('ignores unknown and duplicate option ids and scores blanks as wrong', () => {
    const r = gradeQuiz(questions, { q1: ['a', 'a', 'zzz'] }, 70);
    expect(r.graded[0]).toMatchObject({ isCorrect: true, selectedOptionIds: ['a'] });
    expect(r.graded[2]).toMatchObject({ isCorrect: false, selectedOptionIds: [] });
  });

  it('cannot pass by selecting every option', () => {
    const r = gradeQuiz(questions, { q1: ['a', 'b'], q2: ['c', 'd', 'e'], q3: ['f', 'g'] }, 70);
    expect(r.score).toBe(0);
  });
});
