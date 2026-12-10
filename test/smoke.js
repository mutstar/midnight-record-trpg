'use strict';

/**
 * 자정기록 스모크 테스트
 * 실제 서버를 띄워 방 생성 / 입장 / 주사위 / 중간 합류 / 맵 이동 / 투표 재시작 / 키 비노출 / HTML 서빙을 검증하고,
 * 게임 로직(중간 합류 보정, GM JSON 반영, 안개 해금, 세계상·분위기)은 단위 검증한다.
 * 실행: npm test  (끝나면 서버 프로세스를 반드시 종료한다)
 */

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { io } = require('socket.io-client');
const G = require('../src/game');
const { buildGenerationConfig, hasUsableNarration, isRefusalNarration, callGm, GEMINI_SAFETY_SETTINGS, OPENROUTER_MODEL_CHAIN } = require('../src/gemini');
const { serializeRoom, hydrateRoom } = require('../src/store');

const PORT = Number(process.env.TEST_PORT || 4781);
const BASE = `http://127.0.0.1:${PORT}`;
const KEY_SENTINEL = 'AIzaSySMOKETEST_key_should_never_leave_server_0001';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function once(socket, event, predicate = () => true, ms = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timeout: ${event}`));
    }, ms);
    function handler(payload) {
      let ok = true;
      try {
        ok = predicate(payload);
      } catch {
        ok = false;
      }
      if (!ok) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

function ack(socket, event, payload) {
  return new Promise((resolve) => {
    socket.timeout(9000).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: 'ack timeout' });
      else resolve(res || { ok: false, error: 'no ack payload' });
    });
  });
}

function connect() {
  return new Promise((resolve, reject) => {
    const s = io(BASE, { transports: ['websocket'], forceNew: true, reconnection: false });
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 8000);
    s.on('connect', () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.on('connect_error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

async function waitForServer(child) {
  const started = Date.now();
  while (Date.now() - started < 20000) {
    if (child.exitCode !== null) throw new Error(`server exited early (code ${child.exitCode})`);
    try {
      const res = await fetch(`${BASE}/api/status`);
      if (res.ok) return res.json();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('server did not start in time');
}

async function afkSuite() {
  const PORT2 = Number(process.env.TEST_PORT_AFK || 4782);
  const BASE2 = `http://127.0.0.1:${PORT2}`;
  const env = { ...process.env, PORT: String(PORT2), NODE_ENV: 'test', AFK_MS: '800' };
  delete env.GEMINI_API_KEY;
  delete env.UPSTASH_REDIS_REST_URL;
  delete env.UPSTASH_REDIS_REST_TOKEN;
  delete env.STORE_MODE;
  delete env.DATA_FILE;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });

  const sockets = [];
  const joinOn = (s, payload) => new Promise((resolve) => {
    s.timeout(9000).emit('room:join', payload, (err, res) => resolve(err ? { ok: false } : res));
  });

  try {
    const started = Date.now();
    while (Date.now() - started < 20000) {
      if (child.exitCode !== null) throw new Error(`afk server exited (${child.exitCode})`);
      try {
        const r = await fetch(`${BASE2}/api/status`);
        if (r.ok) break;
      } catch {
        /* wait */
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    const a = io(BASE2, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(a);
    await new Promise((r) => a.on('connect', r));
    const created = await ack(a, 'lobby:create', { roomName: 'AFK 테스트', theme: 'occult', playerName: '에이', classId: 'detective' });
    const code = created.code;
    check('AFK 테스트 방 생성', created.ok === true);

    // 1인 플레이에서는 AFK_MS가 지나도 자리비움 처리하지 않음
    await new Promise((r) => setTimeout(r, 950));
    const soloSt = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('1인 플레이는 AFK 시간 지나도 자리비움 미적용',
      soloSt.ok === true && soloSt.state.players[0].afk === false && soloSt.state.activeCount === 1 && soloSt.state.afkCount === 0,
      JSON.stringify(soloSt.state && { afk: soloSt.state.players[0].afk, active: soloSt.state.activeCount, afkCount: soloSt.state.afkCount }));

    const b = io(BASE2, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(b);
    await new Promise((r) => b.on('connect', r));
    const jb = await joinOn(b, { code, playerName: '비', classId: 'guard' });

    const c = io(BASE2, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(c);
    await new Promise((r) => c.on('connect', r));
    const jc = await joinOn(c, { code, playerName: '씨', classId: 'hacker' });
    check('3인 입장', jb.ok && jc.ok);

    // 모두 잠수 상태로 만든 뒤 A,B만 활동
    await new Promise((r) => setTimeout(r, 1000));
    await ack(a, 'dice:roll', { sides: 20 });
    await ack(b, 'dice:roll', { sides: 6 });
    const st1 = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('활동 없는 C는 AFK', st1.state.players.find((p) => p.name === '씨').afk === true);
    check('AFK 제외 활성 인원 2명', st1.state.activeCount === 2, String(st1.state.activeCount));
    check('AFK 인원 수 표시', st1.state.afkCount === 1, String(st1.state.afkCount));

    // C 활동 → 즉시 복귀
    await ack(c, 'dice:roll', { sides: 4 });
    const st2 = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('AFK 멤버 활동 시 즉시 복귀', st2.state.players.find((p) => p.name === '씨').afk === false);

    // 입력 핑(player:ping)으로도 AFK 해제
    await new Promise((r) => setTimeout(r, 1000));
    await ack(a, 'dice:roll', { sides: 20 });
    await ack(b, 'dice:roll', { sides: 8 });
    c.emit('player:ping');
    await new Promise((r) => setTimeout(r, 120));
    const stPing = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('player:ping 수신 시 AFK 해제', stPing.state.players.find((p) => p.name === '씨').afk === false);

    // 다시 C만 잠수
    await new Promise((r) => setTimeout(r, 1000));
    await ack(a, 'dice:roll', { sides: 20 });
    await ack(b, 'dice:roll', { sides: 8 });
    const st3 = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('재차 AFK 전환', st3.state.players.find((p) => p.name === '씨').afk === true);

    const vote = await ack(a, 'vote:start', {});
    check('AFK 제외 과반수로 투표 시작', vote.ok === true);
    const st4 = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('투표 분모에서 AFK 제외 (2명 중 2)', st4.state.vote && st4.state.vote.needed === 2 && st4.state.vote.activeCount === 2,
      JSON.stringify(st4.state.vote));
    const approve = await ack(b, 'vote:cast', { approve: true });
    check('2인 찬성으로 재시작 통과', approve.ok === true);
    const st5 = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('AFK 투표 후 초기화', st5.state.vote === null && st5.state.turn === 0);

    check('AFK 서버 오류 없음', !/Unhandled|Error:/.test(log), log.slice(0, 300));
  } catch (err) {
    failed += 1;
    failures.push('AFK: ' + err.message);
    console.log(`  ✗ AFK 예외 — ${err.message}`);
    if (log) console.log(log.slice(-800));
  } finally {
    for (const s of sockets) {
      try { s.close(); } catch { /* ignore */ }
    }
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      child.once('exit', finish);
      child.kill('SIGTERM');
      setTimeout(() => {
        if (child.exitCode === null) child.kill('SIGKILL');
        finish();
      }, 3000);
    });
  }
}

async function stopChild(child) {
  await new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    if (child.exitCode !== null) return finish();
    child.once('exit', finish);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
      finish();
    }, 3000);
  });
}

