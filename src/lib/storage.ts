import type { ChatMessage, ChatSession, HistoryItem } from "@/shared/types/chartbot";

const DB_NAME = "chartbot_store_v1";
const DB_VERSION = 1;
const STORE_STATE = "state";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, "readonly");
      const req = tx.objectStore(STORE_STATE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, "readwrite");
      const req = tx.objectStore(STORE_STATE).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback to lightweight localStorage if IndexedDB fails
    try {
      localStorage.setItem(`chartbot_${key}`, JSON.stringify(value));
    } catch {
      // Ignore quota errors gracefully
    }
  }
}

export async function loadHistory(): Promise<HistoryItem[]> {
  const fromDb = await idbGet<HistoryItem[]>("history");
  if (fromDb && Array.isArray(fromDb)) return fromDb;
  try {
    const raw = localStorage.getItem("chartbot_history");
    return raw ? (JSON.parse(raw) as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveHistory(items: HistoryItem[]): Promise<void> {
  await idbSet("history", items.slice(0, 60));
}

export async function loadMessages(): Promise<ChatMessage[]> {
  const fromDb = await idbGet<ChatMessage[]>("messages");
  if (fromDb && Array.isArray(fromDb)) return fromDb;
  return [];
}

export async function saveMessages(messages: ChatMessage[]): Promise<void> {
  // Keep latest 80 messages persisted
  await idbSet("messages", messages.slice(-80));
}

export async function loadSessions(): Promise<ChatSession[]> {
  const fromDb = await idbGet<ChatSession[]>("sessions");
  if (fromDb && Array.isArray(fromDb)) return fromDb;
  try {
    const raw = localStorage.getItem("chartbot_sessions");
    return raw ? (JSON.parse(raw) as ChatSession[]) : [];
  } catch {
    return [];
  }
}

export async function saveSessions(sessions: ChatSession[]): Promise<void> {
  await idbSet("sessions", sessions.slice(0, 60));
}

export async function clearAllStoredData(): Promise<void> {
  await idbSet("history", []);
  await idbSet("messages", []);
  await idbSet("sessions", []);
  try {
    localStorage.removeItem("chartbot_history");
    localStorage.removeItem("chartbot_messages");
    localStorage.removeItem("chartbot_sessions");
  } catch {
    // ignore
  }
}
