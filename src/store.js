'use strict';

/**
 * 자정기록(MIDNIGHT RECORD) — 방 상태 영속화 스토어
 *
 * 외부 npm 의존성 없이 Node 18+ 내장 fetch와 fs.promises만 사용한다.
 * 우선순위:
 *  1) Upstash Redis REST API (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
 *     → Render 무료 플랜 슬립·재배포에도 방 상태가 유지된다.
 *  2) 로컬 JSON 파일 (DATA_FILE 또는 기본 data/rooms.json)
 *     → 로컬 PC/상시 서버 실행 시 재시작해도 방 상태가 유지된다.
 *  3) 메모리 전용 (STORE_MODE=memory 또는 별도 설정 없는 NODE_ENV=test)
 *
 * 보안 원칙:
 *  - 방장이 임시로 입력한 room.apiKey 는 절대 외부 DB나 파일에 저장하지 않는다.
 *  - 복원 시 소켓 연결 상태(connected/afk), 진행 중 투표(vote), gm.busy 등
 *    런타임 일시 필드는 안전하게 초기화한다.
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const DEFAULT_TTL_SEC = 60 * 60 * 24 * 7; // 7일
const DEFAULT_DEBOUNCE_MS = 180;
const UPSTASH_TIMEOUT_MS = 8000;
const SCHEMA_VERSION = 1;

/** 저장 가능한 순수 JSON 스냅샷 생성 (비밀 키·런타임 일시 필드 제거) */
function serializeRoom(room) {
  return {
    _v: SCHEMA_VERSION,
    savedAt: Date.now(),
    code: room.code,
    name: room.name,
    autoTitle: Boolean(room.autoTitle),
    theme: room.theme,
    hint: room.hint || '',
    hostId: room.hostId || null,
    createdAt: room.createdAt || Date.now(),
    lastActive: room.lastActive || Date.now(),
    phase: room.phase || 'lobby',
    turn: Number(room.turn) || 0,
    autoGm: room.autoGm !== false,
    scene: room.scene ? { ...room.scene } : { title: '', summary: '', location: '' },
    zones: Array.isArray(room.zones) ? room.zones.map((z) => ({ ...z })) : [],
    worldPhase: room.worldPhase || 'normal',
    mood: room.mood || 'calm',
    storySeed: room.storySeed && typeof room.storySeed === 'object' ? { ...room.storySeed } : null,
    storyMemory: room.storyMemory
      ? {
          world: room.storyMemory.world || '',
          summary: room.storyMemory.summary || '',
          npcs: Array.isArray(room.storyMemory.npcs) ? [...room.storyMemory.npcs] : [],
          threads: Array.isArray(room.storyMemory.threads) ? [...room.storyMemory.threads] : [],
        }
      : { world: '', summary: '', npcs: [], threads: [] },
    illustration: room.illustration
      ? {
          ...room.illustration,
          loading: false,
          dataUrl:
            typeof room.illustration.dataUrl === 'string' && room.illustration.dataUrl.length <= 450000
              ? room.illustration.dataUrl
              : null,
        }
      : null,
    ending: room.ending ? { ...room.ending } : null,
    players: Array.isArray(room.players)
      ? room.players.map((p) => ({
          id: p.id,
          token: p.token,
          name: p.name,
          classId: p.classId,
          customClass: p.customClass || '',
          specialty: p.specialty,
          stats: p.stats ? { ...p.stats } : {},
          hp: p.hp ? { cur: p.hp.cur, max: p.hp.max } : { cur: 10, max: 10 },
          san: p.san ? { cur: p.san.cur, max: p.san.max } : { cur: 10, max: 10 },
          status: Array.isArray(p.status) ? [...p.status] : [],
          zone: p.zone || 'z1',
          items: Array.isArray(p.items) ? [...p.items] : [],
          boon: Number(p.boon) || 0,
          joinedAtTurn: Number(p.joinedAtTurn) || 0,
          lastActive: p.lastActive || Date.now(),
          metrics: p.metrics ? { ...p.metrics } : { rolls: 0, crits: 0, actions: 0 },
          joinedAt: p.joinedAt || Date.now(),
        }))
      : [],
    log: Array.isArray(room.log) ? room.log.slice(-300) : [],
    chat: Array.isArray(room.chat) ? room.chat.slice(-200) : [],
    pending: Array.isArray(room.pending) ? [...room.pending] : [],
    checks: Array.isArray(room.checks) ? room.checks.map((c) => ({ ...c })) : [],
    suggestions: Array.isArray(room.suggestions) ? [...room.suggestions] : [],
    clues: Array.isArray(room.clues) ? room.clues.map((c) => ({ ...c })) : [],
    doom: Number(room.doom) || 0,
    gm: {
      lastModel: room.gm && room.gm.lastModel ? room.gm.lastModel : null,
    },
  };
}

