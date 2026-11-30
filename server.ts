import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'data/uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '16mb' }));

  app.post('/api/uploads', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
      };

      const mimeType = String(body?.mimeType || '').toLowerCase();
      const ext = MIME_EXT_MAP[mimeType];
      if (!ext) {
        res.status(400).json({
          error: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น',
        });
        return;
      }

      const rawBase64 = String(body?.dataBase64 || '');
      const cleanBase64 = rawBase64.includes(',')
        ? rawBase64.split(',').pop() || ''
        : rawBase64;
      if (!cleanBase64) {
        res.status(400).json({ error: 'ไม่พบข้อมูลรูปภาพ' });
        return;
      }

      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({
          error: 'ขนาดไฟล์รูปภาพต้องไม่เกิน 10 MB',
        });
        return;
      }

      const safeFilename = `brochure_${Date.now()}_${crypto
        .randomBytes(5)
        .toString('hex')}.${ext}`;
      const targetPath = path.join(UPLOADS_DIR, safeFilename);
      fs.writeFileSync(targetPath, buffer);

      res.status(201).json({
        url: `/api/uploads/${safeFilename}`,
        filename: safeFilename,
        size: buffer.length,
      });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถบันทึกรูปภาพขึ้นเว็บไซต์ได้' });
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

    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(targetPath);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
