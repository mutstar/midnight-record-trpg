'use strict';

/**
 * Gemini generateContent 호출 + 모델 폴백.
 * Node18+ 내장 fetch만 사용한다. 키는 헤더(x-goog-api-key)로만 보내고
 * URL·로그·클라이언트 어디에도 남기지 않는다.
 */

const { MODEL_CHAIN, parseJsonLoose } = require('./game');

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 32000;
const IMAGE_TIMEOUT_MS = 24000;
const IMAGE_MODEL_CHAIN = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
const OPENROUTER_MODEL_CHAIN = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'meta/muse-ember-1.1:free',
  'openrouter/free',
];
const GEMINI_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
];
const GEMINI_SAFETY_FALLBACK = GEMINI_SAFETY_SETTINGS.map((s) => ({ ...s, threshold: 'BLOCK_ONLY_HIGH' }));
const RETRYABLE_KINDS = new Set(['quota', 'overloaded', 'timeout', 'network', 'parse', 'truncated', 'empty', 'other']);

function modelCandidates(preferred) {
  const list = [];
  if (preferred) list.push(preferred);
  for (const m of MODEL_CHAIN) list.push(m);
  return [...new Set(list.filter(Boolean))];
}

function openrouterCandidates(preferred) {
  const list = [];
  if (preferred) list.push(preferred);
  for (const m of OPENROUTER_MODEL_CHAIN) list.push(m);
  return [...new Set(list.filter(Boolean))];
}

function classify(status, message, finishReason) {
  const msg = String(message || '');
  if (status === 400 && /api key not valid|api_key_invalid/i.test(msg)) return 'auth';
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'model';
  if (status === 429) return 'quota';
  if (status === 500 || status === 502 || status === 503 || status === 504) return 'overloaded';
  if (status === 400 && /not found|not supported|unsupported|does not support/i.test(msg)) return 'model';
  if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') return 'blocked';
  if (finishReason === 'MAX_TOKENS') return 'truncated';
  return 'other';
}

const SOFT_REFUSAL_RE = /(?:죄송합니다|죄송하지만)[\s\S]{0,40}(?:생성할 수 없|제공할 수 없|도울 수 없|도와드릴 수 없|처리할 수 없|묘사할 수 없|적절하지 않)|(?:안전 정책|콘텐츠 정책|가이드라인)[\s\S]{0,30}(?:위반|생성할 수 없|표현할 수 없|제한)|(?:I cannot|I'm unable to|I can't)\s+(?:fulfill|generate|comply|assist with)\s+this\s+request|\bas an AI\b/i;

function isRefusalNarration(json) {
  if (!json || typeof json !== 'object') return false;
  const text = String(json.narration || json.text || '').trim();
  if (!text || text.length > 260) return false;
  return SOFT_REFUSAL_RE.test(text);
}

function hasUsableNarration(json) {
  if (!json || typeof json !== 'object') return false;
  return Boolean(String(json.narration || json.text || '').trim());
}

function buildGenerationConfig(model, { useThinkingCap = true } = {}) {
  const cfg = {
    temperature: 0.95,
    topP: 0.95,
    maxOutputTokens: 8192,
    responseMimeType: 'application/json',
  };
  // Gemini 3.x Flash는 기본 thinking 토큰이 응답 한도를 잡아먹어 JSON이 잘리거나 지연될 수 있으므로 최소화한다.
  if (useThinkingCap && /^gemini-3/i.test(String(model || ''))) {
    cfg.thinkingConfig = { thinkingLevel: 'minimal' };
  }
  return cfg;
}

