import type { AccentPalette, SubjectColorId } from './types';

export interface SubjectColorMeta {
  id: SubjectColorId;
  label: string;
  swatch: string;
  softBgLight: string;
  softBgDark: string;
}

export const SUBJECT_COLORS: SubjectColorMeta[] = [
  { id: 'indigo', label: 'Indigo', swatch: '#4f46e5', softBgLight: '#eef2ff', softBgDark: '#1e1b4b' },
  { id: 'teal', label: 'Teal', swatch: '#0d9488', softBgLight: '#f0fdfa', softBgDark: '#134e4a' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669', softBgLight: '#ecfdf5', softBgDark: '#064e3b' },
  { id: 'amber', label: 'Amber', swatch: '#d97706', softBgLight: '#fffbeb', softBgDark: '#451a03' },
  { id: 'rose', label: 'Rose', swatch: '#e11d48', softBgLight: '#fff1f2', softBgDark: '#4c0519' },
  { id: 'sky', label: 'Sky', swatch: '#0284c7', softBgLight: '#f0f9ff', softBgDark: '#082f49' },
  { id: 'violet', label: 'Violet', swatch: '#7c3aed', softBgLight: '#f5f3ff', softBgDark: '#2e1065' },
  { id: 'orange', label: 'Orange', swatch: '#ea580c', softBgLight: '#fff7ed', softBgDark: '#431407' },
];

export function getSubjectColor(id: SubjectColorId): SubjectColorMeta {
  return SUBJECT_COLORS.find((c) => c.id === id) ?? SUBJECT_COLORS[0]!;
}

export const ACCENT_PALETTES: Array<{ id: AccentPalette; label: string; preview: string; note: string }> = [
  { id: 'slate', label: 'Graphite', preview: '#2f3d56', note: 'Crisp ink & paper' },
  { id: 'pine', label: 'Pine', preview: '#1f6a52', note: 'Calm forest sage' },
  { id: 'cobalt', label: 'Cobalt', preview: '#2558c9', note: 'Blueprint clarity' },
  { id: 'terracotta', label: 'Clay', preview: '#b8532a', note: 'Warm terracotta' },
  { id: 'plum', label: 'Plum', preview: '#6c3fa0', note: 'Muted studio violet' },
];
