import express from "express";
import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  buildMetrics,
  buildTonightPrompt,
  completeParentSession,
  createRelay,
  startParentSession
} from "./src/engine.js";
import {
  createInitialState,
  ensureStorage,
  loadState,
  saveState,
  updateState,
  uploadDir
} from "./src/store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");

await ensureStorage();

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname || "") || ".webm";
    callback(null, `${Date.now()}-${randomUUID()}${ext}`);
  }
});

const upload = multer({ storage });
const app = express();
const port = Number(process.env.PORT || 3030);

function buildBootstrap(state) {
  return {
    todayPrompt: buildTonightPrompt(state),
    cards: state.cards,
    stories: state.stories,
    relays: state.relays.slice(0, 12),
    metrics: buildMetrics(state)
  };
}

app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(uploadDir));
app.use(express.static(publicDir));

app.get("/api/bootstrap", async (_req, res, next) => {
  try {
    const state = await loadState();
    res.json(buildBootstrap(state));
  } catch (error) {
    next(error);
  }
});

app.post("/api/parent-sessions/start", upload.single("audio"), async (req, res, next) => {
  try {
    const transcript = req.body.transcript?.trim();
    if (!transcript) {
      res.status(400).json({ error: "请先补一段文字转写，方便 AI 生成追问和连接卡。" });
      return;
    }

    const response = await updateState((state) => {
      const prompt = req.body.prompt ? JSON.parse(req.body.prompt) : buildTonightPrompt(state);
      return startParentSession(state, {
        transcript,
        prompt,
        audioRef: req.file ? `/uploads/${req.file.filename}` : null
      });
    });

    res.json(response);
  } catch (error) {
    next(error);
  }
});

app.post("/api/parent-sessions/complete", upload.single("audio"), async (req, res, next) => {
  try {
    const transcript = req.body.transcript?.trim();
    const sessionId = req.body.sessionId?.trim();
    if (!sessionId) {
      res.status(400).json({ error: "缺少 sessionId，无法完成父母端对话。" });
      return;
    }
    if (!transcript) {
      res.status(400).json({ error: "请先补上追问后的文字内容。" });
      return;
    }

    const result = await updateState((state) => completeParentSession(state, {
      sessionId,
      transcript,
      audioRef: req.file ? `/uploads/${req.file.filename}` : null,
      shareApproved: req.body.shareApproved !== "false"
    }));

    const state = await loadState();
    res.json({
      ...result,
      bootstrap: buildBootstrap(state)
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/relays", upload.single("audio"), async (req, res, next) => {
  try {
    const text = req.body.text?.trim();
    if (!text) {
      res.status(400).json({ error: "为了避免转述失真，请至少补一句文字。" });
      return;
    }

    const relay = await updateState((state) => createRelay(state, {
      text,
      cardId: req.body.cardId?.trim() || null,
      audioRef: req.file ? `/uploads/${req.file.filename}` : null
    }));

    const state = await loadState();
    res.json({
      relay,
      bootstrap: buildBootstrap(state)
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/reset", async (_req, res, next) => {
  try {
    const freshState = createInitialState();
    await saveState(freshState);
    res.json(buildBootstrap(freshState));
  } catch (error) {
    next(error);
  }
});

app.use((_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({
    error: error instanceof Error ? error.message : "服务器发生未知错误。"
  });
});

app.listen(port, () => {
  console.log(`Family Bridge AI listening on http://localhost:${port}`);
});
