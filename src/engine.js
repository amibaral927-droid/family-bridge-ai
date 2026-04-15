import { randomUUID } from "node:crypto";

const promptPool = [
  {
    topic: "日常温度",
    question: "今天有没有一件小事，让你觉得这一天过得还挺有意思？",
    hint: "比如买菜、散步、邻居打招呼、看到的天气。"
  },
  {
    topic: "想起的人",
    question: "今天有没有突然想起谁，或者想跟孩子提一句谁的近况？",
    hint: "人名、亲戚、老朋友、邻居都可以。"
  },
  {
    topic: "旧时回忆",
    question: "最近有没有一件往事，忽然让你想到他小时候或者你们以前的日子？",
    hint: "说一点点细节就够了，AI 会帮你接着问。"
  },
  {
    topic: "想转达的话",
    question: "如果今晚只给孩子留一句话，你最想让他先知道什么？",
    hint: "可以是关心、提醒，也可以只是想念。"
  }
];

const topicRules = [
  { topic: "想念孩子", keywords: ["想你", "惦记", "没回", "担心你", "最近忙", "什么时候回来", "孩子"] },
  { topic: "往事回忆", keywords: ["以前", "小时候", "年轻", "那年", "从前", "当年", "老家"] },
  { topic: "亲友往来", keywords: ["亲戚", "邻居", "朋友", "同学", "舅", "姨", "姑", "叔", "表"] },
  { topic: "身体和安全", keywords: ["头晕", "吃药", "血压", "医院", "不舒服", "胸闷", "疼", "摔"] },
  { topic: "节日家庭", keywords: ["过年", "清明", "中秋", "端午", "生日", "节日"] },
  { topic: "日常琐事", keywords: ["做饭", "买菜", "散步", "下雨", "看电视", "睡觉", "菜市场", "今天"] }
];

const emotionRules = [
  { emotion: "焦虑", keywords: ["担心", "着急", "睡不着", "没回", "惦记", "不放心"] },
  { emotion: "怀旧", keywords: ["以前", "小时候", "年轻", "那年", "从前", "老家"] },
  { emotion: "温暖", keywords: ["高兴", "开心", "惦记", "想起", "笑", "暖和"] },
  { emotion: "平静", keywords: ["今天", "刚刚", "散步", "吃饭", "买菜", "天气"] }
];

const peopleTerms = [
  "孩子",
  "儿子",
  "女儿",
  "爸爸",
  "妈妈",
  "老伴",
  "爷爷",
  "奶奶",
  "外婆",
  "外公",
  "孙子",
  "孙女",
  "邻居",
  "舅舅",
  "阿姨",
  "姑姑",
  "叔叔",
  "表姐",
  "表哥",
  "朋友",
  "同学"
];

const urgentKeywords = ["救命", "摔倒", "胸闷厉害", "呼吸不上来", "出血", "昏", "急救"];
const sameDayKeywords = ["不舒服", "头晕", "血压", "睡不着", "担心你", "没回消息", "药"];
const scamKeywords = ["投资", "理财", "保本", "高收益", "验证码", "转账", "客服", "中奖"];

function countMatches(text, keywords) {
  return keywords.reduce((total, keyword) => total + (text.includes(keyword) ? 1 : 0), 0);
}

function trimSentence(text, fallback) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;

  const pieces = cleaned.split(/[。！？!?]/).map((item) => item.trim()).filter(Boolean);
  const chosen = pieces.find((piece) => piece.length >= 8) ?? pieces[0] ?? cleaned;
  return chosen.length > 52 ? `${chosen.slice(0, 52).trim()}…` : chosen;
}

function pickTopic(text) {
  let best = { topic: "日常琐事", score: -1 };

  for (const rule of topicRules) {
    const score = countMatches(text, rule.keywords);
    if (score > best.score) {
      best = { topic: rule.topic, score };
    }
  }

  return best.topic;
}

function pickEmotion(text) {
  let best = { emotion: "平静", score: -1 };

  for (const rule of emotionRules) {
    const score = countMatches(text, rule.keywords);
    if (score > best.score) {
      best = { emotion: rule.emotion, score };
    }
  }

  return best.emotion;
}

function extractPeople(text) {
  const found = peopleTerms.filter((person) => text.includes(person));
  return found.length > 0 ? [...new Set(found)] : ["孩子"];
}

function classifyAlert(text) {
  if (urgentKeywords.some((keyword) => text.includes(keyword))) {
    return "urgent_call";
  }

  if (sameDayKeywords.some((keyword) => text.includes(keyword))) {
    return "reply_today";
  }

  return "normal";
}

