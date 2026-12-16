import { Play, Plus } from 'lucide-react';
import { useState } from 'react';
import { SFX_CATEGORIES, SFX_LIBRARY } from '../audio/sfxSynthesizer';
import type { Language, SfxCategory, SfxDefinition } from '../types/studio';

interface SfxLibraryPanelProps {
  lang: Language;
  onPreviewSfx: (sfx: SfxDefinition) => void;
  onAddSfxToTimeline: (sfx: SfxDefinition) => void;
}

export function SfxLibraryPanel({
  lang,
  onPreviewSfx,
  onAddSfxToTimeline,
}: SfxLibraryPanelProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | SfxCategory>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const items = activeCategory === 'all'
    ? SFX_LIBRARY
    : SFX_LIBRARY.filter((item) => item.category === activeCategory);

  const handleAction = async (sfx: SfxDefinition, fn: (s: SfxDefinition) => void | Promise<void>) => {
    setBusyId(sfx.id);
    try {
      await fn(sfx);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#22242A] p-2.5 sm:p-3">
        <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
                ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] font-bold'
                : 'bg-white dark:bg-[#282A30] border border-slate-200 dark:border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#32353E]'
            }`}
          >
            {lang === 'ar' ? `جميع الأقسام (${SFX_LIBRARY.length})` : `All (${SFX_LIBRARY.length})`}
          </button>
          {SFX_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat.id
                  ? 'bg-cyan-600 dark:bg-[#1AE1EE] text-white dark:text-[#05080D] font-bold'
                  : 'bg-white dark:bg-[#282A30] border border-slate-200 dark:border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#32353E]'
              }`}
            >
              {lang === 'ar' ? cat.nameAr : cat.nameEn}
            </button>
          ))}
        </div>

        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'مؤثرات صوتية أصلية مولّدة برمجياً (مجانية 100% وخالية من حقوق النشر)'
            : '100% royalty-free procedurally synthesized studio SFX'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
        {items.map((sfx) => {
          const catMeta = SFX_CATEGORIES.find((c) => c.id === sfx.category);
          const isBusy = busyId === sfx.id;

          return (
            <div
              key={sfx.id}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#282A30] p-3 sm:p-3.5 shadow-xs dark:shadow-none"
            >
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {lang === 'ar' ? sfx.nameAr : sfx.nameEn}
                </div>
                <div className="mt-0.5 sm:mt-1 flex items-center gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{lang === 'ar' ? catMeta?.nameAr : catMeta?.nameEn}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums shrink-0">{sfx.duration.toFixed(1)}s</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(sfx, onPreviewSfx)}
                  aria-label={`Preview ${sfx.nameEn}`}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#18191D] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500 dark:hover:border-[#1AE1EE]/60 hover:text-cyan-700 dark:hover:text-[#1AE1EE]"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'سماع' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(sfx, onAddSfxToTimeline)}
                  aria-label={`Add ${sfx.nameEn} to timeline`}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-cyan-600 dark:bg-[#1AE1EE] px-2.5 py-1.5 text-xs font-bold text-white dark:text-[#05080D] hover:bg-cyan-500 dark:hover:bg-[#3CEBF6]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إضافة' : 'Add'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
