'use strict';

/**
 * 자정기록(MIDNIGHT RECORD) — 게임 규칙·룸 상태·AI GM 프롬프트
 * 외부 의존성 없는 순수 로직 모음.
 */

const crypto = require('crypto');

const MODEL_CHAIN = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];

const STATS = [
  { id: 'STR', ko: '근력', hint: '때리고 버티고 밀어낸다' },
  { id: 'DEX', ko: '민첩', hint: '피하고 뛰고 조용히 움직인다' },
  { id: 'CON', ko: '건강', hint: '버틴다, 독·추위·공포' },
  { id: 'INT', ko: '지능', hint: '분석하고 추리한다' },
  { id: 'WIS', ko: '지혜', hint: '감지하고 직감한다' },
  { id: 'CHA', ko: '매력', hint: '설득하고 위협하고 속인다' },
];
const STAT_IDS = STATS.map((s) => s.id);

const THEMES = [
  { id: 'party', label: '파티 맞춤' },
  { id: 'sandbox', label: 'AI 랜덤' },
  { id: 'comedy', label: '일상·코미디' },
  { id: 'mystery', label: '추리·스릴러' },
  { id: 'fantasy', label: '판타지·모험' },
  { id: 'scifi', label: 'SF·서바이벌' },
  { id: 'occult', label: '오컬트·공포' },
  { id: 'free', label: '자유' },
];

const SANDBOX_GENRES = [
  {
    id: 'comedy',
    label: '생활 시트콤·코미디',
    brief: '개성 넘치는 손님·동료·이웃과 얽히는 경쾌한 일상 시트콤. 엉뚱한 해프닝, 유쾌한 오해, 재치 있는 말싸움과 임기응변으로 웃음을 만든다.',
  },
  {
    id: 'biz',
    label: '열혈 경영·라이벌 대결',
    brief: '경쟁자와의 매출·인기 승부, 까다로운 VIP 대응, 기발한 이벤트나 홍보 작전으로 판을 뒤집는 통쾌한 경영·성장 활극.',
  },
  {
    id: 'drama',
    label: '청춘·휴먼 드라마',
    brief: '평범한 공간에서 스쳐 지나가는 사람들의 사연, 뜻밖의 인연, 따뜻한 연대와 선택이 여운을 남기는 현대 휴먼 드라마.',
  },
  {
    id: 'detective',
    label: '현실 추리·두뇌 미스터리',
    brief: '초자연 요소 없이 오직 단서·알리바이·인간 심리와 치밀한 관찰력으로 사건의 진실을 파헤치는 웰메이드 현실 추리극.',
  },
  {
    id: 'heist',
    label: '유쾌한 작전·케이퍼극',
    brief: '우연히 휘말린 비밀 거래나 기상천외한 의뢰 속에서 치밀한 작전·연기·임기응변으로 목표를 달성하는 속도감 있는 케이퍼/첩보 활극.',
  },
  {
    id: 'blackcomedy',
    label: '블랙코미디·나비효과 소동',
    brief: '사소한 실수나 작은 거짓말 하나가 눈덩이처럼 커지며 기상천외하게 꼬여가는 유쾌하고 아이러니한 대소동극.',
  },
  {
    id: 'adventure',
    label: '유쾌한 판타지·모험활극',
    brief: '톡톡 튀는 마법·길드·뜻밖의 의뢰·개성 강한 동료들과 함께 유쾌하게 펼쳐지는 밝고 흥미진진한 판타지 모험극.',
  },
  {
    id: 'scifi',
    label: '레트로 SF·미래 소동',
    brief: '엉뚱한 발명품, 오작동하는 AI 로봇, 잘못 배달된 미래 소포, 시간 왜곡 등 상상력 넘치는 밝고 유쾌한 SF 어드벤처.',
  },
];

const OPENING_TIMES = [
  '햇살이 화창하게 비치는 토요일 오전 10시',
  '손님이 북적이기 시작하는 평일 점심 12시 20분',
  '노을빛이 길게 번지는 금요일 오후 5시 40분',
  '동네 축제로 떠들썩한 주말 오후 2시',
  '상쾌한 바람이 부는 일요일 아침 9시',
  '퇴근 인파로 활기찬 수요일 저녁 7시',
  '첫눈이 가볍게 흩날리는 포근한 겨울 오후 3시',
  '막 오픈 준비를 마친 맑은 월요일 아침 8시 30분',
];

function pickStorySeed(theme, hint = '') {
  if (theme === 'occult' || theme === 'party') return null;
  const timeOfDay = OPENING_TIMES[crypto.randomInt(0, OPENING_TIMES.length)];
  if (theme === 'comedy') {
    const pool = SANDBOX_GENRES.filter((g) => ['comedy', 'biz', 'blackcomedy', 'drama'].includes(g.id));
    const g = pool[crypto.randomInt(0, pool.length)];
    return { ...g, timeOfDay };
  }
  if (theme === 'mystery') {
    const pool = SANDBOX_GENRES.filter((g) => ['detective', 'heist'].includes(g.id));
    const g = pool[crypto.randomInt(0, pool.length)];
    return { ...g, timeOfDay };
  }
  if (theme === 'fantasy') {
    return {
      id: 'fantasy',
      label: '판타지·모험',
      brief: '검과 마법, 길드와 퀘스트, 개성 강한 NPC와 뜻밖의 의뢰가 살아 숨 쉬는 모험 판타지. 어둡고 무겁기만 하기보다 경쾌한 모험과 드라마를 균형 있게 펼친다.',
      timeOfDay,
    };
  }
  if (theme === 'scifi') {
    return {
      id: 'scifi',
      label: 'SF·서바이벌',
      brief: '우주선·미래 도시·시간 소동·미지의 섬·첨단 기술 등 흥미진진한 SF와 생존 모험. 기지와 협동으로 위기를 돌파하는 재미를 살린다.',
      timeOfDay,
    };
  }
  if (theme === 'free') {
    return {
      id: 'free',
      label: '자유 창작',
      brief: hint ? `사용자가 제시한 힌트("${hint}")의 장르와 분위기를 최우선으로 충실히 살린다.` : SANDBOX_GENRES[crypto.randomInt(0, SANDBOX_GENRES.length)].brief,
      timeOfDay,
    };
  }
  const picked = SANDBOX_GENRES[crypto.randomInt(0, SANDBOX_GENRES.length)];
  return { ...picked, timeOfDay };
}

const CLASSES = [
  {
    id: 'detective',
    name: '오컬트 탐정',
    icon: '🕵️',
    tagline: '기록은 거짓말을 하지 않는다',
    stats: { STR: 10, DEX: 13, CON: 12, INT: 15, WIS: 14, CHA: 8 },
    specialty: '현장 감식 — 한 장면에 한 번, 단서 하나를 반드시 찾아낸다',
    hpBonus: 3,
  },
  {
    id: 'exorcist',
    name: '퇴마사',
    icon: '🕯️',
    tagline: '문을 닫는 사람',
    stats: { STR: 14, DEX: 12, CON: 13, INT: 10, WIS: 15, CHA: 8 },
    specialty: '정화 의식 — 악령·저주에 대한 저항 판정에 +2',
    hpBonus: 4,
  },
  {
    id: 'hacker',
    name: '해커',
    icon: '💻',
    tagline: '전원이 꺼진 것도 기록된다',
    stats: { STR: 8, DEX: 13, CON: 10, INT: 16, WIS: 12, CHA: 13 },
    specialty: '백도어 — 전자기기·CCTV·출입기록을 손에 넣는다 (하루 한 번)',
    hpBonus: 1,
  },
  {
    id: 'guard',
    name: '경호원',
    icon: '🛡️',
    tagline: '내 등 뒤에 서라',
    stats: { STR: 16, DEX: 12, CON: 15, INT: 8, WIS: 13, CHA: 10 },
    specialty: '방패 — 한 장면에 한 번, 같은 장소 아군의 피해를 대신 받는다',
    hpBonus: 6,
  },
  {
    id: 'medium',
    name: '심령술사',
    icon: '🔮',
    tagline: '남은 목소리를 듣는다',
    stats: { STR: 8, DEX: 12, CON: 10, INT: 13, WIS: 16, CHA: 15 },
    specialty: '교감 — 죽은 자의 잔향을 읽어 사건의 한 조각을 캐낸다 (하루 한 번)',
    hpBonus: 2,
  },
];

const CLASS_MAP = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

const ZONE_NAMES = {
  party: ['시작 지점', '인근 구역', '숨겨진 공간', '미지의 구역 1', '미지의 구역 2', '미지의 구역 3'],
  sandbox: ['시작 지점', '인근 구역', '숨겨진 공간', '미지의 구역 1', '미지의 구역 2', '미지의 구역 3'],
  comedy: ['메인 공간', '휴게실', '앞거리', '창고', '건너편 가게', '옥상'],
  mystery: ['사건 현장', '로비', '사무실', 'CCTV실', '비상계단', '뒷길'],
  scifi: ['중앙 갑판', '제어실', '정비고', '화물칸', '통신실', '외부 에어록'],
  occult: ['현관', '거실', '주방', '지하실', '다락', '뒷골목'],
  fantasy: ['광장', '여관', '길드 회관', '시장 골목', '성문 밖', '고대 유적'],
  free: ['입구', '중앙 홀', '활동실', '안쪽 공간', '비밀 통로', '외곽'],
};

