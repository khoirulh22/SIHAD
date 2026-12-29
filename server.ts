import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  applyBatchOpsToSql,
  getDatabaseCounts,
  getOrCreateUser,
  loadSyncFromSql,
  restoreSnapshotToSql,
} from './src/db/queries.ts';
import type { PendingSyncOp } from './src/services/gasDb.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Verify user session & link Firebase Auth user in PostgreSQL
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const user = await getOrCreateUser(uid, email);
      const counts = await getDatabaseCounts();
      res.json({ ok: true, user: { uid: user.uid, email: user.email }, counts });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal memuat profil.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Load full database or fast delta sync of attendance logs
  app.get('/api/db/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const includeMaster = req.query['includeMaster'] !== '0';
      const sinceUpdatedAt = Number(req.query['since']) || 0;
      const payload = await loadSyncFromSql({ includeMaster, sinceUpdatedAt });
      res.json(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal memuat data database.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Fast batched write endpoint for RFID bursts & bulk updates
  app.post('/api/db/batch', requireAuth, async (req: AuthRequest, res) => {
    try {
      await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const ops = req.body?.ops;
      if (!Array.isArray(ops)) {
        res.status(400).json({ ok: false, error: 'Payload ops tidak valid.' });
        return;
      }
      const serverTime = await applyBatchOpsToSql(ops as PendingSyncOp[]);
      res.json({ ok: true, serverTime });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menyimpan perubahan ke database.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Full snapshot restore / one-click migration from Google Sheets (GAS)
  app.post('/api/db/restore', requireAuth, async (req: AuthRequest, res) => {
    try {
      await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const { settings, kelas, siswa, guruMapel, absensiRfid } = req.body || {};
      if (!Array.isArray(kelas) || !Array.isArray(siswa)) {
        res.status(400).json({ ok: false, error: 'Format snapshot tidak valid.' });
        return;
      }
      const serverTime = await restoreSnapshotToSql({
        settings: settings || {},
        kelas: kelas || [],
        siswa: siswa || [],
        guruMapel: Array.isArray(guruMapel) ? guruMapel : [],
        absensiRfid: Array.isArray(absensiRfid) ? absensiRfid : [],
      });
      res.json({ ok: true, serverTime });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal memulihkan data ke database.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIHAD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