async function waitPort(port, child) {
  const base = `http://127.0.0.1:${port}`;
  const started = Date.now();
  while (Date.now() - started < 20000) {
    if (child.exitCode !== null) throw new Error(`server exited early (${child.exitCode})`);
    try {
      const r = await fetch(`${base}/api/status`);
      if (r.ok) return r.json();
    } catch {
      /* wait */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`server on :${port} did not start in time`);
}

function connectBase(base) {
  return new Promise((resolve, reject) => {
    const s = io(base, { transports: ['websocket'], forceNew: true, reconnection: false });
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 8000);
    s.on('connect', () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.on('connect_error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

async function persistenceSuite() {
  // 1) 단위 검증: 직렬화/복원 및 방장 키 비저장
  const unitRoom = G.createRoom({ name: '직렬화 단위', theme: 'occult', hint: '지하철' });
  unitRoom.code = '777777';
  unitRoom.apiKey = KEY_SENTINEL;
  unitRoom.gm.busy = true;
  unitRoom.vote = { initiatorId: 'p1', approvals: ['p1'], startedAt: Date.now() };
  const up = G.addPlayer(unitRoom, G.buildCharacter({ name: '세이브', classId: 'detective' }));
  up.connected = true;
  up.afk = true;
  unitRoom.clues.push({ id: 'cl1', text: '찢어진 표', at: Date.now(), turn: 1 });
  unitRoom.doom = 42;

  const snap = serializeRoom(unitRoom);
  check('직렬화에 방장 API 키 미포함', !JSON.stringify(snap).includes(KEY_SENTINEL));
  const restored = hydrateRoom(snap, { serverKey: false });
  check('복원 시 gm.busy 해제', restored.gm.busy === false);
  check('복원 시 미완료 투표 초기화', restored.vote === null);
  check('복원 시 connected/afk 초기화', restored.players[0].connected === false && restored.players[0].afk === false);
  check('복원 시 단서·파멸도·토큰 보존',
    restored.doom === 42 && restored.clues.length === 1 && restored.players[0].token === up.token);

  // 2) 파일 영속화: 실제 서버 종료 → 재기동 후 재접속 복원
  const PORT_FILE = Number(process.env.TEST_PORT_FILE || 4783);
  const BASE_FILE = `http://127.0.0.1:${PORT_FILE}`;
  const tmpFile = path.join(os.tmpdir(), `midnight-record-smoke-${process.pid}-${Date.now()}.json`);
  const baseEnv = { ...process.env, NODE_ENV: 'test', STORE_DEBOUNCE_MS: '0' };
  delete baseEnv.GEMINI_API_KEY;
  delete baseEnv.GEMINI_MODEL;
  delete baseEnv.UPSTASH_REDIS_REST_URL;
  delete baseEnv.UPSTASH_REDIS_REST_TOKEN;
  delete baseEnv.STORE_MODE;
  delete baseEnv.DATA_FILE;

  let child1 = null;
  let child2 = null;
  const openSockets = [];
  try {
    child1 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...baseEnv, PORT: String(PORT_FILE), DATA_FILE: tmpFile },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stFile = await waitPort(PORT_FILE, child1);
    check('파일 영속화 모드 보고', stFile.persistence === 'file', JSON.stringify(stFile));

    const sa = await connectBase(BASE_FILE);
    openSockets.push(sa);
    const created = await ack(sa, 'lobby:create', {
      roomName: '재시작 테스트 파일',
      theme: 'occult',
      playerName: '서린',
      classId: 'detective',
    });
    const sb = await connectBase(BASE_FILE);
    openSockets.push(sb);
    await ack(sb, 'room:join', { code: created.code, playerName: '도윤', classId: 'guard' });
    await ack(sa, 'gm:start', {});
    await ack(sa, 'key:set', { apiKey: KEY_SENTINEL });
    await ack(sa, 'log:action', { text: '복도 끝 비상구를 확인한다' });
    await ack(sb, 'chat:say', { text: '내일 이어서 하자' });
    await ack(sa, 'dice:roll', { sides: 20, stat: 'INT', dc: 12, label: '단서 탐색' });
    await new Promise((r) => setTimeout(r, 150));

    sa.close();
    sb.close();
    await stopChild(child1);
    child1 = null;

    const rawDisk = fs.existsSync(tmpFile) ? fs.readFileSync(tmpFile, 'utf8') : '';
    check('로컬 JSON 저장 파일 생성됨', rawDisk.includes(created.code));
    check('저장 파일에 방장 API 키 없음', !rawDisk.includes(KEY_SENTINEL));

    // 서버 재기동 후 토큰 재접속
    child2 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...baseEnv, PORT: String(PORT_FILE), DATA_FILE: tmpFile },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitPort(PORT_FILE, child2);

    const sa2 = await connectBase(BASE_FILE);
    openSockets.push(sa2);
    const rec = await ack(sa2, 'room:reconnect', {
      code: created.code,
      playerId: created.playerId,
      token: created.token,
    });
    check('재기동 후 토큰 재접속 성공(파일)', rec.ok === true, JSON.stringify(rec).slice(0, 200));
    check('재기동 후 방 이름·턴·파티 복원',
      rec.state && rec.state.name === '재시작 테스트 파일' && rec.state.turn === 1 && rec.state.players.length === 2);
    check('재기동 후 행동·채팅·주사위 로그 복원',
      rec.state &&
      rec.state.log.some((e) => e.type === 'action' && e.text.includes('비상구')) &&
      rec.state.log.some((e) => e.type === 'dice' && e.label === '단서 탐색') &&
      rec.state.chat.some((c) => c.text.includes('내일 이어서')));
    check('재기동 후 방장 키는 미복원(보안)', rec.state && rec.state.key && rec.state.key.room === false);

    sa2.close();
    await stopChild(child2);
    child2 = null;
  } finally {
    for (const s of openSockets) { try { s.close(); } catch { /* ignore */ } }
    if (child1) await stopChild(child1);
    if (child2) await stopChild(child2);
    try { fs.unlinkSync(tmpFile); } catch { /* ignore */ }
  }

  // 3) Upstash Redis REST 프로토콜: 모의 Upstash 서버로 SET(EX)/SCAN/MGET/GET/DEL·재시작 복원 검증
  const kv = new Map();
  const cmdLog = [];
  const MOCK_TOKEN = 'test_upstash_secret_token';
  const mockServer = http.createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${MOCK_TOKEN}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'unauthorized' }));
    }
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        const args = JSON.parse(body || '[]');
        const cmd = String(args[0] || '').toUpperCase();
        cmdLog.push(args);
        let result = null;
        if (cmd === 'SET') {
          kv.set(String(args[1]), { value: String(args[2]), ex: args[3] === 'EX' ? Number(args[4]) : null });
          result = 'OK';
        } else if (cmd === 'GET') {
          const hit = kv.get(String(args[1]));
          result = hit ? hit.value : null;
        } else if (cmd === 'DEL') {
          result = kv.delete(String(args[1])) ? 1 : 0;
        } else if (cmd === 'SCAN') {
          const pattern = String(args[3] || '*').replace(/\*$/, '');
          const keys = Array.from(kv.keys()).filter((k) => k.startsWith(pattern));
          result = ['0', keys];
        } else if (cmd === 'MGET') {
          result = args.slice(1).map((k) => {
            const hit = kv.get(String(k));
            return hit ? hit.value : null;
          });
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${mockServer.address().port}`;
  const PORT_UP = Number(process.env.TEST_PORT_UPSTASH || 4784);
  const BASE_UP = `http://127.0.0.1:${PORT_UP}`;
  const upEnv = {
    ...baseEnv,
    PORT: String(PORT_UP),
    UPSTASH_REDIS_REST_URL: mockUrl,
    UPSTASH_REDIS_REST_TOKEN: MOCK_TOKEN,
    ROOM_TTL_SEC: '604800',
  };

  let upChild1 = null;
  let upChild2 = null;
  const upSockets = [];
  try {
    upChild1 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: upEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stUp = await waitPort(PORT_UP, upChild1);
    check('Upstash 영속화 모드 보고', stUp.persistence === 'upstash' && stUp.roomTtlDays === 7, JSON.stringify(stUp));

    const ua = await connectBase(BASE_UP);
    upSockets.push(ua);
    const created = await ack(ua, 'lobby:create', {
      roomName: '클라우드 영속화 사건',
      theme: 'occult',
      playerName: '하린',
      classId: 'medium',
    });
    await ack(ua, 'log:action', { text: '지하철 노선도를 뜯어본다' });
    await ack(ua, 'chat:say', { text: '슬립 걸려도 살아남아라' });
    await new Promise((r) => setTimeout(r, 150));

    const stored = kv.get(`mr:room:${created.code}`);
    check('Upstash SET + EX TTL 저장 확인', Boolean(stored && stored.ex === 604800));

    ua.close();
    await stopChild(upChild1);
    upChild1 = null;

    // 서버 재기동 → Upstash에서 자동 복원
    upChild2 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: upEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stUp2 = await waitPort(PORT_UP, upChild2);
    check('Upstash 재기동 직후 방 목록 복원', stUp2.rooms >= 1, JSON.stringify(stUp2));

    const ua2 = await connectBase(BASE_UP);
    upSockets.push(ua2);
    const rec2 = await ack(ua2, 'room:reconnect', {
      code: created.code,
      playerId: created.playerId,
      token: created.token,
    });
    check('Upstash 재기동 후 토큰 재접속 성공', rec2.ok === true);
    check('Upstash 재기동 후 사건·채팅 내용 보존',
      rec2.state &&
      rec2.state.name === '클라우드 영속화 사건' &&
      rec2.state.log.some((e) => e.text && e.text.includes('노선도')) &&
      rec2.state.chat.some((c) => c.text.includes('슬립 걸려도')));

    // 마지막 참가자 퇴장 → Upstash DEL 호출로 정리
    const left = await ack(ua2, 'room:leave', {});
    check('마지막 참가자 퇴장 시 Upstash DEL 정리', left.ok === true && !kv.has(`mr:room:${created.code}`));

    ua2.close();
    await stopChild(upChild2);
    upChild2 = null;
  } finally {
    for (const s of upSockets) { try { s.close(); } catch { /* ignore */ } }
    if (upChild1) await stopChild(upChild1);
    if (upChild2) await stopChild(upChild2);
    mockServer.close();
  }
}