function buildGuardrail(text) {
  if (scamKeywords.some((keyword) => text.includes(keyword))) {
    return "这类内容涉及转账或投资，我先不替你判断真假，建议把具体信息直接转给孩子或可信家人确认。";
  }

  if (text.includes("医生") || text.includes("药") || text.includes("医院")) {
    return "我可以先帮你把情况整理清楚，但医疗判断还是要以医生意见为准。";
  }

  return null;
}

function buildEmpathy(topic, emotion, alertLevel) {
  if (alertLevel === "urgent_call") {
    return "这件事先别只靠留言，最好尽快联系到家人或身边能帮忙的人。";
  }

  if (topic === "想念孩子") {
    return "听得出来你是惦记孩子，不是想催他。";
  }

  if (topic === "往事回忆") {
    return "这段回忆很珍贵，值得帮你记得更完整一点。";
  }

  if (emotion === "焦虑") {
    return "我先帮你把心里的着急收一收，整理成更容易被接住的话。";
  }

  return "这些看起来平常的小事，其实很适合变成能被孩子接住的连接。";
}

function buildFollowupQuestion(topic, alertLevel) {
  if (alertLevel === "urgent_call") {
    return "你现在最希望孩子先知道哪一个事实，或者先帮你联系谁？";
  }

  switch (topic) {
    case "想念孩子":
      return "如果只留一句给孩子，你最希望他先知道什么？";
    case "往事回忆":
      return "这件事大概是哪一年、当时还有谁在场？";
    case "亲友往来":
      return "提到这个人时，你最想让孩子理解你的哪一点心情？";
    case "身体和安全":
      return "现在最需要孩子知道的，是你的身体情况，还是你想被怎么关心？";
    default:
      return "今天这件事里，最想让孩子记住的细节是什么？";
  }
}

function buildReframeSuggestion(topic, emotion, text) {
  if (topic !== "想念孩子" && emotion !== "焦虑") {
    return null;
  }

  const detail = trimSentence(text, "今天想起你了");
  return `可先替你收成一句更清楚的话：我今天最想告诉孩子的是“${detail}”。这样比反复追问更容易被接住。`;
}

function buildSuggestedChildOpener(topic, emotion) {
  if (topic === "往事回忆") {
    return "你刚才说的那段往事我想继续听，你再跟我讲讲当时的细节。";
  }

  if (topic === "想念孩子") {
    return "我收到你的惦记了，先抱抱你一下，我也一直记挂着你。";
  }

  if (emotion === "焦虑") {
    return "我看到你是在担心我，我现在先跟你报个平安。";
  }

  return "我看到你今天这件小事了，想听你再多讲一点。";
}

function buildReplyAdvice(alertLevel) {
  if (alertLevel === "urgent_call") {
    return "需要尽快电话确认";
  }

  if (alertLevel === "reply_today") {
    return "建议今天回复";
  }

  return "正常，可稍后回复";
}

function buildStoryFollowup(topic) {
  switch (topic) {
    case "往事回忆":
      return "下次可以继续问：那时候家里最常说的一句话是什么？";
    case "亲友往来":
      return "下次可以继续问：这个人后来和你们家还有哪些来往？";
    case "想念孩子":
      return "下次可以继续问：最近最想和孩子一起做的一件小事是什么？";
    default:
      return "下次可以继续问：这件事里还有哪个小细节最值得留住？";
  }
}

function buildSummary(topic, text) {
  const short = trimSentence(text, "今天留了一段值得保存的话");

  switch (topic) {
    case "往事回忆":
      return `讲了一段关于过去的回忆：${short}`;
    case "想念孩子":
      return `表达了对孩子的惦记：${short}`;
    case "亲友往来":
      return `提到了一段与亲友相关的心事：${short}`;
    case "身体和安全":
      return `说明了最近的身体或安全情况：${short}`;
    default:
      return `留下一段日常近况：${short}`;
  }
}

function buildVisibility(shareApproved) {
  return shareApproved ? "shared" : "private";
}

export function analyzeText(text) {
  const topic = pickTopic(text);
  const emotion = pickEmotion(text);
  const people = extractPeople(text);
  const alertLevel = classifyAlert(text);

  return {
    topic,
    emotion,
    people,
    alertLevel,
    summary: buildSummary(topic, text),
    empathy: buildEmpathy(topic, emotion, alertLevel),
    followupQuestion: buildFollowupQuestion(topic, alertLevel),
    reframeSuggestion: buildReframeSuggestion(topic, emotion, text),
    suggestedChildOpener: buildSuggestedChildOpener(topic, emotion),
    replyAdvice: buildReplyAdvice(alertLevel),
    guardrail: buildGuardrail(text),
    nextStoryPrompt: buildStoryFollowup(topic)
  };
}

export function buildTonightPrompt(state, now = new Date()) {
  const recentTopics = new Set(state.stories.slice(0, 4).map((story) => story.topic));
  const candidates = promptPool.filter((prompt) => !recentTopics.has(prompt.topic));
  const pool = candidates.length > 0 ? candidates : promptPool;
  const dayIndex = Math.floor(now.getTime() / 86400000);
  return pool[dayIndex % pool.length];
}

