export type UploadCategory = 'finance' | 'brochure' | 'gallery' | 'general';

export interface OnlineUploadRecord {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: UploadCategory;
  quoteId: string;
  url: string;
  uploadedAt: string;
}

export function formatFileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(new Error('ไม่สามารถอ่านไฟล์จากอุปกรณ์ได้'));
    reader.readAsDataURL(file);
  });
}

export async function uploadFileOnline(params: {
  file: File;
  category: UploadCategory;
  quoteId?: string;
  onProgress?: (percent: number) => void;
}): Promise<OnlineUploadRecord> {
  const { file, category, quoteId = '', onProgress } = params;
  onProgress?.(10);
  const dataBase64 = await fileToBase64(file);
  onProgress?.(25);

  const mimeType =
    file.type ||
    (file.name.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : file.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : file.name.toLowerCase().endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg');

  return new Promise<OnlineUploadRecord>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads', true);
    xhr.setRequestHeader('Content-Type', 'application/json');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.round(25 + (evt.loaded / evt.total) * 70));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          error?: string;
          item?: OnlineUploadRecord;
        } & Partial<OnlineUploadRecord>;

        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          const item = parsed.item || (parsed as OnlineUploadRecord);
          resolve(item);
          return;
        }
        reject(new Error(parsed.error || 'อัปโหลดไฟล์ไม่สำเร็จ'));
      } catch {
        reject(new Error('เกิดข้อผิดพลาดในการประมวลผลการอัปโหลด'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่ออัปโหลดไฟล์ได้'));
    };

    xhr.send(
      JSON.stringify({
        filename: file.name,
        mimeType,
        dataBase64,
        category,
        quoteId,
      })
    );
  });
}

export async function fetchOnlineUploads(params?: {
  category?: UploadCategory;
  quoteId?: string;
}): Promise<OnlineUploadRecord[]> {
  try {
    const search = new URLSearchParams();
    if (params?.category) search.set('category', params.category);
    if (params?.quoteId) search.set('quoteId', params.quoteId);
    const qs = search.toString();
    const res = await fetch(`/api/uploads${qs ? `?${qs}` : ''}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: OnlineUploadRecord[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function deleteOnlineUpload(filename: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/uploads/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchUrlAsFile(
  url: string,
  filename: string,
  fallbackMime = 'image/jpeg'
): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('ไม่สามารถโหลดไฟล์ได้');
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || fallbackMime });
}
