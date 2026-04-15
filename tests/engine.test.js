import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeText,
  buildMetrics,
  completeParentSession,
  createRelay,
  startParentSession
} from "../src/engine.js";

function createState() {
  return {
    sessions: [],
    cards: [],
    stories: [],
    relays: []
  };
}

test("analyzeText marks emergency content as urgent call", () => {
  const analysis = analyzeText("我刚刚摔倒了，现在胸闷厉害，想让孩子赶紧知道。");
  assert.equal(analysis.alertLevel, "urgent_call");
  assert.equal(analysis.topic, "身体和安全");
});

test("startParentSession generates a reframe for anxious parent content", () => {
  const state = createState();
  const result = startParentSession(state, {
    transcript: "孩子一直没回消息，我有点担心你是不是太忙了。",
    prompt: { topic: "想转达的话", question: "测试问题" },
    audioRef: "/uploads/demo.webm"
  });

  assert.equal(state.sessions.length, 1);
  assert.match(result.shortReply, /惦记孩子/);
  assert.match(result.followupQuestion, /最希望他先知道什么/);
  assert.match(result.reframeSuggestion, /更清楚的话/);
});

test("completeParentSession stores private memory without child card when share is disabled", () => {
  const state = createState();
  const draft = startParentSession(state, {
    transcript: "今天忽然想起你小时候在老家门口玩泥巴。",
    prompt: { topic: "旧时回忆", question: "测试问题" },
    audioRef: null
  });

  const result = completeParentSession(state, {
    sessionId: draft.sessionId,
    transcript: "那时候你爷爷还在旁边笑，说你一点都不怕脏。",
    audioRef: null,
    shareApproved: false
  });

  assert.equal(result.card, null);
  assert.equal(result.story.visibility, "private");
  assert.equal(state.stories.length, 1);
  assert.equal(state.cards.length, 0);
});

test("createRelay does not impersonate the child", () => {
  const state = createState();
  const relay = createRelay(state, {
    text: "我刚看到消息了，晚点给你打电话。",
    cardId: null,
    audioRef: null
  });

  assert.match(relay.relayText, /我帮孩子转一句/);
  assert.match(relay.relayText, /晚一点会再亲自和你说/);
});

test("buildMetrics reports weekly target progress", () => {
  const state = createState();
  const now = new Date("2026-04-15T12:00:00.000Z");
  const completedAt = "2026-04-14T12:00:00.000Z";

  for (let index = 0; index < 4; index += 1) {
    state.sessions.push({
      id: `s-${index}`,
      status: "completed",
      completedAt
    });
  }
  state.stories.push({ visibility: "shared" }, { visibility: "shared" }, { visibility: "private" });
  state.cards.push(
    { alertLevel: "normal" },
    { alertLevel: "reply_today" },
    { alertLevel: "urgent_call" }
  );

  const metrics = buildMetrics(state, now);
  assert.equal(metrics.effectiveInteractions21Days, 4);
  assert.equal(metrics.shareRate, 50);
  assert.equal(metrics.weekBuckets[0].hitTarget, true);
});
