import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'full',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleTrigger}
        className={
          variant === 'compact'
            ? 'min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer'
            : 'w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 border border-amber-400/35 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>
          {isInstallable
            ? 'ติดตั้งเป็นแอปบนมือถือ'
            : isIOS
            ? 'เพิ่มลงหน้าจอโฮม (iPhone / iPad)'
            : 'เพิ่มทางลัดเป็นแอปบนมือถือ'}
        </span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <div className="h-1 gold-copper-bar" />
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/pwa-192x192.png"
                    alt="ไอคอน ใบเสนอราคา"
                    className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white object-cover shrink-0 shadow-sm"
                  />
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                      ใช้งานเหมือนแอปบนมือถือ (iOS / Android)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      เปิดใช้งานเต็มจอจากหน้าจอโฮมได้ทันที รวดเร็วไม่ต้องเข้าเบราว์เซอร์ซ้ำ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center cursor-pointer"
                  aria-label="ปิด"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="font-extrabold text-slate-950 dark:text-white flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    สำหรับ iPhone / iPad (Safari)
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                    <li>
                      แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบด้านล่างของ Safari
                    </li>
                    <li>
                      เลื่อนลงแล้วเลือก{' '}
                      <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
                    </li>
                    <li>
                      แตะ <strong>เพิ่ม (Add)</strong> เพื่อสร้างไอคอนแอปบนหน้าจอทันที
                    </li>
                  </ol>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="font-extrabold text-slate-950 dark:text-white">
                    สำหรับ Android (Google Chrome)
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                    <li>
                      แตะเมนู <strong>⋮ (จุดสามจุด)</strong> มุมขวาบนของ Chrome
                    </li>
                    <li>
                      เลือก <strong>ติดตั้งแอป (Install app)</strong> หรือ{' '}
                      <strong>เพิ่มลงในหน้าจอหลัก (Add to Home screen)</strong>
                    </li>
                  </ol>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[46px] px-4 py-2.5 text-xs font-extrabold btn-gold-copper rounded-xl cursor-pointer"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
