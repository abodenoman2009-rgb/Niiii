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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#22242A] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
                ? 'bg-[#1AE1EE] text-[#05080D] font-bold'
                : 'bg-[#282A30] text-slate-300 hover:bg-[#32353E]'
            }`}
          >
            {lang === 'ar' ? `جميع الأقسام (${SFX_LIBRARY.length})` : `All (${SFX_LIBRARY.length})`}
          </button>
          {SFX_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat.id
                  ? 'bg-[#1AE1EE] text-[#05080D] font-bold'
                  : 'bg-[#282A30] text-slate-300 hover:bg-[#32353E]'
              }`}
            >
              {lang === 'ar' ? cat.nameAr : cat.nameEn}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-400">
          {lang === 'ar'
            ? 'مؤثرات صوتية أصلية مولّدة برمجياً (مجانية 100% وخالية من حقوق النشر)'
            : '100% royalty-free procedurally synthesized studio SFX'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((sfx) => {
          const catMeta = SFX_CATEGORIES.find((c) => c.id === sfx.category);
          const isBusy = busyId === sfx.id;

          return (
            <div
              key={sfx.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#282A30] p-3.5"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">
                  {lang === 'ar' ? sfx.nameAr : sfx.nameEn}
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                  <span>{lang === 'ar' ? catMeta?.nameAr : catMeta?.nameEn}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{sfx.duration.toFixed(1)}s</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(sfx, onPreviewSfx)}
                  aria-label={`Preview ${sfx.nameEn}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#18191D] px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-[#1AE1EE]/60 hover:text-[#1AE1EE]"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'سماع' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(sfx, onAddSfxToTimeline)}
                  aria-label={`Add ${sfx.nameEn} to timeline`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1AE1EE] px-2.5 py-2 text-xs font-bold text-[#05080D] hover:bg-[#3CEBF6]"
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
