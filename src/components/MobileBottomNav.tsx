import React from 'react';
import { Home, Layers, ClipboardCheck, QrCode, MoreHorizontal } from 'lucide-react';

export type MobileTab = 'home' | 'assets' | 'audit' | 'scan' | 'more';

interface MobileBottomNavProps {
  currentTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  uninspectedCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onSelectTab,
  uninspectedCount = 0
}) => {
  return (
    <nav
      aria-label="모바일 하단 내비게이션"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg px-2 py-1 safe-area-inset-bottom"
    >
      <div className="max-w-md mx-auto grid grid-cols-5 items-center">
        {/* 홈 */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg transition-colors ${
            currentTab === 'home'
              ? 'text-blue-600 font-bold'
              : 'text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <Home className={`w-5 h-5 mb-0.5 ${currentTab === 'home' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[11px] leading-tight">홈</span>
        </button>

        {/* 비품 목록 */}
        <button
          type="button"
          onClick={() => onSelectTab('assets')}
          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg transition-colors ${
            currentTab === 'assets'
              ? 'text-blue-600 font-bold'
              : 'text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <Layers className={`w-5 h-5 mb-0.5 ${currentTab === 'assets' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[11px] leading-tight">비품 목록</span>
        </button>

        {/* QR 스캔 (중앙 강조 버튼) */}
        <button
          type="button"
          onClick={() => onSelectTab('scan')}
          className="flex flex-col items-center justify-center -mt-4 group focus:outline-none"
        >
          <div
            className={`w-13 h-13 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 ${
              currentTab === 'scan'
                ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-blue-500/30'
                : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/30'
            }`}
          >
            <QrCode className="w-6 h-6 stroke-[2.2]" />
          </div>
          <span
            className={`text-[11px] mt-1 font-bold leading-tight ${
              currentTab === 'scan' ? 'text-blue-600' : 'text-slate-700'
            }`}
          >
            QR 스캔
          </span>
        </button>

        {/* 재물조사 */}
        <button
          type="button"
          onClick={() => onSelectTab('audit')}
          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg relative transition-colors ${
            currentTab === 'audit'
              ? 'text-blue-600 font-bold'
              : 'text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <div className="relative">
            <ClipboardCheck
              className={`w-5 h-5 mb-0.5 ${currentTab === 'audit' ? 'stroke-[2.5]' : ''}`}
            />
            {uninspectedCount > 0 && (
              <span className="absolute -top-1 -right-2.5 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full min-w-4 text-center">
                {uninspectedCount > 99 ? '99+' : uninspectedCount}
              </span>
            )}
          </div>
          <span className="text-[11px] leading-tight">재물조사</span>
        </button>

        {/* 더보기 */}
        <button
          type="button"
          onClick={() => onSelectTab('more')}
          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg transition-colors ${
            currentTab === 'more'
              ? 'text-blue-600 font-bold'
              : 'text-slate-500 hover:text-slate-800 font-medium'
          }`}
        >
          <MoreHorizontal
            className={`w-5 h-5 mb-0.5 ${currentTab === 'more' ? 'stroke-[2.5]' : ''}`}
          />
          <span className="text-[11px] leading-tight">더보기</span>
        </button>
      </div>
    </nav>
  );
};
