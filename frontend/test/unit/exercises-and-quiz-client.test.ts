import { describe, expect, it } from 'vitest';
import {
  EXERCISE_DIFFICULTIES,
  EXERCISE_REVIEW_MODES,
  EXERCISE_SUBMISSION_STATUSES,
} from '@techa/shared';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
  EXERCISE_STATUS_META,
  buildIsolatedExerciseSrcDoc,
} from '../../src/lib/exercises-client';
import {
  cleanBlockBeforeSubmit,
  createDefaultBlock,
  validateBlocksWithSharedSchema,
} from '../../src/components/admin/content-editor/block-factories';
import { ADMIN_NAV_SECTIONS } from '../../src/components/admin/layout/admin-nav';

describe('exercises-client helpers, quiz block editor & XSS sandbox isolation', () => {
  it('provides complete Persian metadata for all 4 exercise difficulty levels', () => {
    expect(EXERCISE_DIFFICULTIES).toEqual(['easy', 'medium', 'hard', 'challenge']);
    for (const difficulty of EXERCISE_DIFFICULTIES) {
      const meta = EXERCISE_DIFFICULTY_META[difficulty];
      expect(meta).toBeDefined();
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.badgeClass.length).toBeGreaterThan(0);
      expect(meta.dotClass.length).toBeGreaterThan(0);
    }
    expect(EXERCISE_DIFFICULTY_META.easy.label).toBe('آسان');
    expect(EXERCISE_DIFFICULTY_META.medium.label).toBe('متوسط');
    expect(EXERCISE_DIFFICULTY_META.hard.label).toBe('سخت');
    expect(EXERCISE_DIFFICULTY_META.challenge.label).toBe('چالشی');
  });

  it('provides complete metadata for all review modes and submission statuses', () => {
    for (const mode of EXERCISE_REVIEW_MODES) {
      expect(EXERCISE_REVIEW_MODE_META[mode]?.label).toBeTruthy();
      expect(EXERCISE_REVIEW_MODE_META[mode]?.shortLabel).toBeTruthy();
    }
    for (const status of EXERCISE_SUBMISSION_STATUSES) {
      expect(EXERCISE_STATUS_META[status]?.label).toBeTruthy();
    }
  });

  it('builds isolated srcDoc escaping closing script and style breakout tags', () => {
    const doc = buildIsolatedExerciseSrcDoc(
      {
        html: '<div id="app">سلام</div>',
        css: 'body { color: red; } </style><script>alert(1)</script>',
        js: 'console.log("ok"); </script><script>alert(2)</script>',
      },
      'chan-test-1'
    );

    expect(doc).toContain('<div id="app">سلام</div>');
    expect(doc).toContain('techa-exercise-console');
    expect(doc).toContain('"chan-test-1"');
    // Closing tags inside user CSS/JS must be escaped so they cannot break out of their enclosing tags
    expect(doc).toContain('<\\/style');
    expect(doc).toContain('<\\/script');
  });

  it('creates and validates secure quiz blocks for single and multiple choice modes', () => {
    const singleQuiz = createDefaultBlock('quiz');
    expect(singleQuiz.type).toBe('quiz');
    const singleValidation = validateBlocksWithSharedSchema([singleQuiz]);
    expect(singleValidation.valid).toBe(true);

    const multiQuiz = cleanBlockBeforeSubmit({
      ...singleQuiz,
      type: 'quiz',
      data: {
        question: 'کدام موارد صحیح هستند؟',
        options: ['الف', 'ب', 'ج', ''],
        multipleChoice: true,
        correctOptionIds: [0, 2, 99],
        correctOptionIndex: 0,
        explanation: '   ',
      },
    });
    expect(multiQuiz.type).toBe('quiz');
    if (multiQuiz.type === 'quiz') {
      expect(multiQuiz.data.options).toEqual(['الف', 'ب', 'ج']);
      expect(multiQuiz.data.correctOptionIds).toEqual([0, 2]);
      expect(multiQuiz.data.correctOptionIndex).toBeUndefined();
      expect(multiQuiz.data.explanation).toBeUndefined();
    }
    expect(validateBlocksWithSharedSchema([multiQuiz]).valid).toBe(true);
  });

  it('registers exercise-reviews item in admin navigation with proper permission', () => {
    const allItems = ADMIN_NAV_SECTIONS.flatMap((sec) => sec.items);
    const reviewItem = allItems.find((item) => item.key === 'exercise-reviews');
    expect(reviewItem).toBeDefined();
    expect(reviewItem?.href).toBe('/admin/exercise-reviews');
    expect(reviewItem?.permission).toBe('exercise_reviews:read');
  });
});
