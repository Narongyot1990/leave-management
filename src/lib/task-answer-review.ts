export interface ReviewAnswer {
  question: string;
  selected: string | null;
  correct: string;
  isCorrect: boolean;
  hint?: string;
}

export interface AnswerReview {
  source: 'submission' | 'current' | 'unavailable';
  questions: ReviewAnswer[];
}

export function reviewAnswers(
  questions: { question: string; options: string[]; correctIndex: number; hint?: string }[],
  answers: number[],
): ReviewAnswer[] {
  return questions.map(({ question, options, correctIndex, hint }, index) => ({
    question,
    selected: options[answers[index]] ?? null,
    correct: options[correctIndex],
    isCorrect: correctIndex === answers[index],
    hint,
  }));
}