/** 저장된 스냅샷을 서버 런타임 room 객체로 안전하게 복원 */
function hydrateRoom(raw, { serverKey = false } = {}) {
  if (!raw || typeof raw !== 'object' || !raw.code || !Array.isArray(raw.players)) return null;
  const now = Date.now();
  return {
    code: String(raw.code),
    name: String(raw.name || '이름 없는 사건 파일'),
    autoTitle: Boolean(raw.autoTitle),
    theme: String(raw.theme || 'occult'),
    hint: String(raw.hint || ''),
    hostId: raw.hostId || (raw.players[0] ? raw.players[0].id : null),
    createdAt: Number(raw.createdAt) || now,
    lastActive: Number(raw.lastActive) || now,
    phase: raw.phase || 'lobby',
    turn: Number(raw.turn) || 0,
    autoGm: raw.autoGm !== false,
    // 보안상 방장 키(Gemini/OpenRouter)는 절대 디스크/외부 DB에서 복원하지 않는다.
    apiKey: null,
    keySource: serverKey ? 'server' : 'none',
    openrouterKey: null,
    openrouterModel: null,
    scene: raw.scene && typeof raw.scene === 'object'
      ? { title: raw.scene.title || '', summary: raw.scene.summary || '', location: raw.scene.location || '' }
      : { title: '', summary: '', location: '' },
    zones: Array.isArray(raw.zones) ? raw.zones.map((z) => ({ ...z })) : [],
    worldPhase: raw.worldPhase || 'normal',
    mood: raw.mood || 'calm',
    storySeed: raw.storySeed && typeof raw.storySeed === 'object' ? { ...raw.storySeed } : null,
    storyMemory: raw.storyMemory && typeof raw.storyMemory === 'object'
      ? {
          world: String(raw.storyMemory.world || ''),
          summary: String(raw.storyMemory.summary || ''),
          npcs: Array.isArray(raw.storyMemory.npcs) ? [...raw.storyMemory.npcs] : [],
          threads: Array.isArray(raw.storyMemory.threads) ? [...raw.storyMemory.threads] : [],
        }
      : { world: '', summary: '', npcs: [], threads: [] },
    illustration: raw.illustration && typeof raw.illustration === 'object'
      ? { ...raw.illustration, loading: false }
      : null,
    ending: raw.ending && typeof raw.ending === 'object' ? { ...raw.ending } : null,
    players: raw.players.map((p) => ({
      id: p.id,
      token: p.token,
      name: p.name,
      classId: p.classId,
      customClass: String(p.customClass || ''),
      specialty: p.specialty,
      stats: p.stats ? { ...p.stats } : {},
      hp: p.hp ? { cur: Number(p.hp.cur) || 0, max: Number(p.hp.max) || 10 } : { cur: 10, max: 10 },
      san: p.san ? { cur: Number(p.san.cur) || 0, max: Number(p.san.max) || 10 } : { cur: 10, max: 10 },
      status: Array.isArray(p.status) ? [...p.status] : [],
      zone: p.zone || (raw.zones && raw.zones[0] ? raw.zones[0].id : 'z1'),
      items: Array.isArray(p.items) ? [...p.items] : [],
      boon: Number(p.boon) || 0,
      joinedAtTurn: Number(p.joinedAtTurn) || 0,
      lastActive: Number(p.lastActive) || now,
      afk: false,
      metrics: p.metrics ? { ...p.metrics } : { rolls: 0, crits: 0, actions: 0 },
      connected: false, // 재시작 직후에는 모두 미접속 상태, 클라이언트가 room:reconnect 로 복귀
      joinedAt: Number(p.joinedAt) || now,
    })),
    log: Array.isArray(raw.log) ? raw.log.slice(-300) : [],
    chat: Array.isArray(raw.chat) ? raw.chat.slice(-200) : [],
    pending: Array.isArray(raw.pending) ? [...raw.pending] : [],
    checks: Array.isArray(raw.checks) ? raw.checks.map((c) => ({ ...c })) : [],
    suggestions: Array.isArray(raw.suggestions) ? [...raw.suggestions] : [],
    clues: Array.isArray(raw.clues) ? raw.clues.map((c) => ({ ...c })) : [],
    doom: Number(raw.doom) || 0,
    vote: null, // 서버 재시작 이전의 미완료 투표는 초기화
    gm: {
      busy: false, // 서버 재시작 시 GM 잠금 상태가 고착되지 않도록 해제
      autoPending: false,
      lastError: null,
      lastErrorMsg: null,
      lastModel: raw.gm && raw.gm.lastModel ? raw.gm.lastModel : null,
      lastRunAt: 0,
    },
  };
}

