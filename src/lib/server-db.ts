import fs from "fs/promises";
import path from "path";
import type {
  AuditEvent,
  BackgroundJob,
  ChatSession,
  CreativeProject,
  HistoryItem,
  ProviderDefaults,
  UserProfile,
} from "@/shared/types/chartbot";
import { getDataDir } from "@/lib/server-storage";

export interface StoredUser extends UserProfile {
  passwordHash: string;
  salt: string;
}

export interface ServerDatabase {
  users: StoredUser[];
  sessionsByUser: Record<string, ChatSession[]>;
  historyByUser: Record<string, HistoryItem[]>;
  projectsByUser: Record<string, CreativeProject[]>;
  jobs: BackgroundJob[];
  providerDefaults: ProviderDefaults;
  usage: {
    totalRequests: number;
    failedRequests: number;
    byProvider: Record<string, number>;
  };
  auditEvents: AuditEvent[];
}

const DEFAULT_DB: ServerDatabase = {
  users: [],
  sessionsByUser: {},
  historyByUser: {},
  projectsByUser: {},
  jobs: [],
  providerDefaults: {
    textProvider: "auto",
    imageProvider: "auto",
    videoProvider: "auto",
    embeddingProvider: "auto",
  },
  usage: {
    totalRequests: 0,
    failedRequests: 0,
    byProvider: {},
  },
  auditEvents: [],
};

let memoryDb: ServerDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function getDbPath(): string {
  return path.join(getDataDir(), "orbyntra-db.json");
}

export async function readDb(): Promise<ServerDatabase> {
  if (memoryDb) return memoryDb;
  try {
    const raw = await fs.readFile(getDbPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
    memoryDb = {
      ...DEFAULT_DB,
      ...parsed,
      providerDefaults: {
        ...DEFAULT_DB.providerDefaults,
        ...(parsed.providerDefaults || {}),
      },
      usage: {
        ...DEFAULT_DB.usage,
        ...(parsed.usage || {}),
      },
    };
    return memoryDb;
  } catch {
    memoryDb = structuredClone(DEFAULT_DB);
    return memoryDb;
  }
}

export async function mutateDb<T>(fn: (db: ServerDatabase) => T | Promise<T>): Promise<T> {
  let result!: T;
  writeQueue = writeQueue.then(async () => {
    const db = await readDb();
    result = await fn(db);
    if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
      try {
        await fs.mkdir(getDataDir(), { recursive: true });
        await fs.writeFile(getDbPath(), JSON.stringify(db, null, 2), "utf8");
      } catch {
        // Ephemeral or read-only filesystem fallback: keep in memoryDb
      }
    }
  });
  await writeQueue;
  return result;
}

export async function recordProviderUsage(provider: string, failed = false): Promise<void> {
  await mutateDb((db) => {
    db.usage.totalRequests += 1;
    if (failed) db.usage.failedRequests += 1;
    db.usage.byProvider[provider] = (db.usage.byProvider[provider] ?? 0) + 1;
  });
}

export async function recordAuditEvent(
  action: string,
  userId?: string,
  detail?: string
): Promise<void> {
  await mutateDb((db) => {
    db.auditEvents.unshift({
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      action,
      userId,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (db.auditEvents.length > 200) {
      db.auditEvents = db.auditEvents.slice(0, 200);
    }
  });
}
