import React from 'react';
import {
  FileText, BookOpen, ClipboardList, PenLine,
  FlaskConical, Library, Presentation, NotebookPen,
} from 'lucide-react';

/**
 * The single source of truth for document types and their display config.
 * Shared by the Dashboard (cards, filters, creation) and the "Open in Editor"
 * modal used by the standalone tools — never redefine these locally.
 */
export type DocType =
  | 'essay'
  | 'research_paper'
  | 'report'
  | 'general'
  | 'lab_report'
  | 'literature_review'
  | 'presentation_outline'
  | 'reflective_journal';

export const DOC_TYPES: DocType[] = [
  'essay',
  'research_paper',
  'report',
  'general',
  'lab_report',
  'literature_review',
  'presentation_outline',
  'reflective_journal',
];

export const docTypeConfig: Record<DocType, {
  label: string;
  description: string;
  icon: React.ReactNode;
  color: string;
}> = {
  essay: {
    label: 'Essay',
    description: 'Arguments & analysis',
    icon: <FileText className="w-4 h-4" />,
    color: 'text-primary',
  },
  research_paper: {
    label: 'Research Paper',
    description: 'Academic investigation',
    icon: <BookOpen className="w-4 h-4" />,
    color: 'text-primary',
  },
  report: {
    label: 'Report',
    description: 'Findings & recommendations',
    icon: <ClipboardList className="w-4 h-4" />,
    color: 'text-muted-foreground',
  },
  general: {
    label: 'General',
    description: 'Blank canvas',
    icon: <PenLine className="w-4 h-4" />,
    color: 'text-muted-foreground',
  },
  lab_report: {
    label: 'Lab Report',
    description: 'Experiment write-up',
    icon: <FlaskConical className="w-4 h-4" />,
    color: 'text-primary',
  },
  literature_review: {
    label: 'Literature Review',
    description: 'Sources by theme',
    icon: <Library className="w-4 h-4" />,
    color: 'text-primary',
  },
  presentation_outline: {
    label: 'Presentation Outline',
    description: 'Talk structure',
    icon: <Presentation className="w-4 h-4" />,
    color: 'text-muted-foreground',
  },
  reflective_journal: {
    label: 'Reflective Journal',
    description: 'Personal reflection',
    icon: <NotebookPen className="w-4 h-4" />,
    color: 'text-muted-foreground',
  },
};