// ────────────────────────────── Upstash Redis REST 드라이버 ──────────────────────────────

function createUpstashDriver({ url, token, prefix, ttlSec }) {
  const baseUrl = String(url).replace(/\/+$/, '');
  const keyOf = (code) => `${prefix}${code}`;

  async function command(args) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTASH_TIMEOUT_MS);
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(args),
        signal: controller.signal,
      });
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (!res.ok) {
        throw new Error((data && data.error) || `Upstash HTTP ${res.status}`);
      }
      if (data && data.error) {
        throw new Error(String(data.error));
      }
      return data ? data.result : null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async save(code, snapshot) {
      await command(['SET', keyOf(code), JSON.stringify(snapshot), 'EX', String(ttlSec)]);
    },
    async load(code) {
      const raw = await command(['GET', keyOf(code)]);
      if (!raw || typeof raw !== 'string') return null;
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    },
    async remove(code) {
      await command(['DEL', keyOf(code)]);
    },
    async loadAll(limit = 200) {
      const keys = [];
      let cursor = '0';
      let guard = 0;
      do {
        guard += 1;
        const res = await command(['SCAN', cursor, 'MATCH', `${prefix}*`, 'COUNT', '100']);
        if (!Array.isArray(res) || res.length < 2) break;
        cursor = String(res[0] || '0');
        const batch = Array.isArray(res[1]) ? res[1] : [];
        for (const k of batch) {
          if (keys.length < limit) keys.push(k);
        }
      } while (cursor !== '0' && keys.length < limit && guard < 20);

      if (!keys.length) return [];
      const values = await command(['MGET', ...keys]);
      if (!Array.isArray(values)) return [];
      const out = [];
      for (const v of values) {
        if (typeof v !== 'string') continue;
        try {
          const parsed = JSON.parse(v);
          if (parsed && parsed.code) out.push(parsed);
        } catch {
          /* skip corrupted entry */
        }
      }
      return out;
    },
  };
}

// ────────────────────────────── 로컬 JSON 파일 드라이버 ──────────────────────────────