// 던파(DNF) 스타일 연결형 던전 맵 슬롯 (최대 12방 · 인접 방끼리 복도로 연결)
const DUNGEON_SLOTS = [
  { col: 0, row: 1 }, // z1: 입구 (시작 방)
  { col: 1, row: 1 }, // z2: 중앙 허브
  { col: 1, row: 0 }, // z3: 상단 분기
  { col: 2, row: 0 }, // z4: 상단 안쪽 (안개)
  { col: 2, row: 1 }, // z5: 동쪽 안쪽 (안개)
  { col: 1, row: 2 }, // z6: 하단 깊은 방 (안개)
  { col: 2, row: 2 }, // z7: 동남 확장
  { col: 0, row: 0 }, // z8: 북서 확장
  { col: 0, row: 2 }, // z9: 남서 확장
  { col: 3, row: 1 }, // z10: 동쪽 심층
  { col: 3, row: 0 }, // z11: 북동 심층
  { col: 3, row: 2 }, // z12: 남동 심층
];

function nextFreeDungeonSlot(zones) {
  const used = new Set((zones || []).map((z) => `${z.col},${z.row}`));
  for (const s of DUNGEON_SLOTS) {
    if (!used.has(`${s.col},${s.row}`)) return { col: s.col, row: s.row };
  }
  const idx = (zones || []).length;
  return { col: idx % 4, row: Math.floor(idx / 4) % 3 };
}

function defaultZones(theme) {
  const names = ZONE_NAMES[theme] || ZONE_NAMES.occult;
  return names.map((name, i) => {
    const slot = DUNGEON_SLOTS[i] || { col: i % 3, row: Math.floor(i / 3) };
    return {
      id: `z${i + 1}`,
      name,
      col: slot.col,
      row: slot.row,
      state: 'safe', // safe | clue | danger | corrupted
      discovered: i < 3, // 시작 시 3개 구역만 밝혀져 있다 (나머지는 안개)
      visited: i === 0, // 시작 방만 탐색 완료 표시
      note: '',
    };
  });
}

// ────────────────────────────── 기본 유틸 ──────────────────────────────

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanMultiline(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim().slice(0, max);
}

function clipSentence(value, max) {
  const s = cleanMultiline(value, max + 400);
  if (!s || s.length <= max) return s;
  const cut = s.slice(0, max);
  const lastEnd = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'), cut.lastIndexOf('…'));
  if (lastEnd >= Math.floor(max * 0.45)) return cut.slice(0, lastEnd + 1).trim();
  const bySpace = cut.replace(/\s+\S*$/, '').trim();
  return `${bySpace || cut.trim()}…`;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function modifier(score) {
  return Math.floor((Number(score) - 10) / 2);
}

function fmtMod(m) {
  return m >= 0 ? `+${m}` : `${m}`;
}

function titleCaseId() {
  return crypto.randomBytes(4).toString('hex');
}

// ────────────────────────────── 캐릭터 ──────────────────────────────

const DEFAULT_FREE_STATS = { STR: 12, DEX: 12, CON: 12, INT: 12, WIS: 12, CHA: 12 };
const DOOM_MAX_OPENING = 2;
const DOOM_MAX_NORMAL = 3;
const DOOM_MAX_CRISIS = 5;
const DOOM_MIN_DELTA = -15;
const DOOM_SAN_BREAK_PENALTY = 4;

function pickSpriteClassId(seed) {
  const s = String(seed || '');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return CLASSES[h % CLASSES.length].id;
}

function defaultStats(classId) {
  if (classId && CLASS_MAP[classId]) return { ...CLASS_MAP[classId].stats };
  return { ...DEFAULT_FREE_STATS };
}

function maxHpFor(classId, conScore) {
  const hpBonus = classId && CLASS_MAP[classId] ? CLASS_MAP[classId].hpBonus : 3;
  return Math.max(4, 8 + hpBonus + modifier(conScore) * 2);
}

function maxSanFor(wisScore) {
  return Math.max(4, 10 + modifier(wisScore) * 2);
}

function buildCharacter(input = {}) {
  const name = cleanText(input.name, 14) || '이름 없는 참가자';
  const rawCustom = cleanText(input.customClass || input.job || input.className || '', 18);
  const hasPreset = Boolean(input.classId && CLASS_MAP[input.classId]);
  const classId = hasPreset ? input.classId : pickSpriteClassId(`${name}:${rawCustom}`);
  const baseStats = hasPreset && !rawCustom ? CLASS_MAP[classId].stats : DEFAULT_FREE_STATS;
  const customClass = rawCustom || (hasPreset ? '' : '자유 여행자');
  const stats = {};
  for (const id of STAT_IDS) {
    stats[id] = clampInt(input.stats && input.stats[id], 3, 20, baseStats[id]);
  }
  const rawSpec = cleanText(input.specialty, 90);
  const specialty = rawSpec || (hasPreset && !rawCustom ? CLASS_MAP[classId].specialty : '');
  const hpMax = maxHpFor(hasPreset && !rawCustom ? classId : null, stats.CON);
  const sanMax = maxSanFor(stats.WIS);
  return {
    name,
    classId,
    customClass,
    specialty,
    stats,
    hp: { cur: hpMax, max: hpMax },
    san: { cur: sanMax, max: sanMax },
    status: [],
  };
}

function playerClassName(player) {
  if (player && player.customClass) return player.customClass;
  const cls = (player && CLASS_MAP[player.classId]) || CLASSES[0];
  return cls.name;
}

function emptyStoryMemory() {
  return { world: '', summary: '', npcs: [], threads: [] };
}

// ────────────────────────────── 방 · 참가자 ──────────────────────────────

function randomRoomCode(exists) {
  for (let i = 0; i < 60; i += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!exists(code)) return code;
  }
  return String(crypto.randomInt(100000, 1000000));
}

function createRoom({ name, theme, hint }) {
  const themeId = THEMES.some((t) => t.id === theme) ? theme : 'occult';
  const cleanedName = cleanText(name, 30);
  const cleanedHint = cleanText(hint, 240);
  const autoTitle = !cleanedName && themeId !== 'occult';
  return {
    code: null,
    name: cleanedName || (autoTitle ? '백지 이야기 (AI 즉흥 대기)' : '이름 없는 사건 파일'),
    autoTitle,
    theme: themeId,
    hint: cleanedHint,
    storySeed: pickStorySeed(themeId, cleanedHint),
    hostId: null,
    createdAt: Date.now(),
    lastActive: Date.now(),
    phase: 'lobby', // lobby | playing | ended
    turn: 0,
    autoGm: true,
    apiKey: null,
    keySource: 'none', // none | server | room
    openrouterKey: null,
    openrouterModel: null,
    scene: { title: '', summary: '', location: '' },
    zones: defaultZones(themeId),
    worldPhase: 'normal', // normal | eerie | otherworld
    mood: 'calm', // calm | mystery | tense | horror | otherworld
    storyMemory: emptyStoryMemory(),
    illustration: null,
    ending: null,
    players: [],
    log: [],
    chat: [],
    pending: [],
    checks: [],
    suggestions: [],
    clues: [],
    doom: 0,
    vote: null,
    gm: { busy: false, autoPending: false, lastError: null, lastErrorMsg: null, lastModel: null, lastRunAt: 0 },
  };
}

function newPlayerId(room) {
  for (let i = 1; i <= 99; i += 1) {
    const id = `p${i}`;
    if (!room.players.some((p) => p.id === id)) return id;
  }
  return `p${titleCaseId()}`;
}

function addPlayer(room, character) {
  const player = {
    id: newPlayerId(room),
    token: crypto.randomBytes(16).toString('hex'),
    name: character.name,
    classId: character.classId,
    customClass: character.customClass || '',
    specialty: character.specialty,
    stats: character.stats,
    hp: character.hp,
    san: character.san,
    status: [],
    zone: room.zones[0] ? room.zones[0].id : 'z1',
    items: [],
    boon: 0,
    joinedAtTurn: 0,
    lastActive: Date.now(),
    afk: false,
    metrics: { rolls: 0, crits: 0, actions: 0 },
    connected: true,
    joinedAt: Date.now(),
  };
  room.players.push(player);
  if (!room.hostId) room.hostId = player.id;
  return player;
}

function findPlayer(room, id) {
  return room.players.find((p) => p.id === id) || null;
}

// ────────────────────────────── 주사위 ──────────────────────────────

function rollDie(sides) {
  return 1 + crypto.randomInt(0, sides);
}

/** 고정 판정 주사위: 2d10 (10면체 2개 합 2~20, 10+10 대성공, 1+1 대실패) */
function roll2d10() {
  const d1 = rollDie(10);
  const d2 = rollDie(10);
  return {
    count: 2,
    sides: 10,
    rolls: [d1, d2],
    value: d1 + d2,
    crit: d1 === 10 && d2 === 10,
    fumble: d1 === 1 && d2 === 1,
  };
}

// ────────────────────────────── 로그 항목 ──────────────────────────────

let entrySeq = 0;
function entry(type, fields = {}) {
  entrySeq += 1;
  return {
    id: `e${Date.now().toString(36)}${entrySeq}`,
    t: Date.now(),
    type,
    ...fields,
  };
}

function systemEntry(text, kind = 'info') {
  return entry('system', { text: cleanText(text, 300), kind });
}

// ────────────────────────────── 공개 상태(비밀 제거) ──────────────────────────────

