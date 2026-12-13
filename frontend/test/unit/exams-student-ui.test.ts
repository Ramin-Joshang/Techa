import { describe, expect, it } from 'vitest';
import {
  EXAM_NEGATIVE_MARKING_RATIOS,
  EXAM_QUESTION_DIFFICULTIES,
  EXAM_QUESTION_TYPES,
  EXAM_REVIEW_POLICIES,
  EXAM_TYPES,
} from '@techa/shared';
import {
  EXAM_BULK_IMPORT_JSON_TEMPLATE,
  EXAM_QUESTION_DIFFICULTY_META,
  EXAM_QUESTION_TYPE_LABELS,
  EXAM_REVIEW_POLICY_META,
  EXAM_TYPE_META,
  formatCooldownRemaining,
  formatCountdownMs,
  formatExamDurationSeconds,
  formatNegativeMarkingLabel,
  validateBulkImportJson,
} from '../../src/lib/exams-client';
import { ADMIN_NAV_SECTIONS } from '../../src/components/admin/layout/admin-nav';

describe('exams-client metadata, countdown formatters, bulk import & admin nav', () => {
  it('provides complete Persian labels for all exam enums', () => {
    for (const examType of EXAM_TYPES) {
      expect(EXAM_TYPE_META[examType]?.label).toBeTruthy();
      expect(EXAM_TYPE_META[examType]?.shortLabel).toBeTruthy();
    }
    for (const qType of EXAM_QUESTION_TYPES) {
      expect(EXAM_QUESTION_TYPE_LABELS[qType]).toBeTruthy();
    }
    for (const diff of EXAM_QUESTION_DIFFICULTIES) {
      expect(EXAM_QUESTION_DIFFICULTY_META[diff]?.label).toBeTruthy();
    }
    for (const policy of EXAM_REVIEW_POLICIES) {
      expect(EXAM_REVIEW_POLICY_META[policy]?.label).toBeTruthy();
      expect(EXAM_REVIEW_POLICY_META[policy]?.description).toBeTruthy();
    }
    for (const ratio of EXAM_NEGATIVE_MARKING_RATIOS) {
      expect(formatNegativeMarkingLabel(ratio)).toBeTruthy();
    }
  });

  it('formats countdown timers accurately in MM:SS and HH:MM:SS without negative drift', () => {
    expect(formatCountdownMs(0)).toBe('00:00');
    expect(formatCountdownMs(-5000)).toBe('00:00');
    expect(formatCountdownMs(65_000)).toBe('01:05');
    expect(formatCountdownMs(5 * 60 * 1000)).toBe('05:00');
    expect(formatCountdownMs(3661_000)).toBe('01:01:01');
  });

  it('formats human duration and cooldown remaining cleanly in Persian', () => {
    expect(formatExamDurationSeconds(0)).toContain('ثانیه');
    expect(formatExamDurationSeconds(125)).toContain('دقیقه');
    expect(formatExamDurationSeconds(3665)).toContain('ساعت');

    const now = Date.UTC(2026, 0, 1, 10, 0, 0);
    expect(formatCooldownRemaining(null, now)).toBeNull();
    expect(formatCooldownRemaining(new Date(now - 1000).toISOString(), now)).toBeNull();

    const twoHoursTenMin = new Date(now + (2 * 3600 + 10 * 60) * 1000).toISOString();
    const formatted = formatCooldownRemaining(twoHoursTenMin, now);
    expect(formatted).toContain('ساعت');
    expect(formatted).toContain('دقیقه');
  });

  it('validates the built-in JSON bulk import template with zero errors and rejects malformed or mismatched items', () => {
    const templateResult = validateBulkImportJson(EXAM_BULK_IMPORT_JSON_TEMPLATE);
    expect(templateResult.parseError).toBeNull();
    expect(templateResult.errors).toEqual([]);
    expect(templateResult.validQuestions).toHaveLength(3);

    const malformed = validateBulkImportJson('{ not valid json');
    expect(malformed.parseError).toBeTruthy();
    expect(malformed.validQuestions).toHaveLength(0);

    const invalidRow = validateBulkImportJson(
      JSON.stringify([
        {
          type: 'single_choice',
          prompt: 'سوال تستی اول با درس نامعتبر',
          options: [
            { id: 'a', text: 'گزینه ۱' },
            { id: 'b', text: 'گزینه ۲' },
          ],
          correctOptionIds: ['a'],
          lessonSlug: 'non-existent-lesson',
        },
        {
          type: 'true_false',
          prompt: 'سوال صحیح غلط با سه گزینه نامعتبر',
          options: [
            { id: 'a', text: '۱' },
            { id: 'b', text: '۲' },
            { id: 'c', text: '۳' },
          ],
          correctOptionIds: ['a'],
        },
      ]),
      [{ id: '507f1f77bcf86cd799439011', slug: 'intro-js', title: 'مقدمه جاوااسکریپت' }]
    );

    expect(invalidRow.parseError).toBeNull();
    expect(invalidRow.validQuestions).toHaveLength(0);
    expect(invalidRow.errors.length).toBeGreaterThanOrEqual(2);
    expect(invalidRow.errors.some((e) => e.row === 1 && e.field === 'lessonSlug')).toBe(true);
    expect(invalidRow.errors.some((e) => e.row === 2)).toBe(true);
  });

  it('registers /admin/exams in ADMIN_NAV_SECTIONS protected by exams:read permission', () => {
    const allItems = ADMIN_NAV_SECTIONS.flatMap((section) => section.items);
    const examsNav = allItems.find((item) => item.href === '/admin/exams');
    expect(examsNav).toBeDefined();
    expect(examsNav?.permission).toBe('exams:read');
    expect(examsNav?.iconName).toBe('exams');
  });
});
