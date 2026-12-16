import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import path from 'path';
import { getDbMode, initDatabase, store } from './server/db';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthenticatedRequest extends Request {
  user?: { id: string; email: string; name: string };
}

function signToken(payload: { id: string; email: string; name: string }): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function generateRecoveryKey(): string {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ASP-${seg()}-${seg()}-${seg()}`;
}

function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: string; email: string; name: string };
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

async function startServer() {
  const dbMode = await initDatabase();
  const app = express();
  const httpServer = http.createServer(app);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, database: dbMode });
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const { email, name, password } = req.body ?? {};
      if (typeof email !== 'string' || !email.includes('@') || email.length > 160) {
        res.status(400).json({ error: 'Invalid email address' });
        return;
      }
      if (typeof name !== 'string' || name.trim().length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Name must be between 2 and 80 characters' });
        return;
      }
      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 6 characters' });
        return;
      }

      const existing = await store.findUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'Account already exists for this email' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const recoveryKey = generateRecoveryKey();
      const recoveryKeyHash = await bcrypt.hash(recoveryKey, 10);

      const user = await store.createUser({
        email,
        name,
        passwordHash,
        recoveryKeyHash,
      });

      const token = signToken({ id: user.id, email: user.email, name: user.name });
      res.status(201).json({
        token,
        recoveryKey,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          createdAt: user.createdAt,
        },
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const user = await store.findUserByEmail(email);
      if (!user) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const token = signToken({ id: user.id, email: user.email, name: user.name });
      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          createdAt: user.createdAt,
        },
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const { email, recoveryKey, newPassword } = req.body ?? {};
      if (
        typeof email !== 'string' ||
        typeof recoveryKey !== 'string' ||
        typeof newPassword !== 'string' ||
        newPassword.length < 6
      ) {
        res.status(400).json({ error: 'Email, recovery key, and new password (6+ chars) are required' });
        return;
      }

      const user = await store.findUserByEmail(email);
      if (!user) {
        res.status(404).json({ error: 'Account not found' });
        return;
      }

      const validKey = await bcrypt.compare(recoveryKey.trim(), user.recoveryKeyHash);
      if (!validKey) {
        res.status(403).json({ error: 'Invalid recovery key' });
        return;
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await store.updateUserPassword(user.id, newHash);
      res.json({ ok: true });
    } catch (err) {
      console.error('Reset password error:', err);
      res.status(500).json({ error: 'Password reset failed' });
    }
  });

  app.get('/api/auth/me', authMiddleware, async (req: AuthenticatedRequest, res) => {
    const user = req.user ? await store.findUserById(req.user.id) : null;
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
      },
      database: getDbMode(),
    });
  });

  app.get('/api/projects', authMiddleware, async (req: AuthenticatedRequest, res) => {
    if (!req.user) return;
    const projects = await store.listProjectsByUser(req.user.id);
    res.json({ projects });
  });

  app.post('/api/projects', authMiddleware, async (req: AuthenticatedRequest, res) => {
    if (!req.user) return;
    const { localId, name, settingsJson } = req.body ?? {};
    if (typeof localId !== 'string' || typeof name !== 'string' || !settingsJson) {
      res.status(400).json({ error: 'localId, name, and settingsJson are required' });
      return;
    }
    const saved = await store.upsertProject({
      userId: req.user.id,
      localId,
      name: name.trim().slice(0, 120) || 'Untitled Project',
      settingsJson,
    });
    res.status(201).json({ project: saved });
  });

  app.delete('/api/projects/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
    if (!req.user) return;
    const deleted = await store.deleteProject(req.user.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Audio Studio Pro server listening on http://0.0.0.0:${PORT} (DB: ${dbMode})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
