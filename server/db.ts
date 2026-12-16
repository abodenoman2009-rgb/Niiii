import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

export interface DbUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  recoveryKeyHash: string;
  createdAt: string;
}

export interface DbProject {
  id: string;
  userId: string;
  localId: string;
  name: string;
  settingsJson: unknown;
  updatedAt: string;
}

interface LocalStoreFile {
  users: DbUser[];
  projects: DbProject[];
}

const LOCAL_STORE_DIR = path.resolve(process.cwd(), '.local-studio-data');
const LOCAL_STORE_PATH = path.join(LOCAL_STORE_DIR, 'store.json');

let prisma: PrismaClient | null = null;
let usePostgres = false;

export async function initDatabase(): Promise<'postgresql' | 'local-fallback'> {
  if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost:5432/audio_studio_pro') || process.env.FORCE_POSTGRES === 'true') {
    try {
      prisma = new PrismaClient();
      await prisma.$queryRaw`SELECT 1`;
      usePostgres = true;
      return 'postgresql';
    } catch {
      if (prisma) {
        await prisma.$disconnect().catch(() => {});
        prisma = null;
      }
      usePostgres = false;
    }
  } else if (process.env.DATABASE_URL) {
    // Also try localhost postgres briefly in case user started docker-compose postgres
    try {
      prisma = new PrismaClient();
      await Promise.race([
        prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 900)),
      ]);
      usePostgres = true;
      return 'postgresql';
    } catch {
      if (prisma) {
        await prisma.$disconnect().catch(() => {});
        prisma = null;
      }
      usePostgres = false;
    }
  }

  if (!fs.existsSync(LOCAL_STORE_DIR)) {
    fs.mkdirSync(LOCAL_STORE_DIR, { recursive: true });
  }
  if (!fs.existsSync(LOCAL_STORE_PATH)) {
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify({ users: [], projects: [] }, null, 2));
  }
  return 'local-fallback';
}

export function getDbMode(): 'postgresql' | 'local-fallback' {
  return usePostgres ? 'postgresql' : 'local-fallback';
}

function readLocalStore(): LocalStoreFile {
  try {
    const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as LocalStoreFile;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    };
  } catch {
    return { users: [], projects: [] };
  }
}

function writeLocalStore(data: LocalStoreFile) {
  if (!fs.existsSync(LOCAL_STORE_DIR)) {
    fs.mkdirSync(LOCAL_STORE_DIR, { recursive: true });
  }
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(data, null, 2));
}

export const store = {
  async findUserByEmail(email: string): Promise<DbUser | null> {
    const normalized = email.trim().toLowerCase();
    if (usePostgres && prisma) {
      const u = await prisma.user.findUnique({ where: { email: normalized } });
      return u
        ? {
            id: u.id,
            email: u.email,
            name: u.name,
            passwordHash: u.passwordHash,
            recoveryKeyHash: u.recoveryKeyHash,
            createdAt: u.createdAt.toISOString(),
          }
        : null;
    }
    const db = readLocalStore();
    return db.users.find((u) => u.email === normalized) ?? null;
  },

  async findUserById(id: string): Promise<DbUser | null> {
    if (usePostgres && prisma) {
      const u = await prisma.user.findUnique({ where: { id } });
      return u
        ? {
            id: u.id,
            email: u.email,
            name: u.name,
            passwordHash: u.passwordHash,
            recoveryKeyHash: u.recoveryKeyHash,
            createdAt: u.createdAt.toISOString(),
          }
        : null;
    }
    const db = readLocalStore();
    return db.users.find((u) => u.id === id) ?? null;
  },

  async createUser(input: {
    email: string;
    name: string;
    passwordHash: string;
    recoveryKeyHash: string;
  }): Promise<DbUser> {
    const normalized = input.email.trim().toLowerCase();
    if (usePostgres && prisma) {
      const u = await prisma.user.create({
        data: {
          email: normalized,
          name: input.name.trim(),
          passwordHash: input.passwordHash,
          recoveryKeyHash: input.recoveryKeyHash,
        },
      });
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        passwordHash: u.passwordHash,
        recoveryKeyHash: u.recoveryKeyHash,
        createdAt: u.createdAt.toISOString(),
      };
    }
    const db = readLocalStore();
    const created: DbUser = {
      id: crypto.randomUUID(),
      email: normalized,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      recoveryKeyHash: input.recoveryKeyHash,
      createdAt: new Date().toISOString(),
    };
    db.users.push(created);
    writeLocalStore(db);
    return created;
  },

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    if (usePostgres && prisma) {
      await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
      return;
    }
    const db = readLocalStore();
    db.users = db.users.map((u) => (u.id === userId ? { ...u, passwordHash } : u));
    writeLocalStore(db);
  },

  async listProjectsByUser(userId: string): Promise<DbProject[]> {
    if (usePostgres && prisma) {
      const list = await prisma.studioProject.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
      });
      return list.map((p) => ({
        id: p.id,
        userId: p.userId,
        localId: p.localId,
        name: p.name,
        settingsJson: p.settingsJson,
        updatedAt: p.updatedAt.toISOString(),
      }));
    }
    const db = readLocalStore();
    return db.projects
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async upsertProject(input: {
    userId: string;
    localId: string;
    name: string;
    settingsJson: unknown;
  }): Promise<DbProject> {
    if (usePostgres && prisma) {
      const saved = await prisma.studioProject.upsert({
        where: { userId_localId: { userId: input.userId, localId: input.localId } },
        create: {
          userId: input.userId,
          localId: input.localId,
          name: input.name,
          settingsJson: input.settingsJson as object,
        },
        update: {
          name: input.name,
          settingsJson: input.settingsJson as object,
        },
      });
      return {
        id: saved.id,
        userId: saved.userId,
        localId: saved.localId,
        name: saved.name,
        settingsJson: saved.settingsJson,
        updatedAt: saved.updatedAt.toISOString(),
      };
    }
    const db = readLocalStore();
    const existingIdx = db.projects.findIndex(
      (p) => p.userId === input.userId && p.localId === input.localId
    );
    const nowIso = new Date().toISOString();
    if (existingIdx >= 0) {
      const updated: DbProject = {
        ...db.projects[existingIdx],
        name: input.name,
        settingsJson: input.settingsJson,
        updatedAt: nowIso,
      };
      db.projects[existingIdx] = updated;
      writeLocalStore(db);
      return updated;
    }
    const created: DbProject = {
      id: crypto.randomUUID(),
      userId: input.userId,
      localId: input.localId,
      name: input.name,
      settingsJson: input.settingsJson,
      updatedAt: nowIso,
    };
    db.projects.push(created);
    writeLocalStore(db);
    return created;
  },

  async deleteProject(userId: string, projectIdOrLocalId: string): Promise<boolean> {
    if (usePostgres && prisma) {
      const res = await prisma.studioProject.deleteMany({
        where: {
          userId,
          OR: [{ id: projectIdOrLocalId }, { localId: projectIdOrLocalId }],
        },
      });
      return res.count > 0;
    }
    const db = readLocalStore();
    const before = db.projects.length;
    db.projects = db.projects.filter(
      (p) => !(p.userId === userId && (p.id === projectIdOrLocalId || p.localId === projectIdOrLocalId))
    );
    writeLocalStore(db);
    return db.projects.length < before;
  },
};
