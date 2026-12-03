import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'data/uploads');
const QUOTATIONS_DIR = path.resolve(process.cwd(), 'data/quotations');
const METADATA_PATH = path.join(UPLOADS_DIR, 'metadata.json');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(QUOTATIONS_DIR)) {
  fs.mkdirSync(QUOTATIONS_DIR, { recursive: true });
}

interface StoredUploadRecord {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: 'finance' | 'brochure' | 'gallery' | 'general';
  quoteId: string;
  url: string;
  uploadedAt: string;
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const EXT_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|png|webp|pdf)$/;
const SAFE_QUOTE_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;
const ALLOWED_CATEGORIES = new Set(['finance', 'brochure', 'gallery', 'general']);

function readMetadata(): StoredUploadRecord[] {
  try {
    if (!fs.existsSync(METADATA_PATH)) return [];
    const raw = fs.readFileSync(METADATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMetadata(records: StoredUploadRecord[]): void {
  fs.writeFileSync(METADATA_PATH, JSON.stringify(records, null, 2), 'utf8');
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '24mb' }));

  app.get('/api/uploads', (req: Request, res: Response) => {
    try {
      const category =
        typeof req.query.category === 'string' ? req.query.category : '';
      const quoteId =
        typeof req.query.quoteId === 'string' ? req.query.quoteId : '';

      const records = readMetadata()
        .filter((item) => {
          const targetPath = path.join(UPLOADS_DIR, item.filename);
          return (
            SAFE_FILENAME_RE.test(item.filename) && fs.existsSync(targetPath)
          );
        })
        .filter((item) => (!category ? true : item.category === category))
        .filter((item) => (!quoteId ? true : item.quoteId === quoteId))
        .sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt));

      res.json({ items: records });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถโหลดรายการไฟล์ออนไลน์ได้' });
    }
  });

  app.post('/api/uploads', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
        category?: string;
        quoteId?: string;
      };

      const mimeType = String(body?.mimeType || '').toLowerCase();
      const ext = MIME_EXT_MAP[mimeType];
      if (!ext) {
        res.status(400).json({
          error: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG, WEBP หรือเอกสาร PDF เท่านั้น',
        });
        return;
      }

      const rawBase64 = String(body?.dataBase64 || '');
      const cleanBase64 = rawBase64.includes(',')
        ? rawBase64.split(',').pop() || ''
        : rawBase64;
      if (!cleanBase64) {
        res.status(400).json({ error: 'ไม่พบข้อมูลไฟล์สำหรับอัปโหลด' });
        return;
      }

      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
        res.status(400).json({
          error: 'ขนาดไฟล์ต้องไม่เกิน 15 MB',
        });
        return;
      }

      const rawCategory = String(body?.category || 'general').toLowerCase();
      const category = (
        ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'general'
      ) as StoredUploadRecord['category'];

      const safePrefix = category === 'general' ? 'file' : category;
      const safeFilename = `${safePrefix}_${Date.now()}_${crypto
        .randomBytes(5)
        .toString('hex')}.${ext}`;
      const targetPath = path.join(UPLOADS_DIR, safeFilename);
      fs.writeFileSync(targetPath, buffer);

      const originalName =
        String(body?.filename || safeFilename)
          .replace(/[<>:"/\\|?*]/g, '_')
          .slice(0, 140) || safeFilename;

      const quoteId = String(body?.quoteId || '').slice(0, 80);

      const record: StoredUploadRecord = {
        id: `up_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        filename: safeFilename,
        originalName,
        mimeType,
        size: buffer.length,
        category,
        quoteId,
        url: `/api/uploads/${safeFilename}`,
        uploadedAt: new Date().toISOString(),
      };

      const existing = readMetadata();
      writeMetadata([record, ...existing].slice(0, 300));

      res.status(201).json({
        ...record,
        item: record,
      });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถบันทึกไฟล์ขึ้นระบบออนไลน์ได้' });
    }
  });

  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    const targetPath = path.join(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (EXT_MIME_MAP[ext]) {
      res.setHeader('Content-Type', EXT_MIME_MAP[ext]);
    }
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(targetPath);
  });

  app.delete('/api/uploads/:filename', (req: Request, res: Response) => {
    try {
      const filename = String(req.params.filename || '');
      if (!SAFE_FILENAME_RE.test(filename)) {
        res.status(400).json({ error: 'Invalid filename' });
        return;
      }

      const targetPath = path.join(UPLOADS_DIR, filename);
      if (targetPath.startsWith(UPLOADS_DIR) && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }

      const filtered = readMetadata().filter(
        (item) => item.filename !== filename
      );
      writeMetadata(filtered);

      res.json({ deleted: true, filename });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถลบไฟล์ออนไลน์ได้' });
    }
  });

  app.post('/api/shared-quotes', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object' || !body.calc || !body.state) {
        res.status(400).json({ error: 'ข้อมูลใบเสนอราคาไม่ครบถ้วน' });
        return;
      }

      const serialized = JSON.stringify(body);
      if (Buffer.byteLength(serialized, 'utf8') > 512 * 1024) {
        res.status(400).json({ error: 'ขนาดข้อมูลใบเสนอราคาเกินที่กำหนด' });
        return;
      }

      const rawId =
        typeof body.id === 'string' && SAFE_QUOTE_ID_RE.test(body.id)
          ? body.id
          : `qt_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

      const now = new Date().toISOString();
      const record = {
        ...body,
        id: rawId,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : now,
        updatedAt: now,
      };

      const targetPath = path.join(QUOTATIONS_DIR, `${rawId}.json`);
      if (!targetPath.startsWith(QUOTATIONS_DIR)) {
        res.status(400).json({ error: 'รหัสลิงก์ไม่ถูกต้อง' });
        return;
      }

      fs.writeFileSync(targetPath, JSON.stringify(record, null, 2), 'utf8');
      res.status(201).json({
        id: rawId,
        sharePath: `/?quote=${encodeURIComponent(rawId)}`,
        item: record,
      });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถสร้างลิงก์ใบเสนอราคาออนไลน์ได้' });
    }
  });

  app.get('/api/shared-quotes/:id', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      if (!SAFE_QUOTE_ID_RE.test(id)) {
        res.status(400).json({ error: 'รหัสใบเสนอราคาไม่ถูกต้อง' });
        return;
      }

      const targetPath = path.join(QUOTATIONS_DIR, `${id}.json`);
      if (!targetPath.startsWith(QUOTATIONS_DIR) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'ไม่พบใบเสนอราคาออนไลน์ที่ระบุ' });
        return;
      }

      const raw = fs.readFileSync(targetPath, 'utf8');
      const parsed = JSON.parse(raw);
      res.json({ item: parsed });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถโหลดใบเสนอราคาออนไลน์ได้' });
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