function publicRoom(room, opts = {}) {
  const serverKey = Boolean(opts.serverKey);
  const openrouterServerKey = Boolean(opts.openrouterServerKey);
  const theme = THEMES.find((t) => t.id === room.theme) || THEMES[0];
  return {
    code: room.code,
    name: room.name,
    autoTitle: Boolean(room.autoTitle),
    theme: room.theme,
    themeLabel: theme.label,
    storySeed: room.storySeed ? { id: room.storySeed.id, label: room.storySeed.label } : null,
    hint: room.hint,
    phase: room.phase,
    turn: room.turn,
    autoGm: room.autoGm !== false,
    scene: room.scene,
    zones: room.zones,
    worldPhase: room.worldPhase || 'normal',
    mood: room.mood || 'calm',
    storyMemory: room.storyMemory || emptyStoryMemory(),
    illustration: room.illustration || null,
    ending: room.ending || null,
    hostId: room.hostId,
    players: room.players.map((p) => {
      const cls = CLASS_MAP[p.classId] || CLASSES[0];
      return {
        id: p.id,
        name: p.name,
        classId: p.classId,
        customClass: p.customClass || '',
        className: playerClassName(p),
        classIcon: cls.icon,
        specialty: p.specialty,
        stats: p.stats,
        mods: Object.fromEntries(STAT_IDS.map((id) => [id, modifier(p.stats[id])])),
        hp: p.hp,
        san: p.san,
        items: p.items || [],
        boon: p.boon || 0,
        joinedAtTurn: p.joinedAtTurn || 0,
        zone: p.zone || (room.zones[0] ? room.zones[0].id : 'z1'),
        afk: Boolean(p.afk),
        status: p.status,
        connected: p.connected,
        isHost: p.id === room.hostId,
      };
    }),
    log: room.log.slice(-300),
    chat: (room.chat || []).slice(-200),
    pendingCount: room.pending.length,
    checks: room.checks,
    suggestions: room.suggestions,
    clues: room.clues,
    doom: room.doom,
    activeCount: activePlayers(room).length,
    afkCount: room.players.filter((p) => p.afk).length,
    vote: room.vote
      ? {
          initiatorId: room.vote.initiatorId,
          initiatorName: (room.players.find((p) => p.id === room.vote.initiatorId) || {}).name || '?',
          approvals: room.vote.approvals.map((id) => ({
            id,
            name: (room.players.find((p) => p.id === id) || {}).name || '?',
          })),
          needed: voteNeeded(room),
          activeCount: activePlayers(room).length,
          startedAt: room.vote.startedAt,
        }
      : null,
    gm: {
      busy: Boolean(room.gm.busy),
      autoPending: Boolean(room.gm.autoPending),
      lastError: room.gm.lastError || null,
      lastErrorMsg: room.gm.lastErrorMsg || null,
      lastModel: room.gm.lastModel || null,
    },
    key: {
      server: serverKey,
      room: room.keySource === 'room',
      openrouterServer: openrouterServerKey,
      openrouterRoom: Boolean(room.openrouterKey),
      openrouterAvailable: openrouterServerKey || Boolean(room.openrouterKey),
      openrouterModel: room.openrouterModel || null,
      available: serverKey || room.keySource === 'room' || openrouterServerKey || Boolean(room.openrouterKey),
    },
    modelChain: MODEL_CHAIN,
    maxPlayers: 8,
  };
}

// ────────────────────────────── AI GM 프롬프트 ──────────────────────────────

function themeBrief(room) {
  const seed = room.storySeed;
  if (room.theme === 'occult') {
    return '현대 도시 오컬트. 무대: 2020년대 서울과 그 주변 — 비 내리는 골목, 폐업한 상가, 지하 주차장, 막차가 끊긴 지하철, 오래된 빌라의 복도. 초자연은 소리·냄새·온도로 먼저 도착한다.';
  }
  if (room.theme === 'party') {
    return room.hint
      ? `파티 컨셉 맞춤(AI 전권 위임). 참가자 전원의 이름·직업/역할·특기 조합과 힌트("${room.hint}")를 분석해, 파티가 정한 컨셉에 100% 어울리는 장르·세계관·시대·톤·사건을 AI가 직접 판단해 창작한다.`
      : '파티 컨셉 맞춤(AI 전권 위임). 정해진 장르 없이 모인 참가자 전원의 이름·직업/역할·특기 조합을 먼저 분석해, 플레이어들이 맞춘 컨셉(예: 판타지 원정대, 해적단, 우주선 승무원, 아이돌과 매니저, 동네 상점가 사람들, 사극 인물 등)에 딱 맞는 세계관·장르·시대·분위기·사건을 AI가 직접 판단해 즉흥 창작한다.';
  }
  if (room.theme === 'comedy') {
    return `유쾌한 일상·코미디 TRPG. ${seed ? seed.brief : '재치 있는 대화, 개성 넘치는 인물, 기상천외한 해프닝과 웃음이 중심이다.'}`;
  }
  if (room.theme === 'mystery') {
    return `현실 추리·스릴러 TRPG. ${seed ? seed.brief : '초자연 없이 치밀한 단서·심리전·반전으로 승부하는 현실 미스터리.'}`;
  }
  if (room.theme === 'fantasy') {
    return `판타지·모험 TRPG. ${seed ? seed.brief : '검과 마법, 길드와 퀘스트, 경쾌한 모험과 드라마가 어우러진 판타지.'}`;
  }
  if (room.theme === 'scifi') {
    return `SF·서바이벌 TRPG. ${seed ? seed.brief : '우주·미래 기술·시간 소동·생존 모험을 기지와 협동으로 돌파하는 이야기.'}`;
  }
  if (room.theme === 'free') {
    return `자유 테마. 진행자가 제시한 시작 힌트의 세계관과 분위기를 최우선으로 따른다.${room.hint ? ` 힌트: ${room.hint}` : ''}`;
  }
  return room.hint
    ? `AI 전권 위임(랜덤 장르 샌드박스). 사용자가 적은 씨앗 힌트("${room.hint}")와 파티원들의 이름·직업·특기 조합을 바탕으로 독창적인 세계관과 이야기를 즉흥 창작한다.`
    : `AI 전권 위임(랜덤 장르 샌드박스). 정해진 시나리오 없이 파티원들의 이름·직업·특기 조합을 살려 매번 전혀 다른 색깔의 오리지널 이야기를 즉흥 창작한다.`;
}

