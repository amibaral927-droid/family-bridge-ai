const state = {
  bootstrap: null,
  currentSession: null,
  lastResult: null,
  drafts: {
    parentTranscript: "",
    followupTranscript: "",
    relayText: "",
    relayCardId: "",
    shareApproved: true
  },
  audioFiles: {
    parent: null,
    followup: null,
    relay: null
  },
  audioUrls: {
    parent: null,
    followup: null,
    relay: null
  },
  recorders: {},
  recordingSlots: new Set()
};

const metricsPanel = document.querySelector("#metricsPanel");
const promptCard = document.querySelector("#promptCard");
const parentComposer = document.querySelector("#parentComposer");
const draftSession = document.querySelector("#draftSession");
const parentResult = document.querySelector("#parentResult");
const cardsList = document.querySelector("#cardsList");
const relayComposer = document.querySelector("#relayComposer");
const relayList = document.querySelector("#relayList");
const storiesList = document.querySelector("#storiesList");
const resetButton = document.querySelector("#resetButton");

function formatDate(value) {
  return new Date(value).toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function alertLabel(level) {
  switch (level) {
    case "urgent_call":
      return "需要尽快电话确认";
    case "reply_today":
      return "建议今天回复";
    default:
      return "正常，可稍后回复";
  }
}

function createAudioPreview(slot) {
  if (!state.audioUrls[slot]) return "";
  return `
    <div class="audio-preview">
      <audio controls src="${state.audioUrls[slot]}"></audio>
      <span class="hint">已录制，会作为 ${slot === "relay" ? "子女原始语音" : "父母原始语音"} 保存。</span>
    </div>
  `;
}

function renderMetrics() {
  if (!state.bootstrap) return;
  const { metrics } = state.bootstrap;
  metricsPanel.innerHTML = `
    <div class="metric-grid">
      <div class="metric-card">
        <span>近 21 天有效互动</span>
        <strong>${metrics.effectiveInteractions21Days}</strong>
      </div>
      <div class="metric-card">
        <span>已共享连接卡占比</span>
        <strong>${metrics.shareRate}%</strong>
      </div>
      <div class="metric-card">
        <span>共享记忆条目</span>
        <strong>${metrics.sharedStoryCount}</strong>
      </div>
      <div class="metric-card">
        <span>未共享私密记忆</span>
        <strong>${metrics.privateStoryCount}</strong>
      </div>
    </div>
    <div class="mini-grid" style="margin-top: 14px;">
      ${metrics.weekBuckets.map((bucket) => `
        <div class="metric-card">
          <span>${bucket.label}</span>
          <strong>${bucket.count}</strong>
          <span>${bucket.hitTarget ? "达成每周 4 次目标" : "还没到每周 4 次目标"}</span>
        </div>
      `).join("")}
    </div>
  `;
}

function renderPrompt() {
  if (!state.bootstrap) return;
  const prompt = state.bootstrap.todayPrompt;
  promptCard.innerHTML = `
    <div class="prompt-card">
      <p class="muted">今晚的 AI 主动发问</p>
      <p class="question">${escapeHtml(prompt.question)}</p>
      <p class="hint" style="margin-top: 8px;">${escapeHtml(prompt.hint)}</p>
    </div>
  `;
}

function renderParentComposer() {
  const recording = state.recordingSlots.has("parent");
  parentComposer.innerHTML = `
    <div class="composer">
      <label for="parentTranscript">父母说的话转写</label>
      <textarea id="parentTranscript" placeholder="可以手动输入，或先录一段音，再把核心内容补成文字。">${escapeHtml(state.drafts.parentTranscript)}</textarea>
      ${createAudioPreview("parent")}
      <div class="control-row">
        <button class="secondary-button" type="button" data-record-slot="parent">${recording ? "停止录音" : "录一段语音"}</button>
        <button class="ghost-button" type="button" data-speech-target="parent">浏览器语音转写</button>
        <button class="primary-button" type="button" id="startSessionButton">生成一轮追问</button>
      </div>
      <p class="hint" style="margin-top: 10px;">为了避免转述失真，原型版会要求保留一段简短文字转写。</p>
    </div>
  `;

  document.querySelector("#startSessionButton").addEventListener("click", startSession);
}

function renderDraftSession() {
  if (!state.currentSession) {
    draftSession.innerHTML = "";
    return;
  }

  const preview = state.currentSession.preview;
  const recording = state.recordingSlots.has("followup");
  draftSession.innerHTML = `
    <div class="draft-box">
      <p class="muted">AI 已接住这段内容</p>
      <p class="summary">${escapeHtml(state.currentSession.shortReply)}</p>
      <div class="badges">
        <span class="badge">${escapeHtml(preview.topic)}</span>
        <span class="badge">${escapeHtml(preview.emotion)}</span>
        <span class="badge ${preview.alertLevel}">${alertLabel(preview.alertLevel)}</span>
      </div>
      ${state.currentSession.reframeSuggestion ? `<div class="notice">${escapeHtml(state.currentSession.reframeSuggestion)}</div>` : ""}
      ${state.currentSession.guardrail ? `<div class="notice warning">${escapeHtml(state.currentSession.guardrail)}</div>` : ""}
      <div class="notice" style="margin-top: 16px;">AI 只追问一轮：${escapeHtml(state.currentSession.followupQuestion)}</div>
      <label for="followupTranscript" style="display:block; margin-top: 16px;">父母补充的一句</label>
      <textarea id="followupTranscript" placeholder="例如：最想让孩子知道的是我没事，只是今天特别想他。">${escapeHtml(state.drafts.followupTranscript)}</textarea>
      ${createAudioPreview("followup")}
      <div class="toggle-row">
        <label>
          <input id="shareApproved" type="checkbox" ${state.drafts.shareApproved ? "checked" : ""} />
          允许把这次内容生成连接卡给孩子
        </label>
      </div>
      <div class="control-row">
        <button class="secondary-button" type="button" data-record-slot="followup">${recording ? "停止录音" : "录补充语音"}</button>
        <button class="ghost-button" type="button" data-speech-target="followup">浏览器语音转写</button>
        <button class="primary-button" type="button" id="completeSessionButton">沉淀为连接卡</button>
      </div>
    </div>
  `;

  document.querySelector("#completeSessionButton").addEventListener("click", completeSession);
}

function renderParentResult() {
  if (!state.lastResult) {
    parentResult.innerHTML = "";
    return;
  }

  const { card, story, visibility, guardrail } = state.lastResult;
  parentResult.innerHTML = `
    <div class="result-box">
      <p class="muted">刚刚生成的结果</p>
      <h3>${escapeHtml(story.topic)}</h3>
      <p class="summary">${escapeHtml(story.summary)}</p>
      <div class="meta-line">
        <span>${visibility === "shared" ? "已生成给孩子的连接卡" : "只保存在本地记忆，不转给孩子"}</span>
        <span>人物：${escapeHtml(story.people.join(" / "))}</span>
      </div>
      <div class="notice">${escapeHtml(story.followupPrompt)}</div>
      ${card ? `
        <div class="notice" style="margin-top: 12px;">
          子女端会看到：${escapeHtml(card.replyAdvice)}。建议开口：${escapeHtml(card.suggestedOpener)}
        </div>
      ` : ""}
      ${guardrail ? `<div class="notice warning" style="margin-top: 12px;">${escapeHtml(guardrail)}</div>` : ""}
    </div>
  `;
}

function renderCards() {
  if (!state.bootstrap) return;
  if (state.bootstrap.cards.length === 0) {
    cardsList.innerHTML = `<div class="empty-box">还没有共享给孩子的连接卡。先在左边完成一次父母端对话，系统就会只保留高质量摘要，不推送整段原始聊天。</div>`;
    return;
  }

  cardsList.innerHTML = `
    <div class="list-stack">
      ${state.bootstrap.cards.map((card) => `
        <article class="card-item">
          <div class="badges">
            <span class="badge">${escapeHtml(card.topic)}</span>
            <span class="badge">${escapeHtml(card.emotion)}</span>
            <span class="badge ${card.alertLevel}">${alertLabel(card.alertLevel)}</span>
          </div>
          <h3 style="margin-top: 14px;">${escapeHtml(card.summary)}</h3>
          <div class="meta-line">
            <span>${escapeHtml(formatDate(card.createdAt))}</span>
            <span>人物：${escapeHtml(card.people.join(" / "))}</span>
          </div>
          <p class="summary">建议你这样回：${escapeHtml(card.suggestedOpener)}</p>
        </article>
      `).join("")}
    </div>
  `;
}

function renderRelayComposer() {
  if (!state.bootstrap) return;
  const recording = state.recordingSlots.has("relay");
  const options = state.bootstrap.cards.map((card) => `
    <option value="${card.id}">${escapeHtml(card.topic)} · ${escapeHtml(card.summary)}</option>
  `).join("");

  relayComposer.innerHTML = `
    <div class="relay-box" style="margin-top: 18px;">
      <p class="muted">忙的时候，先录一句或写一句，AI 会帮你温和转述，但不会冒充你本人。</p>
      <label for="relayCardId">关联哪张连接卡</label>
      <select id="relayCardId" style="width: 100%; margin-top: 8px; margin-bottom: 14px; border-radius: 14px; border: 1px solid var(--line); padding: 12px; background: #fffdf8;">
        <option value="">不关联具体连接卡</option>
        ${options}
      </select>
      <textarea id="relayText" placeholder="例如：我刚看到你的消息了，今天有点忙，晚点给你打电话，但我很想你。">${escapeHtml(state.drafts.relayText)}</textarea>
      ${createAudioPreview("relay")}
      <div class="control-row">
        <button class="secondary-button" type="button" data-record-slot="relay">${recording ? "停止录音" : "录一段子女语音"}</button>
        <button class="ghost-button" type="button" data-speech-target="relay">浏览器语音转写</button>
        <button class="primary-button" type="button" id="createRelayButton">生成温和转述</button>
      </div>
    </div>
  `;

  document.querySelector("#createRelayButton").addEventListener("click", submitRelay);
}

function renderRelays() {
  if (!state.bootstrap || state.bootstrap.relays.length === 0) {
    relayList.innerHTML = "";
    return;
  }

  relayList.innerHTML = `
    <div class="list-stack" style="margin-top: 14px;">
      ${state.bootstrap.relays.map((relay) => `
        <article class="card-item">
          <div class="meta-line">
            <span>${escapeHtml(formatDate(relay.createdAt))}</span>
            <span>${relay.cardId ? "关联了连接卡" : "自由转述"}</span>
          </div>
          <p class="summary">${escapeHtml(relay.relayText)}</p>
          ${relay.audioRef ? `<div class="audio-preview" style="margin-top: 12px;"><audio controls src="${relay.audioRef}"></audio></div>` : ""}
        </article>
      `).join("")}
    </div>
  `;
}

function renderStories() {
  if (!state.bootstrap) return;
  if (state.bootstrap.stories.length === 0) {
    storiesList.innerHTML = `<div class="empty-box">记忆库还是空的。每次父母端完成一轮追问后，系统都会至少沉淀一条可继续聊下去的素材。</div>`;
    return;
  }

  storiesList.innerHTML = `
    <div class="list-stack">
      ${state.bootstrap.stories.map((story) => `
        <article class="story-item">
          <div class="badges">
            <span class="badge">${escapeHtml(story.topic)}</span>
            <span class="badge ${story.visibility === "shared" ? "normal" : ""}">${story.visibility === "shared" ? "已共享" : "仅本地保存"}</span>
          </div>
          <h3 style="margin-top: 14px;">${escapeHtml(story.summary)}</h3>
          <div class="meta-line">
            <span>${escapeHtml(formatDate(story.createdAt))}</span>
            <span>人物：${escapeHtml(story.people.join(" / "))}</span>
            <span>story_id：${escapeHtml(story.storyId.slice(0, 8))}</span>
          </div>
          <p class="summary">建议下次追问：${escapeHtml(story.followupPrompt)}</p>
          ${story.audioRef ? `<div class="audio-preview" style="margin-top: 12px;"><audio controls src="${story.audioRef}"></audio></div>` : ""}
        </article>
      `).join("")}
    </div>
  `;
}

function attachSharedControls() {
  const parentTranscript = document.querySelector("#parentTranscript");
  if (parentTranscript) {
    parentTranscript.addEventListener("input", (event) => {
      state.drafts.parentTranscript = event.target.value;
    });
  }

  const followupTranscript = document.querySelector("#followupTranscript");
  if (followupTranscript) {
    followupTranscript.addEventListener("input", (event) => {
      state.drafts.followupTranscript = event.target.value;
    });
  }

  const relayText = document.querySelector("#relayText");
  if (relayText) {
    relayText.addEventListener("input", (event) => {
      state.drafts.relayText = event.target.value;
    });
  }

  const relayCardId = document.querySelector("#relayCardId");
  if (relayCardId) {
    relayCardId.value = state.drafts.relayCardId;
    relayCardId.addEventListener("change", (event) => {
      state.drafts.relayCardId = event.target.value;
    });
  }

  const shareApproved = document.querySelector("#shareApproved");
  if (shareApproved) {
    shareApproved.addEventListener("change", (event) => {
      state.drafts.shareApproved = event.target.checked;
    });
  }

  document.querySelectorAll("[data-record-slot]").forEach((button) => {
    button.addEventListener("click", () => toggleRecording(button.dataset.recordSlot));
  });

  document.querySelectorAll("[data-speech-target]").forEach((button) => {
    button.addEventListener("click", () => startSpeechRecognition(button.dataset.speechTarget));
  });
}

function renderAll() {
  renderMetrics();
  renderPrompt();
  renderParentComposer();
  renderDraftSession();
  renderParentResult();
  renderCards();
  renderRelayComposer();
  renderRelays();
  renderStories();
  attachSharedControls();
}

async function refreshBootstrap() {
  const response = await fetch("/api/bootstrap");
  state.bootstrap = await response.json();
  renderAll();
}

function clearAudio(slot) {
  if (state.audioUrls[slot]) {
    URL.revokeObjectURL(state.audioUrls[slot]);
  }
  state.audioFiles[slot] = null;
  state.audioUrls[slot] = null;
}

async function toggleRecording(slot) {
  if (state.recordingSlots.has(slot)) {
    const recorder = state.recorders[slot];
    if (recorder) recorder.stop();
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    window.alert("当前浏览器不支持录音，可以先直接输入文字。");
    return;
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks = [];
  const recorder = new MediaRecorder(stream);
  state.recorders[slot] = recorder;
  state.recordingSlots.add(slot);
  renderAll();

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    state.recordingSlots.delete(slot);
    const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
    clearAudio(slot);
    state.audioFiles[slot] = new File([blob], `${slot}-${Date.now()}.webm`, { type: blob.type });
    state.audioUrls[slot] = URL.createObjectURL(blob);
    renderAll();
  };

  recorder.start();
}

function startSpeechRecognition(target) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    window.alert("这个浏览器暂不支持内置语音转写，可以先录音再手动补一句文字。");
    return;
  }

  const textarea = document.querySelector(target === "parent" ? "#parentTranscript" : target === "followup" ? "#followupTranscript" : "#relayText");
  if (!textarea) return;

  const recognition = new Recognition();
  recognition.lang = "zh-CN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript.trim();
    textarea.value = textarea.value ? `${textarea.value}\n${transcript}` : transcript;
    if (target === "parent") state.drafts.parentTranscript = textarea.value;
    if (target === "followup") state.drafts.followupTranscript = textarea.value;
    if (target === "relay") state.drafts.relayText = textarea.value;
  };
  recognition.start();
}