async function callOnce(apiKey, model, system, user, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const safetyMode = opts.safetyMode || 'none'; // 'none' (BLOCK_NONE) | 'high' (BLOCK_ONLY_HIGH) | 'off'
  const payload = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: buildGenerationConfig(model, opts),
  };
  if (safetyMode === 'none') payload.safetySettings = GEMINI_SAFETY_SETTINGS;
  else if (safetyMode === 'high') payload.safetySettings = GEMINI_SAFETY_FALLBACK;

  let res;
  try {
    res = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    const aborted = err && err.name === 'AbortError';
    const e = new Error(aborted ? 'Gemini 응답이 시간 안에 오지 않았습니다.' : 'Gemini 서버에 연결하지 못했습니다.');
    e.kind = aborted ? 'timeout' : 'network';
    throw e;
  } finally {
    clearTimeout(timer);
  }

  let body = null;
  const raw = await res.text();
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message = (body && body.error && body.error.message) || raw.slice(0, 300) || `HTTP ${res.status}`;
    if (res.status === 400 && opts.useThinkingCap !== false && /thinking/i.test(message)) {
      return callOnce(apiKey, model, system, user, { ...opts, useThinkingCap: false });
    }
    if (res.status === 400 && safetyMode === 'none' && /safety|harm|threshold/i.test(message)) {
      return callOnce(apiKey, model, system, user, { ...opts, safetyMode: 'high' });
    }
    if (res.status === 400 && safetyMode === 'high' && /safety|harm|threshold/i.test(message)) {
      return callOnce(apiKey, model, system, user, { ...opts, safetyMode: 'off' });
    }
    const e = new Error(message);
    e.kind = classify(res.status, message);
    e.status = res.status;
    throw e;
  }

  const candidate = body && body.candidates && body.candidates[0];
  if (!candidate) {
    const block = body && body.promptFeedback && body.promptFeedback.blockReason;
    const e = new Error(block ? `요청이 안전 정책으로 차단되었습니다 (${block}).` : 'Gemini 응답에 후보가 없습니다.');
    e.kind = block ? 'blocked' : 'empty';
    throw e;
  }

  const text = (candidate.content && candidate.content.parts ? candidate.content.parts : [])
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();

  if (!text) {
    const reason = candidate.finishReason || 'EMPTY';
    const e = new Error(`Gemini가 빈 응답을 보냈습니다 (${reason}).`);
    e.kind = classify(res.status, '', reason);
    throw e;
  }

  const json = parseJsonLoose(text);
  return { text, json, model, provider: 'gemini', finishReason: candidate.finishReason || null };
}

async function callOpenRouterOnce(apiKey, model, system, user, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const payload = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.95,
    top_p: 0.95,
    max_tokens: 4096,
  };
  if (opts.useReasoningCap !== false) {
    payload.reasoning = { effort: 'minimal' };
  }
  if (opts.useJsonFormat !== false) {
    payload.response_format = { type: 'json_object' };
  }

  let res;
  try {
    res = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://midnight-record-bnjz.onrender.com',
        'X-Title': 'Midnight Record TRPG',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    const aborted = err && err.name === 'AbortError';
    const e = new Error(aborted ? 'OpenRouter 응답이 시간 안에 오지 않았습니다.' : 'OpenRouter 서버에 연결하지 못했습니다.');
    e.kind = aborted ? 'timeout' : 'network';
    throw e;
  } finally {
    clearTimeout(timer);
  }

  let body = null;
  const raw = await res.text();
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message = (body && body.error && body.error.message) || raw.slice(0, 300) || `HTTP ${res.status}`;
    if (res.status === 400 && opts.useReasoningCap !== false && /reasoning|effort/i.test(message)) {
      return callOpenRouterOnce(apiKey, model, system, user, { ...opts, useReasoningCap: false });
    }
    if (res.status === 400 && opts.useJsonFormat !== false && /response_format|json_object|json mode/i.test(message)) {
      return callOpenRouterOnce(apiKey, model, system, user, { ...opts, useJsonFormat: false });
    }
    const e = new Error(message);
    e.kind = /moderation|safety|content_filter|flagged/i.test(message) ? 'blocked' : classify(res.status, message);
    e.status = res.status;
    throw e;
  }

  const choice = body && body.choices && body.choices[0];
  const msgContent = choice && choice.message ? choice.message.content : '';
  const text = (Array.isArray(msgContent)
    ? msgContent.map((p) => (typeof p === 'string' ? p : p && p.text ? p.text : '')).join('')
    : String(msgContent || '')
  ).trim();
  const finish = (choice && (choice.finish_reason || choice.native_finish_reason)) || null;

  if (!text) {
    const e = new Error(`OpenRouter가 빈 응답을 보냈습니다 (${finish || 'EMPTY'}).`);
    e.kind = /content_filter|safety|moderation/i.test(String(finish || '')) ? 'blocked' : 'empty';
    throw e;
  }

  const json = parseJsonLoose(text);
  const actualModel = (body && body.model) || model;
  return {
    text,
    json,
    model: `openrouter/${String(actualModel).replace(/^openrouter\//, '')}`,
    provider: 'openrouter',
    finishReason: finish,
  };
}

