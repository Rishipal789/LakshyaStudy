import type { SubjectId } from '../types';

export interface SubjectColorStyle {
  text: string;
  softBg: string;
  border: string;
  bar: string;
  dot: string;
}

export const SUBJECT_COLORS: Record<SubjectId, SubjectColorStyle> = {
  math: {
    text: 'text-blue-700',
    softBg: 'bg-blue-50/80',
    border: 'border-blue-200',
    bar: 'bg-blue-600',
    dot: 'bg-blue-600',
  },
  english: {
    text: 'text-violet-700',
    softBg: 'bg-violet-50/80',
    border: 'border-violet-200',
    bar: 'bg-violet-600',
    dot: 'bg-violet-600',
  },
  science: {
    text: 'text-teal-700',
    softBg: 'bg-teal-50/80',
    border: 'border-teal-200',
    bar: 'bg-teal-600',
    dot: 'bg-teal-600',
  },
  hindi: {
    text: 'text-amber-700',
    softBg: 'bg-amber-50/80',
    border: 'border-amber-200',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  gk: {
    text: 'text-rose-700',
    softBg: 'bg-rose-50/80',
    border: 'border-rose-200',
    bar: 'bg-rose-600',
    dot: 'bg-rose-600',
  },
  other: {
    text: 'text-slate-700',
    softBg: 'bg-slate-100/80',
    border: 'border-slate-200',
    bar: 'bg-slate-600',
    dot: 'bg-slate-500',
  },
};

export function getSubjectColor(subject: SubjectId): SubjectColorStyle {
  return SUBJECT_COLORS[subject] || SUBJECT_COLORS.other;
}