async function startSession() {
  const transcript = state.drafts.parentTranscript.trim();
  if (!transcript) {
    window.alert("先补一段父母说的话。");
    return;
  }

  const formData = new FormData();
  formData.append("transcript", transcript);
  formData.append("prompt", JSON.stringify(state.bootstrap.todayPrompt));
  if (state.audioFiles.parent) {
    formData.append("audio", state.audioFiles.parent);
  }

  const response = await fetch("/api/parent-sessions/start", {
    method: "POST",
    body: formData
  });
  const result = await response.json();
  if (!response.ok) {
    window.alert(result.error || "生成追问失败。");
    return;
  }

  state.currentSession = result;
  state.lastResult = null;
  state.drafts.followupTranscript = "";
  state.drafts.shareApproved = true;
  clearAudio("parent");
  renderAll();
}

async function completeSession() {
  const transcript = state.drafts.followupTranscript.trim();
  if (!transcript) {
    window.alert("先补上父母回答追问后的那一句。");
    return;
  }

  const formData = new FormData();
  formData.append("sessionId", state.currentSession.sessionId);
  formData.append("transcript", transcript);
  formData.append("shareApproved", state.drafts.shareApproved ? "true" : "false");
  if (state.audioFiles.followup) {
    formData.append("audio", state.audioFiles.followup);
  }

  const response = await fetch("/api/parent-sessions/complete", {
    method: "POST",
    body: formData
  });
  const result = await response.json();
  if (!response.ok) {
    window.alert(result.error || "沉淀连接卡失败。");
    return;
  }

  state.bootstrap = result.bootstrap;
  state.lastResult = result;
  state.currentSession = null;
  state.drafts.parentTranscript = "";
  state.drafts.followupTranscript = "";
  state.drafts.shareApproved = true;
  clearAudio("followup");
  renderAll();
}