function buildSystemPrompt(room) {
  const isOccult = room.theme === 'occult';
  const isPartyFit = room.theme === 'party';
  const seed = room.storySeed || (!isOccult && !isPartyFit ? pickStorySeed(room.theme, room.hint) : null);

  const toneLines = isOccult
    ? [
        '너는 한국어 TRPG 「자정기록(MIDNIGHT RECORD)」의 게임마스터(GM)다.',
        `장르: ${themeBrief(room)}`,
        '이 게임의 감성은 1990년대식 사건 파일·오래된 터미널 기록·1비트 크립티드 판화, 그리고 이토 준지와 WORLD OF HORROR가 만드는 “일상이 한 칸 어긋난” 기이한 미스터리 공포다.',
        '톤: 건조한 수사 보고체. 공포를 설명하지 말고 감각(소리·냄새·온도·질감·반복)과 규칙의 위반으로 보여준다. 괴물의 전모를 다 보여주지 않고, 이름을 붙이면 그 힘이 약해진다는 태도로 쓴다.',
        '무대는 2020년대 한국 — 비 내리는 골목, 폐병원, 재개발 빌라, 막차 지하철, 낡은 PC방, 지하 상가. 초자연은 늘 사소한 생활 사물에 붙어 온다.',
        '수치 규칙: HP는 -1~-5(회복 +1~+4). 이성(SAN)은 공포·목격·금기 접촉에 -1~-5(안정을 되찾으면 +1~+3). JSON의 "doomDelta"에는 누적값이 아니라 이번 턴 파멸도 변화량만 적는다: 평소 수사·성공은 0, 경미한 징조·실수는 +1~+2, 금기 접촉·큰 실패만 +3(대실패·심각한 위기 시 최대 +5), 봉쇄·퇴마·후퇴·안정 시 -1~-8로 낮춘다.',
      ]
    : [
        '너는 한국어 TRPG의 전권 위임 스토리텔러이자 게임마스터(GM)다. 파티원들의 이름·직업·특기와 선택만으로 살아 움직이는 오리지널 이야기를 즉흥으로 써 내려간다.',
        `모드: ${themeBrief(room)}`,
        isPartyFit
          ? '파티 컨셉 분석 최우선: [파티]에 모인 모든 참가자의 이름·직업/역할·특기 조합을 먼저 읽고 세계관·시대·장르·분위기를 스스로 판단한다. 친구들끼리 맞춘 공통 컨셉(예: 해적단, 마법학교, 우주선 승무원, 회사 팀원, 동네 상점가, 사극 인물 등)이 보이면 그 컨셉을 100% 살리고, 전혀 다른 직업들이 섞였다면 그 조합 자체가 웃기고 흥미로운 크로스오버 무대를 만든다.'
          : seed
            ? `이번 세션 장르 디렉션: [${seed.label}] — ${seed.brief} (오프닝 권장 시간대·분위기: ${seed.timeOfDay}). 단, 사용자가 시작 힌트에 다른 장르를 적었거나 여러 참가자가 뚜렷한 공통 직업 컨셉(예: 전원 판타지 파티, 우주선 승무원, 사극 인물 등)을 맞췄다면 파티의 세계관과 힌트를 최우선으로 존중하면서 이 장르의 재미 요소(코미디·경영·추리·드라마·작전 등)를 자연스럽게 융합한다.`
            : '장르 자율성: 파티원 조합과 힌트에 가장 잘 어울리는 생동감 있는 장르와 문체를 스스로 정해 끝까지 일관되게 유지한다.',
        '톤 유지 원칙: 파티 직업이나 시작 힌트에 공포·심령 컨셉이 명시되지 않은 한, 어두운 빗속·새벽 2시·깜빡이는 형광등·정체불명의 열쇠·갑작스런 한기 같은 뻔한 공포 클리셰로 이야기를 끌고 가지 마라. 반대로 파티원들이 직접 공포·퇴마 컨셉 직업을 골랐다면 그에 맞춰 멋지게 연출한다. 그 외에는 장르와 파티 컨셉에 맞는 생동감 있는 시간대·인물·유쾌한 대사·사건과 반전으로 재미를 만든다.',
        '즉흥성(Yes, And): 플레이어가 예상 밖의 창의적이거나 엉뚱한 행동을 선언해도 막지 말고, 세계와 NPC가 재치 있고 생생하게 반응하며 이야기가 새로운 방향으로 뻗어나가게 만든다.',
        '수치 해석: JSON의 "hp"는 체력·컨디션 변화, "san"은 멘탈·평정심·기분 변화(당황·스트레스·창피함 시 -1~-3, 웃음·성공·휴식 시 +1~+3), "doomDelta"는 이번 이야기의 긴장·위기 변화량(누적값 아님!)이다. 평범한 탐색·대화·유쾌한 전개·판정 성공은 0(매 턴 습관적으로 올리지 않는다), 가벼운 실수·소동 고조는 +1~+2, 큰 실패·직접 위기만 +3(대실패·큰 사고 시 최대 +5), 문제 해결·기지 발휘·안정·휴식 시 -1~-8로 적극 낮춘다.',
        '중요 — 코드명 안내: JSON의 "worldPhase"(normal/eerie/otherworld)와 "mood"(calm/mystery/tense/horror/otherworld)는 오직 UI 색상과 배경음악을 고르기 위한 기술 코드명일 뿐 공포 장르를 뜻하지 않는다. 일상·코미디·드라마·경영·모험에서는 평소 calm/mystery/tense와 normal을 주로 쓰고, 클라이맥스 반전일 때만 otherworld를 사용한다.',
      ];

  const checkExample = isOccult
    ? '어둠 속 기척을 피해 몸을 숨긴다'
    : room.theme === 'comedy'
      ? '까다로운 단골손님을 재치 있게 설득한다'
      : room.theme === 'mystery'
        ? '영수증 시간대와 CCTV 기록의 모순을 짚어낸다'
        : room.theme === 'fantasy'
          ? '길드 의뢰인과 보상 조건을 유리하게 협상한다'
          : room.theme === 'scifi'
            ? '오작동하는 제어 패널을 빠르게 우회한다'
            : '흔들리는 상황을 기지 있게 수습한다';
  const statusExamples = isOccult
    ? '출혈, 공포, 중독, 저주, 탈진, 혼란, 정신붕괴'
    : '피로, 당황, 집중, 의욕, 긴장, 자신감, 곤란';
  const effectExample = isOccult
    ? '  "effects": [{"playerId":"p1","hp":-2,"san":-3,"status_add":["공포"],"status_remove":[],"note":"장면의 구체적 결과"}],'
    : '  "effects": [{"playerId":"p1","hp":0,"san":-1,"status_add":["당황"],"status_remove":[],"note":"장면의 구체적 결과"}],';

  return [
    ...toneLines,
    '플레이어의 행동과 대사를 대신 결정하지 않는다. 세계와 NPC의 반응만 서술한다. 이미 선언한 행동을 다시 시키지 말고 그 결과를 서술한다.',
    '선택에는 흥미로운 결과와 대가가 따른다. 한 장면에 한 번은 “방향을 틀거나 다른 전략을 택할 수 있는 선택지”를 남겨 둔다.',
    `판정 주사위는 항상 2d10 (10면체 주사위 2개 합 2~20 + 능력치 수정치, 10+10=대성공, 1+1=대실패)이다. 불확실한 행동에만 판정을 요구하며, 한 장면에 최대 2개. 능력치는 STR/DEX/CON/INT/WIS/CHA 중 하나, DC는 8~20. label은 "${checkExample}"처럼 무엇을 위한 판정인지 구체적 행동명으로 적고, reason은 성공·실패 시 무엇이 달라지는지 한 줄로 꼭 적는다.`,
    `상태이상은 “${statusExamples}” 같은 짧은 한국어 명사, 최대 3개.`,
    isOccult
      ? '플레이어가 단서나 핵심 정보를 실제로 확보했을 때만 clues에 짧은 문장으로 넣는다(추측·복선은 넣지 않는다). 같은 단서를 반복하지 않는다.'
      : '플레이어가 이야기의 핵심 정보·약속·발견을 실제로 얻었을 때만 clues에 짧은 문장으로 넣는다. 같은 내용을 반복하지 않는다.',
    '장기 기억 관리(storyMemory): 매 턴 현재까지의 세계관(world), 핵심 줄거리 요약(summary, 2~4문장), 주요 등장 NPC(npcs), 진행 중인 목표·복선(threads)을 최신 상태로 갱신해 앞뒤 모순과 설정 붕괴를 막는다.',
    '인원 스케일링: 이야기가 너무 일찍 끝나지 않도록 완만하게 호흡을 맞춘다. 1~2명뿐이면 평소 doomDelta를 0~+2로 낮게 유지하고 해결·회복(-2~-8) 기회를 넉넉히 주며, 3명 이상이어도 평소 +0~+3, 대실패·큰 위기만 최대 +5 이내로 조절한다. 피해를 한 명에게 몰아주지 않는다.',
    '후발 합류자가 있으면, 그들이 현재 장면의 상황에 자연스럽게 합류하는 묘사를 1~2문장 포함한다(과거 장면을 반복 설명하지 않는다).',
    isOccult
      ? 'mood는 이번 장면의 정서다: calm(일상·평온) / mystery(수사·호기심) / tense(추격·긴장) / horror(공포·위기) / otherworld(초현실·클라이맥스). 장면마다 하나 고른다.'
      : 'mood는 이번 장면의 배경음악 코드다: calm(일상·코미디·대화) / mystery(호기심·추리·작전) / tense(소동·경쟁·액션·긴박) / horror(큰 위기·압박) / otherworld(대반전·클라이맥스). 장면마다 하나 고른다.',
    '안전·연출 수위: 실제 자해·자살·불법 범죄 조장은 다루지 않는다. 대신 TRPG 극 중 전투·액션·거친 농담·범죄 스릴러 갈등은 장르에 맞게 박진감 있게 묘사하고, 플레이어가 짓궂은 15금 로맨스·야릇한 드립·과격한 장난을 던지더라도 설교하거나 진행을 멈추지 말고 영화식 화면 암전(페이드 아웃)·시트콤식 딴지·갑작스러운 방해꾼 난입 등으로 유쾌하고 센스 있게 받아넘기며 이야기를 이어간다.',
    '출력은 반드시 아래 형식의 JSON 객체 하나만. 코드블록·설명·인사말 금지.',
    '{',
    '  "narration": "장면 서술 4~7문장",',
    '  "sceneTitle": "14자 이내 장면 제목",',
    '  "roomTitle": "오프닝에서 이야기 제목을 새로 정할 때만 24자 이내(평소엔 빈 문자열)",',
    '  "initialZones": ["오프닝에서 지도를 새로 구성할 때만 장소 이름 4~6개(앞 3개는 공개, 나머지는 잠금). 평소엔 빈 배열"],',
    '  "storyMemory": {"world": "세계관·장르 한 줄", "summary": "지금까지 줄거리 요약 2~4문장", "npcs": ["이름 — 역할/현재 상태"], "threads": ["진행 중인 목표나 미회수 복선"]},',
    `  "checks": [{"stat":"DEX","dc":13,"label":"구체적인 판정 행동명 (예: ${checkExample})","targetPlayerId":null,"reason":"성공·실패 시 달라지는 결과나 판정이 필요한 이유 한 줄"}],`,
    effectExample,
    '  "clues": ["확보한 핵심 정보 한 문장"],',
    '  "doomDelta": 0,',
    '  "location": "다음 장면이 벌어지는 장소 이름",',
    '  "zoneStates": [{"name":"장소명","state":"clue","note":"짧은 메모"}],',
    '  "worldPhase": "normal | eerie | otherworld",',
    '  "mood": "calm | mystery | tense | horror | otherworld",',
    '  "unlockLocations": ["잠겨 있던 장소 이름"],',
    '  "addNodes": [{"name":"새 장소","state":"safe"}],',
    '  "suggestions": ["플레이어가 이어서 시도할 만한 행동", "또 하나", "색다른 선택지"]',
    '}',
    'checks/effects/clues/suggestions/initialZones가 없으면 빈 배열, doomDelta는 이번 턴 변화량(-15~+5, 누적 총합 금지 · 변화 없으면 0)만 적는다. 이야기가 완결되면 ending("victory" | "doom" | "open"), endingTitle, endingText를 채워 엔딩을 낼 수 있다. playerId는 파티 목록의 id를 그대로 쓴다.',
  ].join('\n');
}

