import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImageOff,
  LayoutGrid,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { CollapsibleSection } from './CollapsibleSection';
import {
  buildVehicleGalleryLineMessage,
  GalleryScope,
  matchGalleryModelForTrimModelId,
  VEHICLE_GALLERY_MODELS,
  VehicleColorOption,
  VehicleGalleryPhoto,
} from '../data/vehicleGallery';
import { DealerSettings, QuoteSession } from '../types/dealer';
import {
  shareFinanceFilesOnly,
  shareFinanceSubmissionToLine,
} from '../utils/exportQuote';
import { calculateQuote, getLineShareUrl } from '../utils/finance';
import { buildVehicleGalleryCollageDataUrl } from '../utils/galleryCollage';
import {
  deleteOnlineUpload,
  fetchOnlineUploads,
  uploadFileOnline,
} from '../utils/uploadService';
import {
  DevicePermissionModal,
  DevicePermissionScope,
  isPermissionPrePromptDismissed,
} from './DevicePermissionModal';

const POLITE_ENDING_STORAGE_KEY = 'jin_motor_sales_polite_ending_v1';
const GALLERY_SEND_STYLE_KEY = 'jin_motor_gallery_send_style_v1';
const GALLERY_INCLUDE_TEXT_KEY = 'jin_motor_gallery_include_text_v1';
type SalesPoliteEnding = 'neutral' | 'ka' | 'krub';
type GallerySendStyle = 'collage' | 'batch_files';

interface VehicleColorsGalleryViewProps {
  settings: DealerSettings;
  activeSession: QuoteSession;
  onUpdateQuoteColor: (colorName: string) => void;
  onNotify: (message: string) => void;
}

const GalleryImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (hasError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-900 text-slate-400 p-4 text-center">
        <ImageOff className="w-6 h-6" />
        <span className="text-[11px] font-medium">ไม่สามารถโหลดรูปภาพนี้ได้</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};