async function main() {
  console.log('\n[0] 모델 폴백 설정');
  check('기본 모델 gemini-3.6-flash', G.MODEL_CHAIN[0] === 'gemini-3.6-flash', G.MODEL_CHAIN.join(' → '));
  check('gemini-flash-latest 별칭 포함', G.MODEL_CHAIN.includes('gemini-flash-latest'), G.MODEL_CHAIN.join(' → '));
  check('gemini-3.5-flash-lite 폴백', G.MODEL_CHAIN.includes('gemini-3.5-flash-lite'));
  check('gemini-2.5-flash 폴백', G.MODEL_CHAIN.includes('gemini-2.5-flash'));
  const g3Cfg = buildGenerationConfig('gemini-3.6-flash');
  check('Gemini 3.x thinkingLevel minimal 및 8192 토큰 한도 적용',
    g3Cfg.maxOutputTokens === 8192 && g3Cfg.thinkingConfig && g3Cfg.thinkingConfig.thinkingLevel === 'minimal',
    JSON.stringify(g3Cfg));
  check('서사 없는 빈 JSON 응답 거부(폴백 유도)',
    hasUsableNarration({ sceneTitle: '빈 응답' }) === false && hasUsableNarration({ narration: '장면이 열린다.' }) === true);
  check('Gemini safetySettings 4개 카테고리 BLOCK_NONE 설정 및 OpenRouter 모델 체인 존재',
    Array.isArray(GEMINI_SAFETY_SETTINGS) &&
    GEMINI_SAFETY_SETTINGS.length === 4 &&
    GEMINI_SAFETY_SETTINGS.every((s) => s.threshold === 'BLOCK_NONE') &&
    Array.isArray(OPENROUTER_MODEL_CHAIN) && OPENROUTER_MODEL_CHAIN.includes('openrouter/free'));

  // Gemini SAFETY 차단 시 OpenRouter 자동 폴백 모의 검증
  {
    const realFetch = global.fetch;
    const seen = [];
    global.fetch = async (url, init) => {
      seen.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
      if (String(url).includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }),
        };
      }
      if (String(url).includes('openrouter.ai/api/v1/chat/completions')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            model: 'x-ai/grok-4.6',
            choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ narration: '보조 모델이 자연스럽게 장면을 이어갑니다.', sceneTitle: '위기 돌파', doomDelta: 0 }) } }],
          }),
        };
      }
      return realFetch(url, init);
    };
    try {
      const fbOut = await callGm({
        apiKey: 'fake-gemini-key-0000000000',
        openrouterKey: 'sk-or-v1-fake-openrouter-key-0000',
        openrouterPreferred: 'x-ai/grok-4.6',
        system: 'sys',
        user: 'usr',
      });
      check('Gemini SAFETY 차단 시 BLOCK_NONE 전송 후 OpenRouter로 자동 폴백 성공',
        fbOut.provider === 'openrouter' &&
        fbOut.fallbackFrom === 'blocked' &&
        fbOut.model === 'openrouter/x-ai/grok-4.6' &&
        fbOut.json.narration.includes('보조 모델') &&
        seen.some((s) => s.url.includes('generativelanguage') && s.body && Array.isArray(s.body.safetySettings)) &&
        seen.some((s) => s.url.includes('openrouter.ai')),
        JSON.stringify({ provider: fbOut.provider, fallbackFrom: fbOut.fallbackFrom, model: fbOut.model }));

      check('Gemini 소프트 거절 문구 감지(isRefusalNarration) 정상 작동',
        isRefusalNarration({ narration: '죄송합니다. 해당 요청은 안전 정책상 생성할 수 없습니다.' }) === true &&
        isRefusalNarration({ narration: '점장은 "죄송합니다, 품절입니다!"라며 웃으며 삼각김밥을 건넨다.' }) === false);
    } finally {
      global.fetch = realFetch;
    }
  }

  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'test' };
  delete env.GEMINI_API_KEY;
  delete env.GEMINI_MODEL;
  delete env.OPENROUTER_API_KEY;
  delete env.OPENROUTER_MODEL;
  delete env.UPSTASH_REDIS_REST_URL;
  delete env.UPSTASH_REDIS_REST_TOKEN;
  delete env.STORE_MODE;
  delete env.DATA_FILE;

  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  child.stdout.on('data', (d) => { serverLog += d.toString(); });
  child.stderr.on('data', (d) => { serverLog += d.toString(); });

  const sockets = [];
  try {
    const status = await waitForServer(child);
    console.log('\n[1] 서버 기동 · 정적 자원');
    check('GET /api/status', status.ok === true, JSON.stringify(status));
    check('서버 키 없음(방장 키 모드)', status.serverKey === false);
    check('상태 API에 모델 체인', Array.isArray(status.models) && status.models.includes('gemini-flash-latest'));

    const home = await fetch(`${BASE}/`);
    const homeHtml = await home.text();
    check('GET / → 200', home.status === 200, `status ${home.status}`);
    check('index.html 본문 서빙', homeHtml.includes('자정기록') && homeHtml.includes('id="view-room"'));
    check('socket.io 클라이언트 스크립트 포함', homeHtml.includes('/socket.io/socket.io.js'));
    check('미니맵·판정 바 요소 포함', homeHtml.includes('id="map-grid"') && homeHtml.includes('id="action-checks"'));
    check('사건창·행동창·채팅창 마크업',
      homeHtml.includes('id="case-stream"') && homeHtml.includes('id="action-stream"') && homeHtml.includes('id="chat-stream"'));
    check('채팅 전용 입력창 · 말하기', homeHtml.includes('id="chat-input"') && homeHtml.includes('id="btn-chat-say"'));
    check('모바일 3창 탭',
      homeHtml.includes('data-tab="case"') && homeHtml.includes('data-tab="action"') && homeHtml.includes('data-tab="chat"') && homeHtml.includes('data-tab="party"'));

    const css = await fetch(`${BASE}/style.css`);
    const cssText = await css.text();
    check('style.css 서빙', css.status === 200 && cssText.length > 8000);
    check('다크/일반(라이트) 모드 CSS 토큰 포함', cssText.includes('[data-theme="light"]'));

    const appJs = await fetch(`${BASE}/app.js`);
    const appJsText = await appJs.text();
    check('app.js 서빙', appJs.status === 200 && appJsText.includes('dice:event'));
    check('테마 전환 버튼 마크업 · 저장 로직 포함',
      homeHtml.includes('id="btn-theme-home"') && homeHtml.includes('id="btn-theme-room"') && appJsText.includes('midnight.theme'));
    check('AI 전권 위임 · 자유 직업 · 스토리 노트 마크업 포함',
      homeHtml.includes('data-theme="sandbox"') &&
      homeHtml.includes('id="create-custom-class"') &&
      homeHtml.includes('id="join-custom-class"') &&
      homeHtml.includes('id="memory-box"') &&
      homeHtml.includes('id="btn-auto-gm"'));
    check('우측 수동 자유 굴리기 패널 제거(채팅창 전용화)',
      !homeHtml.includes('id="btn-roll-2d10"') && !homeHtml.includes('id="dice-tray"'));
    check('로비 고정 직업 프리셋 UI 제거(자유 입력 전용)',
      !homeHtml.includes('id="class-grid"') && !homeHtml.includes('id="join-class"'));
    check('판정 안내·추천 행동·OOC 잡담 안내 문구 포함',
      appJsText.includes('GM 판정 요구') &&
      appJsText.includes('ac-guide') &&
      appJsText.includes('sug-label') &&
      homeHtml.includes('GM 미전달'));
    check('던파식 확장 미니맵 · 화면/텍스트 이펙트 마크업·로직 포함',
      homeHtml.includes('panel-map') &&
      homeHtml.includes('id="btn-map-expand"') &&
      homeHtml.includes('id="btn-fx"') &&
      homeHtml.includes('id="fx-layer"') &&
      homeHtml.includes('data-tab="map"') &&
      appJsText.includes('dnf-door') &&
      appJsText.includes('classifyAction') &&
      cssText.includes('fx-slash'));

    const roomPage = await fetch(`${BASE}/room/123456`);
    const roomHtml = await roomPage.text();
    check('GET /room/CODE → SPA 서빙', roomPage.status === 200 && roomHtml.includes('자정기록'));

    const apiClasses = await (await fetch(`${BASE}/api/classes`)).json();
    check('직업 프리셋 5종', apiClasses.classes && apiClasses.classes.length === 5,
      apiClasses.classes ? apiClasses.classes.map((c) => c.name).join(',') : 'none');
    check('6대 능력치', apiClasses.stats && apiClasses.stats.map((s) => s.id).join(',') === 'STR,DEX,CON,INT,WIS,CHA');

    console.log('\n[2] 방 생성 · 입장');
    const a = await connect();
    sockets.push(a);
    const created = await ack(a, 'lobby:create', {
      roomName: '스모크 사건 파일',
      theme: 'occult',
      hint: '폐병원 3층에서 새벽마다 같은 번호로 전화가 걸려 온다',
      playerName: '테스터A',
      classId: 'detective',
    });
    check('방 생성 ack', created.ok === true, JSON.stringify(created).slice(0, 200));
    check('6자리 방 코드', /^\d{6}$/.test(String(created.code || '')), String(created.code));
    const code = created.code;

    const b = await connect();
    sockets.push(b);
    const stateEventsOnB = [];
    b.on('room:state', (s) => stateEventsOnB.push(s));

    const joined = await ack(b, 'room:join', { code, playerName: '테스터B', classId: 'guard' });
    check('코드로 입장 ack', joined.ok === true, JSON.stringify(joined).slice(0, 200));
    check('두 번째 참가자 id 부여', joined.playerId && joined.playerId !== created.playerId);
    check('입장 상태에 파티 2명', joined.state.players.length === 2, `players=${joined.state.players && joined.state.players.length}`);

    check('초기 이성(SAN) 부여', joined.state.players.every((p) => p.san && p.san.max >= 4 && p.san.cur === p.san.max));
    check('초기 파멸도 0', joined.state.doom === 0);
    check('초기 단서 없음', Array.isArray(joined.state.clues) && joined.state.clues.length === 0);
    check('초기 세계상 normal', joined.state.worldPhase === 'normal');
    check('초기 mood calm', joined.state.mood === 'calm');
    check('초기 구역 6개 중 3개만 밝혀짐',
      joined.state.zones.length === 6 && joined.state.zones.filter((z) => z.discovered).length === 3,
      joined.state.zones.map((z) => `${z.name}:${z.discovered}`).join(','));

    const wrong = await ack(b, 'room:join', { code: '000000', playerName: '유령', classId: 'hacker' });
    check('없는 코드는 거부', wrong.ok === false);

    const aState = await ack(a, 'room:reconnect', {
      code,
      playerId: created.playerId,
      token: created.token,
    });
    check('토큰 재접속', aState.ok === true);
    check('비밀 토큰은 상태에 없음', !JSON.stringify(aState.state).includes(created.token));

    console.log('\n[3] 주사위(2d10 고정) · 브로드캐스트');
    const diceOnA = once(a, 'dice:event', (e) => e.playerName === '테스터B');
    const diceOnB = once(b, 'dice:event');
    const rollRes = await ack(b, 'dice:roll', { stat: 'DEX', dc: 13, label: '젖은 계단을 뛰어 내려간다' });
    check('2d10 굴림 ack', rollRes.ok === true, JSON.stringify(rollRes));
    const evA = await diceOnA;
    const evB = await diceOnB;
    check('2d10 두 개 눈금(각 1~10)과 합계(2~20) 반환',
      evB.count === 2 && evB.sides === 10 && Array.isArray(evB.rolls) && evB.rolls.length === 2 &&
      evB.rolls.every((n) => n >= 1 && n <= 10) && evB.value === evB.rolls[0] + evB.rolls[1],
      JSON.stringify({ count: evB.count, sides: evB.sides, rolls: evB.rolls, value: evB.value }));
    check('능력치 보정 합산', evB.total === evB.value + evB.mod, `${evB.value}+${evB.mod}=${evB.total}`);
    check('모든 참가자에게 브로드캐스트', evA.value === evB.value && evA.count === 2 && evA.sides === 10);
    check('DC 판정 결과 계산', typeof evB.success === 'boolean');

    // 다른 면 수를 보내도 항상 2d10으로 고정되는지 검증
    const fixedWait = once(a, 'dice:event', (e) => e.playerName === '테스터A');
    const fixedRes = await ack(a, 'dice:roll', { sides: 6 });
    const fixedEv = await fixedWait;
    check('임의 sides 요청도 2d10으로 고정', fixedRes.ok === true && fixedEv.count === 2 && fixedEv.sides === 10 && fixedEv.rolls.length === 2,
      JSON.stringify({ count: fixedEv.count, sides: fixedEv.sides, rolls: fixedEv.rolls }));

    // 프리셋 없이 자유 이름/직업만으로 캐릭터 생성 시 균형 기본치·오컬트 특기 미오염 검증
    const freeChar = G.buildCharacter({ name: '나비', customClass: '동네 고양이' });
    const freeStatSum = Object.values(freeChar.stats).reduce((x, y) => x + y, 0);
    check('자유 직업 캐릭터 생성(균형 능력치 · 빈 기본 특기)',
      freeChar.customClass === '동네 고양이' && freeStatSum === 72 && freeChar.specialty === '',
      JSON.stringify({ customClass: freeChar.customClass, freeStatSum, specialty: freeChar.specialty }));

    console.log('\n[4] 행동 기록 · 키 없는 오프닝');
    const pend = once(a, 'room:state', (s) => s.pendingCount >= 1);
    const said = await ack(b, 'log:action', { text: '계단 아래에서 휴대폰 손전등을 켠다', kind: 'action' });
    check('행동 기록 ack', said.ok === true, JSON.stringify(said));
    const pendState = await pend;
    check('GM 전달 대기 카운트', pendState.pendingCount === 1, `pending=${pendState.pendingCount}`);
    check('기록에 행동 반영', pendState.log.some((e) => e.type === 'action' && e.text.includes('손전등')));

    const localOpen = await ack(a, 'gm:start', {});
    check('키 없이 사건 시작 → 기본 오프닝', localOpen.ok === true && localOpen.local === true, JSON.stringify(localOpen));
    const opened = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('오프닝 서사 기록', opened.state.log.some((e) => e.type === 'narration' && e.model === 'local'));
    check('시작 후 phase=playing', opened.state.phase === 'playing', opened.state.phase);

    const noKeyRun = await ack(a, 'gm:run', {});
    check('키 없으면 GM 진행 거부 + 안내', noKeyRun.ok === false, JSON.stringify(noKeyRun));

    console.log('\n[4b] 채팅창 분리 · 사건/행동과 격리');
    const chatStateOnB = once(b, 'room:state', (s) => (s.chat || []).some((m) => m.text.includes('몇 시에 모임')));
    const chatRes = await ack(b, 'chat:say', { text: '오늘 다들 몇 시에 모임?' });
    check('chat:say ack', chatRes.ok === true, JSON.stringify(chatRes));
    const chatState = await chatStateOnB;
    const chatMsg = (chatState.chat || []).find((m) => m.text.includes('몇 시에 모임'));
    check('채팅 메시지 본문 · 발신자', Boolean(chatMsg) && chatMsg.name === '테스터B', JSON.stringify(chatMsg));
    check('채팅은 GM 전달 대기열에 들어가지 않음', chatState.pendingCount === opened.state.pendingCount,
      `${opened.state.pendingCount} → ${chatState.pendingCount}`);
    check('채팅은 사건 기록(log)에 섞이지 않음', !chatState.log.some((e) => e.text && String(e.text).includes('몇 시에 모임')));

    await new Promise((r) => setTimeout(r, 800));
    const sayRes = await ack(b, 'log:action', { text: '이건 채팅으로 가야 하는 대사', kind: 'say' });
    check('말하기(kind=say)는 채팅으로 라우팅', sayRes.ok === true && sayRes.chat === true, JSON.stringify(sayRes));
    const afterSay = await ack(a, 'room:reconnect', { code, playerId: created.playerId, token: created.token });
    check('말하기는 행동 대기열을 늘리지 않음', afterSay.state.pendingCount === chatState.pendingCount,
      `${chatState.pendingCount} → ${afterSay.state.pendingCount}`);
    check('말하기는 action 기록을 만들지 않음',
      !afterSay.state.log.some((e) => e.type === 'action' && String(e.text).includes('이건 채팅으로')));

    const blankChat = await ack(b, 'chat:say', { text: '   ' });
    check('빈 채팅 거부', blankChat.ok === false, JSON.stringify(blankChat));

    console.log('\n[5] 중간 합류 보정');
    const c = await connect();
    sockets.push(c);
    const joinedC = await ack(c, 'room:join', { code, playerName: '테스터C', classId: 'medium' });
    check('진행 중 방에 후발 합류', joinedC.ok === true && joinedC.state.phase === 'playing');
    const meC = joinedC.state.players.find((p) => p.id === joinedC.playerId);
    check('후발 합류자 보급품 지급', meC.items.includes('응급처치 키트'), JSON.stringify(meC.items));
    check('후발 합류자 판정 보정 +1회', meC.boon === 1);
    check('후발 합류 턴 기록', meC.joinedAtTurn > 0, `turn=${meC.joinedAtTurn}`);
    check('합류 보정 로그', joinedC.state.log.some((e) => e.type === 'system' && e.text.includes('합류 보정')));

    console.log('\n[6] 미니맵 이동 · 안개');
    const zonesC = joinedC.state.zones;
    const z2 = zonesC.find((z) => z.discovered && z.id !== meC.zone);
    const fog = zonesC.find((z) => !z.discovered);
    const moved = await ack(c, 'zone:move', { zoneId: z2.id });
    check('밝혀진 구역으로 이동', moved.ok === true, JSON.stringify(moved));
    const afterMove = await ack(c, 'room:reconnect', { code, playerId: joinedC.playerId, token: joinedC.token });
    check('이동 후 위치 반영', afterMove.state.players.find((p) => p.id === joinedC.playerId).zone === z2.id);
    check('이동한 구역 탐색 완료(visited) 표시',
      afterMove.state.zones.find((z) => z.id === z2.id).visited === true &&
      new Set(afterMove.state.zones.map((z) => `${z.col},${z.row}`)).size === afterMove.state.zones.length);
    const blocked = await ack(c, 'zone:move', { zoneId: fog.id });
    check('안개 구역 이동 차단', blocked.ok === false, JSON.stringify(blocked));

    console.log('\n[7] API 키 비노출');
    const keyStateOnB = once(b, 'room:state', (s) => s.key && s.key.room === true);
    const setKey = await ack(a, 'key:set', { apiKey: KEY_SENTINEL });
    check('방장 키 등록', setKey.ok === true, JSON.stringify(setKey));
    const afterKey = await keyStateOnB;
    check('키 보유 상태 표시', afterKey.key.room === true && afterKey.key.available === true);
    check('다른 참가자 상태에 키 문자열 없음', !JSON.stringify(afterKey).includes(KEY_SENTINEL));
    check('모든 상태 이벤트에 키 문자열 없음', stateEventsOnB.every((s) => !JSON.stringify(s).includes(KEY_SENTINEL)));
    check('키 원문 필드 없음', !('apiKey' in afterKey) && !('apiKey' in (afterKey.key || {})));

    const nonHostSet = await ack(b, 'key:set', { apiKey: KEY_SENTINEL + 'b' });
    check('방장이 아니면 키 변경 거부', nonHostSet.ok === false, JSON.stringify(nonHostSet));

    const OR_SENTINEL = 'sk-or-v1-test-sentinel-secret-9876543210';
    const orStateOnB = once(b, 'room:state', (s) => s.key && s.key.openrouterRoom === true);
    const setOr = await ack(a, 'openrouter:set', { apiKey: OR_SENTINEL, model: 'openrouter/free' });
    check('방장 OpenRouter 보조 키 등록', setOr.ok === true, JSON.stringify(setOr));
    const afterOr = await orStateOnB;
    check('OpenRouter 보조 키 상태 표시 및 원문 비노출',
      afterOr.key.openrouterRoom === true &&
      afterOr.key.openrouterAvailable === true &&
      afterOr.key.openrouterModel === 'openrouter/free' &&
      !JSON.stringify(afterOr).includes(OR_SENTINEL) &&
      !('openrouterKey' in afterOr));
    const nonHostOr = await ack(b, 'openrouter:set', { apiKey: OR_SENTINEL });
    check('방장이 아니면 OpenRouter 보조 키 변경 거부', nonHostOr.ok === false, JSON.stringify(nonHostOr));

    console.log('\n[8] 과반수 재시작 투표');
    await ack(b, 'chat:say', { text: '재시작 전 마지막 잡담' });
    const voteStateOnC = once(c, 'room:state', (s) => !s.vote && s.turn === 0 && s.log.some((e) => e.kind === 'restart'));
    const voteStart = await ack(b, 'vote:start', {});
    check('투표 시작', voteStart.ok === true, JSON.stringify(voteStart));
    const voting = await ack(c, 'room:reconnect', { code, playerId: joinedC.playerId, token: joinedC.token });
    check('참여 인원 기준 과반수 계산', voting.state.vote.needed === 2 && voting.state.vote.activeCount === 3,
      JSON.stringify(voting.state.vote));
    const cancelByNonHost = await ack(c, 'vote:cancel', {});
    check('일반 참가자는 투표 취소 불가', cancelByNonHost.ok === false);
    const approve = await ack(a, 'vote:cast', { approve: true });
    check('찬성 투표', approve.ok === true);
    const passedState = await voteStateOnC;
    check('과반수 도달 시 세션 초기화', passedState.vote === null && passedState.turn === 0 && passedState.phase === 'lobby',
      JSON.stringify({ vote: passedState.vote, turn: passedState.turn, phase: passedState.phase }));
    check('재시작 시 로그 초기화', !passedState.log.some((e) => e.type === 'narration'));
    check('재시작 시 파멸도·단서 초기화', passedState.doom === 0 && passedState.clues.length === 0);
    check('재시작 시 HP/SAN 회복', passedState.players.every((p) => p.hp.cur === p.hp.max && p.san.cur === p.san.max));
    check('재시작 시 보급품 정리', passedState.players.every((p) => p.items.length === 0 && p.boon === 0));
    check('재시작 후에도 채팅은 유지', (passedState.chat || []).some((m) => m.text.includes('재시작 전 마지막 잡담')));

    console.log('\n[9] 단위: 중간 합류 70% 하한');
    const room2 = G.createRoom({ name: '단위 테스트', theme: 'occult' });
    room2.code = '111111';
    const p1 = G.addPlayer(room2, G.buildCharacter({ name: 'A', classId: 'guard' }));
    const p2 = G.addPlayer(room2, G.buildCharacter({ name: 'B', classId: 'hacker' }));
    p1.hp.cur = Math.round(p1.hp.max * 0.3);
    p1.san.cur = Math.round(p1.san.max * 0.3);
    p2.hp.cur = Math.round(p2.hp.max * 0.3);
    p2.san.cur = Math.round(p2.san.max * 0.3);
    room2.phase = 'playing';
    room2.turn = 2;
    const p3 = G.addPlayer(room2, G.buildCharacter({ name: 'C', classId: 'exorcist' }));
    const bonus = G.applyJoinBonus(room2, p3);
    check('HP 70% 하한 적용', p3.hp.cur === Math.round(p3.hp.max * 0.7), `${p3.hp.cur}/${p3.hp.max}`);
    check('SAN 70% 하한 적용', p3.san.cur === Math.round(p3.san.max * 0.7), `${p3.san.cur}/${p3.san.max}`);
    check('보급품·보정 지급', p3.items.includes('응급처치 키트') && p3.boon === 1);
    check('합류 턴 기록', p3.joinedAtTurn === 2, String(p3.joinedAtTurn));
    check('보정 결과 반환', bonus && bonus.item === '응급처치 키트');

    console.log('\n[10] 단위: GM JSON 반영 (SAN·DOOM·단서·안개·세계상·mood)');
    const room3 = G.createRoom({ name: 'GM 단위', theme: 'occult' });
    room3.code = '222222';
    const g1 = G.addPlayer(room3, G.buildCharacter({ name: '린', classId: 'hacker' }));
    const g2 = G.addPlayer(room3, G.buildCharacter({ name: '무진', classId: 'exorcist' }));
    room3.phase = 'playing';
    room3.turn = 1;
    room3.scene = { title: '첫 장면', summary: '...', location: '거실' };
    room3.pending = [G.entry('action', { playerName: '린', text: '벽을 두드린다' })];

    const raw = JSON.stringify({
      narration: '벽 안쪽에서 같은 리듬으로 두드림이 돌아온다. 린의 손끝이 얼어붙는다.',
      sceneTitle: '벽의 응답',
      checks: [{ stat: 'WIS', dc: 14, label: '벽 안쪽의 소리를 듣는다', targetPlayerId: g1.id }],
      effects: [{ playerId: g1.id, hp: -1, san: -3, status_add: ['공포'], note: '벽에서 손이 나왔다' }],
      clues: ['벽지 아래에서 피 묻은 손도장이 발견되었다'],
      doomDelta: 6,
      location: '지하실',
      zoneStates: [{ name: '거실', state: 'danger', note: '벽이 부풀어 있다' }],
      worldPhase: 'otherworld',
      mood: 'horror',
      unlockLocations: ['다락'],
      addNodes: [{ name: '우물', state: 'corrupted' }],
      suggestions: ['도망친다', '손도장을 본다'],
    });
    const normalized = G.normalizeGmPayload(raw, room3);
    check('체크 1개 해석', normalized.checks.length === 1 && normalized.checks[0].stat === 'WIS' && normalized.checks[0].dc === 14);
    check('SAN 효과 해석', normalized.effects[0].san === -3 && normalized.effects[0].hp === -1);
    check('mood 해석', normalized.mood === 'horror');
    check('세계상 해석', normalized.worldPhase === 'otherworld');
    const sanBefore = g1.san.cur;
    G.applyGmResult(room3, normalized);
    check('SAN 감소 반영', g1.san.cur === sanBefore - 3, `${sanBefore} → ${g1.san.cur}`);
    check('상태이상 반영', g1.status.includes('공포'));
    check('파멸도 상승 (평소 턴 상한 +3% 캡 적용)', room3.doom === 3, String(room3.doom));
    check('단서 저장', room3.clues.length === 1 && room3.clues[0].text.includes('손도장'));
    check('mood 저장', room3.mood === 'horror');
    check('세계상 전환', room3.worldPhase === 'otherworld');
    check('장면 이동', room3.scene.location === '지하실' && room3.players.every((p) => p.zone === 'z4'));
    check('거실 위험 표시', room3.zones.find((z) => z.name === '거실').state === 'danger');
    check('잠긴 구역 해금(다락)', room3.zones.find((z) => z.name === '다락').discovered === true);
    check('새 구역 추가(우물)', room3.zones.some((z) => z.name === '우물' && z.state === 'corrupted' && z.discovered));
    check('판정 요구 저장', room3.checks.length === 1);
    check('행동 대기 초기화', room3.pending.length === 0);
    check('턴 증가', room3.turn === 2, String(room3.turn));

    const prompt = G.buildPrompt(room3, 'turn');
    check('프롬프트에 활성 인원 포함', prompt.user.includes('활성 인원 2명'));
    check('프롬프트에 구역 목록 포함', prompt.user.includes('[조사 구역]'));
    check('프롬프트에 세계상 포함', prompt.user.includes('otherworld'));
    check('프롬프트에 SAN 표기', prompt.user.includes('SAN'));

    room3.checks[0].resolved = {
      playerId: g1.id,
      playerName: g1.name,
      rolls: [4, 6],
      value: 10,
      mod: 1,
      total: 11,
      success: false,
      crit: false,
      fumble: false,
    };
    const checkPrompt = G.buildPrompt(room3, 'turn');
    check('판정 완료 시 프롬프트에 [이번 턴 판정 결과] 명시 주입',
      checkPrompt.user.includes('[이번 턴 판정 결과]') && checkPrompt.user.includes('2d10(4+6)+1 = 11 (실패)'));

    console.log('\n[11] 단위: 파멸도 페이싱 상한 · 누적값 오입력 보정 · 세계상 자동 전환');
    const room4 = G.createRoom({ name: '파멸', theme: 'occult' });
    room4.code = '333333';
    const h1 = G.addPlayer(room4, G.buildCharacter({ name: 'D', classId: 'guard' }));
    room4.phase = 'playing';
    room4.turn = 0;
    const openDoom = G.normalizeGmPayload(JSON.stringify({ narration: '오프닝.', doomDelta: 12 }), room4);
    check('오프닝 턴 위기 상승 상한 +2% 캡', openDoom.doom === 2, String(openDoom.doom));
    room4.turn = 3;
    const normDoom = G.normalizeGmPayload(JSON.stringify({ narration: '평소 실수.', doomDelta: 15 }), room4);
    check('평소 턴 위기 상승 상한 +3% 캡', normDoom.doom === 3, String(normDoom.doom));
    room4.checks = [{ id: 'c1', stat: 'DEX', dc: 12, label: '회피', resolved: { fumble: true, success: false } }];
    const fumbleDoom = G.normalizeGmPayload(JSON.stringify({ narration: '대실패 위기.', doomDelta: 15 }), room4);
    check('대실패(1+1) 긴급 턴 위기 상승 상한 +5% 캡', fumbleDoom.doom === 5, String(fumbleDoom.doom));
    room4.checks = [];

    room4.doom = 64;
    const absUp = G.normalizeGmPayload(JSON.stringify({ narration: '누적값 70 오입력.', doom: 70 }), room4);
    const absSame = G.normalizeGmPayload(JSON.stringify({ narration: '누적값 64 유지.', doom: 64 }), room4);
    const absDown = G.normalizeGmPayload(JSON.stringify({ narration: '누적값 58 하락.', doom: 58 }), room4);
    const explicitRelief = G.normalizeGmPayload(JSON.stringify({ narration: '위기 해소.', doomDelta: -8 }), room4);
    check('누적값 오입력 보정 (64→70은 +3 캡, 64→64는 0, 64→58은 -6, 명시 하락 -8)',
      absUp.doom === 3 && absSame.doom === 0 && absDown.doom === -6 && explicitRelief.doom === -8,
      JSON.stringify({ absUp: absUp.doom, absSame: absSame.doom, absDown: absDown.doom, explicitRelief: explicitRelief.doom }));

    room4.doom = 0;
    room4.worldPhase = 'normal';
    const baseNarr = { ...normDoom, narration: '복도가 길어진다.', effects: [] };
    room4.doom = 53;
    G.applyGmResult(room4, { ...baseNarr, doom: 3 });
    check('파멸도 55 이상 → eerie 자동 전환', room4.worldPhase === 'eerie', `${room4.doom}% ${room4.worldPhase}`);
    room4.doom = 83;
    G.applyGmResult(room4, { ...baseNarr, narration: '문이 사라진다.', doom: 3 });
    check('파멸도 85 이상 → otherworld 자동 전환', room4.worldPhase === 'otherworld', `${room4.doom}% ${room4.worldPhase}`);

    h1.san.cur = 2;
    room4.doom = 40;
    const sanBreak = G.normalizeGmPayload(JSON.stringify({ narration: '정신 붕괴.', doomDelta: 0, effects: [{ playerId: h1.id, san: -2 }] }), room4);
    G.applyGmResult(room4, sanBreak);
    check('SAN 0 정신붕괴 추가 위기 상승 완화 (+4%)', room4.doom === 44, String(room4.doom));

    console.log('\n[12] 단위: 귓속말 · 종결 보고서');
    const room5 = G.createRoom({ name: '종결 단위', theme: 'occult' });
    room5.code = '444444';
    const w1 = G.addPlayer(room5, G.buildCharacter({ name: '유진', classId: 'hacker' }));
    const w2 = G.addPlayer(room5, G.buildCharacter({ name: '태오', classId: 'guard' }));
    room5.phase = 'playing';
    w1.metrics = { rolls: 3, crits: 1, actions: 2 };
    w2.metrics = { rolls: 1, crits: 0, actions: 1 };
    const whisperPayload = G.normalizeGmPayload(
      JSON.stringify({
        narration: '복도 끝에서 누군가 이름을 부른다.',
        whisper: { targetPlayerName: '유진', text: '너만 들린다. 벽 안쪽에서 숨소리가 들린다.' },
        effects: [{ playerId: w1.id, san: -2, status_add: ['환청'] }],
      }),
      room5
    );
    check('귓속말 대상 해석', whisperPayload.whispers.length === 1 && whisperPayload.whispers[0].playerId === w1.id);
    check('귓속말 텍스트 보존', whisperPayload.whispers[0].text.includes('숨소리'));

    const victoryPayload = G.normalizeGmPayload(
      JSON.stringify({
        narration: '마지막 인장이 타들어가고, 문이 닫힌다.',
        ending: 'victory',
        endingTitle: '닫힌 문',
        endingText: '사건은 해결되었다. 그러나 복도는 여전히 길다.',
        doom: 5,
      }),
      room5
    );
    const appliedV = G.applyGmResult(room5, victoryPayload);
    check('승리 엔딩 반영', room5.ending && room5.ending.type === 'victory');
    check('엔딩 후 phase=ended', room5.phase === 'ended', room5.phase);
    check('엔딩 제목 저장', room5.ending.title === '닫힌 문');
    check('엔딩 보고서 반환', appliedV.ending && appliedV.ending.id === room5.ending.id);
    check('생존자/희생자 구분', room5.ending.survivors.length === 2 && room5.ending.deceased.length === 0);
    check('MVP 기록', room5.ending.mvp && room5.ending.mvp.name);

    const room6 = G.createRoom({ name: '파멸 엔딩', theme: 'occult' });
    room6.code = '555555';
    G.addPlayer(room6, G.buildCharacter({ name: '서하', classId: 'medium' }));
    room6.phase = 'playing';
    room6.turn = 10;
    room6.doom = 97;
    const longDoomNarr =
      '알바생의 살벌한 눈빛과 함께 편의점의 형광등이 미친듯이 깜빡이며 백색 소음이 귓가를 때립니다. ' +
      '밖에서는 거대한 영혼 도장이 결계의 마지막 남은 부적들을 일제히 박살 내며 굉음을 내뿜고 있습니다. ' +
      '벼랑 끝에 몰린 동인의 뺨 위로 붉은 볼펜 자국에서 따끔한 통증이 피어오르고, 알바생은 더 이상 물러설 곳이 없다는 듯 마지막 인장을 바닥에 내리찍었습니다.';
    const doomPayload2 = G.normalizeGmPayload(JSON.stringify({ narration: longDoomNarr, doomDelta: 4 }), room6);
    G.applyGmResult(room6, doomPayload2);
    check('파멸도 100 → doom 엔딩', room6.ending && room6.ending.type === 'doom' && room6.doom === 100,
      JSON.stringify({ ending: room6.ending && room6.ending.type, doom: room6.doom }));
    check('자동 doom 엔딩 문구가 160자에서 잘리지 않고 전문 보존',
      room6.ending && room6.ending.summary.includes('마지막 인장을 바닥에 내리찍었습니다.'),
      room6.ending && room6.ending.summary);

    console.log('\n[12b] 단위: AI 전권 백지 위임 · 자유 직업 · 스토리 기억 노트');
    const sbRoom = G.createRoom({ name: '', theme: 'sandbox', hint: '' });
    sbRoom.code = '666666';
    check('백지 시작 시 autoTitle 활성화', sbRoom.autoTitle === true && sbRoom.theme === 'sandbox');
    const sbP1 = G.addPlayer(sbRoom, G.buildCharacter({ name: '철수', classId: 'hacker', customClass: '우주선 정비사' }));
    const sbP2 = G.addPlayer(sbRoom, G.buildCharacter({ name: '영희', classId: 'medium', customClass: '편의점 야간 알바' }));
    check('자유 직업명(customClass) 반영', G.playerClassName(sbP1) === '우주선 정비사' && G.publicRoom(sbRoom).players[1].className === '편의점 야간 알바');

    const sbOpenPrompt = G.buildPrompt(sbRoom, 'opening');
    check('전권 위임 프롬프트에 오컬트·공포 유도 예시(촉수·마왕·저주·오컬트) 없음',
      !sbOpenPrompt.system.includes('2020년대 한국') &&
      !sbOpenPrompt.system.includes('촉수') &&
      !sbOpenPrompt.system.includes('마왕') &&
      !sbOpenPrompt.system.includes('저주') &&
      !sbOpenPrompt.system.includes('오컬트'));
    check('전권 위임 프롬프트에 자유 직업명 포함', sbOpenPrompt.user.includes('우주선 정비사') && sbOpenPrompt.user.includes('편의점 야간 알바'));
    check('전권 위임 오프닝에 roomTitle·initialZones 지시 포함', sbOpenPrompt.user.includes('roomTitle') && sbOpenPrompt.user.includes('initialZones'));

    const sbPayload = G.normalizeGmPayload(
      JSON.stringify({
        roomTitle: '궤도 편의점 3호점의 표류자들',
        sceneTitle: '자동문이 열렸다',
        narration: '정지된 궤도 위 작은 편의점, 냉장고 불빛 아래 두 사람이 마주 섰다.',
        initialZones: ['매장 홀', '냉동 창고', '도킹 에어록', '기관실', '관측 돔', '외부 선체'],
        location: '매장 홀',
        storyMemory: {
          world: '우주 궤도 위 외딴 24시 편의점에서 벌어지는 SF 미스터리',
          summary: '정비사 철수와 야간 알바 영희가 정체불명의 표류 신호를 수신했다.',
          npcs: ['점장 로봇 K-9 — 배터리 12%'],
          threads: ['외부 선체에서 두드리는 소리의 정체'],
        },
        mood: 'mystery',
      }),
      sbRoom
    );
    G.applyGmResult(sbRoom, sbPayload);
    check('오프닝 AI roomTitle로 방 제목 자동 확정', sbRoom.name === '궤도 편의점 3호점의 표류자들' && sbRoom.autoTitle === false);
    check('오프닝 initialZones로 동적 맵 교체(앞 3개 공개, 나머지 안개)',
      sbRoom.zones.length === 6 && sbRoom.zones[0].name === '매장 홀' && sbRoom.zones[2].discovered === true && sbRoom.zones[3].discovered === false);
    check('스토리 기억 노트 저장',
      sbRoom.storyMemory.world.includes('편의점') && sbRoom.storyMemory.npcs.length === 1 && sbRoom.storyMemory.threads.length === 1);

    const sbTurnPrompt = G.buildPrompt(sbRoom, 'turn');
    check('다음 턴 프롬프트에 AI 스토리 기억 노트 주입',
      sbTurnPrompt.user.includes('AI 스토리 기억 노트') && sbTurnPrompt.user.includes('점장 로봇 K-9'));

    const sbHydrated = hydrateRoom(serializeRoom(sbRoom));
    check('영속화 직렬화·복원 시 customClass·storyMemory·storySeed 보존',
      sbHydrated.players[0].customClass === '우주선 정비사' &&
      sbHydrated.storyMemory.npcs[0].includes('K-9') &&
      Boolean(sbHydrated.storySeed && sbHydrated.storySeed.id === sbRoom.storySeed.id));

    // 다장르 다양성 & 비오컬트 프롬프트 정화 검증
    {
      const genreSet = new Set();
      for (let i = 0; i < 24; i += 1) {
        const s = G.pickStorySeed('sandbox', '');
        if (s && s.id) genreSet.add(s.id);
      }
      check('AI 랜덤(sandbox) 장르 룰렛 다장르 다양성 확보 (24회 추첨 중 4개 이상 장르 출현)', genreSet.size >= 4, [...genreSet].join(', '));

      const comRoom = G.createRoom({ name: '', theme: 'comedy', hint: '' });
      comRoom.code = '666667';
      G.addPlayer(comRoom, G.buildCharacter({ name: '김동인', customClass: '편의점 점장' }));
      const comPrompt = G.buildPrompt(comRoom, 'opening');
      check('일상·코미디 프롬프트에서 SAN·파멸도·오컬트 용어 완전 분리 및 멘탈/무대 장소 사용',
        !comPrompt.user.includes('SAN ') &&
        !comPrompt.user.includes('파멸도') &&
        !comPrompt.user.includes('[조사 구역]') &&
        comPrompt.user.includes('멘탈 ') &&
        comPrompt.user.includes('[무대 장소]') &&
        comPrompt.system.includes('이번 세션 장르 디렉션'));

      const comTurn = G.normalizeGmPayload(
        JSON.stringify({ narration: '본사 암행 감사관이 삼각김밥 코너를 노려본다.', doomDelta: 2, worldPhase: 'eerie', mood: 'tense' }),
        comRoom
      );
      const comApplied = G.applyGmResult(comRoom, comTurn);
      check('비오컬트 테마는 로그에 파멸도/이면세계 대신 위기 지수·전개 단계 표기',
        comApplied.lines.some((l) => l.includes('위기 지수')) &&
        comApplied.lines.some((l) => l.includes('전개 단계 — 전개')) &&
        !comApplied.lines.some((l) => l.includes('파멸도') || l.includes('세계의 결')),
        JSON.stringify(comApplied.lines));

      const partyRoom = G.createRoom({ name: '', theme: 'party', hint: '' });
      partyRoom.code = '666668';
      G.addPlayer(partyRoom, G.buildCharacter({ name: '민수', customClass: '해적선 선장', specialty: '배 조종' }));
      G.addPlayer(partyRoom, G.buildCharacter({ name: '지우', customClass: '선상 요리사', specialty: '보양식' }));
      const partyPrompt = G.buildPrompt(partyRoom, 'opening');
      check('파티 맞춤(party) 모드는 강제 랜덤 시드 없이 파티 전원의 직업·특기 컨셉을 프롬프트에 직접 전달',
        partyRoom.storySeed === null &&
        partyRoom.autoTitle === true &&
        partyPrompt.system.includes('파티 컨셉 분석 최우선') &&
        partyPrompt.user.includes('해적선 선장') &&
        partyPrompt.user.includes('선상 요리사') &&
        !partyPrompt.user.includes('SAN '));

      const lobbyHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
      check('로비 장르 선택 7종(파티 맞춤·AI 랜덤·5대 장르) 마크업 반영',
        ['party', 'sandbox', 'comedy', 'mystery', 'fantasy', 'scifi', 'occult'].every((id) => lobbyHtml.includes(`data-theme="${id}"`)));
    }

    const openEnd = G.normalizeGmPayload(
      JSON.stringify({ narration: '셔틀이 어둠 속으로 미끄러져 나갔다.', ending: 'open', endingTitle: '다음 정거장으로', endingText: '여정은 계속된다.' }),
      sbRoom
    );
    G.applyGmResult(sbRoom, openEnd);
    check('열린 결말(open) 엔딩 지원', sbRoom.ending && sbRoom.ending.type === 'open' && sbRoom.phase === 'ended');

    console.log('\n[13] 자리비움(AFK) · 투표 분모 제외');
    await afkSuite();

    console.log('\n[14] 방 상태 영속화 (파일 · Upstash Redis REST · 재시작 복원)');
    await persistenceSuite();

    console.log('\n[14b] 자동 진행(autoGm) 토글 · 솔로/멀티 트리거');
    const PORT_AUTO = Number(process.env.TEST_PORT_AUTO || 4785);
    const BASE_AUTO = `http://127.0.0.1:${PORT_AUTO}`;
    const autoEnv = {
      ...process.env,
      PORT: String(PORT_AUTO),
      NODE_ENV: 'test',
      STORE_MODE: 'memory',
      AUTO_GM_ACTION_MS: '60000',
    };
    delete autoEnv.GEMINI_API_KEY;
    delete autoEnv.UPSTASH_REDIS_REST_URL;
    delete autoEnv.UPSTASH_REDIS_REST_TOKEN;
    const autoChild = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: autoEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const autoSockets = [];
    try {
      await waitPort(PORT_AUTO, autoChild);
      const s1 = await connectBase(BASE_AUTO);
      autoSockets.push(s1);
      const cr = await ack(s1, 'lobby:create', { roomName: '자동진행', theme: 'sandbox', playerName: '솔로', classId: 'detective' });
      check('기본값 autoGm === true', cr.ok && cr.state && cr.state.autoGm === true);
      await ack(s1, 'gm:start', {});
      await ack(s1, 'key:set', { apiKey: KEY_SENTINEL });

      const soloPendingState = once(s1, 'room:state', (st) => st && st.gm && st.gm.autoPending === true);
      const soloAct = await ack(s1, 'log:action', { text: '문을 열어본다' });
      const pendingEv = await soloPendingState;
      check('1인 플레이 행동 제출 시 자동 진행 예약 + autoPending 브로드캐스트',
        soloAct.ok === true && soloAct.autoTriggered === true && Boolean(pendingEv && pendingEv.gm && pendingEv.gm.autoPending));

      const offRes = await ack(s1, 'room:autoGm', { enabled: false });
      check('자동 진행 OFF 토글', offRes.ok === true && offRes.autoGm === false);
      await new Promise((r) => setTimeout(r, 750));
      const manualAct = await ack(s1, 'log:action', { text: '수동 행동' });
      check('OFF 상태에서는 자동 진행 미예약', manualAct.ok === true && manualAct.autoTriggered === false, JSON.stringify(manualAct));

      const s2 = await connectBase(BASE_AUTO);
      autoSockets.push(s2);
      await ack(s2, 'room:join', { code: cr.code, playerName: '동료', classId: 'guard' });
      const onRes = await ack(s1, 'room:autoGm', { enabled: true });
      check('자동 진행 ON 재활성화', onRes.ok === true && onRes.autoGm === true);

      // 방 재시작 없이 pending 비우기 위해 s1은 이미 pending에 있음 → 새 방으로 2인 테스트
      const s3 = await connectBase(BASE_AUTO);
      const s4 = await connectBase(BASE_AUTO);
      autoSockets.push(s3, s4);
      const cr2 = await ack(s3, 'lobby:create', { roomName: '멀티자동', theme: 'sandbox', playerName: '원', classId: 'detective' });
      await ack(s4, 'room:join', { code: cr2.code, playerName: '투', classId: 'guard' });
      await ack(s3, 'gm:start', {});
      await ack(s3, 'key:set', { apiKey: KEY_SENTINEL });

      const m1 = await ack(s3, 'log:action', { text: '앞장선다' });
      check('멀티 1/2 제출 시 대기(자동 진행 아직 안 함)', m1.ok === true && m1.autoTriggered === false);
      const m2 = await ack(s4, 'log:action', { text: '뒤를 지킨다' });
      check('멀티 2/2 전원 제출 시 자동 진행 예약', m2.ok === true && m2.autoTriggered === true);
      await ack(s3, 'room:autoGm', { enabled: false }); // 예약 타이머 정리
    } finally {
      for (const s of autoSockets) { try { s.close(); } catch { /* ignore */ } }
      await stopChild(autoChild);
    }

    console.log('\n[14c] UX 개선 (패널 간격 · 한글 심플 판정 · 메인 스토리 대표 일러스트)');
    {
      const css2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
      const app2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
      const html2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
      check('좌·중·우 패널 스플리터 및 사용자 드래그 크기 조절(4개 핸들 · 행동창 최소 높이 보호 · 로컬 저장)',
        html2.includes('id="split-left"') &&
        html2.includes('id="split-right"') &&
        html2.includes('id="split-left-v"') &&
        html2.includes('id="split-center-v"') &&
        css2.includes('.panel-splitter') &&
        css2.includes('--h-action: 40%') &&
        css2.includes('min-height: 82px') &&
        app2.includes('wireLayoutResizers()') &&
        app2.includes("'midnight.layout'") &&
        app2.includes('btn-reset-layout'));
      check('사건 기록 대표 일러스트 반투명 배경 · 가변 행동칸 · 서사 폭 확대 적용',
        html2.includes('id="story-illus"') &&
        html2.includes('id="btn-illus-view"') &&
        html2.includes('id="btn-illus-refresh"') &&
        html2.includes('class="case-body"') &&
        css2.includes('.panel-action { flex: 0 0 var(--h-action)') &&
        css2.includes('.case-body {') &&
        css2.includes('max-width: min(100%, 840px)'));
      check('행동창 중복 판정 시스템 줄 제거 로직 포함', app2.includes("startsWith('판정 —')"));
      check('주사위 팝업 한글 판정(대성공/대실패) 적용', app2.includes("stamp = '대성공'") && app2.includes("stamp = '대실패'"));
      check('모티프 감지(편의점·우주선·무인도)',
        G.detectIllustrationMotif({ name: '새벽 3시 편의점과 100만 원짜리 수표' }) === 'convenience' &&
        G.detectIllustrationMotif({ hint: '고장 난 화물 우주선에서 구조 신호' }) === 'space' &&
        G.detectIllustrationMotif({ hint: '무인도에 표류했다' }) === 'island');
      const ilRoom = G.createRoom({ name: '새벽 3시 편의점', theme: 'sandbox', hint: '수상한 손님' });
      ilRoom.code = '123456';
      ilRoom.scene.title = '울리는 두 개의 진동';
      ilRoom.scene.location = '편의점 카운터';
      ilRoom.illustration = G.buildSceneIllustrationMeta(ilRoom);
      check('대표 일러스트 메타 생성(편의점 모티프)',
        ilRoom.illustration.motif === 'convenience' && ilRoom.illustration.location === '편의점 카운터');
      const ilSer = serializeRoom(ilRoom);
      const ilHyd = hydrateRoom(ilSer);
      check('영속화 직렬화·복원 시 illustration 보존',
        ilHyd && ilHyd.illustration && ilHyd.illustration.motif === 'convenience' && ilHyd.illustration.loading === false);
      const ilSock = await connect();
      sockets.push(ilSock);
      const ilCr = await ack(ilSock, 'lobby:create', { roomName: '새벽 3시 편의점', theme: 'sandbox', playerName: '동인', customClass: '편의점 점장' });
      const ilStart = await ack(ilSock, 'gm:start', {});
      const ilRes = await ack(ilSock, 'gm:illustrate', {});
      check('gm:illustrate 소켓 이벤트 정상 처리', ilCr.ok && ilStart && ilStart.ok && ilRes && ilRes.ok === true, JSON.stringify({ ilStart, ilRes }));
    }

    console.log('\n[14d] 8비트 클래식 하이브리드 BGM (13곡 무드별 랜덤 플레이리스트 · 엔진 · UI)');
    {
      const vm = require('vm');
      const bgmScoresJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'bgm-scores.js'), 'utf8');
      const bgmEngineJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'bgm.js'), 'utf8');
      const bgmHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
      const bgmCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
      const bgmApp = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');

      const box = { window: {}, localStorage: { getItem: () => null, setItem: () => {} }, setInterval, clearInterval, setTimeout, clearTimeout };
      box.window = box;
      vm.runInNewContext(bgmScoresJs, box);
      vm.runInNewContext(bgmEngineJs, box);

      const playlists = box.MIDNIGHT_BGM_PLAYLISTS;
      const scores = box.MIDNIGHT_BGM_SCORES;
      const expectedCounts = { calm: 3, mystery: 2, tense: 3, horror: 2, otherworld: 3 };
      const moods = Object.keys(expectedCounts);
      check('5개 무드 13곡 8비트 클래식 플레이리스트 존재',
        Boolean(playlists && scores) && moods.every((m) => Array.isArray(playlists[m]) && playlists[m].length === expectedCounts[m]));

      const allTracks = moods.flatMap((m) => playlists[m]);
      const allNotesValid = allTracks.every((sc) => {
        if (!sc || !(sc.loopSec > 30) || !Array.isArray(sc.voices) || sc.voices.length < 3) return false;
        return sc.voices.every((v) => {
          if (!Array.isArray(v.notes) || v.notes.length === 0 || v.notes.length % 3 !== 0) return false;
          for (let i = 0; i < v.notes.length; i += 3) {
            if (v.notes[i] < 0 || v.notes[i + 1] <= 0 || v.notes[i + 2] < 24 || v.notes[i + 2] > 108) return false;
          }
          return true;
        });
      });
      check('13곡 모든 8비트 악보 음표·타이밍·음역 유효성 통과', allNotesValid);

      const allTitles = allTracks.map((t) => t.title).join(' | ');
      check('요청한 13곡 전부 수록 확인 (달빛·녹턴·빗방울·바흐·산왕·그리그피협·헨델·죽음의무도·수족관·사탕요정·해왕성)',
        ['짐노페디', '달빛', '녹턴', '월광', '빗방울', 'BWV 1067', '산왕', '피아노 협주곡', 'HWV 432', '죽음의 무도', '수족관', '사탕요정', '해왕성']
          .every((kw) => allTitles.includes(kw)),
        allTitles);

      const bgmApi = box.MidnightBGM;
      check('MidnightBGM 엔진 공개 API 로드 확인',
        Boolean(bgmApi) && typeof bgmApi.setMood === 'function' && typeof bgmApi.nextTrack === 'function' && typeof bgmApi.getPlaylist === 'function');
      bgmApi.setMood('tense');
      const firstTense = bgmApi.getState();
      const nextTense = bgmApi.nextTrack();
      check('setMood(tense) 및 nextTrack() 비연속 랜덤 셔플 동작',
        firstTense.roomMood === 'tense' && nextTense.trackId && nextTense.trackId !== firstTense.trackId);

      bgmApi.preview('horror', 'horror-saintsaens');
      check('특정 곡 지정 미리듣기(죽음의 무도) 및 clearPreview 복귀', (() => {
        const p1 = bgmApi.getState();
        bgmApi.clearPreview();
        const p2 = bgmApi.getState();
        return p1.previewMood === 'horror' && p1.trackId === 'horror-saintsaens' && p2.previewMood === null && p2.roomMood === 'tense';
      })());
      bgmApi.stop();

      const stResp = await fetch(`${BASE}/api/status`);
      const stJson = await stResp.json();
      check('/api/status에 bgmFiles · bgmTracks(13곡) 필드 포함',
        stResp.status === 200 &&
        stJson.bgmFiles && typeof stJson.bgmFiles === 'object' &&
        stJson.bgmTracks && typeof stJson.bgmTracks === 'object' &&
        allTracks.every((t) => stJson.bgmTracks[t.id] === `/audio/${t.id}.mp3`),
        JSON.stringify(Object.keys(stJson.bgmTracks || {})));

      const mp3Resp = await fetch(`${BASE}/audio/calm-satie.mp3`, { method: 'HEAD' });
      check('어레인지 MP3 정적 서빙 (200 · audio/mpeg · Range · Cache-Control)',
        mp3Resp.status === 200 &&
        /audio\/mpeg/i.test(mp3Resp.headers.get('content-type') || '') &&
        /bytes/i.test(mp3Resp.headers.get('accept-ranges') || '') &&
        /max-age=/i.test(mp3Resp.headers.get('cache-control') || '') &&
        Number(mp3Resp.headers.get('content-length') || 0) > 1000000);

      // 모의 Audio 생성자로 어레인지 MP3 재생 · 트랙 종료 자동 랜덤 순환 · 8비트 모드 즉시 전환 검증
      {
        const createdAudios = [];
        class FakeAudio {
          constructor(url) {
            this.src = url;
            this.loop = false;
            this.preload = '';
            this.volume = 1;
            this.paused = true;
            this._handlers = {};
            createdAudios.push(this);
          }
          addEventListener(ev, fn) {
            (this._handlers[ev] = this._handlers[ev] || []).push(fn);
          }
          removeEventListener(ev, fn) {
            if (!this._handlers[ev]) return;
            this._handlers[ev] = this._handlers[ev].filter((h) => h !== fn);
          }
          play() {
            this.paused = false;
            return Promise.resolve();
          }
          pause() {
            this.paused = true;
          }
          load() {}
          removeAttribute(name) {
            if (name === 'src') this.src = '';
          }
          emit(ev) {
            (this._handlers[ev] || []).slice().forEach((fn) => fn());
          }
        }
        const storage = new Map();
        const box2 = {
          window: {},
          Audio: FakeAudio,
          localStorage: {
            getItem: (k) => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
          },
          setInterval,
          clearInterval,
          setTimeout,
          clearTimeout,
        };
        box2.window = box2;
        vm.runInNewContext(bgmScoresJs, box2);
        vm.runInNewContext(bgmEngineJs, box2);
        const api2 = box2.MidnightBGM;
        api2.setCustomTracks(stJson.bgmTracks);
        api2.setMood('calm');
        const s1 = api2.getState();
        const a1 = createdAudios[createdAudios.length - 1];
        check('어레인지 모드 기본 재생 (MP3 매핑 · 어레인지 라벨 · 자동 순환 loop=false)',
          api2.hasArrangedTracks() === true &&
          s1.mode === 'arrange' &&
          s1.source === 'audio' &&
          s1.title.includes('(어레인지)') &&
          Boolean(a1) && a1.src === `/audio/${s1.trackId}.mp3` && a1.loop === false,
          JSON.stringify({ s1, src: a1 && a1.src, loop: a1 && a1.loop }));

        a1.emit('ended');
        const s2 = api2.getState();
        check('어레인지 MP3 종료(ended) 시 같은 무드의 다른 곡으로 자동 비연속 전환',
          s2.source === 'audio' && s2.roomMood === 'calm' && s2.trackId !== s1.trackId,
          JSON.stringify({ before: s1.trackId, after: s2.trackId }));

        const s8 = api2.setMode('8bit');
        const sArr = api2.setMode('arrange');
        check('어레인지 ↔ 8비트 모드 전환 시 동일 트랙 유지 · 라벨/소스 즉시 반영',
          s8.mode === '8bit' && s8.source === '8bit' && s8.trackId === s2.trackId && s8.title.includes('(8-bit)') &&
          sArr.mode === 'arrange' && sArr.source === 'audio' && sArr.trackId === s2.trackId && sArr.title.includes('(어레인지)'),
          JSON.stringify({ s8, sArr }));

        api2.preview('horror', 'horror-saintsaens');
        const aPrev = createdAudios[createdAudios.length - 1];
        check('어레인지 모드에서 특정 곡 미리듣기 시 해당 MP3 단일 루프(loop=true)',
          aPrev.src === '/audio/horror-saintsaens.mp3' && aPrev.loop === true,
          JSON.stringify({ src: aPrev.src, loop: aPrev.loop }));
        api2.stop();
      }

      check('index.html · style.css · app.js BGM 버튼·호버 음량 팝오버·어레인지/8비트 전환·13곡 미리듣기·셔플 컨트롤 연동',
        bgmHtml.includes('id="btn-bgm"') &&
        bgmHtml.includes('id="bgm-popover"') &&
        bgmHtml.includes('id="bgm-pop-mode"') &&
        bgmHtml.includes('data-bgm-mode="arrange"') &&
        bgmHtml.includes('id="bgm-pop-vol"') &&
        bgmHtml.includes('/bgm-scores.js') &&
        bgmHtml.includes('/bgm.js') &&
        bgmCss.includes('.bgm-popover') &&
        bgmCss.includes('.bgm-mode-seg') &&
        bgmCss.includes('.bgm-groups') &&
        bgmApp.includes('wireBgm()') &&
        bgmApp.includes('setCustomTracks') &&
        bgmApp.includes('bgm-shuffle') &&
        bgmApp.includes('data-bgm-track'));
    }

    console.log('\n[15] 정리');
    const left = await ack(b, 'room:leave', {});
    check('나가기 ack', left.ok === true);
    check('서버 오류 로그 없음', !/Unhandled|Error:/.test(serverLog), serverLog.slice(0, 400));
  } catch (err) {
    failed += 1;
    failures.push('예외: ' + err.message);
    console.log(`\n  ✗ 예외 발생 — ${err.message}`);
    if (serverLog) console.log('--- server log ---\n' + serverLog.slice(-2000));
  } finally {
    for (const s of sockets) {
      try { s.close(); } catch { /* ignore */ }
    }
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      child.once('exit', finish);
      child.kill('SIGTERM');
      setTimeout(() => {
        if (child.exitCode === null) child.kill('SIGKILL');
        finish();
      }, 3000);
    });
  }

  console.log(`\n결과: ${passed} 통과 · ${failed} 실패`);
  if (failed) {
    console.log('실패 항목: ' + failures.join(' / '));
    process.exitCode = 1;
  } else {
    console.log('모든 검증 통과 — 테스트 서버 종료됨');
  }
}

main().catch((err) => {
  console.error('테스트 실행 실패:', err);
  process.exitCode = 1;
});
