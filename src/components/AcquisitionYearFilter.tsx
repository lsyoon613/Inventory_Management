import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { NO_ACQUISITION_DATE } from '../../shared/acquisitionYear';

interface AcquisitionYearFilterProps {
  years: string[];
  yearCounts: Record<string, number>;
  missingCount: number;
  selected: string[];
  onChange: (next: string[]) => void;
}

function optionLabel(key: string): string {
  return key === NO_ACQUISITION_DATE ? '취득일자 없음' : `${key}년`;
}

export const AcquisitionYearFilter: React.FC<AcquisitionYearFilterProps> = ({
  years,
  yearCounts,
  missingCount,
  selected,
  onChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const allOptions = useMemo(
    () => [...years, ...(missingCount > 0 ? [NO_ACQUISITION_DATE] : [])],
    [years, missingCount]
  );

  const summary = useMemo(() => {
    if (selected.length === 0) return '전체 연도';
    const labels = selected.map(optionLabel);
    if (labels.length <= 2) return labels.join(', ');
    return `${labels.slice(0, 2).join(', ')} 외 ${labels.length - 2}개`;
  }, [selected]);

  const allSelected = allOptions.length > 0 && allOptions.every((key) => selected.includes(key));

  const toggle = (key: string) => {
    if (selected.includes(key)) onChange(selected.filter((value) => value !== key));
    else onChange([...selected, key]);
  };

  return (
    <div ref={rootRef} className="relative">
      <label className="block text-[11px] font-semibold text-slate-500 mb-1">취득일자</label>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title="구글 시트 자산대장의 취득일자에 있는 연도를 여러 개 선택할 수 있습니다."
        className={`w-full p-1.5 border rounded-md bg-white text-xs flex items-center justify-between gap-1 text-left transition ${
          selected.length > 0
            ? 'border-blue-400 text-blue-700 font-semibold ring-1 ring-blue-100'
            : 'border-slate-300 text-slate-800'
        }`}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label="취득일자 연도 선택"
          className="absolute left-0 z-40 mt-1 w-64 max-w-[80vw] bg-white border border-slate-200 rounded-lg shadow-xl p-2 text-xs"
        >
          <div className="flex items-center justify-between gap-1 pb-2 mb-1 border-b border-slate-100">
            <button
              type="button"
              onClick={() => onChange([])}
              className={`px-2 py-1 rounded font-semibold flex items-center gap-1 transition ${
                selected.length === 0 ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {selected.length === 0 && <Check className="w-3 h-3" />}
              전체 연도
            </button>
            <button
              type="button"
              onClick={() => onChange(allSelected ? [] : allOptions)}
              disabled={allOptions.length === 0}
              className="px-2 py-1 rounded text-slate-500 hover:bg-slate-50 hover:text-slate-800 transition disabled:opacity-40"
            >
              {allSelected ? '전체 선택 해제' : '전체 선택'}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-0.5">
            {years.map((year) => {
              const checked = selected.includes(year);
              return (
                <label
                  key={year}
                  role="option"
                  aria-selected={checked}
                  className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(year)}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="flex-1 font-medium text-slate-800">{year}년</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{yearCounts[year] || 0}건</span>
                </label>
              );
            })}

            {missingCount > 0 && (
              <label
                role="option"
                aria-selected={selected.includes(NO_ACQUISITION_DATE)}
                className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(NO_ACQUISITION_DATE)}
                  onChange={() => toggle(NO_ACQUISITION_DATE)}
                  className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="flex-1 font-medium text-slate-800">취득일자 없음</span>
                <span className="text-[11px] text-slate-400 tabular-nums">{missingCount}건</span>
              </label>
            )}

            {allOptions.length === 0 && (
              <p className="px-2 py-3 text-center text-slate-400">취득일자 데이터가 없습니다.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
