import React, { useState } from 'react';
import {
  HelpCircle,
  CheckSquare,
  QrCode,
  Printer,
  Tag,
  Camera,
  ChevronDown,
  ChevronUp,
  X,
  Sparkles,
  ArrowRight
} from 'lucide-react';

interface QrUsageGuideProps {
  onOpenBatchPrintAll?: () => void;
  onOpenScanner?: () => void;
}

export const QrUsageGuide: React.FC<QrUsageGuideProps> = ({
  onOpenBatchPrintAll,
  onOpenScanner
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  if (!isExpanded) {
    return (
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2 text-xs text-blue-900 font-semibold">
          <HelpCircle className="w-4 h-4 text-blue-600" />
          <span>💡 초보자도 1분이면 끝나는 비품 QR코드 생성 & 현장 재물조사 실사 가이드</span>
        </div>
        <button
          onClick={() => setIsExpanded(true)}
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 transition"
        >
          <span>안내 펼쳐보기</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 border border-blue-200 rounded-2xl p-4 sm:p-5 shadow-xs relative overflow-hidden transition-all">
      <div className="flex items-start justify-between gap-4 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-2xs shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              초보자도 쉽게 따라 하는 비품 QR코드 생성 & 현장 실사 5단계 순서
              <span className="text-[11px] font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                완전자동화
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              별도의 외부 사이트나 생성 작업 없이 앱에서 자동으로 고유 QR코드를 생성하고 A4 용지에 라벨지로 출력합니다.
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsExpanded(false)}
          className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition shrink-0"
          title="가이드 접기"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      {/* 5 Steps Flow Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
        {/* Step 1 */}
        <div className="bg-white/90 backdrop-blur-xs p-3.5 rounded-xl border border-blue-100 shadow-2xs flex flex-col justify-between hover:border-blue-300 transition">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-blue-600 mb-2">
              <span className="px-1.5 py-0.5 bg-blue-50 rounded text-[11px]">1단계</span>
              <CheckSquare className="w-4 h-4 text-blue-500" />
            </div>
            <h4 className="text-xs font-bold text-slate-900 mb-1">비품 선택하기</h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              비품 대장 목록에서 QR 라벨을 만들 비품을 체크박스로 선택하거나, [상세보기]를 엽니다.
            </p>
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-white/90 backdrop-blur-xs p-3.5 rounded-xl border border-blue-100 shadow-2xs flex flex-col justify-between hover:border-blue-300 transition">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-blue-600 mb-2">
              <span className="px-1.5 py-0.5 bg-blue-50 rounded text-[11px]">2단계</span>
              <QrCode className="w-4 h-4 text-blue-500" />
            </div>
            <h4 className="text-xs font-bold text-slate-900 mb-1">QR코드 생성/확인</h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <strong>[QR코드 일괄 인쇄]</strong> 또는 비품 상세의 <strong>[QR코드 보기]</strong>를 누르면 자동 생성됩니다.
            </p>
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-white/90 backdrop-blur-xs p-3.5 rounded-xl border border-blue-100 shadow-2xs flex flex-col justify-between hover:border-blue-300 transition">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-blue-600 mb-2">
              <span className="px-1.5 py-0.5 bg-blue-50 rounded text-[11px]">3단계</span>
              <Printer className="w-4 h-4 text-blue-500" />
            </div>
            <h4 className="text-xs font-bold text-slate-900 mb-1">A4 라벨지 인쇄</h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              24칸/14칸/8칸 규격을 고르고 <strong>[인쇄]</strong>를 눌러 A4 라벨지 또는 일반 용지에 출력합니다.
            </p>
          </div>
        </div>

        {/* Step 4 */}
        <div className="bg-white/90 backdrop-blur-xs p-3.5 rounded-xl border border-blue-100 shadow-2xs flex flex-col justify-between hover:border-blue-300 transition">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-blue-600 mb-2">
              <span className="px-1.5 py-0.5 bg-blue-50 rounded text-[11px]">4단계</span>
              <Tag className="w-4 h-4 text-blue-500" />
            </div>
            <h4 className="text-xs font-bold text-slate-900 mb-1">비품에 라벨 부착</h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              출력한 QR코드 스티커를 가위로 오려 해당 비품의 눈에 잘 띄는 전면이나 측면에 부착합니다.
            </p>
          </div>
        </div>

        {/* Step 5 */}
        <div className="bg-white/90 backdrop-blur-xs p-3.5 rounded-xl border border-blue-100 shadow-2xs flex flex-col justify-between hover:border-blue-300 transition">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-blue-600 mb-2">
              <span className="px-1.5 py-0.5 bg-blue-50 rounded text-[11px]">5단계</span>
              <Camera className="w-4 h-4 text-blue-500" />
            </div>
            <h4 className="text-xs font-bold text-slate-900 mb-1">현장 QR 실사 스캔</h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              재물조사 시 <strong>[현장 QR 실사]</strong> 카메라를 켜 비품의 QR코드를 비추면 즉시 일치 판정됩니다!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