function createFileDriver({ filePath, ttlSec }) {
  let cache = null; // Map<code, snapshot>
  let writeChain = Promise.resolve();
  let tmpSeq = 0;

  async function ensureLoaded() {
    if (cache) return cache;
    cache = new Map();
    try {
      const raw = await fsp.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const map = parsed && parsed.rooms && typeof parsed.rooms === 'object' ? parsed.rooms : {};
      const now = Date.now();
      const ttlMs = ttlSec * 1000;
      for (const [code, snap] of Object.entries(map)) {
        if (!snap || typeof snap !== 'object') continue;
        const ts = Number(snap.lastActive || snap.savedAt || 0);
        if (ts && now - ts > ttlMs) continue;
        cache.set(code, snap);
      }
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        console.warn(`[store:file] load warning: ${err.message}`);
      }
    }
    return cache;
  }

  function persistFile() {
    writeChain = writeChain
      .catch(() => {})
      .then(async () => {
        const dir = path.dirname(filePath);
        await fsp.mkdir(dir, { recursive: true });
        const payload = JSON.stringify(
          {
            version: SCHEMA_VERSION,
            updatedAt: Date.now(),
            rooms: Object.fromEntries(cache ? cache.entries() : []),
          },
          null,
          0
        );
        tmpSeq += 1;
        const tmp = `${filePath}.tmp.${process.pid}.${tmpSeq}`;
        await fsp.writeFile(tmp, payload, 'utf8');
        try {
          await fsp.rename(tmp, filePath);
        } catch {
          // Windows에서 대상 파일이 잠깐 점유된 경우 직접 덮어쓰기로 폴백
          await fsp.writeFile(filePath, payload, 'utf8');
          await fsp.unlink(tmp).catch(() => {});
        }
      });
    return writeChain;
  }

  return {
    async save(code, snapshot) {
      const map = await ensureLoaded();
      map.set(code, snapshot);
      await persistFile();
    },
    async load(code) {
      const map = await ensureLoaded();
      return map.get(code) || null;
    },
    async remove(code) {
      const map = await ensureLoaded();
      if (!map.has(code)) return;
      map.delete(code);
      await persistFile();
    },
    async loadAll() {
      const map = await ensureLoaded();
      return Array.from(map.values());
    },
  };
}

// ────────────────────────────── 통합 스토어 파사드 ──────────────────────────────

