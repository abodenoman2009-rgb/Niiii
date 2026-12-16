import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CustomFilterPreset, MediaAsset, ProjectRecord } from '../types/studio';

interface StoredAssetRecord {
  id: string;
  projectId: string;
  name: string;
  kind: 'audio' | 'video';
  mimeType: string;
  size: number;
  duration: number;
  sampleRate?: number;
  channels?: number;
  width?: number;
  height?: number;
  blob: Blob;
  waveformPeaks: number[];
  extractedFromAssetId?: string;
}

interface StudioDbSchema extends DBSchema {
  projects: {
    key: string;
    value: ProjectRecord;
    indexes: { 'by-updated': number };
  };
  assets: {
    key: string;
    value: StoredAssetRecord;
    indexes: { 'by-project': string };
  };
  presets: {
    key: string;
    value: CustomFilterPreset;
  };
}

let dbPromise: Promise<IDBPDatabase<StudioDbSchema>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<StudioDbSchema>('audio-studio-pro-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('assets')) {
          const store = db.createObjectStore('assets', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('presets')) {
          db.createObjectStore('presets', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveProjectLocally(
  project: ProjectRecord,
  assets: MediaAsset[]
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['projects', 'assets'], 'readwrite');
  await tx.objectStore('projects').put({
    ...project,
    updatedAt: Date.now(),
  });

  const assetStore = tx.objectStore('assets');
  for (const asset of assets) {
    await assetStore.put({
      id: asset.id,
      projectId: project.id,
      name: asset.name,
      kind: asset.kind,
      mimeType: asset.mimeType,
      size: asset.size,
      duration: asset.duration,
      sampleRate: asset.sampleRate,
      channels: asset.channels,
      width: asset.width,
      height: asset.height,
      blob: asset.blob,
      waveformPeaks: asset.waveformPeaks,
      extractedFromAssetId: asset.extractedFromAssetId,
    });
  }
  await tx.done;
}

export async function listLocalProjects(): Promise<ProjectRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('projects', 'by-updated');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadLocalProject(
  projectId: string
): Promise<{ project: ProjectRecord | null; assets: MediaAsset[] }> {
  const db = await getDb();
  const project = (await db.get('projects', projectId)) ?? null;
  if (!project) return { project: null, assets: [] };

  const storedAssets = await db.getAllFromIndex('assets', 'by-project', projectId);
  const assets: MediaAsset[] = storedAssets.map((a) => ({
    id: a.id,
    name: a.name,
    kind: a.kind,
    mimeType: a.mimeType,
    size: a.size,
    duration: a.duration,
    sampleRate: a.sampleRate,
    channels: a.channels,
    width: a.width,
    height: a.height,
    blob: a.blob,
    objectUrl: URL.createObjectURL(a.blob),
    waveformPeaks: a.waveformPeaks,
    extractedFromAssetId: a.extractedFromAssetId,
  }));

  return { project, assets };
}

export async function deleteLocalProject(projectId: string): Promise<void> {
  const db = await getDb();
  const assets = await db.getAllFromIndex('assets', 'by-project', projectId);
  const tx = db.transaction(['projects', 'assets'], 'readwrite');
  await tx.objectStore('projects').delete(projectId);
  for (const asset of assets) {
    await tx.objectStore('assets').delete(asset.id);
  }
  await tx.done;
}

export async function saveFilterPresetLocally(preset: CustomFilterPreset): Promise<void> {
  const db = await getDb();
  await db.put('presets', preset);
}

export async function listFilterPresetsLocally(): Promise<CustomFilterPreset[]> {
  const db = await getDb();
  const list = await db.getAll('presets');
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteFilterPresetLocally(presetId: string): Promise<void> {
  const db = await getDb();
  await db.delete('presets', presetId);
}
