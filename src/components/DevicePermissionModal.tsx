import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  FolderOpen,
  Image as ImageIcon,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

export type DevicePermissionScope = 'camera' | 'gallery' | 'files';

const PERMISSION_ACK_KEY = 'jin_motor_device_permission_ack_v1';

interface AckPreferences {
  camera?: boolean;
  gallery?: boolean;
  files?: boolean;
}

export function isPermissionPrePromptDismissed(
  scope: DevicePermissionScope
): boolean {
  try {
    const raw = localStorage.getItem(PERMISSION_ACK_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as AckPreferences;
    return Boolean(parsed[scope]);
  } catch {
    return false;
  }
}

export function setPermissionPrePromptDismissed(
  scope: DevicePermissionScope,
  dismissed: boolean
): void {
  try {
    const raw = localStorage.getItem(PERMISSION_ACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as AckPreferences) : {};
    parsed[scope] = dismissed;
    localStorage.setItem(PERMISSION_ACK_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetAllDevicePermissionPrompts(): void {
  try {
    localStorage.removeItem(PERMISSION_ACK_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

interface DevicePermissionModalProps {
  scope: DevicePermissionScope | null;
  onClose: () => void;
  onProceed: () => void;
}

const SCOPE_META: Record<
  DevicePermissionScope,
  {
    title: string;
    subtitle: string;
    detail: string;
    proceedLabel: string;
    iosNote: string;
    androidNote: string;
  }
> = {
  camera: {
    title: 'ขออนุญาตเข้าถึงกล้องถ่ายภาพ (Camera)',
    subtitle: 'สำหรับถ่ายภาพใบจอง เอกสาร หรือภาพรถยนต์จริงเพื่อส่งงานทันที',
    detail:
      'ระบบจะเปิดกล้องมือถือของคุณโดยตรง หากระบบ iOS หรือ Android ขึ้นหน้าต่างขอสิทธิ์ ให้กด "อนุญาต (Allow)" เพื่อให้ถ่ายภาพได้ทันที',
    proceedLabel: 'อนุญาตและเปิดกล้องถ่ายภาพ',
    iosNote: 'iPhone / Safari: การตั้งค่า (Settings) → Safari → กล้อง (Camera) → เลือก ถาม หรือ อนุญาต',
    androidNote: 'Android / Chrome: แตะไอคอนกุญแจ/ตั้งค่าข้างแถบ URL → การอนุญาต → กล้อง → อนุญาต',
  },
  gallery: {
    title: 'ขออนุญาตเข้าถึงคลังภาพ (Photo Library)',
    subtitle: 'สำหรับเลือกรูปใบจอง รูปโบรชัวร์ หรือภาพรถยนต์จากอัลบั้มบนมือถือ',
    detail:
      'ระบบจะเปิดคลังภาพของคุณอย่างปลอดภัยโดยเข้าถึงเฉพาะรูปที่คุณเลือกเท่านั้น หากระบบถามสิทธิ์เข้าถึงรูปภาพ ให้เลือก "อนุญาตทั้งหมด" หรือ "เลือกรูปภาพ"',
    proceedLabel: 'อนุญาตและเปิดคลังภาพ',
    iosNote: 'iPhone / Safari: การตั้งค่า (Settings) → แอป → Safari → รูปภาพ (Photos) → เลือก เพิ่มเท่านั้น หรือ เต็มสิทธิ์',
    androidNote: 'Android / Chrome: การตั้งค่า → แอป → Chrome → การอนุญาต → รูปภาพและวิดีโอ → อนุญาต',
  },
  files: {
    title: 'ขออนุญาตเข้าถึงไฟล์และเอกสาร (Files)',
    subtitle: 'สำหรับเลือกไฟล์ PDF โบรชัวร์ หรือเอกสารประกอบการส่งงานไฟแนนซ์',
    detail:
      'ระบบจะเปิดตัวจัดการไฟล์ของ iOS (แอป Files) หรือ Android เพื่อเลือกไฟล์รูปภาพหรือเอกสาร PDF ที่ต้องการอัปโหลดขึ้นระบบ',
    proceedLabel: 'อนุญาตและเลือกไฟล์จากเครื่อง',
    iosNote: 'iPhone / iPad: สามารถเลือกไฟล์จาก "แอปไฟล์ (Files)" หรือ iCloud Drive ได้ทันที',
    androidNote: 'Android / Chrome: การตั้งค่า → แอป → Chrome → การอนุญาต → ไฟล์และสื่อ → อนุญาต',
  },
};

export const DevicePermissionModal: React.FC<DevicePermissionModalProps> = ({
  scope,
  onClose,
  onProceed,
}) => {
  const [dontAskAgain, setDontAskAgain] = useState(true);
  const [cameraState, setCameraState] = useState<
    'unknown' | 'granted' | 'prompt' | 'denied'
  >('unknown');

  useEffect(() => {
    if (scope !== 'camera') {
      setCameraState('unknown');
      return;
    }
    let active = true;
    const nav = navigator as Navigator & {
      permissions?: {
        query?: (descriptor: { name: string }) => Promise<{ state: string }>;
      };
    };
    if (nav.permissions && typeof nav.permissions.query === 'function') {
      nav.permissions
        .query({ name: 'camera' })
        .then((status) => {
          if (!active) return;
          if (
            status.state === 'granted' ||
            status.state === 'prompt' ||
            status.state === 'denied'
          ) {
            setCameraState(status.state);
          }
        })
        .catch(() => {
          if (active) setCameraState('unknown');
        });
    }
    return () => {
      active = false;
    };
  }, [scope]);

  if (!scope) return null;
  const meta = SCOPE_META[scope];

  const renderIcon = () => {
    if (scope === 'camera') return <Camera className="w-5 h-5" />;
    if (scope === 'gallery') return <ImageIcon className="w-5 h-5" />;
    return <FolderOpen className="w-5 h-5" />;
  };

  const handleConfirm = () => {
    if (dontAskAgain) {
      setPermissionPrePromptDismissed(scope, true);
    }
    // Call synchronously inside user gesture so iOS Safari / Android Chrome opens picker cleanly
    onProceed();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="no-print fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="h-1 gold-copper-bar" />

        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                {renderIcon()}
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                  {meta.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {meta.subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {cameraState === 'denied' && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div>
                <div className="font-extrabold">
                  สิทธิ์กล้องถูกปิดกั้นไว้บนอุปกรณ์นี้
                </div>
                <p className="mt-0.5 leading-relaxed">
                  กรุณาเปิดสิทธิ์ตามขั้นตอนด้านล่างก่อน หรือกดดำเนินการต่อเพื่อลองเลือกจากคลังภาพแทน
                </p>
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>ความปลอดภัยและความเป็นส่วนตัว</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {meta.detail}
            </p>
          </div>

          <div className="space-y-2 text-[11px] sm:text-xs">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>กรณีระบบไม่เด้งหน้าต่างถามสิทธิ์ (iOS / Android)</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
              <div>• {meta.iosNote}</div>
              <div>• {meta.androidNote}</div>
            </div>
          </div>

          <label className="flex items-center gap-2.5 min-h-[40px] cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300 select-none">
            <input
              type="checkbox"
              checked={dontAskAgain}
              onChange={(e) => setDontAskAgain(e.target.checked)}
              className="w-4 h-4 rounded accent-amber-600"
            />
            <span>จดจำการอนุญาตนี้ (ครั้งถัดไปเปิดใช้งานได้ทันทีใน 1 แตะ)</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleConfirm}
              className="w-full min-h-[48px] px-4 py-3 text-xs sm:text-sm font-extrabold btn-gold-copper rounded-xl cursor-pointer order-1 sm:order-2"
            >
              {meta.proceedLabel}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] px-4 py-3 text-xs sm:text-sm font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl cursor-pointer order-2 sm:order-1"
            >
              ยกเลิก
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