async function submitRelay() {
  const text = state.drafts.relayText.trim();
  if (!text) {
    window.alert("先写一句想让 AI 温和转述的话。");
    return;
  }

  const formData = new FormData();
  formData.append("text", text);
  const cardId = state.drafts.relayCardId;
  if (cardId) formData.append("cardId", cardId);
  if (state.audioFiles.relay) {
    formData.append("audio", state.audioFiles.relay);
  }

  const response = await fetch("/api/relays", {
    method: "POST",
    body: formData
  });
  const result = await response.json();
  if (!response.ok) {
    window.alert(result.error || "生成转述失败。");
    return;
  }

  state.bootstrap = result.bootstrap;
  state.drafts.relayText = "";
  state.drafts.relayCardId = "";
  clearAudio("relay");
  renderAll();
}

resetButton.addEventListener("click", async () => {
  const confirmed = window.confirm("这会清空本地演示数据，继续吗？");
  if (!confirmed) return;

  const response = await fetch("/api/reset", { method: "POST" });
  state.bootstrap = await response.json();
  state.currentSession = null;
  state.lastResult = null;
  state.drafts.parentTranscript = "";
  state.drafts.followupTranscript = "";
  state.drafts.relayText = "";
  state.drafts.relayCardId = "";
  state.drafts.shareApproved = true;
  clearAudio("parent");
  clearAudio("followup");
  clearAudio("relay");
  renderAll();
});

refreshBootstrap();