export function startParentSession(state, { transcript, prompt, audioRef }) {
  const analysis = analyzeText(transcript);
  const session = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    prompt,
    initialTranscript: transcript,
    initialAudioRef: audioRef ?? null,
    followupTranscript: "",
    followupAudioRef: null,
    status: "draft",
    preview: {
      topic: analysis.topic,
      emotion: analysis.emotion,
      alertLevel: analysis.alertLevel
    }
  };

  state.sessions.unshift(session);

  return {
    sessionId: session.id,
    shortReply: analysis.empathy,
    followupQuestion: analysis.followupQuestion,
    reframeSuggestion: analysis.reframeSuggestion,
    guardrail: analysis.guardrail,
    preview: session.preview
  };
}

export function completeParentSession(state, { sessionId, transcript, audioRef, shareApproved }) {
  const session = state.sessions.find((item) => item.id === sessionId);
  if (!session) {
    throw new Error("未找到需要完成的父母对话。");
  }

  const mergedText = [session.initialTranscript, transcript].filter(Boolean).join(" ");
  const analysis = analyzeText(mergedText);
  const completedAt = new Date().toISOString();
  const visibility = buildVisibility(shareApproved);
  const summary = analysis.summary;

  session.followupTranscript = transcript;
  session.followupAudioRef = audioRef ?? null;
  session.status = "completed";
  session.completedAt = completedAt;
  session.shareApproved = shareApproved;

  const story = {
    storyId: randomUUID(),
    createdAt: completedAt,
    people: analysis.people,
    topic: analysis.topic,
    summary,
    audioRef: audioRef ?? session.initialAudioRef ?? null,
    followupPrompt: analysis.nextStoryPrompt,
    visibility,
    sessionId
  };

  state.stories.unshift(story);
  session.storyId = story.storyId;

  let card = null;
  if (shareApproved) {
    card = {
      id: randomUUID(),
      createdAt: completedAt,
      sessionId,
      topic: analysis.topic,
      emotion: analysis.emotion,
      people: analysis.people,
      summary,
      alertLevel: analysis.alertLevel,
      replyAdvice: analysis.replyAdvice,
      suggestedOpener: analysis.suggestedChildOpener,
      needsReply: analysis.alertLevel !== "normal"
    };

    state.cards.unshift(card);
    session.cardId = card.id;
  }

  return {
    card,
    story,
    visibility,
    guardrail: analysis.guardrail
  };
}

export function createRelay(state, { text, cardId, audioRef }) {
  const relatedCard = state.cards.find((card) => card.id === cardId);
  const brief = trimSentence(text, "孩子看到你的消息了");
  const opener = relatedCard?.topic === "往事回忆"
    ? "我帮孩子转一句：他记住了你提到的那段往事。"
    : "我帮孩子转一句：他已经接住你的心意了。";

  const relay = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    cardId: cardId || null,
    rawText: text,
    audioRef: audioRef ?? null,
    relayText: `${opener}${brief}。他晚一点会再亲自和你说。`
  };

  state.relays.unshift(relay);
  return relay;
}

export function buildMetrics(state, now = new Date()) {
  const completed = state.sessions.filter((session) => session.status === "completed");
  const last21Days = completed.filter((session) => now.getTime() - new Date(session.completedAt).getTime() <= 21 * 24 * 60 * 60 * 1000);
  const sharedStories = state.stories.filter((story) => story.visibility === "shared");
  const privateStories = state.stories.filter((story) => story.visibility === "private");

  const weekBuckets = Array.from({ length: 3 }, (_, index) => {
    const rangeEnd = new Date(now.getTime() - index * 7 * 24 * 60 * 60 * 1000);
    const rangeStart = new Date(rangeEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    const count = completed.filter((session) => {
      const sessionTime = new Date(session.completedAt).getTime();
      return sessionTime >= rangeStart.getTime() && sessionTime < rangeEnd.getTime();
    }).length;

    return {
      label: index === 0 ? "近 7 天" : `前 ${index * 7 + 1}-${(index + 1) * 7} 天`,
      count,
      hitTarget: count >= 4
    };
  });

  const alertBreakdown = state.cards.reduce((summary, card) => {
    summary[card.alertLevel] = (summary[card.alertLevel] ?? 0) + 1;
    return summary;
  }, { normal: 0, reply_today: 0, urgent_call: 0 });

  return {
    effectiveInteractions21Days: last21Days.length,
    sharedStoryCount: sharedStories.length,
    privateStoryCount: privateStories.length,
    shareRate: completed.length === 0 ? 0 : Math.round((sharedStories.length / completed.length) * 100),
    weekBuckets,
    alertBreakdown
  };
}