/**
 * @returns {Promise<{json:object, text:string, model:string, provider:string, fallbackFrom?:string|null, attempts:Array}>}
 */
async function callGm({ apiKey, system, user, preferred, openrouterKey = null, openrouterPreferred = null }) {
  if (!apiKey && !openrouterKey) {
    const e = new Error('AI GM API 키가 없습니다.');
    e.kind = 'nokey';
    throw e;
  }
  const attempts = [];
  let geminiFailKind = null;

  if (apiKey) {
    const models = modelCandidates(preferred);
    for (const model of models) {
      try {
        const out = await callOnce(apiKey, model, system, user);
        if (hasUsableNarration(out.json)) {
          if (openrouterKey && isRefusalNarration(out.json)) {
            geminiFailKind = 'blocked';
            attempts.push({
              model,
              provider: 'gemini',
              kind: 'blocked',
              message: 'Gemini 소프트 거절 응답 감지 → OpenRouter 보조 폴백으로 전환',
            });
            break;
          }
          return { ...out, attempts };
        }
        const kind = out.finishReason === 'MAX_TOKENS' ? 'truncated' : 'parse';
        geminiFailKind = kind;
        attempts.push({
          model,
          provider: 'gemini',
          kind,
          message: out.json ? 'GM 응답에 서사(narration)가 비어 있어 폐기' : 'JSON 형식이 아니거나 잘려서 폐기',
        });
      } catch (err) {
        geminiFailKind = err.kind || 'other';
        attempts.push({ model, provider: 'gemini', kind: geminiFailKind, message: err.message });
        if (err.kind === 'auth' || err.kind === 'blocked') break;
        // model/notfound/quota/overloaded/network/timeout/empty → 다음 모델
      }
    }
  }

  // Gemini가 차단(blocked)되었거나 모든 모델이 실패했을 때 OpenRouter 보조 키가 있으면 자동 폴백
  if (openrouterKey) {
    const orModels = openrouterCandidates(openrouterPreferred);
    for (const model of orModels) {
      try {
        const out = await callOpenRouterOnce(openrouterKey, model, system, user);
        if (hasUsableNarration(out.json)) {
          return { ...out, fallbackFrom: geminiFailKind, attempts };
        }
        const kind = out.finishReason === 'length' ? 'truncated' : 'parse';
        attempts.push({
          model: `openrouter/${model}`,
          provider: 'openrouter',
          kind,
          message: out.json ? 'OpenRouter 응답에 서사(narration)가 비어 있어 폐기' : 'OpenRouter JSON 형식 오류로 폐기',
        });
      } catch (err) {
        const kind = err.kind || 'other';
        attempts.push({ model: `openrouter/${model}`, provider: 'openrouter', kind, message: err.message });
        if (kind === 'auth') break;
      }
    }
  }

  const last = attempts[attempts.length - 1] || { kind: 'other', message: '알 수 없는 오류' };
  const e = new Error(last.message);
  e.kind = last.kind;
  e.attempts = attempts;
  throw e;
}

function friendlyError(err) {
  const kind = err && err.kind;
  if (kind === 'nokey') return 'AI GM 열쇠(Gemini 또는 OpenRouter API 키)가 없습니다. 방장이 방 설정에서 키를 넣어 주세요.';
  if (kind === 'auth') return 'API 키가 유효하지 않습니다. 방장이 키를 다시 확인해 주세요.';
  if (kind === 'quota') return 'AI 무료 사용량이 잠시 소진되었습니다. 잠시 뒤 다시 시도하거나 OpenRouter 보조 키를 연결해 주세요.';
  if (kind === 'overloaded') return 'AI 서버가 잠시 혼잡합니다. 잠시 뒤 다시 시도해 주세요.';
  if (kind === 'blocked') return '이 장면의 표현이 AI 안전 정책에 걸렸습니다. 행동을 조금 바꾸거나, 방 설정에 OpenRouter 보조 키를 연결해 이어가세요.';
  if (kind === 'timeout') return 'AI 응답이 늦습니다. 잠시 뒤 다시 시도해 주세요.';
  if (kind === 'network') return 'AI 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.';
  if (kind === 'truncated' || kind === 'parse') return 'GM 응답 형식이 잠시 깨졌습니다. 다시 진행해 주세요.';
  if (kind === 'model') return '사용 가능한 AI 모델을 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
  return `AI GM 호출 실패: ${err && err.message ? err.message : '알 수 없는 오류'}`;
}