export const VehicleColorsGalleryView: React.FC<VehicleColorsGalleryViewProps> = ({
  settings,
  activeSession,
  onUpdateQuoteColor,
  onNotify,
}) => {
  const calc = useMemo(
    () => calculateQuote(settings, activeSession.state),
    [settings, activeSession.state]
  );

  const [selectedModelId, setSelectedModelId] = useState<string>(() =>
    matchGalleryModelForTrimModelId(calc.trim.modelId)
  );
  const [scopeFilter, setScopeFilter] = useState<'all' | GalleryScope>('all');
  const [colorFilterId, setColorFilterId] = useState<string>('all');
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [customPhotosByModel, setCustomPhotosByModel] = useState<
    Record<string, VehicleGalleryPhoto[]>
  >({});
  const [permissionPrompt, setPermissionPrompt] = useState<{
    scope: DevicePermissionScope;
    trigger: () => void;
  } | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [politeEnding, setPoliteEnding] = useState<SalesPoliteEnding>(() => {
    try {
      const saved = localStorage.getItem(POLITE_ENDING_STORAGE_KEY);
      if (saved === 'ka' || saved === 'krub' || saved === 'neutral') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'neutral';
  });
  const [customMessage, setCustomMessage] = useState<string>('');
  const [isMessageEdited, setIsMessageEdited] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [isGalleryExpanded, setIsGalleryExpanded] = useState(false);
  const [showExteriorSection, setShowExteriorSection] = useState(true);
  const [showInteriorSection, setShowInteriorSection] = useState(false);
  const [showMessageEditor, setShowMessageEditor] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [sendStyle, setSendStyle] = useState<GallerySendStyle>(() => {
    try {
      const saved = localStorage.getItem(GALLERY_SEND_STYLE_KEY);
      if (saved === 'collage' || saved === 'batch_files') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'collage';
  });
  const [includeText, setIncludeText] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(GALLERY_INCLUDE_TEXT_KEY);
      if (saved === 'false') return false;
    } catch {
      // Ignore storage errors
    }
    return true;
  });
  const [collagePreview, setCollagePreview] = useState<{
    dataUrl: string;
    filename: string;
    count: number;
  } | null>(null);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const gallerySectionRef = useRef<HTMLElement | null>(null);
  const sharePanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(POLITE_ENDING_STORAGE_KEY, politeEnding);
    } catch {
      // Ignore storage errors
    }
  }, [politeEnding]);

  useEffect(() => {
    try {
      localStorage.setItem(GALLERY_SEND_STYLE_KEY, sendStyle);
    } catch {
      // Ignore storage errors
    }
  }, [sendStyle]);

  useEffect(() => {
    try {
      localStorage.setItem(GALLERY_INCLUDE_TEXT_KEY, String(includeText));
    } catch {
      // Ignore storage errors
    }
  }, [includeText]);

  useEffect(() => {
    return () => {
      Object.values(customPhotosByModel)
        .flat()
        .forEach((p) => {
          if (p.imageUrl.startsWith('blob:')) {
            URL.revokeObjectURL(p.imageUrl);
          }
        });
    };
  }, [customPhotosByModel]);

  const currentModel = useMemo(() => {
    return (
      VEHICLE_GALLERY_MODELS.find((m) => m.id === selectedModelId) ||
      VEHICLE_GALLERY_MODELS[0]
    );
  }, [selectedModelId]);

  const modelPhotos = useMemo(() => {
    const customList = customPhotosByModel[currentModel.id] || [];
    return [...customList, ...currentModel.photos];
  }, [currentModel, customPhotosByModel]);

  const filteredPhotos = useMemo(() => {
    return modelPhotos.filter((p) => {
      if (scopeFilter !== 'all' && p.scope !== scopeFilter) return false;
      if (colorFilterId !== 'all' && p.colorId !== colorFilterId) return false;
      return true;
    });
  }, [modelPhotos, scopeFilter, colorFilterId]);

  const selectedPhotos = useMemo(() => {
    return modelPhotos.filter((p) => selectedPhotoIds.includes(p.id));
  }, [modelPhotos, selectedPhotoIds]);

  const politeSuffix =
    politeEnding === 'ka' ? 'ค่ะ' : politeEnding === 'krub' ? 'ครับ' : '';

  const generatedMessage = useMemo(() => {
    const uniqueColorNames = Array.from(
      new Set(selectedPhotos.map((p) => p.colorName))
    );
    return buildVehicleGalleryLineMessage({
      modelName: currentModel.name,
      selectedColors: uniqueColorNames,
      photoCount: selectedPhotos.length,
      politeSuffix,
    });
  }, [currentModel.name, selectedPhotos, politeSuffix]);

  useEffect(() => {
    if (!isMessageEdited) {
      setCustomMessage(generatedMessage);
    }
  }, [generatedMessage, isMessageEdited]);

  // Reset filters when changing model
  const handleSelectModel = (modelId: string) => {
    setSelectedModelId(modelId);
    setScopeFilter('all');
    setColorFilterId('all');
    setSelectedPhotoIds([]);
    setIsMessageEdited(false);
    setLightboxIndex(null);
  };

  const togglePhotoSelection = (photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId)
        ? prev.filter((id) => id !== photoId)
        : [...prev, photoId]
    );
  };

  const getColorPhotos = (colorId: string) =>
    modelPhotos.filter((p) => p.colorId === colorId);

  const handleToggleColorBatch = (color: VehicleColorOption) => {
    const matchingIds = getColorPhotos(color.id).map((p) => p.id);
    if (matchingIds.length === 0) return;

    const allAlreadySelected = matchingIds.every((id) =>
      selectedPhotoIds.includes(id)
    );
    if (allAlreadySelected) {
      setSelectedPhotoIds((prev) =>
        prev.filter((id) => !matchingIds.includes(id))
      );
      onNotify(`นำภาพสี ${color.nameEn} ออกจากรายการส่งแล้ว`);
    } else {
      setSelectedPhotoIds((prev) => Array.from(new Set([...prev, ...matchingIds])));
      onNotify(
        `เลือกภาพสี ${color.nameEn} (${matchingIds.length} ภาพ) เตรียมส่งแล้ว`
      );
    }
  };

  const handleFocusColorInGallery = (color: VehicleColorOption) => {
    setScopeFilter(color.scope);
    setColorFilterId(color.id);
    setIsGalleryExpanded(true);
    window.setTimeout(() => {
      gallerySectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  const handleSelectAllFiltered = () => {
    const visibleIds = filteredPhotos.map((p) => p.id);
    if (visibleIds.length === 0) return;
    setSelectedPhotoIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    onNotify(`เลือกรูปภาพที่แสดงอยู่ทั้งหมด ${visibleIds.length} ภาพแล้ว`);
  };

  const handleClearSelection = () => {
    setSelectedPhotoIds([]);
    setIsMessageEdited(false);
    onNotify('ล้างรายการรูปที่เลือกแล้ว');
  };

  useEffect(() => {
    let active = true;
    fetchOnlineUploads({ category: 'gallery' }).then((records) => {
      if (!active || records.length === 0) return;
      setCustomPhotosByModel((prev) => {
        const next = { ...prev };
        records.forEach((rec) => {
          const targetModel = rec.quoteId || currentModel.id;
          const list = next[targetModel] || [];
          if (!list.some((p) => p.imageUrl === rec.url)) {
            next[targetModel] = [
              ...list,
              {
                id: rec.id,
                modelGroupId: targetModel,
                scope: 'exterior',
                colorId: 'custom',
                colorName: 'ภาพออนไลน์จากอุปกรณ์',
                angleLabel:
                  rec.originalName.replace(/\.[^.]+$/, '') || 'รูปเพิ่มเติม',
                imageUrl: rec.url,
                isCustom: true,
              },
            ];
          }
        });
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [currentModel.id]);

  const triggerWithPermission = (
    scope: DevicePermissionScope,
    action: () => void
  ) => {
    if (isPermissionPrePromptDismissed(scope)) {
      action();
      return;
    }
    setPermissionPrompt({ scope, trigger: action });
  };

  const handleAddCustomPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const targetScope: GalleryScope =
      scopeFilter === 'interior' ? 'interior' : 'exterior';
    const added: VehicleGalleryPhoto[] = files.map((file, idx) => ({
      id: `custom-photo-${Date.now()}-${idx}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      modelGroupId: currentModel.id,
      scope: targetScope,
      colorId: 'custom',
      colorName: 'ภาพเพิ่มเติมจากเครื่อง',
      angleLabel: file.name.replace(/\.[^.]+$/, '') || `รูปที่ ${idx + 1}`,
      imageUrl: URL.createObjectURL(file),
      isCustom: true,
    }));

    setCustomPhotosByModel((prev) => ({
      ...prev,
      [currentModel.id]: [...added, ...(prev[currentModel.id] || [])],
    }));
    setSelectedPhotoIds((prev) => [...prev, ...added.map((a) => a.id)]);
    onNotify(`เพิ่มรูปภาพ ${files.length} รูปเข้ารุ่น ${currentModel.name} และกำลังอัปโหลดออนไลน์`);

    added.forEach((entry, idx) => {
      const file = files[idx];
      void uploadFileOnline({
        file,
        category: 'gallery',
        quoteId: currentModel.id,
      }).then((rec) => {
        setCustomPhotosByModel((prev) => ({
          ...prev,
          [currentModel.id]: (prev[currentModel.id] || []).map((item) => {
            if (item.id !== entry.id) return item;
            if (item.imageUrl.startsWith('blob:')) {
              URL.revokeObjectURL(item.imageUrl);
            }
            return { ...item, imageUrl: rec.url };
          }),
        }));
      }).catch(() => {});
    });
  };

  const handleRemoveCustomPhoto = (photo: VehicleGalleryPhoto) => {
    if (photo.imageUrl.startsWith('/api/uploads/')) {
      const fname = photo.imageUrl.split('/').pop();
      if (fname) void deleteOnlineUpload(fname);
    }
    if (photo.imageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photo.imageUrl);
    }
    setCustomPhotosByModel((prev) => ({
      ...prev,
      [currentModel.id]: (prev[currentModel.id] || []).filter(
        (item) => item.id !== photo.id
      ),
    }));
    setSelectedPhotoIds((prev) => prev.filter((id) => id !== photo.id));
    onNotify('นำรูปภาพออกแล้ว');
  };

  const buildImageFiles = async (photos: VehicleGalleryPhoto[]): Promise<File[]> => {
    const results = await Promise.all(
      photos.map(async (photo, i) => {
        try {
          const res = await fetch(photo.imageUrl);
          const blob = await res.blob();
          const ext = blob.type.includes('png') ? 'png' : 'jpg';
          const cleanModel = currentModel.name.replace(/[^\w\u0E00-\u0E7F]+/g, '_');
          const cleanAngle = `${photo.colorName}_${photo.angleLabel}`
            .replace(/[^\w\u0E00-\u0E7F]+/g, '_')
            .slice(0, 40);
          return new File([blob], `${cleanModel}_${cleanAngle}_${i + 1}.${ext}`, {
            type: blob.type || 'image/jpeg',
          });
        } catch {
          return null;
        }
      })
    );
    return results.filter((f): f is File => f !== null);
  };

  const handleDownloadSinglePhoto = async (photo: VehicleGalleryPhoto) => {
    try {
      const res = await fetch(photo.imageUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const ext = blob.type.includes('png') ? 'png' : 'jpg';
      link.href = url;
      link.download = `${currentModel.id}_${photo.angleLabel.replace(
        /\s+/g,
        '_'
      )}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(`ดาวน์โหลดภาพ "${photo.angleLabel}" เรียบร้อยแล้ว`);
    } catch {
      onNotify('ไม่สามารถดาวน์โหลดภาพนี้ได้');
    }
  };

  const handleDownloadSelectedPhotos = async () => {
    const targets = selectedPhotos;
    if (targets.length === 0) {
      onNotify('กรุณาเลือกรูปภาพที่ต้องการดาวน์โหลดก่อน');
      return;
    }
    for (let i = 0; i < targets.length; i++) {
      await handleDownloadSinglePhoto(targets[i]);
      if (i < targets.length - 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 220));
      }
    }
  };

  const handleShareCollageWithLine = async (
    overridePhotos?: VehicleGalleryPhoto[],
    overrideCaption?: string
  ) => {
    const targets = overridePhotos || selectedPhotos;
    if (targets.length === 0) {
      onNotify('กรุณาเลือกรูปภาพอย่างน้อย 1 รูป');
      return;
    }

    setIsSharing(true);
    try {
      const { blob, filename } = await buildVehicleGalleryCollageDataUrl({
        modelName: currentModel.name,
        photos: targets,
        showroomName: settings.showroom.showroomName,
        salesName: settings.showroom.salesName,
        salesPhone: settings.showroom.salesPhone,
        anonymousMode: activeSession.state.anonymousMode,
      });
      const collageFile = new File([blob], filename, { type: 'image/png' });
      const caption = overrideCaption ?? customMessage;

      const result = await shareFinanceSubmissionToLine(
        [collageFile],
        caption,
        `${currentModel.name} (รวม ${targets.length} ภาพ)`
      );

      if (result === 'shared_with_files' || result === 'shared_text_only') {
        onNotify(
          `เปิดหน้าต่างส่งภาพรวม ${targets.length} มุมพร้อมข้อความเข้า LINE แล้ว`
        );
      } else if (result === 'shared_files_only') {
        await navigator.clipboard.writeText(caption).catch(() => {});
        onNotify(
          `เปิดแชร์ภาพรวม ${targets.length} มุมแล้ว และคัดลอกข้อความไว้ให้วางใน LINE ได้ทันที`
        );
      } else if (result === 'permission_denied') {
        onNotify('เบราว์เซอร์จำกัดสิทธิ์การแชร์ กรุณากดโหลดภาพรวม (PNG) เพื่อส่งเข้า LINE');
      } else {
        await navigator.clipboard.writeText(caption).catch(() => {});
        await shareFinanceFilesOnly([collageFile], currentModel.name);
        window.open(getLineShareUrl(caption), '_blank', 'noopener,noreferrer');
        onNotify(
          `รวม ${targets.length} ภาพเป็นไฟล์เดียว คัดลอกข้อความ และเปิดหน้าต่าง LINE แล้ว`
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถรวมและแชร์รูปภาพได้ กรุณาลองกดโหลดภาพรวม (PNG)');
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handlePreviewCollage = async () => {
    if (selectedPhotos.length === 0) {
      onNotify('กรุณาเลือกรูปภาพที่ต้องการรวมอย่างน้อย 1 รูป');
      return;
    }
    setIsSharing(true);
    try {
      const { dataUrl, filename } = await buildVehicleGalleryCollageDataUrl({
        modelName: currentModel.name,
        photos: selectedPhotos,
        showroomName: settings.showroom.showroomName,
        salesName: settings.showroom.salesName,
        salesPhone: settings.showroom.salesPhone,
        anonymousMode: activeSession.state.anonymousMode,
      });
      setCollagePreview({
        dataUrl,
        filename,
        count: selectedPhotos.length,
      });
    } catch {
      onNotify('ไม่สามารถสร้างภาพตัวอย่างรวมมุมได้');
    } finally {
      setIsSharing(false);
    }
  };

  const handleDownloadCollage = async () => {
    if (selectedPhotos.length === 0) {
      onNotify('กรุณาเลือกรูปภาพที่ต้องการรวมอย่างน้อย 1 รูป');
      return;
    }
    setIsSharing(true);
    try {
      const { blob, filename } = await buildVehicleGalleryCollageDataUrl({
        modelName: currentModel.name,
        photos: selectedPhotos,
        showroomName: settings.showroom.showroomName,
        salesName: settings.showroom.salesName,
        salesPhone: settings.showroom.salesPhone,
        anonymousMode: activeSession.state.anonymousMode,
      });
      const file = new File([blob], filename, { type: 'image/png' });
      const res = await shareFinanceFilesOnly(
        [file],
        `${currentModel.name} (รวม ${selectedPhotos.length} ภาพ)`
      );
      if (res === 'shared') {
        onNotify('เปิดหน้าต่างบันทึกรูปภาพรวมมุมเรียบร้อยแล้ว');
      } else {
        onNotify(`ดาวน์โหลดภาพรวม ${selectedPhotos.length} มุมเรียบร้อยแล้ว`);
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถสร้างไฟล์ภาพรวมมุมได้');
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleShareSelectedWithLine = async (
    overridePhotos?: VehicleGalleryPhoto[],
    overrideCaption?: string
  ) => {
    const targets = overridePhotos || selectedPhotos;
    if (targets.length === 0) {
      onNotify('กรุณาเลือกรูปภาพที่ต้องการส่งเข้า LINE อย่างน้อย 1 รูป');
      return;
    }

    setIsSharing(true);
    try {
      const files = await buildImageFiles(targets);
      const caption = overrideCaption ?? customMessage;
      const result = await shareFinanceSubmissionToLine(
        files,
        caption,
        `${currentModel.name} (${targets.length} ภาพ)`
      );

      if (result === 'shared_with_files' || result === 'shared_text_only') {
        onNotify(`เปิดหน้าต่างแชร์ ${files.length} รูปพร้อมกันเข้า LINE แล้ว`);
      } else if (result === 'shared_files_only') {
        await navigator.clipboard.writeText(caption).catch(() => {});
        onNotify(
          `เปิดแชร์ ${files.length} รูปพร้อมกันแล้ว และคัดลอกข้อความไว้ในคลิปบอร์ดให้วางต่อในแชท LINE ได้ทันที`
        );
      } else if (result === 'permission_denied') {
        onNotify('เบราว์เซอร์จำกัดสิทธิ์การแชร์ กรุณาใช้ปุ่มส่งรวมเป็นภาพเดียว');
      } else {
        await navigator.clipboard.writeText(caption).catch(() => {});
        await shareFinanceFilesOnly(files, currentModel.name);
        window.open(getLineShareUrl(caption), '_blank', 'noopener,noreferrer');
        onNotify(
          `บันทึกรูปภาพทั้ง ${files.length} รูปพร้อมข้อความ และเปิดหน้าต่าง LINE แล้ว`
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถแชร์รูปอัตโนมัติได้ กรุณาลองใช้ปุ่มส่งรวมเป็นภาพเดียว');
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleShareCollageImagesOnly = async (
    overridePhotos?: VehicleGalleryPhoto[]
  ) => {
    const targets = overridePhotos || selectedPhotos;
    if (targets.length === 0) {
      onNotify('กรุณาเลือกรูปภาพอย่างน้อย 1 รูป');
      return;
    }
    setIsSharing(true);
    try {
      const { blob, filename } = await buildVehicleGalleryCollageDataUrl({
        modelName: currentModel.name,
        photos: targets,
        showroomName: settings.showroom.showroomName,
        salesName: settings.showroom.salesName,
        salesPhone: settings.showroom.salesPhone,
        anonymousMode: activeSession.state.anonymousMode,
      });
      const collageFile = new File([blob], filename, { type: 'image/png' });
      const res = await shareFinanceFilesOnly(
        [collageFile],
        `${currentModel.name} (${targets.length} มุม)`
      );
      if (res === 'shared') {
        onNotify(`เปิดหน้าต่างส่งภาพรวม ${targets.length} มุม (ไม่มีข้อความ) เข้า LINE แล้ว`);
      } else if (res === 'permission_denied') {
        onNotify('เบราว์เซอร์จำกัดสิทธิ์การแชร์ กรุณากดโหลดภาพรวม (PNG)');
      } else {
        onNotify(`ดาวน์โหลดภาพรวม ${targets.length} มุมสำหรับส่งเข้า LINE แล้ว`);
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถส่งภาพรวมได้ กรุณาลองกดโหลดภาพรวม (PNG)');
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleShareImagesOnly = async (overridePhotos?: VehicleGalleryPhoto[]) => {
    const targets = overridePhotos || selectedPhotos;
    if (targets.length === 0) {
      onNotify('กรุณาเลือกรูปภาพอย่างน้อย 1 รูป');
      return;
    }
    setIsSharing(true);
    try {
      const files = await buildImageFiles(targets);
      const res = await shareFinanceFilesOnly(
        files,
        `${currentModel.name} (${files.length} ภาพ)`
      );
      if (res === 'shared') {
        onNotify(
          files.length === 1
            ? 'เปิดหน้าต่างส่งรูปปกติ (ไม่มีข้อความ) เข้า LINE แล้ว'
            : `เปิดหน้าต่างส่งรูปปกติทั้ง ${files.length} รูป (ไม่มีข้อความ) เข้า LINE แล้ว`
        );
      } else if (res === 'permission_denied') {
        onNotify('ไม่ได้รับสิทธิ์แชร์อัตโนมัติ กรุณากดปุ่มดาวน์โหลด');
      } else {
        onNotify(`ดาวน์โหลดรูปภาพทั้ง ${files.length} รูปเพื่อส่งเข้า LINE ได้ทันที`);
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('เกิดข้อผิดพลาดในการเตรียมรูปภาพ');
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleQuickColorShare = (
    photos: VehicleGalleryPhoto[],
    caption: string
  ) => {
    if (!includeText) {
      if (sendStyle === 'collage') {
        return handleShareCollageImagesOnly(photos);
      }
      return handleShareImagesOnly(photos);
    }
    if (sendStyle === 'collage') {
      return handleShareCollageWithLine(photos, caption);
    }
    return handleShareSelectedWithLine(photos, caption);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2000);
      onNotify('คัดลอกข้อความแนะนำสีรถเรียบร้อยแล้ว');
    } catch {
      onNotify('ไม่สามารถคัดลอกข้อความได้');
    }
  };

  // Keyboard support for lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredPhotos.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredPhotos.length) % filteredPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, filteredPhotos.length]);

  const activeLightboxPhoto =
    lightboxIndex !== null ? filteredPhotos[lightboxIndex] || null : null;

  const availableColorFilters = useMemo(() => {
    if (scopeFilter === 'exterior') return currentModel.exteriorColors;
    if (scopeFilter === 'interior') return currentModel.interiorColors;
    return [...currentModel.exteriorColors, ...currentModel.interiorColors];
  }, [currentModel, scopeFilter]);

  return (
    <div className={`space-y-6 ${selectedPhotos.length > 0 ? 'pb-24' : 'pb-6'}`}>
      {/* Header & Model Switcher */}
      <section className="card-premium rounded-2xl overflow-hidden">
        <div className="h-1 gold-copper-bar" />
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
                สีรถยนต์และภาพประกอบ (Vehicle Colors &amp; Gallery)
              </div>
              <h1 className="text-lg sm:text-2xl font-extrabold text-slate-950 dark:text-white mt-0.5">
                {currentModel.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                {currentModel.subtitle} · เลือกรูปภาพตามรุ่นและสีเพื่อดูขยาย ดาวน์โหลด หรือส่งต่อให้ลูกค้าทาง LINE ได้ทันที
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerWithPermission('camera', () =>
                    cameraInputRef.current?.click()
                  )
                }
                className="min-h-[44px] px-3.5 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>ถ่ายภาพรถ</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerWithPermission('gallery', () =>
                    uploadInputRef.current?.click()
                  )
                }
                className="min-h-[44px] px-3.5 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>เพิ่มเติม (คลังภาพ)</span>
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                multiple
                onChange={handleAddCustomPhotos}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleAddCustomPhotos}
                className="hidden"
              />
            </div>
          </div>

          {/* Model Tabs */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              เลือกรุ่นรถยนต์ที่ต้องการนำเสนอ:
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {VEHICLE_GALLERY_MODELS.map((model) => {
                const isActive = model.id === currentModel.id;
                const totalCount =
                  model.photos.length +
                  (customPhotosByModel[model.id]?.length || 0);
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => handleSelectModel(model.id)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-left transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'btn-gold-copper border-amber-400 shadow-sm'
                        : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-extrabold">
                      {model.name}
                    </div>
                    <div
                      className={`text-[11px] font-mono-num ${
                        isActive
                          ? 'text-slate-900/80 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      ภายนอก {model.exteriorColors.length} สี · ภายใน{' '}
                      {model.interiorColors.length} สี · {totalCount} ภาพ
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: สีตัวถังภายนอก (Exterior Colors) */}
      <CollapsibleSection
        title={`สีตัวถังภายนอก (${currentModel.exteriorColors.length} สี)`}
        subtitle="1. สีตัวถังภายนอก (Exterior Colors)"
        summary={`${currentModel.exteriorColors.length} สี · โหมด ${
          sendStyle === 'collage' ? 'รวมเป็น 1 ภาพ' : 'ส่งรูปปกติ'
        }${includeText ? ' + ข้อความ' : ' (ไม่มีข้อความ)'}`}
        isOpen={showExteriorSection}
        onToggle={() => setShowExteriorSection((v) => !v)}
        actionLabel="เพิ่มเติม"
        onAction={() => {
          setScopeFilter('exterior');
          triggerWithPermission('gallery', () =>
            uploadInputRef.current?.click()
          );
        }}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setSendStyle('collage')}
                className={`min-h-[40px] px-3 py-1.5 text-[11px] font-bold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  sendStyle === 'collage'
                    ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>ส่งรวมเป็น 1 ภาพ</span>
              </button>
              <button
                type="button"
                onClick={() => setSendStyle('batch_files')}
                className={`min-h-[40px] px-3 py-1.5 text-[11px] font-bold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  sendStyle === 'batch_files'
                    ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>ส่งรูปปกติ (ไม่รวมภาพ)</span>
              </button>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setIncludeText(true)}
                className={`min-h-[40px] px-3 py-1.5 text-[11px] font-bold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  includeText
                    ? 'bg-[#06C755] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <MessageSquare className="w-3 h-3" />
                <span>แนบข้อความ</span>
              </button>
              <button
                type="button"
                onClick={() => setIncludeText(false)}
                className={`min-h-[40px] px-3 py-1.5 text-[11px] font-bold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  !includeText
                    ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>ส่งเฉพาะรูป (ไม่มีข้อความ)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {currentModel.exteriorColors.map((color) => {
              const colorPhotos = getColorPhotos(color.id);
              const selectedCount = colorPhotos.filter((p) =>
                selectedPhotoIds.includes(p.id)
              ).length;
              const isAllSelected =
                colorPhotos.length > 0 && selectedCount === colorPhotos.length;
              const isFiltered = colorFilterId === color.id;

              return (
                <article
                  key={color.id}
                  className={`rounded-xl border overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 ${
                    isAllSelected || isFiltered
                      ? 'border-amber-500 bg-amber-50/35 dark:bg-amber-500/10 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70'
                  }`}
                >
                  <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    <GalleryImage
                      src={color.coverImageUrl}
                      alt={`${currentModel.name} ${color.nameEn} ${color.nameTh}`}
                      className={`w-full h-full object-cover ${
                        color.coverImageClass || ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleFocusColorInGallery(color)}
                      className="absolute bottom-2.5 right-2.5 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-950 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>ดูทุกมุม ({colorPhotos.length})</span>
                    </button>
                  </div>

                  <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-6 h-6 rounded-full shrink-0 shadow-inner border"
                          style={{
                            backgroundColor: color.swatchHex,
                            borderColor: color.swatchBorderHex || 'rgba(15,23,42,0.2)',
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-950 dark:text-white truncate">
                            {color.nameEn}
                          </div>
                          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {color.nameTh} ·{' '}
                            <span className="font-mono-num">
                              {colorPhotos.length} ภาพ
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {color.description}
                      </p>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleColorBatch(color)}
                          className={`flex-1 min-h-[42px] px-3 py-1.5 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                            isAllSelected
                              ? 'btn-gold-copper'
                              : 'bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300'
                          }`}
                        >
                          {isAllSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span>
                            {isAllSelected
                              ? `เลือกไว้แล้ว (${colorPhotos.length})`
                              : `เลือกสีนี้ (${colorPhotos.length} ภาพ)`}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleQuickColorShare(
                              colorPhotos,
                              buildVehicleGalleryLineMessage({
                                modelName: currentModel.name,
                                selectedColors: [`${color.nameEn} (${color.nameTh})`],
                                photoCount: colorPhotos.length,
                                politeSuffix,
                              })
                            )
                          }
                          disabled={isSharing}
                          className="min-h-[42px] px-3 py-1.5 text-xs font-bold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                          title={
                            sendStyle === 'collage'
                              ? `ส่งรวมทุกมุมสี ${color.nameEn} เป็นภาพเดียวเข้า LINE`
                              : `ส่งภาพสี ${color.nameEn} ทั้ง ${colorPhotos.length} ภาพพร้อมกันเข้า LINE`
                          }
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>
                            ส่ง LINE ({colorPhotos.length})
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuoteColor(`${color.nameEn} (${color.nameTh})`)
                        }
                        className="w-full min-h-[38px] px-3 py-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        ใช้สีนี้ระบุในใบเสนอราคา / ส่งไฟแนนซ์
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </CollapsibleSection>

      {/* Section 2: สีภายในห้องโดยสาร (Interior Colors - Collapsible) */}
      <CollapsibleSection
        title={`สีภายในห้องโดยสาร (${currentModel.interiorColors.length} แบบ)`}
        subtitle="2. สีภายในห้องโดยสาร (Interior Colors)"
        summary={`${currentModel.interiorColors
          .map((i) => i.nameTh)
          .join(' / ')} · กดแสดงเพื่อเลือกภาพคอนโซลและเบาะนั่ง`}
        isOpen={showInteriorSection}
        onToggle={() => setShowInteriorSection((v) => !v)}
        actionLabel="เพิ่มเติม"
        onAction={() => {
          setScopeFilter('interior');
          triggerWithPermission('gallery', () =>
            uploadInputRef.current?.click()
          );
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentModel.interiorColors.map((interior) => {
            const intPhotos = getColorPhotos(interior.id);
            const selectedCount = intPhotos.filter((p) =>
              selectedPhotoIds.includes(p.id)
            ).length;
            const isAllSelected =
              intPhotos.length > 0 && selectedCount === intPhotos.length;

            return (
              <article
                key={interior.id}
                className={`rounded-xl border overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 ${
                  isAllSelected
                    ? 'border-amber-500 bg-amber-50/35 dark:bg-amber-500/10 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70'
                }`}
              >
                <div className="relative aspect-[16/10] bg-slate-100 dark:bg-slate-950 overflow-hidden">
                  <GalleryImage
                    src={interior.coverImageUrl}
                    alt={`${currentModel.name} ${interior.nameTh}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleFocusColorInGallery(interior)}
                    className="absolute bottom-2.5 right-2.5 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-950 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>ดูรายละเอียดภายใน ({intPhotos.length})</span>
                  </button>
                </div>

                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        <span
                          className="w-6 h-6 rounded-full border border-white dark:border-slate-900 shadow-sm"
                          style={{ backgroundColor: interior.swatchHex }}
                          aria-hidden="true"
                        />
                        {interior.secondaryHex && (
                          <span
                            className="w-5 h-5 rounded-full border border-white dark:border-slate-900 shadow-sm"
                            style={{ backgroundColor: interior.secondaryHex }}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div>
                        <div className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                          {interior.nameEn} · {interior.nameTh}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          ภาพรายละเอียดห้องโดยสาร {intPhotos.length} ภาพ
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {interior.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleColorBatch(interior)}
                      className={`flex-1 min-h-[42px] px-3 py-2 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isAllSelected
                          ? 'btn-gold-copper'
                          : 'bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300'
                      }`}
                    >
                      {isAllSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>
                        {isAllSelected
                          ? `เลือกภายในครบแล้ว (${intPhotos.length})`
                          : `เลือกภายในสีนี้ (${intPhotos.length} ภาพ)`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleQuickColorShare(
                          intPhotos,
                          buildVehicleGalleryLineMessage({
                            modelName: currentModel.name,
                            selectedColors: [`${interior.nameTh}`],
                            photoCount: intPhotos.length,
                            politeSuffix,
                          })
                        )
                      }
                      disabled={isSharing}
                      className="min-h-[42px] px-3.5 py-2 text-xs font-bold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>ส่ง LINE ({intPhotos.length})</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </CollapsibleSection>

      {/* Section 3: ภาพรายละเอียดตัวรถ (Vehicle Gallery) */}
      <section
        ref={gallerySectionRef}
        className="card-premium rounded-2xl p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-3 ${
            isGalleryExpanded
              ? 'pb-3 border-b border-slate-100 dark:border-slate-800'
              : ''
          }`}
        >
          <div>
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
              3. ภาพรายละเอียดตัวรถ (Vehicle Gallery)
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 dark:text-white mt-0.5">
              ภาพมุมต่าง ๆ ทั้งภายนอกและภายใน (
              {isGalleryExpanded ? 'แสดง ' : 'ทั้งหมด '}
              <span className="font-mono-num">{filteredPhotos.length}</span> /{' '}
              <span className="font-mono-num">{modelPhotos.length}</span> ภาพ)
            </h2>
            {!isGalleryExpanded && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ซ่อนรูปภาพไว้เพื่อลดความรกของหน้าจอ กดปุ่ม &quot;แสดงรูปภาพ&quot; เพื่อดูหรือเลือกทีละมุม
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                triggerWithPermission('gallery', () =>
                  uploadInputRef.current?.click()
                )
              }
              className="min-h-[42px] px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
              <span>เพิ่มเติม</span>
            </button>
            {isGalleryExpanded && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="min-h-[42px] px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                เลือกทั้งหมดที่แสดง
              </button>
            )}
            {selectedPhotoIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="min-h-[42px] px-3 py-1.5 text-xs font-bold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                ล้างที่เลือก ({selectedPhotoIds.length})
              </button>
            )}
            <button
              type="button"
              aria-expanded={isGalleryExpanded}
              onClick={() => setIsGalleryExpanded((prev) => !prev)}
              className={`min-h-[42px] px-3.5 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isGalleryExpanded
                  ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                  : 'bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 border border-amber-400/35'
              }`}
            >
              {isGalleryExpanded ? (
                <>
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>ซ่อนรูปภาพ</span>
                  <ChevronUp className="w-4 h-4 shrink-0" />
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>แสดงรูปภาพ ({filteredPhotos.length})</span>
                  <ChevronDown className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </div>

        {isGalleryExpanded && (
          <>
            {/* Scope & Color Filter Toolbar */}
            <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 inline-flex items-center gap-1 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              หมวดหมู่:
            </span>
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'exterior', label: 'ภายนอก (Exterior)' },
                { id: 'interior', label: 'ภายใน (Interior)' },
              ] as const
            ).map((tab) => {
              const active = scopeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setScopeFilter(tab.id);
                    setColorFilterId('all');
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setColorFilterId('all')}
              className={`min-h-[36px] px-3 py-1 text-xs font-bold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                colorFilterId === 'all'
                  ? 'btn-gold-copper border-amber-400'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              ทุกสี
            </button>
            {availableColorFilters.map((c) => {
              const active = colorFilterId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColorFilterId(c.id)}
                  className={`min-h-[36px] px-3 py-1 text-xs font-bold rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'btn-gold-copper border-amber-400'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border shrink-0"
                    style={{
                      backgroundColor: c.swatchHex,
                      borderColor: c.swatchBorderHex || 'rgba(15,23,42,0.25)',
                    }}
                    aria-hidden="true"
                  />
                  <span>{c.nameEn}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Photo Grid */}
        {filteredPhotos.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
              ไม่พบภาพในตัวกรองที่เลือก
            </div>
            <button
              type="button"
              onClick={() => {
                setScopeFilter('all');
                setColorFilterId('all');
              }}
              className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              แสดงภาพทั้งหมดของรุ่นนี้
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredPhotos.map((photo, index) => {
              const isSelected = selectedPhotoIds.includes(photo.id);
              return (
                <div
                  key={photo.id}
                  className={`rounded-xl border overflow-hidden flex flex-col transition-all duration-150 ${
                    isSelected
                      ? 'border-amber-500 ring-2 ring-amber-400/40 bg-amber-50/40 dark:bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70'
                  }`}
                >
                  <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-950 overflow-hidden group">
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(index)}
                      className="w-full h-full block cursor-pointer"
                      aria-label={`ขยายดูภาพ ${photo.colorName} ${photo.angleLabel}`}
                    >
                      <GalleryImage
                        src={photo.imageUrl}
                        alt={`${currentModel.name} ${photo.colorName} ${photo.angleLabel}`}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    </button>

                    {/* Selection Checkbox */}
                    <button
                      type="button"
                      onClick={() => togglePhotoSelection(photo.id)}
                      aria-label={isSelected ? 'ยกเลิกการเลือกภาพนี้' : 'เลือกภาพนี้'}
                      className={`absolute top-2 left-2 min-w-[36px] min-h-[36px] rounded-lg inline-flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
                        isSelected
                          ? 'btn-gold-copper'
                          : 'bg-slate-950/70 hover:bg-slate-950 text-white'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <span className="w-4 h-4 rounded border-2 border-white/85" />
                      )}
                    </button>

                    {/* Quick Zoom */}
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(index)}
                      aria-label="ขยายดูรูป"
                      className="absolute bottom-2 right-2 min-w-[34px] min-h-[34px] px-2 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-2.5 sm:p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 truncate">
                        {photo.scope === 'interior' ? 'ภายในห้องโดยสาร' : 'ภายนอกตัวรถ'} ·{' '}
                        {photo.colorName}
                      </div>
                      <div className="text-xs font-extrabold text-slate-950 dark:text-white mt-0.5 line-clamp-1">
                        {photo.angleLabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => togglePhotoSelection(photo.id)}
                        className={`flex-1 min-h-[36px] px-2 py-1 text-[11px] font-bold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer ${
                          isSelected
                            ? 'btn-gold-copper'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3 h-3 shrink-0" />
                            <span>เลือกแล้ว</span>
                          </>
                        ) : (
                          <span>เลือกรูป</span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isSharing}
                        onClick={() => handleShareImagesOnly([photo])}
                        aria-label={`ส่งภาพ ${photo.angleLabel} เข้า LINE (ไม่มีข้อความ)`}
                        title="ส่งรูปนี้เข้า LINE (ไม่มีข้อความ)"
                        className="min-w-[36px] min-h-[36px] px-2 rounded-lg bg-[#06C755] hover:bg-[#05b24c] text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-60"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadSinglePhoto(photo)}
                        aria-label={`ดาวน์โหลดภาพ ${photo.angleLabel}`}
                        title="ดาวน์โหลดรูปนี้"
                        className="min-w-[36px] min-h-[36px] px-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      {photo.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomPhoto(photo)}
                          aria-label="ลบรูปที่อัปโหลด"
                          title="นำรูปนี้ออก"
                          className="min-w-[36px] min-h-[36px] px-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </section>

      {/* LINE Share & Download Panel */}
      <section
        ref={sharePanelRef}
        className="card-premium rounded-2xl overflow-hidden scroll-mt-20"
      >
        <div className="h-1.5 gold-copper-bar" />
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#06C755] text-white inline-flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                  เตรียมส่งภาพประกอบรถยนต์เข้า LINE ({' '}
                  <span className="font-mono-num">{selectedPhotos.length}</span> ภาพ
                  ที่เลือก)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ปรับแต่งข้อความและกดส่งรูปภาพพร้อมข้อความไปยังแอป LINE บนมือถือได้ทันที
                </p>
              </div>
            </div>

            {includeText && isMessageEdited && (
              <button
                type="button"
                onClick={() => setIsMessageEdited(false)}
                className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>สร้างข้อความใหม่ตามรูปที่เลือก</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-3">
              {/* Text vs Image-Only Toggle */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  รูปแบบข้อความเมื่อส่งเข้า LINE:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIncludeText(true)}
                    className={`min-h-[42px] px-3 py-2 text-xs font-bold rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      includeText
                        ? 'btn-gold-copper border-amber-400'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>ส่งรูปพร้อมข้อความ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeText(false)}
                    className={`min-h-[42px] px-3 py-2 text-xs font-bold rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      !includeText
                        ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>ส่งเฉพาะรูป (ไม่มีข้อความ)</span>
                  </button>
                </div>
              </div>

              {!includeText ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs sm:text-sm font-extrabold text-slate-950 dark:text-white">
                    โหมดส่งเฉพาะรูปภาพล้วน (ไม่มีข้อความแนบ)
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    ไม่ต้องพิมพ์หรือปรับแต่งข้อความ สามารถกดส่งรูปปกติหรือภาพรวมเข้า LINE ได้ทันที หรือกดปุ่ม &quot;ส่งรูปพร้อมข้อความ&quot; ด้านบนเพื่อกลับมาเพิ่มข้อความได้ตลอดเวลา
                  </p>
                </div>
              ) : (
                <CollapsibleSection
                  variant="subtle"
                  title="แก้ไขข้อความและคำลงท้ายก่อนส่ง LINE"
                  summary={
                    isMessageEdited
                      ? 'แก้ไขข้อความด้วยตนเองแล้ว'
                      : `ข้อความแนะนำ ${currentModel.name} (${selectedPhotos.length} ภาพ)`
                  }
                  isOpen={showMessageEditor}
                  onToggle={() => setShowMessageEditor((v) => !v)}
                >
                  <div className="space-y-3">
                    {/* Polite Ending Preference */}
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        คำลงท้ายข้อความสำหรับลูกค้า:
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'neutral', label: 'ไม่ใส่คำลงท้าย' },
                            { id: 'ka', label: 'ค่ะ / นะคะ' },
                            { id: 'krub', label: 'ครับ / นะครับ' },
                          ] as const
                        ).map((opt) => {
                          const active = politeEnding === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setPoliteEnding(opt.id);
                                setIsMessageEdited(false);
                              }}
                              className={`min-h-[40px] px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                                active
                                  ? 'btn-gold-copper border-amber-400'
                                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        ข้อความแนบส่งให้ลูกค้า (แก้ไขได้ตามต้องการ):
                      </label>
                      <textarea
                        rows={5}
                        value={customMessage}
                        onChange={(e) => {
                          setCustomMessage(e.target.value);
                          setIsMessageEdited(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 leading-relaxed"
                      />
                    </div>
                  </div>
                </CollapsibleSection>
              )}
            </div>

            <div className="lg:col-span-5 space-y-3">
              {/* Selected Thumbnail Strip */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span>
                    รายการภาพที่เลือก ({' '}
                    <span className="font-mono-num">{selectedPhotos.length}</span> )
                  </span>
                  {selectedPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      ล้างทั้งหมด
                    </button>
                  )}
                </div>

                {selectedPhotos.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    ยังไม่ได้เลือกรูปภาพ — กดปุ่ม &quot;เลือกสีนี้&quot; ด้านบนหรือแตะที่รูปในแกลเลอรี
                  </div>
                ) : (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {selectedPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="relative w-16 h-12 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 shrink-0"
                      >
                        <img
                          src={photo.imageUrl}
                          alt={photo.angleLabel}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => togglePhotoSelection(photo.id)}
                          aria-label={`นำ ${photo.angleLabel} ออก`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-950/80 text-white inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                {sendStyle === 'batch_files' || !includeText ? (
                  <>
                    <button
                      type="button"
                      disabled={isSharing || selectedPhotos.length === 0}
                      onClick={() =>
                        !includeText && sendStyle === 'collage'
                          ? handleShareCollageImagesOnly()
                          : !includeText
                          ? handleShareImagesOnly()
                          : handleShareSelectedWithLine()
                      }
                      className="w-full min-h-[48px] px-4 py-3 text-sm font-extrabold bg-[#06C755] hover:bg-[#05b24c] disabled:opacity-50 text-white rounded-xl inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isSharing
                          ? 'กำลังเตรียมส่งรูปภาพ...'
                          : !includeText && sendStyle === 'collage'
                          ? `ส่งภาพรวม (ไม่มีข้อความ) เข้า LINE (${selectedPhotos.length} รูป)`
                          : !includeText
                          ? `ส่งรูปปกติอย่างเดียว (ไม่มีข้อความ) (${selectedPhotos.length} รูป)`
                          : `ส่งรูปปกติพร้อมข้อความเข้า LINE (${selectedPhotos.length} รูป)`}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isSharing || selectedPhotos.length === 0}
                        onClick={() => handleShareImagesOnly()}
                        className="min-h-[42px] px-3 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>ส่งรูปปกติอย่างเดียว ({selectedPhotos.length})</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSharing || selectedPhotos.length === 0}
                        onClick={() =>
                          includeText
                            ? handleShareCollageWithLine()
                            : handleShareCollageImagesOnly()
                        }
                        className="min-h-[42px] px-3 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                        <span>ส่งรวมเป็น 1 ภาพ</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isSharing || selectedPhotos.length === 0}
                      onClick={() => handleShareCollageWithLine()}
                      className="w-full min-h-[48px] px-4 py-3 text-sm font-extrabold bg-[#06C755] hover:bg-[#05b24c] disabled:opacity-50 text-white rounded-xl inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                    >
                      <LayoutGrid className="w-4 h-4 shrink-0" />
                      <span>
                        {isSharing
                          ? 'กำลังรวมและเตรียมส่งรูปภาพ...'
                          : `ส่งรวมเป็นภาพเดียวเข้า LINE (${selectedPhotos.length} รูป)`}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isSharing || selectedPhotos.length === 0}
                        onClick={() => handleShareImagesOnly()}
                        className="min-h-[42px] px-3 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>ส่งรูปปกติอย่างเดียว ({selectedPhotos.length})</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSharing || selectedPhotos.length === 0}
                        onClick={() => handleShareSelectedWithLine()}
                        className="min-h-[42px] px-3 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        <span>ส่งพร้อมกัน ({selectedPhotos.length} ไฟล์)</span>
                      </button>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isSharing || selectedPhotos.length === 0}
                    onClick={handlePreviewCollage}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>ดูตัวอย่างภาพรวม</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSharing || selectedPhotos.length === 0}
                    onClick={handleDownloadCollage}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>โหลดภาพรวม (PNG)</span>
                  </button>
                </div>

                {includeText && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedMsg ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedMsg ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}</span>
                    </button>

                    <a
                      href={getLineShareUrl(customMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5 text-[#06C755]" />
                      <span>ส่งเฉพาะข้อความ LINE</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact Sticky Selection Bar (Positioned Above Mobile Bottom Tab Bar & Alongside Desktop Sidebar) */}
      {selectedPhotos.length > 0 && (
        <div className="no-print fixed inset-x-0 bottom-[60px] md:bottom-0 md:left-64 lg:left-[272px] z-30 bg-slate-950/95 backdrop-blur-md border-t border-amber-400/35 px-3 sm:px-6 py-2.5 shadow-2xl">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() =>
                sharePanelRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              className="text-left min-w-0 cursor-pointer"
            >
              <div className="text-xs sm:text-sm font-extrabold text-white font-mono-num">
                เลือกแล้ว {selectedPhotos.length} ภาพ
              </div>
              <div className="text-[11px] text-amber-300 truncate">
                {includeText
                  ? 'แตะเพื่อแก้ข้อความหรือดูตัวอย่างก่อนส่ง'
                  : 'โหมดส่งเฉพาะรูป (ไม่มีข้อความ)'}
              </div>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleClearSelection}
                className="min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl cursor-pointer"
              >
                ล้าง
              </button>
              <button
                type="button"
                disabled={isSharing}
                onClick={() => handleShareImagesOnly()}
                className="min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                title="ส่งเฉพาะรูปภาพปกติไม่มีข้อความเข้า LINE"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ส่งรูปอย่างเดียว ({selectedPhotos.length})</span>
              </button>
              <button
                type="button"
                disabled={isSharing}
                onClick={() =>
                  !includeText
                    ? sendStyle === 'collage'
                      ? handleShareCollageImagesOnly()
                      : handleShareImagesOnly()
                    : sendStyle === 'batch_files'
                    ? handleShareSelectedWithLine()
                    : handleShareCollageWithLine()
                }
                className="min-h-[40px] px-3 sm:px-4 py-1.5 text-xs font-extrabold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {sendStyle === 'collage' ? (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {includeText ? 'ส่งรวมเป็น 1 ภาพเข้า LINE' : 'ส่งภาพรวม (ไม่มีข้อความ)'}
                    </span>
                    <span className="sm:hidden">รวม 1 ภาพ</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>ส่ง LINE ({selectedPhotos.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal with Prev/Next Navigation */}
      {activeLightboxPhoto && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="max-w-5xl w-full max-h-[94vh] flex flex-col bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 text-white">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold truncate">
                  {currentModel.name} · {activeLightboxPhoto.colorName}
                </div>
                <div className="text-[11px] text-amber-300 font-mono-num">
                  {activeLightboxPhoto.angleLabel} ({lightboxIndex + 1} /{' '}
                  {filteredPhotos.length})
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => togglePhotoSelection(activeLightboxPhoto.id)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                    selectedPhotoIds.includes(activeLightboxPhoto.id)
                      ? 'btn-gold-copper'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  {selectedPhotoIds.includes(activeLightboxPhoto.id) && (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {selectedPhotoIds.includes(activeLightboxPhoto.id)
                      ? 'เลือกแล้ว'
                      : 'เลือกรูปนี้'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSharing}
                  onClick={() => handleShareImagesOnly([activeLightboxPhoto])}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-bold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>ส่งรูปนี้เข้า LINE</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadSinglePhoto(activeLightboxPhoto)}
                  className="min-w-[38px] min-h-[38px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center justify-center cursor-pointer"
                  aria-label="ดาวน์โหลดรูปนี้"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="min-w-[38px] min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center justify-center cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative flex-1 bg-slate-950 flex items-center justify-center p-2 sm:p-4 min-h-[300px]">
              <GalleryImage
                src={activeLightboxPhoto.imageUrl}
                alt={`${currentModel.name} ${activeLightboxPhoto.colorName} ${activeLightboxPhoto.angleLabel}`}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />

              {filteredPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + filteredPhotos.length) %
                          filteredPhotos.length
                      )
                    }
                    className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-slate-950/80 hover:bg-slate-900 text-white inline-flex items-center justify-center border border-white/15 cursor-pointer"
                    aria-label="ภาพก่อนหน้า"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % filteredPhotos.length)
                    }
                    className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-slate-950/80 hover:bg-slate-900 text-white inline-flex items-center justify-center border border-white/15 cursor-pointer"
                    aria-label="ภาพถัดไป"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Collage Preview Modal */}
      {collagePreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6"
          onClick={() => setCollagePreview(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[94vh] flex flex-col bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 text-white">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold truncate">
                  ตัวอย่างภาพรวมสำหรับส่ง LINE ({collagePreview.count} มุมใน 1 ภาพ)
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSharing}
                  onClick={() => {
                    setCollagePreview(null);
                    handleShareCollageWithLine();
                  }}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-bold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>ส่งเข้า LINE ทันที</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCollagePreview(null)}
                  className="min-w-[38px] min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center justify-center cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 p-3 flex items-center justify-center">
              <img
                src={collagePreview.dataUrl}
                alt="ตัวอย่างภาพรวมหลายมุม"
                className="max-w-full max-h-[78vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
      {/* Mobile Camera / Gallery Permission Advisory Modal */}
      <DevicePermissionModal
        scope={permissionPrompt?.scope || null}
        onClose={() => setPermissionPrompt(null)}
        onProceed={() => {
          permissionPrompt?.trigger();
        }}
      />
    </div>
  );
};
