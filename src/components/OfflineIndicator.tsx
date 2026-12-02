import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed top-16 left-3 right-3 sm:left-auto sm:right-5 sm:top-20 z-50 rounded-xl bg-amber-600 text-white px-3.5 py-2.5 text-xs font-bold shadow-xl inline-flex items-center gap-2 border border-amber-300/40"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        ขณะนี้ออฟไลน์ — คำนวณค่างวดและดูข้อมูลเดิมได้ แต่การอัปโหลด/ส่ง LINE ต้องใช้อินเทอร์เน็ต
      </span>
    </div>
  );
};