function resolveConfig(env = process.env) {
  const explicitMode = String(env.STORE_MODE || '').trim().toLowerCase();
  const upstashUrl = String(env.UPSTASH_REDIS_REST_URL || '').trim();
  const upstashToken = String(env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  const dataFile = String(env.DATA_FILE || '').trim();
  const prefix = String(env.STORE_PREFIX || 'mr:room:');
  const ttlSec = Math.max(60, Number(env.ROOM_TTL_SEC || DEFAULT_TTL_SEC));
  const debounceMs = Math.max(0, Number(env.STORE_DEBOUNCE_MS ?? DEFAULT_DEBOUNCE_MS));

  let mode;
  if (explicitMode === 'memory') {
    mode = 'memory';
  } else if (explicitMode === 'upstash' || (upstashUrl && upstashToken)) {
    mode = upstashUrl && upstashToken ? 'upstash' : 'memory';
  } else if (explicitMode === 'file' || dataFile) {
    mode = 'file';
  } else if (env.NODE_ENV === 'test') {
    mode = 'memory';
  } else {
    mode = 'file';
  }

  return {
    mode,
    upstashUrl,
    upstashToken,
    filePath: dataFile || path.join(__dirname, '..', 'data', 'rooms.json'),
    prefix,
    ttlSec,
    debounceMs,
  };
}

function createRoomStore(env = process.env, opts = {}) {
  const cfg = resolveConfig(env);
  const serverKey = Boolean(opts.serverKey);

  let driver = null;
  if (cfg.mode === 'upstash') {
    driver = createUpstashDriver({
      url: cfg.upstashUrl,
      token: cfg.upstashToken,
      prefix: cfg.prefix,
      ttlSec: cfg.ttlSec,
    });
  } else if (cfg.mode === 'file') {
    driver = createFileDriver({
      filePath: cfg.filePath,
      ttlSec: cfg.ttlSec,
    });
  }

  // 방 코드별 직렬 쓰기 + 더티 플래그로 역전 쓰기 방지
  const timers = new Map();
  const pendingOps = new Map(); // code -> { type: 'save', room } | { type: 'remove' }
  const inFlight = new Map();   // code -> Promise

  async function drainCode(code) {
    while (pendingOps.has(code)) {
      const op = pendingOps.get(code);
      pendingOps.delete(code);
      if (!driver) continue;
      try {
        if (op.type === 'remove') {
          await driver.remove(code);
        } else {
          const snap = serializeRoom(op.room);
          await driver.save(code, snap);
        }
      } catch (err) {
        console.warn(`[store:${cfg.mode}] ${op.type}(${code}) failed: ${err && err.message ? err.message : err}`);
      }
    }
  }

  function kick(code) {
    if (!driver) {
      pendingOps.delete(code);
      return Promise.resolve();
    }
    if (inFlight.has(code)) return inFlight.get(code);
    const p = drainCode(code).finally(() => {
      inFlight.delete(code);
      if (pendingOps.has(code)) kick(code);
    });
    inFlight.set(code, p);
    return p;
  }

  function scheduleSave(room, { immediate = false } = {}) {
    if (!driver || !room || !room.code) return Promise.resolve();
    const code = room.code;
    pendingOps.set(code, { type: 'save', room });
    const existing = timers.get(code);
    if (existing) {
      clearTimeout(existing);
      timers.delete(code);
    }
    if (immediate || cfg.debounceMs === 0) {
      return kick(code);
    }
    const t = setTimeout(() => {
      timers.delete(code);
      kick(code);
    }, cfg.debounceMs);
    if (typeof t.unref === 'function') t.unref();
    timers.set(code, t);
    return Promise.resolve();
  }

  function scheduleRemove(code, { immediate = true } = {}) {
    if (!driver || !code) return Promise.resolve();
    const existing = timers.get(code);
    if (existing) {
      clearTimeout(existing);
      timers.delete(code);
    }
    pendingOps.set(code, { type: 'remove' });
    if (immediate) return kick(code);
    const t = setTimeout(() => {
      timers.delete(code);
      kick(code);
    }, cfg.debounceMs);
    if (typeof t.unref === 'function') t.unref();
    timers.set(code, t);
    return Promise.resolve();
  }

  async function load(code) {
    if (!driver || !code) return null;
    try {
      const raw = await driver.load(String(code));
      return hydrateRoom(raw, { serverKey });
    } catch (err) {
      console.warn(`[store:${cfg.mode}] load(${code}) failed: ${err && err.message ? err.message : err}`);
      return null;
    }
  }

  async function loadAll() {
    if (!driver) return [];
    try {
      const list = await driver.loadAll();
      return list.map((raw) => hydrateRoom(raw, { serverKey })).filter(Boolean);
    } catch (err) {
      console.warn(`[store:${cfg.mode}] loadAll failed: ${err && err.message ? err.message : err}`);
      return [];
    }
  }

  async function flush() {
    for (const [code, t] of timers.entries()) {
      clearTimeout(t);
      timers.delete(code);
      kick(code);
    }
    while (inFlight.size > 0 || pendingOps.size > 0) {
      for (const code of Array.from(pendingOps.keys())) {
        if (!inFlight.has(code)) kick(code);
      }
      await Promise.all(Array.from(inFlight.values()));
    }
  }

  return {
    mode: cfg.mode,
    ttlSec: cfg.ttlSec,
    filePath: cfg.mode === 'file' ? cfg.filePath : null,
    scheduleSave,
    saveNow: (room) => scheduleSave(room, { immediate: true }),
    scheduleRemove,
    removeNow: (code) => scheduleRemove(code, { immediate: true }),
    load,
    loadAll,
    flush,
  };
}

module.exports = {
  createRoomStore,
  serializeRoom,
  hydrateRoom,
  resolveConfig,
  DEFAULT_TTL_SEC,
};