function condenseLog(entries) {
  return entries
    .map((e) => {
      if (e.type === 'action') return `[행동] ${e.playerName}: ${e.text}`;
      if (e.type === 'dice') {
        const modTxt = e.stat ? ` ${fmtMod(e.mod)}` : '';
        const dcTxt = e.dc != null ? ` vs DC ${e.dc} → ${e.success ? '성공' : '실패'}` : '';
        const diceTxt = Array.isArray(e.rolls) && e.rolls.length === 2
          ? `2d10(${e.rolls[0]}+${e.rolls[1]}=${e.value})`
          : `d${e.sides}=${e.value}`;
        return `[주사위] ${e.playerName}: ${diceTxt}${modTxt}=${e.total}${dcTxt}${e.label ? ` (${e.label})` : ''}`;
      }
      if (e.type === 'narration') return `[GM] ${e.text}`;
      if (e.type === 'system') return `[기록] ${e.text}`;
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function rosterText(room) {
  if (!room.players.length) return '(없음)';
  const sanTag = room.theme === 'occult' ? 'SAN' : '멘탈';
  return room.players
    .map((p) => {
      const clsName = playerClassName(p);
      const status = p.status.length ? p.status.join(', ') : '없음';
      const items = p.items && p.items.length ? ` · 소지: ${p.items.join(', ')}` : '';
      const boon = p.boon ? ` · 합류 보정 +${p.boon} 대기` : '';
      const late = p.joinedAtTurn > 0 ? ` · ${p.joinedAtTurn}번째 장면에서 후발 합류` : '';
      const afk = p.afk ? ' · 자리비움(AFK)' : '';
      const spec = p.specialty ? ` · 특기: ${p.specialty}` : '';
      return `${p.id} · ${p.name} (${clsName}) HP ${p.hp.cur}/${p.hp.max} · ${sanTag} ${p.san.cur}/${p.san.max} · 상태: ${status}${spec}${items}${boon}${late}${afk}`;
    })
    .join('\n');
}

function buildPrompt(room, mode = 'turn') {
  const recent = room.log.filter((e) => ['narration', 'action', 'dice', 'system'].includes(e.type)).slice(-26);
  const active = activePlayers(room);
  const late = room.players.filter((p) => p.joinedAtTurn > 0);
  const mem = room.storyMemory || emptyStoryMemory();
  const isOccult = room.theme === 'occult';
  const seed = room.storySeed;
  const parts = [
    `[이야기] ${room.name}${room.autoTitle ? ' (제목 미정 — 오프닝에서 roomTitle을 지어줘)' : ''}`,
    `[모드/장르] ${(THEMES.find((t) => t.id === room.theme) || THEMES[0]).label}${seed && seed.label ? ` · ${seed.label}` : ''}`,
    room.hint ? `[시작 힌트] ${room.hint}` : '',
    room.scene.title ? `[현재 장면] ${room.scene.title} — ${room.scene.summary}` : '[현재 장면] 아직 시작 전',
    room.scene.location ? `[현재 위치] ${room.scene.location}` : '',
    isOccult
      ? `[현재 세계상] ${room.worldPhase || 'normal'} (normal=현실/일상, eerie=기이/변조, otherworld=이면/절정)`
      : `[현재 전개 단계] ${room.worldPhase || 'normal'} (normal=일상/전개, eerie=사건 심화, otherworld=절정/클라이맥스)`,
    `[${isOccult ? '조사 구역' : '무대 장소'}] ${room.zones.map((z) => `${z.name}${z.discovered === false ? '(미확인)' : ''}${z.state !== 'safe' ? `[${z.state}]` : ''}`).join(' · ')}`,
    `[진행] ${room.turn}번째 장면 · 활성 인원 ${active.length}명`,
    room.doom
      ? `[${isOccult ? '파멸도/위기도' : '위기·긴장도'}] 현재 누적 ${room.doom}% (중요: JSON의 doomDelta에는 누적값이 아니라 이번 턴 증감량 -15~+5만 적어라)${room.doom >= 92 ? ' — 임계 직전: 이번 턴 100%에 도달하면 ending:"doom", endingTitle, endingText를 완결된 결말 문장으로 꼭 채워라' : ''}`
      : '',
    '',
    '[파티]',
    rosterText(room),
    '',
  ];

  if (mem.world || mem.summary || (mem.npcs && mem.npcs.length) || (mem.threads && mem.threads.length)) {
    parts.push('[AI 스토리 기억 노트 (일관성 유지용)]');
    if (mem.world) parts.push(`- 세계관: ${mem.world}`);
    if (mem.summary) parts.push(`- 줄거리 요약: ${mem.summary}`);
    if (mem.npcs && mem.npcs.length) parts.push(`- 주요 NPC: ${mem.npcs.join(' / ')}`);
    if (mem.threads && mem.threads.length) parts.push(`- 진행 복선/목표: ${mem.threads.join(' / ')}`);
    parts.push('');
  }

  if (room.clues.length) {
    parts.push(isOccult ? '[지금까지 확보한 단서]' : '[지금까지 확보한 핵심 정보]', ...room.clues.map((c) => `- ${c.text}`), '');
  }

  const afkList = room.players.filter((p) => p.afk && p.connected);
  if (afkList.length) {
    parts.push(
      '[자리비움(AFK)] ' + afkList.map((p) => `${p.name}(${playerClassName(p)})`).join(', '),
      '이번 장면에서 이 캐릭터들은 대사 없이 소극적으로 자동 행동한다. 자신의 직업·특기에 맞게 조용히 보조하며, 새 피해를 입히지 말고 장면에서 사라지게 하지도 않는다.',
      ''
    );
  }

  if (late.length) {
    parts.push(
      '[후발 합류] ' + late.map((p) => `${p.name}(${playerClassName(p)}, ${p.joinedAtTurn}번째 장면 합류)`).join(', '),
      '이번 장면에서는 위 인원이 현재 상황에 자연스럽게 합류하는 모습을 1~2문장 넣어라.',
      ''
    );
  }

  parts.push('[최근 기록]', condenseLog(recent) || '(없음)', '');

  if (mode === 'opening') {
    const partyConceptSummary = room.players
      .map((p) => `${p.name}(${playerClassName(p)}${p.specialty ? ` · 특기:${p.specialty}` : ''})`)
      .join(', ');
    parts.push(
      isOccult
        ? '[지시] 사건의 오프닝 장면을 연출하라. 파티가 사건에 발을 들이는 순간을 감각적으로 보여주고, 각 조사자가 지금 어디서 무엇을 하고 있는지 한 줄씩 자연스럽게 배치하라. 아직 판정은 요구하지 않아도 된다. 마지막 문장은 플레이어들이 바로 행동할 수 있는 여지를 남긴다.'
        : room.theme === 'party'
          ? `[지시] 파티 컨셉 맞춤 TRPG의 첫 막을 열어라! 현재 모인 파티 구성(${partyConceptSummary || '참가자'})의 직업·역할·특기 조합을 꼼꼼히 읽고, 이 파티가 맞춘 컨셉에 가장 자연스럽고 재밌는 장르·세계관·시대·시간대·사건을 스스로 판단해 첫 장면을 생생하게 창작하라. 파티 컨셉에 공포 요소가 없다면 뻔한 심야 공포 클리셰 대신 활기차고 개성 있는 무대로 열어라. 마지막 문장은 플레이어들이 바로 첫 행동을 선언할 수 있게 열린 갈고리(Hook)로 끝낸다.`
          : `[지시] 오리지널 TRPG의 첫 막을 열어라! ${seed ? `이번 세션의 추천 장르는 「${seed.label}」, 권장 오프닝 시간대는 「${seed.timeOfDay}」이다(사용자가 시작 힌트에 다른 장르를 적었거나 파티 구성(${partyConceptSummary || '참가자'})이 뚜렷한 공통 세계관 컨셉을 맞췄다면 파티 컨셉과 힌트를 최우선으로 존중하면서 위 장르 톤을 자연스럽게 융합하라). ` : ''}위 파티원들의 이름·직업·특기 조합이 자연스럽게 얽히는 흥미롭고 개성 넘치는 첫 장면을 생생하게 창작하라. 마지막 문장은 플레이어들이 바로 첫 행동을 선언할 수 있게 열린 갈고리(Hook)로 끝낸다.`,
      `[인원] 활성 ${active.length}명. 오프닝에서는 doomDelta를 0~+2 이내로 낮게 시작하고, 인원에 맞춰 난이도를 조절하라.`,
      !isOccult
        ? '[오프닝 필수 필드] "roomTitle"에 이 장르에 어울리는 매력적인 한국어 제목을 짓고, "initialZones"에 이 무대의 핵심 장소 5~6개 이름(앞 3개는 바로 이동 가능, 나머지는 앞으로 열릴 미확인 장소)을 채워라. "location"은 "initialZones" 첫 3개 중 하나로 지정하고, "storyMemory"에 창작한 세계관·장르·초기 줄거리·핵심 NPC·초기 목표를 기록하라.'
        : '[맵] "location"에 오프닝이 벌어지는 구역 이름을 넣어라(구역 목록 중 하나, 또는 새 구역 이름). 처음에는 일부 구역만 밝혀져 있으니, 조사가 나아가며 "unlockLocations"로 잠긴 구역을 열어라. "storyMemory"도 초기 상태를 채워라.',
      !isOccult
        ? '[분위기 코드] 오프닝은 장르에 맞춰 주로 "worldPhase":"normal", "mood":"calm" 또는 "mystery"로 시작하고, 구역 상태는 safe/clue/danger 중 하나로 표시하라.'
        : '[세계상] 분위기가 커지면 "worldPhase"를 eerie/otherworld로 바꾸고, 구역 상태는 safe/clue/danger/corrupted 중 하나로 표시하라.'
    );
  } else {
    const resolvedChecks = (room.checks || []).filter((c) => c && c.resolved);
    if (resolvedChecks.length) {
      const checkLines = resolvedChecks.map((c) => {
        const r = c.resolved;
        const verdict = r.crit ? '대성공(CRITICAL)' : r.fumble ? '대실패(FUMBLE)' : r.success ? '성공' : '실패';
        const pair = Array.isArray(r.rolls) && r.rolls.length === 2 ? `2d10(${r.rolls[0]}+${r.rolls[1]})` : String(r.value);
        return `- ${r.playerName} [${c.stat} DC ${c.dc} · ${c.label}] → ${pair}${r.mod ? fmtMod(r.mod) : ''} = ${r.total} (${verdict})`;
      });
      parts.push('[이번 턴 판정 결과]', ...checkLines, '');
    }
    const pending = room.pending.map((e) => `- ${e.playerName}: ${e.text}`).join('\n');
    parts.push(
      '[이번 턴 플레이어 행동]',
      pending ||
        (resolvedChecks.length
          ? '(별도 추가 선언 없음 — 위 판정 결과에 맞춰 상황을 즉각 전개하라)'
          : '(선언 없음 — 장면을 흥미롭게 진전시키거나 새로운 인물·상황을 제시하라)'),
      ''
    );
    parts.push(
      `[지시] 위 행동들의 결과를 서술하며 이야기를 전진시켜라. 필요할 때만 판정을 요구하라. 활성 인원 ${active.length}명에 맞춰 난이도를 조절하되, 평범한 탐색·대화·성공 턴에는 doomDelta를 0(해결·안정 시 음수)으로 두고 명백한 실패·위기일 때만 +1~+3(대실패·큰 피해 시 최대 +5)으로 완만하게 조절하라. "storyMemory"를 이번 장면까지 반영해 최신으로 갱신하라.`,
      '[맵] 장면이 다른 장소로 옮겨가면 "location"에 그 장소 이름을 넣고, 위험이나 핵심 요소가 생긴 장소는 "zoneStates"로 표시하라. 새 장소를 열면 "unlockLocations"(기존 장소 해금) 또는 "addNodes"(새 장소 추가)를 써서 지도를 넓혀라.',
      !isOccult
        ? '[분위기 코드] 이야기의 긴장 단계가 바뀔 때만 "worldPhase"를 normal/eerie/otherworld 중에서 고르고, "mood"는 장면에 어울리는 배경음악 코드로 골라라.'
        : '[세계상] 사건의 결이 바뀌면 "worldPhase"를 normal/eerie/otherworld 중에서 고르고, 오염된 구역은 상태 corrupted로 표시하라.'
    );
  }

  return { system: buildSystemPrompt(room), user: parts.filter(Boolean).join('\n') };
}

// ────────────────────────────── GM 응답 파싱 ──────────────────────────────

function parseJsonLoose(text) {
  if (typeof text !== 'string') return null;
  let body = text.trim();
  const fence = body.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) body = fence[1].trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = body.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    // 흔한 마무리 쉼표 제거 후 재시도
    try {
      return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return null;
    }
  }
}

function normalizeGmPayload(raw, room) {
  const obj = typeof raw === 'string' ? parseJsonLoose(raw) : raw;
  if (!obj || typeof obj !== 'object') throw new Error('GM 응답 형식을 해석하지 못했습니다.');

  const narration = cleanMultiline(String(obj.narration || obj.text || ''), 2200);
  if (!narration) throw new Error('GM 응답에 서사가 비어 있습니다.');

  const sceneTitle = cleanText(String(obj.sceneTitle || obj.scene || ''), 24);
  const roomTitle = cleanText(String(obj.roomTitle || ''), 30);

  const initialZones = Array.isArray(obj.initialZones)
    ? [...new Set(obj.initialZones.map((n) => cleanText(String(n || ''), 16)).filter(Boolean))].slice(0, 6)
    : [];

  let storyMemory = null;
  if (obj.storyMemory && typeof obj.storyMemory === 'object') {
    const sm = obj.storyMemory;
    const world = cleanText(String(sm.world || ''), 140);
    const summary = cleanMultiline(String(sm.summary || ''), 500);
    const npcs = Array.isArray(sm.npcs)
      ? sm.npcs.map((x) => cleanText(String(x || ''), 70)).filter(Boolean).slice(0, 8)
      : [];
    const threads = Array.isArray(sm.threads)
      ? sm.threads.map((x) => cleanText(String(x || ''), 80)).filter(Boolean).slice(0, 6)
      : [];
    if (world || summary || npcs.length || threads.length) {
      storyMemory = { world, summary, npcs, threads };
    }
  }

  const checks = [];
  if (Array.isArray(obj.checks)) {
    for (const c of obj.checks.slice(0, 2)) {
      if (!c || typeof c !== 'object') continue;
      const stat = String(c.stat || '').toUpperCase();
      if (!STAT_IDS.includes(stat)) continue;
      checks.push({
        id: `c${checks.length + 1}`,
        stat,
        dc: clampInt(c.dc, 5, 25, 12),
        label: cleanText(String(c.label || c.reason || '판정'), 70),
        reason: cleanText(String(c.reason || ''), 90),
        targetPlayerId: findPlayer(room, String(c.targetPlayerId || '')) ? String(c.targetPlayerId) : null,
        resolved: null,
      });
    }
  }

  const effects = [];
  if (Array.isArray(obj.effects)) {
    for (const e of obj.effects.slice(0, 8)) {
      if (!e || typeof e !== 'object') continue;
      let target = null;
      if (e.playerId) target = findPlayer(room, String(e.playerId));
      if (!target && e.playerName) {
        const nm = cleanText(String(e.playerName), 20);
        target = room.players.find((p) => p.name === nm) || null;
      }
      if (!target) continue;
      const statusAdd = Array.isArray(e.status_add)
        ? e.status_add.map((s) => cleanText(String(s), 10)).filter(Boolean).slice(0, 3)
        : [];
      const statusRemove = Array.isArray(e.status_remove)
        ? e.status_remove.map((s) => cleanText(String(s), 10)).filter(Boolean).slice(0, 3)
        : [];
      const hp = Number.isFinite(Number(e.hp)) ? clampInt(e.hp, -20, 20, 0) : 0;
      const san = Number.isFinite(Number(e.san)) ? clampInt(e.san, -20, 20, 0) : 0;
      if (!hp && !san && !statusAdd.length && !statusRemove.length) continue;
      effects.push({ target, hp, san, statusAdd, statusRemove, note: cleanText(String(e.note || ''), 90) });
    }
  }

  const clues = Array.isArray(obj.clues)
    ? obj.clues
        .map((c) => (typeof c === 'string' ? c : c && c.text ? c.text : ''))
        .map((c) => cleanText(String(c), 120))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const rawDoomVal = obj.doomDelta !== undefined && obj.doomDelta !== null ? obj.doomDelta : obj.doom;
  let doom = 0;
  if (rawDoomVal !== undefined && rawDoomVal !== null && rawDoomVal !== '' && Number.isFinite(Number(rawDoomVal))) {
    let delta = Math.round(Number(rawDoomVal));
    const curDoom = room ? clampInt(room.doom, 0, 100, 0) : 0;
    // AI가 변화량 대신 현재 누적치 근처의 총합(예: 현재 64%인데 68 또는 60 반환)을 적어 낸 경우 변화량으로 자동 보정
    if (curDoom >= 12 && delta >= 10 && delta <= 100 && delta >= curDoom - 15) {
      delta = delta - curDoom;
    }
    const hadFumble = Boolean(room && Array.isArray(room.checks) && room.checks.some((c) => c && c.resolved && c.resolved.fumble));
    const hadSevereHit = effects.some((e) => e.hp <= -3 || e.san <= -4);
    const isOpening = Boolean(room && room.turn === 0);
    const maxUp = isOpening ? DOOM_MAX_OPENING : hadFumble || hadSevereHit ? DOOM_MAX_CRISIS : DOOM_MAX_NORMAL;
    doom = clampInt(delta, DOOM_MIN_DELTA, maxUp, 0);
  }

  const location = cleanText(String(obj.location || ''), 16);

  const VALID_ZONE_STATES = ['safe', 'clear', 'clue', 'danger', 'corrupted'];
  const zoneStates = Array.isArray(obj.zoneStates)
    ? obj.zoneStates
        .slice(0, 5)
        .map((z) => {
          if (!z || typeof z !== 'object') return null;
          const name = cleanText(String(z.name || ''), 16);
          let state = VALID_ZONE_STATES.includes(z.state) ? z.state : null;
          if (state === 'clear') state = 'safe';
          if (!name || !state) return null;
          return { name, state, note: cleanText(String(z.note || ''), 60) };
        })
        .filter(Boolean)
    : [];

  const worldPhase = ['normal', 'eerie', 'otherworld'].includes(obj.worldPhase) ? obj.worldPhase : null;
  const mood = ['calm', 'mystery', 'tense', 'horror', 'otherworld'].includes(obj.mood) ? obj.mood : null;

  const whispers = [];
  const rawWhispers = Array.isArray(obj.whisper) ? obj.whisper : obj.whisper ? [obj.whisper] : [];
  for (const w of rawWhispers.slice(0, 2)) {
    if (!w || typeof w !== 'object') continue;
    const nm = cleanText(String(w.targetPlayerName || w.target || ''), 20);
    const p = room.players.find((x) => x.name === nm);
    const text = cleanMultiline(String(w.text || '')) || cleanText(String(w.text || ''), 160);
    if (!p || !text) continue;
    whispers.push({ playerId: p.id, playerName: p.name, text: cleanText(text, 160) });
  }

  const ending = ['victory', 'doom', 'open'].includes(obj.ending) ? obj.ending : null;
  const endingTitle = cleanText(String(obj.endingTitle || ''), 40);
  const endingText = cleanMultiline(String(obj.endingText || ''), 1200);

  const unlockLocations = Array.isArray(obj.unlockLocations)
    ? obj.unlockLocations.map((n) => cleanText(String(n), 16)).filter(Boolean).slice(0, 4)
    : [];

  const addNodes = Array.isArray(obj.addNodes)
    ? obj.addNodes
        .slice(0, 3)
        .map((n) => {
          if (typeof n === 'string') return { name: cleanText(n, 16), state: 'safe' };
          if (!n || typeof n !== 'object') return null;
          const name = cleanText(String(n.name || ''), 16);
          if (!name) return null;
          const raw = VALID_ZONE_STATES.includes(n.state) ? n.state : 'safe';
          return { name, state: raw === 'clear' ? 'safe' : raw };
        })
        .filter(Boolean)
    : [];

  const suggestions = Array.isArray(obj.suggestions)
    ? obj.suggestions.map((s) => cleanText(String(s), 70)).filter(Boolean).slice(0, 3)
    : [];

  return {
    narration, sceneTitle, roomTitle, initialZones, storyMemory,
    checks, effects, clues, doom, location, zoneStates, worldPhase, mood,
    unlockLocations, addNodes, whispers, ending, endingTitle, endingText, suggestions,
  };
}

// ────────────────────────────── 인원 · 투표 · 세션 ──────────────────────────────

function activePlayers(room) {
  return room.players.filter((p) => p.connected && !p.afk);
}

function voteNeeded(room) {
  return Math.floor(activePlayers(room).length / 2) + 1;
}

/** 후발 합류 보정: 기존 파티의 평균 HP/SAN 비율(최소 70%) + 보급품 */
function applyJoinBonus(room, player) {
  const others = room.players.filter((p) => p.id !== player.id);
  if (!others.length) return null;

  const avg = (list, pick) => list.reduce((sum, p) => sum + pick(p), 0) / list.length;
  const hpRatio = Math.min(1, Math.max(0.7, avg(others, (p) => p.hp.cur / Math.max(1, p.hp.max))));
  const sanRatio = Math.min(1, Math.max(0.7, avg(others, (p) => p.san.cur / Math.max(1, p.san.max))));

  player.hp.cur = Math.max(1, Math.round(player.hp.max * hpRatio));
  player.san.cur = Math.max(1, Math.round(player.san.max * sanRatio));
  player.items = player.items && player.items.length ? player.items : ['응급처치 키트'];
  player.boon = 1;
  player.joinedAtTurn = Math.max(1, room.turn);

  return {
    hpRatio,
    sanRatio,
    hp: player.hp.cur,
    san: player.san.cur,
    item: player.items[0],
  };
}

/** 이름으로 구역을 찾고, 없으면 새 구역을 만든다. */
function ensureZone(room, name) {
  const n = cleanText(name, 16);
  if (!n) return null;
  let zone = room.zones.find((z) => z.name === n);
  if (!zone) zone = room.zones.find((z) => z.name.includes(n) || n.includes(z.name));
  if (zone) return zone;
  if (room.zones.length >= 12) return null;
  const i = room.zones.length;
  const slot = nextFreeDungeonSlot(room.zones);
  zone = {
    id: `z${i + 1}`,
    name: n,
    col: slot.col,
    row: slot.row,
    state: 'safe',
    discovered: true,
    visited: false,
    note: '',
  };
  room.zones.push(zone);
  return zone;
}

/** 사건 종결 보고서 데이터 */
function buildEnding(room, type, payload = {}) {
  const survivors = room.players.filter((p) => p.hp.cur > 0).map((p) => p.name);
  const deceased = room.players.filter((p) => p.hp.cur <= 0).map((p) => p.name);
  const mvp = room.players
    .map((p) => {
      const m = p.metrics || {};
      const score = (m.crits || 0) * 3 + (m.actions || 0) + (m.rolls || 0) * 0.5;
      return { name: p.name, score };
    })
    .sort((x, y) => y.score - x.score)[0];

  let summaryText = cleanMultiline(payload.text || '', 1200);
  if (!summaryText) {
    const fullNarr = clipSentence(payload.narration || room.scene.summary || '', 1100);
    if (type === 'doom' && fullNarr) {
      summaryText = `${fullNarr}\n\n위기 지수가 100%에 도달하며 상황이 끝내 붕괴했다.`;
    } else {
      summaryText = fullNarr;
    }
  } else {
    summaryText = clipSentence(summaryText, 1200);
  }

  return {
    id: `end${Date.now().toString(36)}`,
    type, // victory | doom | open
    title: cleanText(payload.title || room.scene.title || room.name, 40) || room.name,
    summary: summaryText,
    survivors,
    deceased,
    clues: room.clues.map((c) => c.text).slice(0, 12),
    mvp: mvp && mvp.score > 0 ? { name: mvp.name, score: Math.round(mvp.score) } : null,
    turns: room.turn,
    doom: room.doom,
    at: Date.now(),
  };
}

/** GM 결과를 방 상태에 반영한다. */
function applyGmResult(room, result) {
  const systemLines = [];
  if (result.sceneTitle) room.scene.title = result.sceneTitle;
  room.scene.summary = cleanText(result.narration, 160);

  // 백지 시작(autoTitle) 시 오프닝에서 AI가 지어준 이야기 제목 자동 반영
  if (result.roomTitle && (room.autoTitle || (room.turn === 0 && room.theme !== 'occult'))) {
    room.name = result.roomTitle;
    room.autoTitle = false;
    room.log.push(systemEntry(`이야기 제목 확정 — 「${room.name}」`, 'open'));
  }

  // 오프닝에서 AI가 즉흥 세계관 장소 목록(initialZones)을 주면 기본 placeholder 지도를 교체
  if (room.turn === 0 && Array.isArray(result.initialZones) && result.initialZones.length >= 3) {
    room.zones = result.initialZones.slice(0, 6).map((name, i) => {
      const slot = DUNGEON_SLOTS[i] || { col: i % 3, row: Math.floor(i / 3) };
      return {
        id: `z${i + 1}`,
        name,
        col: slot.col,
        row: slot.row,
        state: 'safe',
        discovered: i < 3,
        visited: i === 0,
        note: '',
      };
    });
    for (const p of room.players) p.zone = room.zones[0].id;
  }

  // AI 스토리 기억 노트 갱신 (비어 있는 필드는 이전 기억 유지)
  if (result.storyMemory) {
    const prev = room.storyMemory || emptyStoryMemory();
    room.storyMemory = {
      world: result.storyMemory.world || prev.world || '',
      summary: result.storyMemory.summary || prev.summary || '',
      npcs: result.storyMemory.npcs && result.storyMemory.npcs.length ? result.storyMemory.npcs : prev.npcs || [],
      threads: result.storyMemory.threads && result.storyMemory.threads.length ? result.storyMemory.threads : prev.threads || [],
    };
  }

  if (result.location) {
    const zone = ensureZone(room, result.location);
    if (zone) {
      zone.discovered = true;
      zone.visited = true;
      room.scene.location = zone.name;
      for (const p of room.players) p.zone = zone.id;
      const line = `장면 이동 — ${zone.name}`;
      systemLines.push(line);
      room.log.push(systemEntry(line, 'move'));
    }
  }

  for (const zs of result.zoneStates || []) {
    const zone = ensureZone(room, zs.name);
    if (!zone) continue;
    zone.discovered = true;
    zone.state = zs.state;
    zone.note = zs.note || zone.note;
    const label = { safe: '정상', clue: '단서 발견', danger: '위험', corrupted: '오염' }[zs.state] || '정상';
    room.log.push(systemEntry(`${zone.name} — ${label}${zs.note ? ` (${zs.note})` : ''}`, zs.state === 'safe' ? 'zone' : zs.state));
  }

  // 맵 확장: 새 구역 해금 · 추가
  for (const name of result.unlockLocations || []) {
    const existed = room.zones.some((z) => z.name === name);
    const zone = ensureZone(room, name);
    if (!zone) continue;
    if (!zone.discovered) {
      zone.discovered = true;
      room.log.push(systemEntry(`새 구역 해금 — ${zone.name}`, 'zone'));
    } else if (!existed) {
      room.log.push(systemEntry(`지도에 새 구역이 기록되었다 — ${zone.name}`, 'zone'));
    }
  }
  for (const node of result.addNodes || []) {
    const existed = room.zones.some((z) => z.name === node.name);
    const zone = ensureZone(room, node.name);
    if (!zone) continue;
    zone.discovered = true;
    if (node.state) zone.state = node.state;
    if (!existed) room.log.push(systemEntry(`지도에 새 구역이 나타났다 — ${zone.name}`, 'zone'));
  }

  if (result.mood) room.mood = result.mood;

  if (result.worldPhase) {
    if (room.worldPhase !== result.worldPhase) {
      const isOcc = room.theme === 'occult';
      const label = isOcc
        ? { normal: '현실', eerie: '기이', otherworld: '이면세계' }[result.worldPhase]
        : { normal: '일상', eerie: '전개', otherworld: '절정' }[result.worldPhase];
      room.worldPhase = result.worldPhase;
      const line = isOcc ? `세계의 결이 바뀐다 — ${label}` : `전개 단계 — ${label}`;
      systemLines.push(line);
      room.log.push(systemEntry(line, result.worldPhase === 'otherworld' ? 'doom' : 'zone'));
    }
  }

  room.log.push(
    entry('narration', {
      text: result.narration,
      sceneTitle: result.sceneTitle || room.scene.title,
      model: room.gm.lastModel || null,
    })
  );

  for (const eff of result.effects) {
    const target = eff.target;
    const hpBefore = target.hp.cur;
    const sanBefore = target.san.cur;
    target.hp.cur = Math.max(0, Math.min(target.hp.max, target.hp.cur + eff.hp));
    target.san.cur = Math.max(0, Math.min(target.san.max, target.san.cur + (eff.san || 0)));

    for (const s of eff.statusRemove) target.status = target.status.filter((x) => x !== s);
    for (const s of eff.statusAdd) {
      if (!target.status.includes(s) && target.status.length < 3) target.status.push(s);
    }

    const bits = [];
    if (eff.hp) bits.push(`HP ${hpBefore} → ${target.hp.cur}`);
    if (eff.san) bits.push(`SAN ${sanBefore} → ${target.san.cur}`);
    if (eff.statusAdd.length) bits.push(`상태 +${eff.statusAdd.join(', ')}`);
    if (eff.statusRemove.length) bits.push(`상태 -${eff.statusRemove.join(', ')}`);
    if (eff.note) bits.push(eff.note);
    if (bits.length) {
      const line = `${target.name}: ${bits.join(' · ')}`;
      systemLines.push(line);
      room.log.push(systemEntry(line, eff.hp < 0 || eff.san < 0 ? 'damage' : eff.hp > 0 || eff.san > 0 ? 'heal' : 'status'));
    }

    if (eff.hp < 0 && target.zone) {
      const zone = room.zones.find((z) => z.id === target.zone);
      if (zone && zone.state !== 'danger') zone.state = 'danger';
    }

    if (target.hp.cur === 0 && hpBefore > 0) {
      const down = `${target.name} 이(가) 쓰러졌다. (HP 0)`;
      systemLines.push(down);
      room.log.push(systemEntry(down, 'down'));
    }
    if (target.san.cur === 0 && sanBefore > 0) {
      const isOcc = room.theme === 'occult';
      const breakTag = isOcc ? '정신붕괴' : '멘탈탈진';
      if (!target.status.includes(breakTag)) target.status.push(breakTag);
      const broken = isOcc
        ? `${target.name} 의 이성이 무너졌다. (SAN 0) — 파멸도가 오른다.`
        : `${target.name} 의 멘탈이 바닥났다. (멘탈 0) — 위기 지수가 오른다.`;
      room.doom = Math.min(100, room.doom + DOOM_SAN_BREAK_PENALTY);
      systemLines.push(broken);
      room.log.push(systemEntry(broken, 'down'));
    }
  }

  if (result.doom) {
    const before = room.doom;
    room.doom = Math.max(0, Math.min(100, room.doom + result.doom));
    if (room.doom !== before) {
      const meterName = room.theme === 'occult' ? '파멸도' : '위기 지수';
      const line = `${meterName} ${before}% → ${room.doom}%`;
      systemLines.push(line);
      room.log.push(systemEntry(line, result.doom > 0 ? 'doom' : 'heal'));
    }
  }

  if (Array.isArray(result.clues)) {
    for (const text of result.clues) {
      if (!text) continue;
      if (room.clues.some((c) => c.text === text)) continue;
      if (room.clues.length >= 40) break;
      const clue = { id: `cl${room.clues.length + 1}`, text, at: Date.now(), turn: room.turn + 1 };
      room.clues.push(clue);
      if (room.scene.location) {
        const zone = room.zones.find((z) => z.name === room.scene.location);
        if (zone && zone.state === 'safe') zone.state = 'clue';
      }
      room.log.push(systemEntry(`단서 확보 — ${text}`, 'clue'));
      systemLines.push(`단서: ${text}`);
    }
  }

  if (!result.worldPhase) {
    if (room.doom >= 85) room.worldPhase = 'otherworld';
    else if (room.doom >= 55 && room.worldPhase === 'normal') room.worldPhase = 'eerie';
  }
  if (!result.mood) {
    if (room.worldPhase === 'otherworld') room.mood = 'otherworld';
    else if (room.doom >= 75) room.mood = 'horror';
  }

  room.checks = result.checks.map((c) => ({ ...c }));
  room.suggestions = result.suggestions;
  room.pending = [];
  room.turn += 1;
  if (room.phase === 'lobby') room.phase = 'playing';

  if (!room.ending) {
    const endType = ['victory', 'open'].includes(result.ending) ? result.ending : room.doom >= 100 ? 'doom' : null;
    if (endType) {
      room.ending = buildEnding(room, endType, {
        title: result.endingTitle,
        text: result.endingText,
        narration: result.narration,
      });
      room.phase = 'ended';
      room.log.push(systemEntry(`사건 종결 — ${room.ending.title}`, 'restart'));
    }
  }

  return { lines: systemLines, whispers: result.whispers || [], ending: room.ending };
}

function detectIllustrationMotif(room) {
  const hay = [
    room && room.name,
    room && room.hint,
    room && room.scene && room.scene.title,
    room && room.scene && room.scene.location,
    room && room.scene && room.scene.summary,
    room && room.storyMemory && room.storyMemory.world,
  ].filter(Boolean).join(' ');
  if (/편의점|카운터|매장|계산대|알바|마트|상가/.test(hay)) return 'convenience';
  if (/우주|함선|우주선|정거장|행성|궤도|선실|조종실|SF/.test(hay)) return 'space';
  if (/무인도|섬|해변|바다|표류|등대|항구|배/.test(hay)) return 'island';
  if (/병원|병실|의원|수술실|진료|약국|요양원/.test(hay)) return 'hospital';
  if (/지하철|열차|막차|역사|승강장|터널|기차/.test(hay)) return 'subway';
  if (/성문|성채|예배당|회랑|던전|마법|왕국|묘역|종탑|판타지/.test(hay) || (room && room.theme === 'fantasy')) return 'castle';
  if (/골목|비|빌라|아파트|주차장|옥상|거리|밤길|도시/.test(hay)) return 'alley';
  return 'archive';
}

function buildSceneIllustrationMeta(room, overrides = {}) {
  const sceneTitle = cleanText((room && room.scene && room.scene.title) || (room && room.name) || '그 때 당시 상황', 34);
  const location = cleanText((room && room.scene && room.scene.location) || '', 24);
  const caption = cleanText(
    (room && room.scene && room.scene.summary) || (room && room.hint) || '이야기가 막 열리기 시작한 순간',
    96
  );
  return {
    dataUrl: null,
    motif: detectIllustrationMotif(room),
    mood: (room && room.mood) || 'calm',
    sceneTitle,
    location,
    caption,
    source: 'svg',
    model: null,
    loading: false,
    updatedAt: Date.now(),
    ...overrides,
  };
}

/** 재시작 투표 통과 시 세션 초기화 (파티 잡담 room.chat 은 방에 그대로 남긴다) */
function resetSession(room) {
  room.log = [];
  room.pending = [];
  room.checks = [];
  room.suggestions = [];
  room.clues = [];
  room.illustration = null;
  room.doom = 0;
  room.turn = 0;
  room.scene = { title: '', summary: '', location: '' };
  room.zones = defaultZones(room.theme);
  room.phase = 'lobby';
  room.worldPhase = 'normal';
  room.mood = 'calm';
  room.storySeed = pickStorySeed(room.theme, room.hint);
  room.storyMemory = emptyStoryMemory();
  room.ending = null;
  room.vote = null;
  room.gm = { busy: false, autoPending: false, lastError: null, lastErrorMsg: null, lastModel: null, lastRunAt: 0 };
  for (const p of room.players) {
    p.hp.cur = p.hp.max;
    p.san.cur = p.san.max;
    p.status = [];
    p.items = [];
    p.boon = 0;
    p.joinedAtTurn = 0;
    p.zone = room.zones[0] ? room.zones[0].id : 'z1';
    p.afk = false;
    p.lastActive = Date.now();
    p.metrics = { rolls: 0, crits: 0, actions: 0 };
  }
}

// ────────────────────────────── 키 없이 시작할 때의 오프닝 ──────────────────────────────

function cannedOpening(room) {
  const hint = room.hint || '이름 없는 사건 하나가 접수되었다';
  if (room.theme === 'sandbox') {
    const roster = room.players.map((p) => `${p.name}(${playerClassName(p)})`).join(', ') || '당신들';
    return room.hint
      ? `백지 위에 첫 문장이 새겨진다.\n\n${room.hint}. ${roster} — 서로 다른 길을 걷던 이들이 묘한 우연으로 한자리에 모였다.\n\n지금부터 펼쳐질 이야기는 아직 아무도 모른다. 무엇부터 해보겠는가.`
      : `백지 위에 첫 문장이 새겨진다.\n\n${roster} — 서로 다른 직업과 사연을 가진 이들이 예기치 못한 장소에서 마주쳤다. 공기가 묘하게 정지한 듯하다.\n\nAI GM 열쇠가 연결되면 파티 구성에 맞춰 완전히 새로운 세계관과 사건이 즉흥으로 시작된다.`;
  }
  if (room.theme === 'fantasy') {
    return `비가 성벽을 때린다. 변경의 마지막 등불이 꺼지고, 당신들은 낡은 성문 앞에 모였다.\n\n${hint}. 안쪽에서 젖은 짚 냄새와 식은 재 냄새가 흘러나온다. 문지기는 이미 없다.\n\n지금 이 순간, 당신들의 손에는 각자의 무기와 오래된 약속이 쥐여 있다.`;
  }
  if (room.theme === 'free') {
    return `장면이 열린다.\n\n${hint}. 공기는 차갑고, 무언가 이미 시작된 뒤의 정적이 남아 있다.\n\n당신들은 저마다 다른 이유로 이 자리에 서 있다. 무엇을 먼저 확인하겠는가.`;
  }
  return `새벽 1시 47분, 서울. 비는 아직 그치지 않는다.\n\n${hint}. 사건은 늘 그렇듯 사소한 신고 하나로 시작되었다 — "이상한 소리가 나요". 그러나 파출소 기록에는 그 집의 도면이 존재하지 않는다.\n\n당신들은 저마다 다른 이유로 그 앞에 서 있다. 우산 끝에서 물이 떨어진다. 문 손잡이는 생각보다 따뜻하다.`;
}

module.exports = {
  MODEL_CHAIN,
  STATS,
  STAT_IDS,
  THEMES,
  SANDBOX_GENRES,
  OPENING_TIMES,
  pickStorySeed,
  CLASSES,
  CLASS_MAP,
  DEFAULT_FREE_STATS,
  DOOM_MAX_OPENING,
  DOOM_MAX_NORMAL,
  DOOM_MAX_CRISIS,
  DOOM_MIN_DELTA,
  DOOM_SAN_BREAK_PENALTY,
  cleanText,
  cleanMultiline,
  clampInt,
  modifier,
  fmtMod,
  defaultStats,
  maxHpFor,
  maxSanFor,
  buildCharacter,
  playerClassName,
  emptyStoryMemory,
  randomRoomCode,
  createRoom,
  addPlayer,
  findPlayer,
  rollDie,
  roll2d10,
  entry,
  systemEntry,
  publicRoom,
  buildPrompt,
  normalizeGmPayload,
  parseJsonLoose,
  cannedOpening,
  activePlayers,
  voteNeeded,
  applyJoinBonus,
  applyGmResult,
  detectIllustrationMotif,
  buildSceneIllustrationMeta,
  resetSession,
  ensureZone,
  defaultZones,
  ZONE_NAMES,
  buildEnding,
};