async function generateIllustration({ apiKey, roomTitle, sceneTitle, narration, location, mood, theme, world }) {
  if (!apiKey) return null;
  const isOccult = theme === 'occult';
  const moodDesc = isOccult
    ? ({
        calm: 'quiet moody evening lighting, atmospheric editorial illustration',
        mystery: 'moody noir lighting, subtle intrigue, cool slate shadows',
        tense: 'dramatic chiaroscuro lighting, high tension moment',
        horror: 'eerie nocturnal atmosphere, stark shadows, unsettling stillness',
        otherworld: 'surreal crimson and indigo twilight, liminal space atmosphere',
      }[mood] || 'cinematic editorial illustration')
    : ({
        calm: 'warm inviting daylight or golden-hour lighting, lively expressive editorial book illustration, vibrant natural colors',
        mystery: 'crisp cinematic lighting, intriguing story moment, rich detail without horror clichés',
        tense: 'dynamic energetic action lighting, vivid contrast, dramatic storytelling angle',
        horror: 'high-stakes dramatic lighting, urgent crisis atmosphere',
        otherworld: 'breathtaking cinematic climax lighting, rich vivid colors, sweeping composition',
      }[mood] || 'warm vibrant editorial book illustration');

  const snippet = String(narration || '').replace(/\s+/g, ' ').trim().slice(0, 340);
  const prompt = [
    'Create a single wide 16:9 editorial book illustration depicting the key situation of this Korean tabletop RPG story.',
    `Story title: ${roomTitle || 'Untitled Story'}`,
    world ? `Genre & world: ${world}` : '',
    sceneTitle ? `Current scene: ${sceneTitle}` : '',
    location ? `Location: ${location}` : '',
    `Visual mood: ${moodDesc}`,
    snippet ? `Situation summary: ${snippet}` : '',
    isOccult
      ? 'Style: refined painterly ink-and-wash graphic novel illustration, rich environmental storytelling, strong focal composition.'
      : 'Style: expressive Studio Ghibli / modern editorial graphic novel illustration, natural vivid palette matching the story genre and time of day (do NOT make it dark horror unless the scene explicitly calls for it).',
    'STRICT RULE: absolutely NO text, NO letters, NO speech bubbles, NO UI elements, NO watermarks.',
  ].filter(Boolean).join('\n');

  for (const model of IMAGE_MODEL_CHAIN) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['IMAGE'] },
        }),
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const body = await res.json().catch(() => null);
      const parts = body && body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts;
      if (!Array.isArray(parts)) continue;
      const imgPart = parts.find((p) => p && p.inlineData && p.inlineData.data);
      if (!imgPart) continue;
      const mime = String(imgPart.inlineData.mimeType || 'image/png');
      if (!/^image\/(png|jpeg|webp)$/i.test(mime)) continue;
      const dataUrl = `data:${mime};base64,${imgPart.inlineData.data}`;
      if (dataUrl.length > 1_800_000) continue;
      return { dataUrl, model };
    } catch {
      /* fallback to next model or SVG */
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

module.exports = {
  callGm,
  callOpenRouterOnce,
  generateIllustration,
  friendlyError,
  modelCandidates,
  openrouterCandidates,
  RETRYABLE_KINDS,
  IMAGE_MODEL_CHAIN,
  OPENROUTER_MODEL_CHAIN,
  GEMINI_SAFETY_SETTINGS,
  buildGenerationConfig,
  hasUsableNarration,
  isRefusalNarration,
};
