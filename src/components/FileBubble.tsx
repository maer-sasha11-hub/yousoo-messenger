import { Download, File as FileIcon, Film } from 'lucide-react';
import type { Message } from '@/lib/supabase';

export function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

/** Downloadable file card for documents and regular video files. */
export default function FileBubble({ m, mine }: { m: Message; mine: boolean }) {
  const isVideo = m.attachment_type === 'video';
  return (
    <a
      href={m.attachment_url ?? '#'}
      target="_blank"
      rel="noopener noreferrer"
      download={m.file_name ?? true}
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-2.5 mb-1 px-3 py-2 rounded-xl max-w-[16rem] transition ${
        mine ? 'bg-white/15 hover:bg-white/25' : 'bg-sky-50 dark:bg-slate-600 hover:bg-sky-100'
      }`}
    >
      <span className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${mine ? 'bg-white/20' : 'bg-cyan-100 dark:bg-slate-500'}`}>
        {isVideo ? <Film className="w-4.5 h-4.5 text-cyan-600 dark:text-cyan-300" /> : <FileIcon className="w-4.5 h-4.5 text-cyan-600 dark:text-cyan-300" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold truncate">{m.file_name || (isVideo ? 'video.mp4' : 'file')}</span>
        <span className="block text-[10px] opacity-70">{formatFileSize(m.file_size)}</span>
      </span>
      <Download className="w-4 h-4 shrink-0 opacity-70" />
    </a>
  );
}
