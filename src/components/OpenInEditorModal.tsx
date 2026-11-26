import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2, PenLine } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { DOC_TYPES, docTypeConfig, type DocType } from '@/lib/docTypes';

const TITLE_MAX = 40;

/**
 * Derives a clean document title from generated content: first meaningful
 * line, markdown markers stripped, truncated at the nearest word boundary
 * under 40 characters (no trailing ellipsis — a clean cut).
 */
export function suggestTitle(text: string, max = TITLE_MAX): string {
  const firstLine =
    text
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.length > 0) ?? '';
  const clean = firstLine
    .replace(/^[#>\-\*\d.\s]+/, '')
    .replace(/[#*_`[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Untitled Document';
  if (clean.length < max) return clean;
  const cut = clean.slice(0, max - 1);
  if (clean[max - 1] === ' ') return cut.trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 10 ? cut.slice(0, lastSpace) : cut).trim();
}

/** Converts plain/markdown-ish generated text into a valid TipTap document. */
export function textToTipTapDoc(text: string) {
  const paragraphs = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => ({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: line.replace(/^#+\s*/, '').replace(/\*\*/g, '').replace(/^[-*]\s+/, '• '),
        },
      ],
    }));
  return {
    type: 'doc',
    content: paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }],
  };
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Raw generated text to seed both the suggested title and the document body. */
  content: string;
  suggestedTitleSource?: string;
}

/**
 * Brief "Open in Editor" modal shared by the standalone Tools: suggested
 * (editable, auto-selected) title + document type, then creates the document
 * and navigates straight into the editor.
 */
const OpenInEditorModal: React.FC<Props> = ({ open, onOpenChange, content, suggestedTitleSource = content }) => {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState<DocType>('general');
  const [creating, setCreating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset + pre-fill every time the modal opens, then select the whole
  // suggested title so the student can type a replacement immediately.
  useEffect(() => {
    if (!open) return;
    setTitle(suggestTitle(suggestedTitleSource));
    setDocType('general');
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 50);
    return () => window.clearTimeout(t);
  }, [open, suggestedTitleSource]);

  const confirm = async () => {
    const finalTitle = title.trim() || 'Untitled Document';
    setCreating(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes?.user?.id;
      if (!uid) throw new Error('Not signed in');
      const { data, error } = await supabase
        .from('documents')
        .insert({
          user_id: uid,
          doc_type: docType,
          title: finalTitle,
          content: textToTipTapDoc(content),
        })
        .select('id')
        .single();
      if (error || !data) throw error ?? new Error('Create failed');
      onOpenChange(false);
      navigate(`/editor/${data.id}?from=tools`);
    } catch {
      toast.error('Could not create the document — try again');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel sm:max-w-md" onOpenAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); inputRef.current?.select(); }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PenLine className="w-4 h-4 text-primary" />
            Open in Editor
          </DialogTitle>
          <DialogDescription className="text-xs">
            Save this result as a document and keep working on it in the editor.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <div>
            <label htmlFor="oie-title" className="text-xs font-medium text-foreground block mb-1.5">
              Document title
            </label>
            <input
              id="oie-title"
              ref={inputRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="Untitled Document"
            />
          </div>

          <div>
            <label htmlFor="oie-type" className="text-xs font-medium text-foreground block mb-1.5">
              Document type
            </label>
            <Select value={docType} onValueChange={(v) => setDocType(v as DocType)}>
              <SelectTrigger id="oie-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOC_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {docTypeConfig[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={() => onOpenChange(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button className="flex-1 btn-glow" onClick={confirm} disabled={creating}>
              {creating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin motion-reduce:animate-none" />
                  Creating…
                </>
              ) : (
                'Open in Editor'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default OpenInEditorModal;
