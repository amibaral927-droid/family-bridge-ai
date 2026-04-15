import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");
export const uploadDir = path.join(dataDir, "uploads");
const statePath = path.join(dataDir, "state.json");
let writeQueue = Promise.resolve();

export function createInitialState() {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    sessions: [],
    cards: [],
    stories: [],
    relays: []
  };
}

export async function ensureStorage() {
  await fs.mkdir(uploadDir, { recursive: true });

  try {
    await fs.access(statePath);
  } catch {
    await fs.writeFile(statePath, JSON.stringify(createInitialState(), null, 2));
  }
}

export async function loadState() {
  await ensureStorage();
  const raw = await fs.readFile(statePath, "utf8");
  return JSON.parse(raw);
}

async function writeStateDirect(state) {
  await ensureStorage();
  await fs.writeFile(statePath, JSON.stringify(state, null, 2));
}

export async function saveState(state) {
  const task = async () => writeStateDirect(state);
  writeQueue = writeQueue.then(task, task);
  return writeQueue;
}

export async function updateState(updater) {
  const task = async () => {
    const state = await loadState();
    const result = await updater(state);
    await writeStateDirect(state);
    return result;
  };

  writeQueue = writeQueue.then(task, task);
  return writeQueue;
}
