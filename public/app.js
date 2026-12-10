/* 자정기록 · MIDNIGHT RECORD — client */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtMod = (m) => (m >= 0 ? `+${m}` : `${m}`);
  const pad = (n) => String(n).padStart(2, '0');
  const hhmm = (t) => {
    const d = new Date(t);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // ───────────────────────── 8비트 효과음 (Web Audio) ─────────────────────────

  const Sound = (() => {
    let ctx = null;
    let muted = false;
    try {
      muted = localStorage.getItem('midnight.muted') === '1';
    } catch {
      /* ignore */
    }

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    function tone({ freq = 440, to = null, dur = 0.12, type = 'square', vol = 0.05, delay = 0 }) {
      const c = ensure();
      if (!c || muted) return;
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    function noise({ dur = 0.4, vol = 0.04, filter = 900, delay = 0 }) {
      const c = ensure();
      if (!c || muted) return;
      const t0 = c.currentTime + delay;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = filter;
      const gain = c.createGain();
      gain.gain.value = vol;
      src.connect(lp).connect(gain).connect(c.destination);
      src.start(t0);
    }

    return {
      get muted() {
        return muted;
      },
      toggle() {
        muted = !muted;
        try {
          localStorage.setItem('midnight.muted', muted ? '1' : '0');
        } catch {
          /* ignore */
        }
        if (!muted) tone({ freq: 660, dur: 0.08, vol: 0.035 });
        return muted;
      },
      tick() {
        tone({ freq: 170 + Math.random() * 140, dur: 0.03, vol: 0.022 });
      },
      clack(power = 1) {
        const p = Math.max(0.15, Math.min(1, power));
        const baseFreq = 680 + Math.random() * 320;
        tone({ freq: baseFreq, to: baseFreq * 0.42, dur: 0.045, type: 'triangle', vol: 0.055 * p });
        tone({ freq: baseFreq * 1.9, to: baseFreq * 0.9, dur: 0.028, type: 'sine', vol: 0.028 * p });
        noise({ dur: 0.055, vol: 0.045 * p, filter: 2200 + Math.random() * 900 });
      },
      crit() {
        [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.16, vol: 0.05, delay: i * 0.1 }));
        noise({ dur: 0.3, vol: 0.025, filter: 3200, delay: 0.05 });
      },
      fumble() {
        tone({ freq: 160, to: 44, dur: 0.9, type: 'sawtooth', vol: 0.055 });
        noise({ dur: 0.5, vol: 0.035, filter: 320, delay: 0.1 });
      },
      success() {
        tone({ freq: 740, dur: 0.09, vol: 0.032 });
        tone({ freq: 988, dur: 0.12, vol: 0.026, delay: 0.08 });
      },
      fail() {
        tone({ freq: 300, to: 170, dur: 0.22, type: 'triangle', vol: 0.035 });
      },
      otherworld() {
        noise({ dur: 1.2, vol: 0.05, filter: 1400 });
        tone({ freq: 72, to: 38, dur: 1.5, type: 'sawtooth', vol: 0.03 });
      },
      eerie() {
        noise({ dur: 0.6, vol: 0.028, filter: 700 });
      },
      whisper() {
        noise({ dur: 0.9, vol: 0.032, filter: 2400 });
        tone({ freq: 1250, to: 280, dur: 0.7, type: 'sine', vol: 0.018 });
      },
      slash() {
        noise({ dur: 0.16, vol: 0.045, filter: 3200 });
        tone({ freq: 520, to: 110, dur: 0.14, type: 'sawtooth', vol: 0.038 });
      },
      scan() {
        tone({ freq: 620, dur: 0.07, type: 'sine', vol: 0.028 });
        tone({ freq: 930, dur: 0.11, type: 'sine', vol: 0.025, delay: 0.065 });
      },
      dash() {
        noise({ dur: 0.22, vol: 0.032, filter: 1600 });
        tone({ freq: 240, to: 680, dur: 0.15, type: 'triangle', vol: 0.024 });
      },
      arcane() {
        [587, 740, 1108].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'sine', vol: 0.026, delay: i * 0.055 }));
      },
      damage() {
        tone({ freq: 150, to: 52, dur: 0.28, type: 'sawtooth', vol: 0.05 });
        noise({ dur: 0.18, vol: 0.04, filter: 600 });
      },
      heal() {
        [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.028, delay: i * 0.06 }));
      },
      step() {
        tone({ freq: 260, to: 180, dur: 0.05, type: 'triangle', vol: 0.025 });
      },
    };
  })();

  // ───────────────────────── 공용 1.5px 라인 SVG 아이콘 (이모지 아이콘 금지) ─────────────────────────

  const UI_ICONS = {
    bgmOn: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 12V4.2l7-1.7V10"/><circle cx="4.5" cy="12" r="2"/><circle cx="11.5" cy="10" r="2"/></svg>',
    bgmOff: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 12V4.2l7-1.7V10"/><circle cx="4.5" cy="12" r="2"/><circle cx="11.5" cy="10" r="2"/><path d="M2.2 2.2l11.6 11.6"/></svg>',
    soundOn: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.6L8.8 3.2v9.6L5.1 9.8H2.5z"/><path d="M11.3 5.5a3.5 3.5 0 0 1 0 5"/><path d="M13 3.8a6 6 0 0 1 0 8.4"/></svg>',
    soundOff: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.6L8.8 3.2v9.6L5.1 9.8H2.5z"/><path d="M11 6l3.5 4M14.5 6L11 10"/></svg>',
    bolt: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2L3.5 9h4.2L7 14l5.5-7H8.3L9 2z"/></svg>',
    dice: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="8,1.5 14,5 14,11 8,14.5 2,11 2,5"/><path d="M8 1.5V8m6-3L8 8m6 3L8 8m0 6.5V8M2 11l6-3M2 5l6 3"/></svg>',
    sword: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 2.5L6 10M11 2.5h2.5V5M4.5 8.5l3 3M2.5 13.5l2.5-2.5"/></svg>',
    search: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.3"/><path d="M10.4 10.4L13.8 13.8"/></svg>',
    wind: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h8.5a2 2 0 1 0-1.8-2.8M2 9.5h11a1.8 1.8 0 1 1-1.6 2.6M2 12.5h5.5"/></svg>',
    spark: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2l1.4 4.1L13.5 7.5 9.4 8.9 8 13l-1.4-4.1L2.5 7.5l4.1-1.4L8 2z"/></svg>',
    chat: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7.5H6.5L3.5 13.5V11h-1z"/></svg>',
    play: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3.5l7.5 4.5L5 12.5z"/></svg>',
    skip: '<svg class="ui-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 4l5 4-5 4V4zM12 4v8"/></svg>',
  };

  // ───────────────────────── 화면 · 텍스트 RPG 이펙트 엔진 ─────────────────────────

  const FX_KEY = 'midnight.fx';
  const FX = (() => {
    let enabled = true;
    try {
      const saved = localStorage.getItem(FX_KEY);
      if (saved === '0') enabled = false;
    } catch {
      /* ignore */
    }

    const reducedMotion = () =>
      typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const active = () => enabled && !reducedMotion();

    const ACTION_RULES = [
      {
        type: 'combat',
        label: '공격',
        icon: 'sword',
        re: /(공격|베어|벤다|찌르|찔러|때리|때려|내려치|내려쳐|후려|쏘아|쏜다|사격|발사|던지|던져|부수|부순|박살|짓눌|타격|강타|칼|검|도끼|총|주먹|펀치|발차기|싸우|싸운|막아|방어|반격|처치|베기|격투|때린)/,
      },
      {
        type: 'arcane',
        label: '스킬',
        icon: 'spark',
        re: /(마법|주문|영창|시전|부적|퇴마|기도|치유|회복|치료|응급|화염|불꽃|번개|얼음|차원|소환|봉인|각성|스킬|결계|에너지|주술|정화|빛을|폭발)/,
      },
      {
        type: 'dash',
        label: '기동',
        icon: 'wind',
        re: /(피하|피해|회피|뛰어|뛴다|달려|달린|도망|도주|구르|굴러|점프|숨어|숨는|은신|빠져나|탈출|돌진|이동|다가가|물러나|물러서|기어|올라가|내려가)/,
      },
      {
        type: 'investigate',
        label: '조사',
        icon: 'search',
        re: /(조사|살피|살펴|관찰|확인|찾아|찾는|뒤지|뒤져|분석|추리|단서|열어|비추|비춰|손전등|카메라|촬영|사진|읽어|읽는|들어|엿듣|스캔|해킹|수색|검사|만져|살핀)/,
      },
      {
        type: 'social',
        label: '대사',
        icon: 'chat',
        re: /(말하|말해|외치|외쳐|소리치|소리쳐|설득|협박|질문|물어|전화|스피커폰|부르|불러|속삭|농담|부탁|협상|거래|대화|인사|달래|경고|외친)/,
      },
    ];

    function classifyAction(text) {
      const s = String(text || '');
      for (const r of ACTION_RULES) {
        if (r.re.test(s)) return { type: r.type, label: r.label, badgeHtml: `${UI_ICONS[r.icon]}<span>${r.label}</span>` };
      }
      return { type: 'default', label: '행동', badgeHtml: `${UI_ICONS.play}<span>행동</span>` };
    }

    function spawn(el, ttl) {
      const layer = $('#fx-layer');
      if (!layer) return;
      while (layer.children.length > 10) layer.firstElementChild.remove();
      layer.appendChild(el);
      setTimeout(() => el.remove(), ttl);
    }

    function flash(cls, ttl = 520) {
      if (!active()) return;
      const el = document.createElement('div');
      el.className = `fx-screen-flash ${cls}`;
      spawn(el, ttl);
    }

    function pulseTarget(sel, cls, ttl = 420) {
      if (!active()) return;
      const el = $(sel);
      if (!el) return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), ttl);
    }

    function floatPop(text, cls = '', offsetY = 0) {
      if (!active() || !text) return;
      const el = document.createElement('div');
      el.className = `fx-float ${cls}`;
      el.textContent = text;
      if (offsetY) el.style.setProperty('--fx-dy', `${offsetY}px`);
      spawn(el, 1250);
    }

    function playAction(entry) {
      if (!entry) return;
      const kind = classifyAction(entry.text);
      if (!active()) return;
      if (kind.type === 'combat') {
        Sound.slash();
        const slash = document.createElement('div');
        slash.className = 'fx-slash';
        spawn(slash, 460);
        pulseTarget('.panel-action', 'fx-shake-soft', 340);
        floatPop(`${entry.playerName} 공격`, 'combat');
      } else if (kind.type === 'investigate') {
        Sound.scan();
        const beam = document.createElement('div');
        beam.className = 'fx-scan-beam';
        spawn(beam, 620);
        floatPop(`${entry.playerName} 조사`, 'investigate');
      } else if (kind.type === 'dash') {
        Sound.dash();
        const lines = document.createElement('div');
        lines.className = 'fx-speed-lines';
        spawn(lines, 440);
        floatPop(`${entry.playerName} 기동`, 'dash');
      } else if (kind.type === 'arcane') {
        Sound.arcane();
        const ring = document.createElement('div');
        ring.className = 'fx-arcane-ring';
        spawn(ring, 700);
        floatPop(`${entry.playerName} 스킬`, 'arcane');
      } else if (kind.type === 'social') {
        const wave = document.createElement('div');
        wave.className = 'fx-social-wave';
        spawn(wave, 520);
      } else {
        pulseTarget('.panel-action', 'fx-pulse-border', 380);
      }
    }

    function playSystem(entry) {
      if (!entry || !active()) return;
      const k = entry.kind || '';
      const txt = String(entry.text || '');
      if (k === 'damage' || k === 'down') {
        Sound.damage();
        flash('fx-flash-dmg', 560);
        pulseTarget('.room-center', 'fx-shake-hit', 420);
        let dy = 0;
        const hpM = txt.match(/HP\s*(\d+)\s*→\s*(\d+)/);
        if (hpM) {
          const diff = Number(hpM[2]) - Number(hpM[1]);
          if (diff < 0) {
            floatPop(`${diff} HP`, 'dmg', dy);
            dy += 34;
          }
        }
        const sanM = txt.match(/SAN\s*(\d+)\s*→\s*(\d+)/);
        if (sanM) {
          const diff = Number(sanM[2]) - Number(sanM[1]);
          if (diff < 0) {
            floatPop(`${diff} SAN`, 'san', dy);
            dy += 34;
          }
        }
        if (k === 'down' && dy === 0) floatPop('위기 상태', 'dmg');
      } else if (k === 'heal' || k === 'boon') {
        Sound.heal();
        flash('fx-flash-heal', 540);
        const hpM = txt.match(/HP\s*(\d+)\s*→\s*(\d+)/);
        const sanM = txt.match(/SAN\s*(\d+)\s*→\s*(\d+)/);
        if (hpM && Number(hpM[2]) > Number(hpM[1])) floatPop(`+${Number(hpM[2]) - Number(hpM[1])} HP`, 'heal');
        else if (sanM && Number(sanM[2]) > Number(sanM[1])) floatPop(`+${Number(sanM[2]) - Number(sanM[1])} SAN`, 'heal');
        else if (k === 'boon') floatPop('합류 보정 +2', 'heal');
      } else if (k === 'clue') {
        Sound.scan();
        flash('fx-flash-clue', 580);
        floatPop('단서 확보', 'clue');
      } else if (k === 'doom') {
        flash('fx-flash-doom', 640);
        pulseTarget('.doom-box', 'fx-shake-soft', 380);
        const dm = txt.match(/(?:파멸도|위기 지수)\s*(\d+)%\s*→\s*(\d+)%/);
        if (dm && Number(dm[2]) > Number(dm[1])) floatPop(`위기 +${Number(dm[2]) - Number(dm[1])}%`, 'doom');
      } else if (k === 'move') {
        Sound.step();
      }
    }

    function playDice(entry) {
      if (!entry || !active()) return;
      if (entry.crit) {
        flash('fx-flash-crit', 700);
        floatPop('★ 대성공!', 'crit');
      } else if (entry.fumble) {
        flash('fx-flash-dmg', 650);
        pulseTarget('.room-center', 'fx-shake-hit', 420);
        floatPop('✕ 대실패', 'dmg');
      }
    }

    return {
      get enabled() {
        return enabled;
      },
      toggle() {
        enabled = !enabled;
        try {
          localStorage.setItem(FX_KEY, enabled ? '1' : '0');
        } catch {
          /* ignore */
        }
        return enabled;
      },
      classifyAction,
      playAction,
      playSystem,
      playDice,
    };
  })();

  function formatNarrationText(text) {
    const safe = esc(text);
    return safe
      .replace(/([“「][^”」\n]{2,140}[”」])/g, '<span class="n-quote">$1</span>')
      .replace(/(&quot;[^&\n]{2,120}&quot;)/g, '<span class="n-quote">$1</span>');
  }

  const SESSION_KEY = 'midnight.session.v1';

  // 다면체 주사위 SVG (1-bit 판화 느낌)
  const DIE_SHAPES = {
    20: `<polygon class="f" points="50,3 91,26 91,74 50,97 9,74 9,26"/>
         <path class="e" d="M50 3 L50 38 M91 26 L50 38 M91 74 L50 38 M50 97 L50 38 M9 74 L50 38 M9 26 L50 38"/>
         <polygon class="f2" points="50,20 75,34 75,66 50,80 25,66 25,34"/>
         <circle class="dot" cx="50" cy="38" r="2.4"/>`,
    12: `<polygon class="f" points="50,4 93,36 77,92 23,92 7,36"/>
         <path class="e" d="M50 4 L50 40 M93 36 L50 40 M77 92 L50 40 M23 92 L50 40 M7 36 L50 40"/>
         <polygon class="f2" points="50,24 67,38 61,60 39,60 33,38"/>
         <circle class="dot" cx="50" cy="40" r="2.4"/>`,
    10: `<polygon class="f" points="50,4 86,40 50,96 14,40"/>
         <path class="e" d="M14 40 L86 40 M50 4 L50 96 M14 40 L50 4 M86 40 L50 4"/>
         <circle class="dot" cx="50" cy="40" r="2.4"/>`,
    8: `<polygon class="f" points="50,5 88,50 50,95 12,50"/>
        <path class="e" d="M50 5 L50 95 M12 50 L88 50"/>
        <circle class="dot" cx="50" cy="50" r="2.4"/>`,
    6: `<polygon class="f" points="50,6 89,28 89,72 50,94 11,72 11,28"/>
        <path class="e" d="M50 6 L50 50 M89 28 L50 50 M89 72 L50 50 M50 94 L50 50 M11 72 L50 50 M11 28 L50 50"/>
        <circle class="dot" cx="50" cy="50" r="2.4"/>`,
    4: `<polygon class="f" points="50,7 93,90 7,90"/>
        <path class="e" d="M50 7 L50 90 M50 60 L93 90 M50 60 L7 90"/>
        <circle class="dot" cx="50" cy="58" r="2.4"/>`,
  };

  // 도트 캐릭터 스프라이트 (12x14)
  const SPRITE_PALETTE = {
    o: '#050505', s: '#c9b48c', b: '#ded6bf', g: '#6f6a5c',
    d: '#26241e', r: '#b3261e', y: '#d8c07a', w: '#9fb3a8',
  };
  const SPRITES = {
    detective: [
      '............', '...dddddd...', '..dddddddd..', '..oooooooo..',
      '...osssso...', '...osssso...', '....oooo....', '..oggggggo..',
      '.oggggggggo.', '.oggrrggggo.', '.oggggggggo.', '..oggggggo..',
      '..og....go..', '..oo....oo..',
    ],
    exorcist: [
      '....oooo....', '...obbbbo...', '..obssssbo..', '..obssssbo..',
      '...osssso...', '...osssso...', '....oooo....', '..obbbbbbo..',
      '.obbbbbbbbo.', '.obbrrbbbbo.', '.obbbbbbbbo.', '..obbbbbbo..',
      '..ob....bo..', '..oo....oo..',
    ],
    hacker: [
      '....oooo....', '...oddddo...', '..oddddddo..', '..odwwwwdo..',
      '...osssso...', '...osssso...', '....oooo....', '..oddddddo..',
      '.oddddddddo.', '.oddwwwwddo.', '.oddddddddo.', '..oddddddo..',
      '..od....do..', '..oo....oo..',
    ],
    guard: [
      '...oooooo...', '..obbbbbbo..', '..obbbbbbo..', '..oooooooo..',
      '...osssso...', '...osssso...', '....oooo....', '.oggggggggo.',
      'oggggggggggo', 'oggrrggggggo', 'oggggggggggo', '.oggggggggo.',
      '..og....go..', '..oo....oo..',
    ],
    medium: [
      '...oooooo...', '..oddddddo..', '.oddddddddo.', '.odssssssdo.',
      '.odssssssdo.', '.odssssssdo.', '..odssssdo..', '..obbbbbbo..',
      '.obbbbbbbbo.', '.obbbbbbbbo.', '.obbbbbbbby.', '..obbbbbbo..',
      '..ob....bo..', '..oo....oo..',
    ],
  };
  const spriteCache = new Map();

  function spriteSvg(classId) {
    const key = SPRITES[classId] ? classId : 'detective';
    if (spriteCache.has(key)) return spriteCache.get(key);
    let rects = '';
    SPRITES[key].forEach((row, y) => {
      const line = (row + '............').slice(0, 12);
      for (let x = 0; x < 12; x += 1) {
        const color = SPRITE_PALETTE[line[x]];
        if (color) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`;
      }
    });
    const svg = `<svg class="sprite" viewBox="0 0 12 14" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
    spriteCache.set(key, svg);
    return svg;
  }

  function dieSvg(sides) {
    return `<svg class="die-svg" viewBox="0 0 100 100" aria-hidden="true">${DIE_SHAPES[sides] || DIE_SHAPES[20]}</svg>`;
  }

  const state = {
    classes: [],
    stats: [],
    themes: [],
    selectedClass: 'detective',
    createStats: null,
    serverKey: false,
    persistence: 'memory',
    roomTtlDays: 7,
    view: 'home',
    room: null,
    me: { code: null, playerId: null, token: null },
    tab: 'case',
    diceQueue: [],
    diceBusy: false,
    lastLogId: null,
    lastCaseId: null,
    lastActionId: null,
    lastChatId: null,
    chatSeen: 0,
    lastWorld: null,
    lastMyZone: null,
    seenLogIds: new Set(),
    freshLogIds: new Set(),
    shownEnding: null,
    socketReady: false,
  };

  let socket = null;
  let lastPingAt = 0;

  function pingActivity() {
    if (!socket || !state.socketReady || state.view !== 'room' || !state.room) return;
    const now = Date.now();
    if (now - lastPingAt < 30000) return;
    lastPingAt = now;
    socket.emit('player:ping');
  }

  // ───────────────────────── 소켓 ─────────────────────────

  function connectSocket() {
    socket = io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 5000 });

    socket.on('connect', () => {
      state.socketReady = true;
      updateConnectionNote();
      if (state.me.code && state.me.token && state.view === 'room') {
        emitAck('room:reconnect', { code: state.me.code, playerId: state.me.playerId, token: state.me.token }).then((res) => {
          if (!res || !res.ok) {
            toast('연결이 끊겨 방에서 나왔습니다. 다시 입장해 주세요.', 'error');
            goHome();
          }
        });
      }
    });

    socket.on('disconnect', () => {
      state.socketReady = false;
      updateConnectionNote();
    });

    socket.on('room:state', (payload) => {
      state.room = payload;
      renderRoom();
    });

    socket.on('dice:event', (e) => enqueueDice(e));

    socket.on('toast', (t) => toast(t.text, t.kind === 'error' ? 'error' : 'ok'));

    socket.on('whisper', (w) => showWhisper(w));

    socket.on('gm:done', () => {
      requestAnimationFrame(() => {
        scrollPanelToBottom('#case-stream', true);
        scrollPanelToBottom('#action-stream', true);
      });
    });
  }

  function emitAck(event, payload, timeoutMs) {
    return new Promise((resolve) => {
      if (!socket) return resolve({ ok: false, error: '연결이 없습니다.' });
      const waitMs = timeoutMs || (event === 'gm:start' || event === 'gm:run' ? 60000 : 9000);
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve({ ok: false, error: '서버 응답이 없습니다. 연결을 확인해 주세요.' });
        }
      }, waitMs);
      socket.emit(event, payload, (res) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res || { ok: false, error: '응답이 없습니다.' });
      });
    });
  }

  function updateConnectionNote() {
    const note = $('#gm-status');
    if (!note) return;
    if (state.view === 'room' && !state.socketReady) {
      note.textContent = '연결이 끊겼습니다 — 다시 연결 중…';
      note.classList.add('busy');
    }
  }

  // ───────────────────────── 부트스트랩 ─────────────────────────

  let booted = false;
  async function boot() {
    if (booted) return;
    booted = true;
    let meta = null;
    try {
      const [cRes, sRes] = await Promise.all([fetch('/api/classes'), fetch('/api/status')]);
      meta = await cRes.json();
      const status = await sRes.json();
      state.serverKey = Boolean(status.serverKey);
      state.persistence = status.persistence || 'memory';
      state.roomTtlDays = Number(status.roomTtlDays) || 7;
      if (window.MidnightBGM) {
        if (status.bgmFiles) window.MidnightBGM.setCustomFiles(status.bgmFiles);
        if (status.bgmTracks && typeof window.MidnightBGM.setCustomTracks === 'function') {
          window.MidnightBGM.setCustomTracks(status.bgmTracks);
        }
      }
    } catch {
      showFormError('create', '서버에 연결하지 못했습니다. 잠시 뒤 새로고침해 주세요.');
      return;
    }

    state.classes = meta.classes;
    state.stats = meta.stats;
    state.themes = meta.themes;
    state.createStats = { ...(meta.defaultStats || { STR: 12, DEX: 12, CON: 12, INT: 12, WIS: 12, CHA: 12 }) };

    renderStatsEditor();
    renderDiceStatSelect();
    renderDiceTray();
    renderKeyAvailability();
    renderServerNote();
    renderResumePill();

    connectSocket();
    wireHome();
    wireRoom();
    wireModal();
    wireBgm();
    wireSound();
    wireFx();
    wireTheme();
    wireLayoutResizers();

    const pathCode = (location.pathname.match(/\/room\/(\d{6})/) || [])[1] || null;
    const saved = readSession();

    if (pathCode) {
      $('#join-code').value = pathCode;
      if (saved && saved.code === pathCode) {
        const res = await emitAck('room:reconnect', {
          code: saved.code,
          playerId: saved.playerId,
          token: saved.token,
        });
        if (res && res.ok) {
          state.me = { code: res.code, playerId: res.playerId, token: res.token };
          enterRoom(res.state);
          return;
        }
      }
      switchLobbyPane('join');
      if (!$('#join-char-name').value) $('#join-char-name').focus();
    }
  }

  function renderServerNote() {
    const el = $('#server-note');
    if (!el) return;
    el.hidden = false;
    const keyPart = state.serverKey
      ? '✓ 서버 공용 Gemini 열쇠 연결됨 — 키 입력 없이 바로 시작'
      : '서버 열쇠 없음 — 방장이 Gemini API 키를 넣으면 AI GM이 작동합니다';
    const savePart =
      state.persistence === 'upstash'
        ? ` · 클라우드 자동 저장 (${state.roomTtlDays}일 보관)`
        : state.persistence === 'file'
          ? ` · 로컬 자동 저장 (${state.roomTtlDays}일 보관)`
          : '';
    el.textContent = `${keyPart}${savePart}`;
    el.classList.toggle('is-nokey', !state.serverKey);
  }

  function renderKeyAvailability() {
    const stateEl = $('#key-state');
    const helpEl = $('#key-help');
    const box = $('#key-box');
    if (state.serverKey) {
      stateEl.textContent = '서버 키 사용 중';
      stateEl.classList.add('ok');
      $('#create-key').closest('.key-body').hidden = true;
      box.open = false;
    } else {
      stateEl.textContent = '직접 입력 가능 (선택)';
      if (helpEl) helpEl.style.display = '';
    }
  }

  function renderResumePill() {
    const saved = readSession();
    if (!saved || !saved.code || !saved.name) return;
    const hero = $('.hero');
    const pill = document.createElement('button');
    pill.className = 'chip resume-pill';
    pill.innerHTML = `이전 사건 이어하기 · <b>${esc(saved.name)}</b> <span>${saved.code}</span>`;
    pill.addEventListener('click', async () => {
      const res = await emitAck('room:reconnect', { code: saved.code, playerId: saved.playerId, token: saved.token });
      if (res && res.ok) {
        state.me = { code: res.code, playerId: res.playerId, token: res.token };
        enterRoom(res.state);
      } else {
        toast('이전 사건은 이미 닫혔습니다.', 'error');
        pill.remove();
      }
    });
    hero.appendChild(pill);
  }

  // ───────────────────────── 로비 렌더 ─────────────────────────

  function renderClasses() {
    const grid = $('#class-grid');
    grid.innerHTML = state.classes
      .map((c) => {
        const statLine = state.stats.map((s) => `${s.id} ${c.stats[s.id]}`).join(' · ');
        return `
          <button type="button" class="class-card${c.id === state.selectedClass ? ' is-active' : ''}" data-class="${c.id}" role="radio" aria-checked="${c.id === state.selectedClass}">
            <span class="cc-icon">${c.icon}</span>
            <span class="cc-name">${esc(c.name)}</span>
            <span class="cc-tag">${esc(c.tagline)}</span>
            <span class="cc-stats">${esc(statLine)}</span>
          </button>`;
      })
      .join('');

    $$('.class-card', grid).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedClass = btn.dataset.class;
        const cls = state.classes.find((c) => c.id === state.selectedClass);
        state.createStats = { ...cls.stats };
        $('#create-specialty').value = cls.specialty;
        renderClasses();
        renderStatsEditor();
      });
    });
  }

  function renderStatsEditor() {
    const editor = $('#stats-editor');
    if (!editor || !state.createStats) return;
    editor.innerHTML = state.stats
      .map((s) => {
        const v = state.createStats[s.id];
        const mod = Math.floor((v - 10) / 2);
        return `
          <div class="stat-row" data-stat="${s.id}">
            <span class="stat-abbr">${s.id}</span>
            <span class="stat-name">${s.ko}</span>
            <span class="stat-stepper">
              <button type="button" data-step="-1" aria-label="${s.ko} 감소">−</button>
              <span class="stat-val">${v}</span>
              <button type="button" data-step="1" aria-label="${s.ko} 증가">+</button>
            </span>
            <span class="stat-mod">${fmtMod(mod)}</span>
          </div>`;
      })
      .join('');

    $$('.stat-row', editor).forEach((row) => {
      const id = row.dataset.stat;
      $$('button', row).forEach((btn) => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.dataset.step);
          const next = Math.max(3, Math.min(20, state.createStats[id] + delta));
          const total = Object.values({ ...state.createStats, [id]: next }).reduce((a, b) => a + b, 0);
          if (delta > 0 && total > 75) {
            toast('능력치 합계는 75를 넘을 수 없습니다.', 'error');
            return;
          }
          state.createStats[id] = next;
          renderStatsEditor();
        });
      });
    });

    const total = Object.values(state.createStats).reduce((a, b) => a + b, 0);
    const totalEl = $('#stat-total');
    totalEl.textContent = `합계 ${total}`;
    totalEl.classList.toggle('over', total > 75);
  }

  function renderJoinClassSelect() {
    const sel = $('#join-class');
    sel.innerHTML = state.classes.map((c) => `<option value="${c.id}">${c.icon} ${esc(c.name)}</option>`).join('');
  }

  function renderDiceTray() {
    const tray = $('#dice-tray');
    if (!tray) return;
    tray.innerHTML = `
      <button class="die-btn die-2d10" id="btn-roll-2d10" type="button" aria-label="2d10 주사위 굴리기">
        <span class="die-pair">
          <span class="die-shape">${dieSvg(20)}</span>
          <span class="die-plus">+</span>
          <span class="die-shape">${dieSvg(20)}</span>
        </span>
        <span class="die-2d10-copy">
          <strong>2d10 자유 굴리기</strong>
          <em>20면체 × 2 · 합 2~20 (10+10 대성공)</em>
        </span>
      </button>`;
  }

  function renderDiceStatSelect() {    const sel = $('#dice-stat');
    if (!sel) return;
    const prev = sel.value;
    const room = state.room;
    let mods = null;
    if (room) {
      const me = room.players.find((p) => p.id === state.me.playerId);
      if (me) mods = me.mods;
    }
    sel.innerHTML =
      '<option value="">보정 없음</option>' +
      state.stats
        .map((s) => {
          const m = mods ? ` (${fmtMod(mods[s.id])})` : '';
          return `<option value="${s.id}">${s.id} ${s.ko}${m}</option>`;
        })
        .join('');
    if (prev && $$('option', sel).some((o) => o.value === prev)) sel.value = prev;
  }

  function switchLobbyPane(pane) {
    $$('.lobby-tab').forEach((t) => {
      const on = t.dataset.pane === pane;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    $$('.lobby-pane').forEach((p) => p.classList.toggle('is-active', p.id === `form-${pane}`));
  }

  function showFormError(which, msg) {
    const el = $(`#${which}-error`);
    if (el) el.textContent = msg || '';
  }

  function wireHome() {
    $$('.lobby-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchLobbyPane(tab.dataset.pane));
    });

    $$('#create-theme .seg').forEach((seg) => {
      seg.addEventListener('click', () => {
        $$('#create-theme .seg').forEach((s) => {
          s.classList.remove('is-active');
          s.setAttribute('aria-checked', 'false');
        });
        seg.classList.add('is-active');
        seg.setAttribute('aria-checked', 'true');
        const mode = seg.dataset.theme;
        const nameInput = $('#create-room-name');
        const hintInput = $('#create-hint');
        if (mode === 'party') {
          nameInput.placeholder = '비워두면 파티 컨셉에 맞춰 AI 작명';
          hintInput.placeholder = '친구들과 맞춘 직업·특기만 적고 비워둬도 OK! 모인 파티 구성을 보고 AI가 세계관과 장르를 직접 판단합니다.';
        } else if (mode === 'sandbox') {
          nameInput.placeholder = '비워두면 랜덤 장르에 맞춰 AI 작명';
          hintInput.placeholder = '아무것도 적지 않아도 매 판마다 코미디·추리·경영·드라마·SF·모험 중 새로운 장르로 시작합니다.';
        } else if (mode === 'comedy') {
          nameInput.placeholder = '예: 매출 1위 쟁탈전 (비워도 AI 작명)';
          hintInput.placeholder = '유쾌한 일상·시트콤·경영 소동극 힌트를 적거나 비워두면 바로 시작합니다.';
        } else if (mode === 'mystery') {
          nameInput.placeholder = '예: 오후 3시의 사라진 서류가방 (비워도 AI 작명)';
          hintInput.placeholder = '초자연 없는 현실 추리·범죄·첩보 작전극 힌트를 적거나 비워두세요.';
        } else if (mode === 'fantasy') {
          nameInput.placeholder = '예: 황금 나침반 길드의 의뢰 (비워도 AI 작명)';
          hintInput.placeholder = '판타지·모험 도입 힌트를 적거나 비워두면 파티 구성에 맞춰 시작합니다.';
        } else if (mode === 'scifi') {
          nameInput.placeholder = '예: 궤도 정거장 7호의 구조 신호 (비워도 AI 작명)';
          hintInput.placeholder = 'SF·우주·시간 여행·서바이벌 힌트를 적거나 비워두면 자동으로 열어줍니다.';
        } else {
          nameInput.placeholder = '예: 3호선 막차의 승객';
          hintInput.placeholder = '현대 오컬트·미스터리 공포 도입 힌트를 적거나 비워두면 기본 오프닝으로 시작합니다.';
        }
      });
    });

    $$('#hint-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const hint = $('#create-hint');
        hint.value = chip.dataset.hint || '';
        if (!chip.dataset.hint) {
          $('#create-room-name').value = '';
          const curTheme = ($('#create-theme .seg.is-active') || {}).dataset;
          if (!curTheme || (curTheme.theme !== 'party' && curTheme.theme !== 'sandbox')) {
            const pt = $('#create-theme .seg[data-theme="party"]');
            if (pt) pt.click();
          }
        }
        hint.focus();
      });
    });

    $('#join-code').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
    });

    $('#form-create').addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError('create', '');
      const playerName = $('#create-char-name').value.trim();
      const customClass = ($('#create-custom-class') && $('#create-custom-class').value.trim()) || '';
      if (!playerName) return showFormError('create', '이름을 적어 주세요.');
      if (!customClass) return showFormError('create', '직업이나 역할을 자유롭게 적어 주세요.');
      const btn = $('#btn-create');
      btn.disabled = true;
      btn.textContent = '사건 파일 만드는 중…';
      const themeBtn = $('#create-theme .seg.is-active');
      const res = await emitAck('lobby:create', {
        roomName: $('#create-room-name').value.trim(),
        theme: themeBtn ? themeBtn.dataset.theme : 'sandbox',
        hint: $('#create-hint').value.trim(),
        playerName,
        customClass,
        stats: state.createStats,
        specialty: $('#create-specialty').value.trim(),
        apiKey: $('#create-key').value.trim(),
      });
      btn.disabled = false;
      btn.textContent = '사건 파일 열기';
      if (!res || !res.ok) return showFormError('create', (res && res.error) || '방을 만들지 못했습니다.');
      state.me = { code: res.code, playerId: res.playerId, token: res.token };
      writeSession(res.code, playerName);
      enterRoom(res.state);
    });

    $('#form-join').addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError('join', '');
      const code = $('#join-code').value.trim();
      const playerName = $('#join-char-name').value.trim();
      const customClass = ($('#join-custom-class') && $('#join-custom-class').value.trim()) || '';
      const specialty = ($('#join-specialty') && $('#join-specialty').value.trim()) || '';
      if (code.length !== 6) return showFormError('join', '6자리 참가 코드를 확인해 주세요.');
      if (!playerName) return showFormError('join', '이름을 적어 주세요.');
      if (!customClass) return showFormError('join', '직업이나 역할을 자유롭게 적어 주세요.');
      const btn = $('#btn-join');
      btn.disabled = true;
      btn.textContent = '합류하는 중…';
      const res = await emitAck('room:join', {
        code,
        playerName,
        customClass,
        specialty,
      });
      btn.disabled = false;
      btn.textContent = '합류하기';
      if (!res || !res.ok) return showFormError('join', (res && res.error) || '입장하지 못했습니다.');
      state.me = { code: res.code, playerId: res.playerId, token: res.token };
      writeSession(res.code, playerName);
      enterRoom(res.state);
    });
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }
  function writeSession(code, name) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ ...state.me, name, at: Date.now() }));
    } catch {
      /* ignore */
    }
  }

  // ───────────────────────── 방 입장/이탈 ─────────────────────────

  function enterRoom(roomState) {
    if (!roomState) return;
    state.room = roomState;
    state.view = 'room';
    state.tab = 'case';
    state.lastLogId = null;
    state.lastCaseId = null;
    state.lastActionId = null;
    state.lastChatId = null;
    state.chatSeen = (roomState.chat || []).length;
    state.seenLogIds = new Set((roomState.log || []).map((e) => e.id).filter(Boolean));
    state.freshLogIds = new Set();
    const meInit = (roomState.players || []).find((p) => p.id === state.me.playerId);
    state.lastMyZone = meInit ? meInit.zone : null;
    document.body.dataset.view = 'room';
    $('#view-home').hidden = true;
    $('#view-room').hidden = false;
    history.replaceState({ code: roomState.code }, '', `/room/${roomState.code}`);
    applyTab();
    renderRoom();
    scrollPanelToBottom('#case-stream', false);
    scrollPanelToBottom('#action-stream', false);
    scrollPanelToBottom('#chat-stream', false);
    if (!('ontouchstart' in window)) setTimeout(() => $('#composer-input').focus(), 150);
  }

  function goHome() {
    state.room = null;
    state.me = { code: null, playerId: null, token: null };
    state.seenLogIds = new Set();
    state.freshLogIds = new Set();
    state.lastMyZone = null;
    state.view = 'home';
    document.body.dataset.view = 'home';
    document.body.dataset.world = 'normal';
    document.body.dataset.mood = 'calm';
    if (window.MidnightBGM) window.MidnightBGM.stop();
    $('#view-room').hidden = true;
    $('#view-home').hidden = false;
    history.replaceState({}, '', '/');
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }

  async function leaveRoom() {
    if (!state.me.code) return;
    const ok = window.confirm('이 사건에서 나갈까요? 자리는 사라지고, 방장이면 다음 사람에게 넘어갑니다.');
    if (!ok) return;
    await emitAck('room:leave', {});
    goHome();
  }

  // ───────────────────────── 방 렌더 ─────────────────────────

  function renderRoom() {
    const room = state.room;
    if (!room || state.view !== 'room') return;

    $('#room-name').textContent = room.name;
    const themeTag = $('#room-theme');
    themeTag.textContent =
      room.theme === 'sandbox' && room.storySeed && room.storySeed.label
        ? `${room.themeLabel} · ${room.storySeed.label}`
        : room.themeLabel;
    themeTag.title =
      room.theme === 'party' && room.storyMemory && room.storyMemory.world
        ? room.storyMemory.world
        : '';
    $('#room-code').textContent = room.code;
    $('#room-phase').textContent = room.phase === 'playing' ? `장면 ${room.turn}` : '대기 중';
    $('#party-count').textContent = `${room.players.length}/${room.maxPlayers}`;
    const caseCount = $('#case-count');
    if (caseCount) caseCount.textContent = `장면 ${room.turn}`;

    const startBtn = $('#btn-start');
    startBtn.hidden = room.phase === 'playing';

    const scene = $('#scene-banner');
    if (room.phase !== 'lobby' && ((room.scene && room.scene.title) || room.illustration)) {
      scene.hidden = false;
      $('#scene-title').textContent = (room.scene && room.scene.title) || room.name || '진행 중';
      const sumEl = $('#scene-summary');
      if (sumEl) sumEl.textContent = (room.scene && room.scene.summary) || '';
      const loc = $('#scene-loc');
      if (loc) {
        const meNow = (room.players || []).find((p) => p.id === state.me.playerId);
        const myZ = meNow ? (room.zones || []).find((z) => z.id === meNow.zone) : null;
        const locName = (room.scene && room.scene.location) || (myZ ? myZ.name : '');
        loc.textContent = locName;
        loc.hidden = !locName;
      }
    } else {
      scene.hidden = true;
    }

    processNewLogEffects(room);

    renderParty(room);
    renderDoom(room);
    renderClues(room);
    renderMemory(room);
    renderVote(room);
    renderMap(room);
    renderStoryIllustration(room);
    maybeShowEnding(room);
    renderCase(room);
    renderAction(room);
    renderChat(room);
    renderChecks(room);
    renderActionChecks(room);
    renderSuggestions(room);
    renderKeyLine(room);
    renderDiceStatSelect();
    renderComposerState(room);
    updateTabBadges(room);
    state.freshLogIds = new Set();
  }

  function processNewLogEffects(room) {
    const fresh = new Set();
    const list = room.log || [];
    const newEntries = [];
    for (const e of list) {
      if (!e || !e.id) continue;
      if (!state.seenLogIds.has(e.id)) {
        state.seenLogIds.add(e.id);
        fresh.add(e.id);
        newEntries.push(e);
      }
    }
    state.freshLogIds = fresh;
    if (!newEntries.length) return;
    // 너무 많은 로그가 한 번에 들어온 경우(재접속 직후 등)는 마지막 3건만 연출
    const slice = newEntries.slice(-3);
    for (const e of slice) {
      if (e.type === 'action' && e.kind !== 'say') FX.playAction(e);
      else if (e.type === 'system') FX.playSystem(e);
      else if (e.type === 'dice') FX.playDice(e);
    }
  }

  function renderParty(room) {
    const list = $('#party-list');
    list.innerHTML = room.players
      .map((p) => {
        const hpPct = Math.max(0, Math.min(100, Math.round((p.hp.cur / Math.max(1, p.hp.max)) * 100)));
        const sanPct = Math.max(0, Math.min(100, Math.round((p.san.cur / Math.max(1, p.san.max)) * 100)));
        const hpClass = hpPct <= 30 ? 'low' : hpPct >= 90 ? 'high' : '';
        const tags = [];
        for (const it of p.items || []) tags.push(`<span class="item-tag">${esc(it)}</span>`);
        if (p.boon > 0) tags.push(`<span class="boon-tag">합류 보정 +${p.boon}</span>`);
        return `
          <div class="party-card${p.id === state.me.playerId ? ' is-me' : ''}${p.connected ? '' : ' offline'}${p.hp.cur === 0 ? ' down' : ''}">
            <div class="pc-head">
              <span class="pc-icon">${spriteSvg(p.classId)}</span>
              <div style="min-width:0;flex:1">
                <div class="pc-name">${esc(p.name)}${p.isHost ? '<span class="host-tag" title="방장">방장</span>' : ''}${p.connected ? '' : '<span class="pc-cls">오프라인</span>'}${p.afk ? '<span class="afk-tag">자리비움</span>' : ''}</div>
                <div class="pc-sub">${esc(p.className)}</div>
              </div>
            </div>
            <div class="bar-row">
              <span class="bar-tag">체력</span>
              <span class="bar"><i class="hp-fill ${hpClass}" style="width:${hpPct}%"></i></span>
              <span class="bar-num">${p.hp.cur}/${p.hp.max}</span>
            </div>
            <div class="bar-row">
              <span class="bar-tag">${room.theme === 'occult' ? '이성' : '멘탈'}</span>
              <span class="bar"><i class="san-fill ${sanPct <= 30 ? 'low' : ''}" style="width:${sanPct}%"></i></span>
              <span class="bar-num">${p.san.cur}/${p.san.max}</span>
            </div>
            <div class="pc-stats">
              ${state.stats.map((s) => `<div class="pc-stat" title="${esc(s.ko)} ${p.stats ? p.stats[s.id] : ''}">${esc(s.ko)}<b>${fmtMod(p.mods[s.id])}</b></div>`).join('')}
            </div>
            ${p.status.length ? `<div class="pc-status">${p.status.map((s) => `<span class="st">${esc(s)}</span>`).join('')}</div>` : ''}
            ${tags.length ? `<div class="pc-tags">${tags.join('')}</div>` : ''}
          </div>`;
      })
      .join('');

    if (!room.players.length) list.innerHTML = '<p class="check-empty">아직 조사자가 없다.</p>';
  }

  function doomLabel(doom, theme) {
    if (theme === 'occult') {
      if (doom >= 90) return '파멸 직전 — 세계가 당신을 알아본다';
      if (doom >= 75) return '임박 — 규칙이 무너지고 있다';
      if (doom >= 50) return '침식 — 대가가 몸에 새겨진다';
      if (doom >= 25) return '균열 — 일상이 벌어지기 시작했다';
      return '안정 — 아직 규칙이 통한다';
    }
    if (doom >= 90) return '임계 — 마지막 결단이 필요하다';
    if (doom >= 75) return '위기 — 지금이 흐름을 뒤집을 승부처';
    if (doom >= 50) return '고조 — 예상치 못한 변수가 겹친다';
    if (doom >= 25) return '긴장 — 사건이 본격적으로 굴러간다';
    return '안정 — 여유롭게 상황을 살피고 있다';
  }

  function renderDoom(room) {
    const doom = Math.max(0, Math.min(100, Number(room.doom) || 0));
    $('#doom-val').textContent = `${doom}%`;
    const fill = $('#doom-fill');
    fill.style.width = `${doom}%`;
    fill.className = `doom-fill${doom >= 75 ? ' danger' : doom >= 40 ? ' warn' : ''}`;
    const st = $('#doom-state');
    st.textContent = doomLabel(doom, room.theme);
    st.className = `doom-state${doom >= 75 ? ' danger' : doom >= 40 ? ' warn' : ''}`;
  }

  function renderClues(room) {
    const clues = room.clues || [];
    $('#clue-count').textContent = String(clues.length);
    const list = $('#clue-list');
    if (!clues.length) {
      list.innerHTML = '<p class="clue-empty">아직 확보한 단서가 없다. 조사가 진행되면 여기에 쌓인다.</p>';
      return;
    }
    list.innerHTML = clues
      .map((c) => `<div class="clue-item"><b>단서 ${String(c.id || '').replace('cl', '#')} · ${c.turn != null ? `${c.turn}장면` : ''}</b>${esc(c.text)}</div>`)
      .join('');
  }

  function renderMemory(room) {
    const box = $('#memory-box');
    const body = $('#memory-body');
    const cnt = $('#memory-count');
    if (!box || !body) return;
    const mem = room.storyMemory || {};
    const hasAny = Boolean(mem.world || mem.summary || (mem.npcs && mem.npcs.length) || (mem.threads && mem.threads.length));
    if (cnt) {
      const items = (mem.npcs ? mem.npcs.length : 0) + (mem.threads ? mem.threads.length : 0);
      cnt.textContent = hasAny ? (items ? `${items}` : '기록됨') : '대기';
    }
    if (!hasAny) {
      body.innerHTML = '<p class="clue-empty">이야기가 시작되면 AI GM이 세계관·줄거리·NPC·복선을 자동 정리합니다.</p>';
      return;
    }
    const parts = [];
    if (mem.world) parts.push(`<div class="mem-sec"><b>세계관</b><p>${esc(mem.world)}</p></div>`);
    if (mem.summary) parts.push(`<div class="mem-sec"><b>줄거리</b><p>${esc(mem.summary)}</p></div>`);
    if (mem.npcs && mem.npcs.length) {
      parts.push(`<div class="mem-sec"><b>주요 NPC</b><ul>${mem.npcs.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`);
    }
    if (mem.threads && mem.threads.length) {
      parts.push(`<div class="mem-sec"><b>목표 · 복선</b><ul>${mem.threads.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`);
    }
    body.innerHTML = parts.join('');
  }

  function renderVote(room) {
    const bar = $('#vote-bar');
    const v = room.vote;
    const headerBtn = $('#btn-vote');
    if (!v) {
      bar.hidden = true;
      if (headerBtn) {
        headerBtn.textContent = '재시작';
        headerBtn.disabled = false;
      }
      return;
    }
    bar.hidden = false;
    if (headerBtn) {
      headerBtn.textContent = '재시작 투표중';
      headerBtn.disabled = true;
    }
    const mine = v.approvals.some((a) => a.id === state.me.playerId);
    $('#vote-text').textContent = `재시작 투표 · 찬성 ${v.approvals.length} / ${v.activeCount}명 (과반수 ${v.needed} 필요)`;
    $('#vote-sub').textContent = `${v.initiatorName} 님이 열음${v.approvals.length ? ` · ${v.approvals.map((a) => a.name).join(', ')}` : ''}`;
    const yes = $('#vote-yes');
    const no = $('#vote-no');
    const cancel = $('#vote-cancel');
    yes.hidden = false;
    yes.disabled = mine;
    yes.textContent = mine ? '찬성함' : '찬성';
    no.hidden = !mine;
    const isHost = room.hostId === state.me.playerId;
    cancel.hidden = !(v.initiatorId === state.me.playerId || isHost);
  }

  function statKo(id) {
    const s = state.stats.find((x) => x.id === id);
    return s ? s.ko : id;
  }

  function renderActionChecks(room) {
    const box = $('#action-checks');
    const open = (room.checks || []).filter((c) => !c.resolved);
    if (!open.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const me = room.players.find((p) => p.id === state.me.playerId) || null;
    const autoOn = room.autoGm !== false;
    const guideText = autoOn
      ? '클릭 시 판정 후 바로 다음 장면 진행 · 다른 행동을 하려면 아래 입력창에 직접 적으세요'
      : '클릭 시 판정 주사위 굴림 · 다른 행동을 하려면 아래 입력창에 직접 적으세요';

    box.hidden = false;
    box.innerHTML =
      `<div class="ac-head">
        <span class="ac-label">GM 판정 요구 · ${open.length}건</span>
        <span class="ac-guide">${guideText}</span>
      </div>` +
      '<div class="ac-list">' +
      open
        .map((c) => {
          const statName = statKo(c.stat);
          const rawLabel = String(c.label || '').trim();
          const title = rawLabel && rawLabel !== '판정' ? rawLabel : `${statName} 판정`;
          const target = c.targetPlayerId ? room.players.find((p) => p.id === c.targetPlayerId) : null;
          const isMineTarget = Boolean(target && target.id === state.me.playerId);
          const myMod = me && me.mods && typeof me.mods[c.stat] === 'number' ? me.mods[c.stat] : null;
          const boonTxt = me && me.boon > 0 ? ' (+합류 보정 +2)' : '';
          const modTxt = myMod != null ? ` 내 보정 ${fmtMod(myMod)}${boonTxt}` : '';
          const reason = String(c.reason || '').trim();
          const showReason = Boolean(reason && reason !== title);
          return `<button class="ac-btn${isMineTarget ? ' is-mine' : ''}" data-check="${c.id}" type="button">
            <span class="ac-btn-top">
              <span class="ac-title">${UI_ICONS.dice}<span>${esc(title)}</span></span>
              ${target ? `<span class="ac-target${isMineTarget ? ' me' : ''}">${isMineTarget ? '내 차례, ' : '대상: '}${esc(target.name)}</span>` : ''}
              <span class="ac-cta">주사위 굴리기</span>
            </span>
            <span class="ac-btn-meta">
              <span class="ac-stat-pill">${esc(statName)}${esc(modTxt)} · 목표 ${c.dc} 이상 성공</span>
              ${showReason ? `<span class="ac-reason">${esc(reason)}</span>` : ''}
            </span>
          </button>`;
        })
        .join('') +
      '</div>';
    $$('.ac-btn', box).forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const res = await emitAck('check:roll', { checkId: btn.dataset.check });
        if (!res || !res.ok) {
          btn.disabled = false;
          toast((res && res.error) || '판정을 굴리지 못했습니다.', 'error');
        } else if (res.autoTriggered) {
          const gm = $('#gm-status');
          if (gm && state.room && !state.room.gm.busy) {
            gm.className = 'gm-status busy';
            gm.textContent = '판정 완료 — 곧 AI GM이 결과에 맞춰 다음 장면을 진행합니다…';
          }
        }
      });
    });
  }

  function buildDungeonGridHtml(room, { large = false, arrivedZone = null } = {}) {
    const zones = room.zones || [];
    const myZone = (room.players.find((p) => p.id === state.me.playerId) || {}).zone;
    const cols = Math.max(3, ...zones.map((z) => (Number(z.col) || 0) + 1));
    const rows = Math.max(3, ...zones.map((z) => (Number(z.row) || 0) + 1));
    const posMap = new Map();
    zones.forEach((z, idx) => {
      const col = Number.isFinite(Number(z.col)) ? Number(z.col) : idx % 3;
      const row = Number.isFinite(Number(z.row)) ? Number(z.row) : Math.floor(idx / 3);
      posMap.set(`${col},${row}`, { ...z, col, row });
    });

    const doorClass = (a, b) => {
      if (!a.discovered || !b.discovered) return 'locked';
      if (a.state === 'danger' || a.state === 'corrupted' || b.state === 'danger' || b.state === 'corrupted') {
        return 'danger';
      }
      if (a.id === myZone || b.id === myZone) return 'active';
      return 'lit';
    };

    const cells = Array.from(posMap.values())
      .map((z) => {
        const rightNb = posMap.get(`${z.col + 1},${z.row}`);
        const bottomNb = posMap.get(`${z.col},${z.row + 1}`);
        const doorsHtml =
          (rightNb ? `<i class="dnf-door right ${doorClass(z, rightNb)}" aria-hidden="true"></i>` : '') +
          (bottomNb ? `<i class="dnf-door bottom ${doorClass(z, bottomNb)}" aria-hidden="true"></i>` : '');
        const posStyle = `grid-column:${z.col + 1};grid-row:${z.row + 1}`;

        if (!z.discovered) {
          return `<div class="map-cell dnf-room fog" style="${posStyle}" aria-label="미탐색 구역" title="아직 밝혀지지 않은 구역입니다. 조사나 이동을 통해 길이 열립니다.">
            <span class="mc-fog-ico">?</span>
            <span class="mc-name">미탐색</span>
            ${doorsHtml}
          </div>`;
        }
        const here = room.players.filter((p) => p.zone === z.id);
        const isCurrent = z.id === myZone;
        const isVisited = Boolean(z.visited || isCurrent || here.length > 0);
        const isArrived = Boolean(arrivedZone && arrivedZone === z.id);
        const mark =
          z.state === 'danger'
            ? '!'
            : z.state === 'corrupted'
              ? '✕'
              : z.state === 'clue'
                ? '◆'
                : isVisited && !isCurrent
                  ? '✓'
                  : '';
        const statusTitle = { safe: '정상', clue: '단서', danger: '위험', corrupted: '오염' }[z.state] || '정상';
        return `<button class="map-cell dnf-room ${esc(z.state)}${isCurrent ? ' current' : ''}${isVisited ? ' visited' : ''}${isArrived ? ' just-arrived' : ''}" style="${posStyle}" type="button" data-zone="${z.id}" title="${esc(z.name)} (${statusTitle})${z.note ? ` — ${esc(z.note)}` : ''} · 클릭해 이동">
          ${isCurrent ? '<span class="mc-now" aria-hidden="true">현재</span>' : ''}
          ${mark ? `<span class="mc-mark">${mark}</span>` : ''}
          <span class="mc-name">${esc(z.name)}</span>
          ${large && z.note ? `<span class="mc-note">${esc(z.note)}</span>` : ''}
          <span class="map-tokens">${here
            .map((p) => `<span class="map-token${p.id === state.me.playerId ? ' me' : ''}" title="${esc(p.name)} (${esc(p.className || '')})">${spriteSvg(p.classId)}</span>`)
            .join('')}</span>
          ${doorsHtml}
        </button>`;
      })
      .join('');

    return { cols, rows, html: cells };
  }

  function wireMapClicks(grid, { closeOnMove = false } = {}) {
    $$('.map-cell[data-zone]', grid).forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!state.room || state.room.gm.busy) return;
        const res = await emitAck('zone:move', { zoneId: btn.dataset.zone });
        if (!res || !res.ok) toast((res && res.error) || '이동하지 못했습니다.', 'error');
        else if (closeOnMove) closeModal();
      });
    });
  }

  function renderMap(room) {
    const grid = $('#map-grid');
    if (!grid) return;
    const myZone = (room.players.find((p) => p.id === state.me.playerId) || {}).zone || null;
    const arrivedZone = state.lastMyZone && myZone && state.lastMyZone !== myZone ? myZone : null;
    state.lastMyZone = myZone;

    const currentZoneObj = (room.zones || []).find((z) => z.id === myZone) || null;
    const loc = $('#map-loc');
    if (loc) loc.textContent = (currentZoneObj && currentZoneObj.name) || room.scene.location || '—';
    const noteEl = $('#map-note');
    if (noteEl) {
      noteEl.textContent = currentZoneObj && currentZoneObj.note ? currentZoneObj.note : '방 클릭 시 이동';
    }

    const discoveredCount = (room.zones || []).filter((z) => z.discovered).length;
    const visitedCount = (room.zones || []).filter((z) => z.visited || z.id === myZone).length;
    const totalCount = (room.zones || []).length;
    const prog = $('#map-progress');
    if (prog) {
      prog.textContent = `${discoveredCount}/${totalCount}`;
      prog.title = `발견 ${discoveredCount}개 · 탐색 ${visitedCount}개 / 전체 ${totalCount}개`;
    }

    const phaseEl = $('#map-phase');
    const phase = room.worldPhase || 'normal';
    if (phaseEl) {
      phaseEl.textContent =
        room.theme === 'occult'
          ? phase === 'otherworld' ? '이면세계' : phase === 'eerie' ? '기이' : '현실'
          : phase === 'otherworld' ? '절정' : phase === 'eerie' ? '전개' : '일상';
      phaseEl.className = `map-phase ${phase}`;
    }
    document.body.dataset.world = phase;
    const mood = room.mood || 'calm';
    document.body.dataset.mood = mood;
    if (window.MidnightBGM) window.MidnightBGM.setMood(mood);
    if (state.lastWorld !== phase) {
      if (state.lastWorld) {
        if (phase === 'otherworld') Sound.otherworld();
        else if (phase === 'eerie') Sound.eerie();
      }
      state.lastWorld = phase;
    }
    const moodEl = $('#mood-chip');
    if (moodEl) {
      const label = { calm: 'CALM', mystery: 'MYSTERY', tense: 'TENSE', horror: 'HORROR', otherworld: 'OTHERWORLD' }[mood] || 'CALM';
      moodEl.textContent = label;
      moodEl.className = `mood-chip ${mood}`;
    }

    const built = buildDungeonGridHtml(room, { large: false, arrivedZone });
    grid.style.setProperty('--map-cols', String(built.cols));
    grid.style.setProperty('--map-rows', String(built.rows));
    grid.innerHTML = built.html;
    wireMapClicks(grid);
  }

  // ──────────────────── 메인 스토리 대표 일러스트 ────────────────────

  function buildSceneIllustrationSvg(motif, mood) {
    const palettes = {
      calm: { sky1: '#152030', sky2: '#233247', accent: '#e07a52', glow: '#5ec2b0', ink: '#0d131d', mid: '#1c2838', hi: '#d6dde8' },
      mystery: { sky1: '#121a2a', sky2: '#1f2d46', accent: '#6fa8f5', glow: '#5ec2b0', ink: '#0b1019', mid: '#1a2538', hi: '#d7e2f2' },
      tense: { sky1: '#1e161c', sky2: '#352229', accent: '#deb65c', glow: '#e06444', ink: '#120d11', mid: '#291c22', hi: '#f2e4c8' },
      horror: { sky1: '#190f13', sky2: '#2f161d', accent: '#d94832', glow: '#a93728', ink: '#0d070a', mid: '#241218', hi: '#ead6d3' },
      otherworld: { sky1: '#1a1126', sky2: '#321836', accent: '#cf4c2e', glow: '#b98df5', ink: '#0f0917', mid: '#271530', hi: '#ebe0f5' },
    };
    const p = palettes[mood] || palettes.calm;
    let scene = '';
    if (motif === 'convenience') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <rect x="30" y="34" width="380" height="128" rx="4" fill="${p.mid}" stroke="${p.glow}" stroke-opacity="0.35"/>
        <line x1="30" y1="62" x2="410" y2="62" stroke="${p.accent}" stroke-width="4" opacity="0.85"/>
        <line x1="30" y1="70" x2="410" y2="70" stroke="${p.glow}" stroke-width="2" opacity="0.7"/>
        <g opacity="0.28" stroke="${p.hi}" stroke-width="1.2">
          <line x1="125" y1="74" x2="125" y2="160"/><line x1="220" y1="74" x2="220" y2="160"/><line x1="315" y1="74" x2="315" y2="160"/>
        </g>
        <rect x="446" y="122" width="320" height="86" rx="3" fill="${p.ink}" stroke="${p.hi}" stroke-opacity="0.18"/>
        <rect x="470" y="92" width="66" height="32" rx="2" fill="${p.mid}" stroke="${p.glow}" stroke-opacity="0.5"/>
        <rect x="478" y="98" width="50" height="18" rx="1" fill="${p.glow}" opacity="0.32"/>
        <rect x="572" y="108" width="54" height="14" rx="1" fill="${p.hi}" opacity="0.75" transform="rotate(-6 599 115)"/>
        <circle cx="678" cy="78" r="36" fill="${p.accent}" opacity="0.14"/>
        <rect x="668" y="18" width="22" height="12" rx="2" fill="${p.hi}" opacity="0.65"/>
        <polygon points="656,30 702,30 742,175 616,175" fill="url(#beam)" opacity="0.45"/>
        <g stroke="${p.hi}" stroke-opacity="0.18" stroke-width="1">
          <line x1="90" y1="0" x2="65" y2="160"/><line x1="170" y1="0" x2="145" y2="160"/><line x1="270" y1="0" x2="245" y2="160"/><line x1="360" y1="0" x2="335" y2="160"/>
        </g>
        <rect x="0" y="162" width="800" height="78" fill="${p.ink}" opacity="0.62"/>
        <circle cx="242" cy="116" r="14" fill="${p.ink}" opacity="0.88"/>
        <path d="M220 162 C222 134 262 134 264 162 Z" fill="${p.ink}" opacity="0.88"/>`;
    } else if (motif === 'space') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <g fill="${p.hi}" opacity="0.65">
          <circle cx="85" cy="42" r="1.4"/><circle cx="172" cy="88" r="1"/><circle cx="248" cy="30" r="1.8"/>
          <circle cx="420" cy="54" r="1.3"/><circle cx="530" cy="36" r="1.6"/><circle cx="660" cy="72" r="1.2"/>
          <circle cx="725" cy="44" r="1.8"/><circle cx="330" cy="108" r="1.1"/><circle cx="610" cy="112" r="1"/>
        </g>
        <circle cx="545" cy="102" r="64" fill="${p.mid}" stroke="${p.glow}" stroke-opacity="0.45"/>
        <ellipse cx="545" cy="102" rx="115" ry="20" fill="none" stroke="${p.accent}" stroke-width="2" opacity="0.55" transform="rotate(-14 545 102)"/>
        <path d="M0 175 L150 132 L650 132 L800 175 L800 240 L0 240 Z" fill="${p.ink}"/>
        <rect x="190" y="148" width="420" height="54" rx="4" fill="${p.mid}" stroke="${p.glow}" stroke-opacity="0.35"/>
        <circle cx="250" cy="175" r="9" fill="${p.accent}" opacity="0.85"/>
        <rect x="280" y="164" width="160" height="8" rx="2" fill="${p.glow}" opacity="0.5"/>
        <rect x="280" y="178" width="110" height="6" rx="2" fill="${p.hi}" opacity="0.28"/>`;
    } else if (motif === 'island') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <circle cx="620" cy="72" r="34" fill="${p.accent}" opacity="0.26"/>
        <circle cx="620" cy="72" r="20" fill="${p.hi}" opacity="0.55"/>
        <path d="M0 154 Q180 144 360 156 T800 152 L800 240 L0 240 Z" fill="${p.mid}"/>
        <path d="M90 158 Q230 74 390 138 Q485 112 565 158 Z" fill="${p.ink}"/>
        <path d="M350 130 L356 84 L366 84 L372 130 Z" fill="${p.hi}" opacity="0.6"/>
        <circle cx="361" cy="84" r="24" fill="url(#beam)" opacity="0.55"/>
        <g stroke="${p.hi}" stroke-opacity="0.22" fill="none" stroke-width="1.5">
          <path d="M40 182 Q160 176 280 184 T540 182 T760 186"/>
          <path d="M90 204 Q240 198 390 206 T720 204"/>
        </g>`;
    } else if (motif === 'hospital') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <polygon points="0,0 320,86 320,164 0,240" fill="${p.mid}" opacity="0.85"/>
        <polygon points="800,0 480,86 480,164 800,240" fill="${p.mid}" opacity="0.85"/>
        <rect x="320" y="86" width="160" height="78" fill="${p.ink}" stroke="${p.glow}" stroke-opacity="0.35"/>
        <rect x="366" y="42" width="68" height="10" rx="2" fill="${p.glow}" opacity="0.72"/>
        <polygon points="360,52 440,52 490,220 310,220" fill="url(#beam)" opacity="0.35"/>
        <g stroke="${p.accent}" stroke-width="2" opacity="0.65">
          <line x1="392" y1="112" x2="408" y2="112"/><line x1="400" y1="104" x2="400" y2="120"/>
        </g>
        <line x1="320" y1="164" x2="480" y2="164" stroke="${p.hi}" stroke-opacity="0.25"/>`;
    } else if (motif === 'subway') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <rect x="44" y="48" width="712" height="128" rx="16" fill="${p.mid}" stroke="${p.hi}" stroke-opacity="0.22"/>
        <rect x="86" y="72" width="144" height="62" rx="6" fill="${p.ink}" stroke="${p.glow}" stroke-opacity="0.35"/>
        <rect x="256" y="72" width="144" height="62" rx="6" fill="${p.ink}" stroke="${p.glow}" stroke-opacity="0.35"/>
        <rect x="426" y="72" width="144" height="62" rx="6" fill="${p.ink}" stroke="${p.glow}" stroke-opacity="0.35"/>
        <rect x="596" y="72" width="118" height="62" rx="6" fill="${p.ink}" stroke="${p.accent}" stroke-opacity="0.45"/>
        <line x1="70" y1="58" x2="730" y2="58" stroke="${p.hi}" stroke-width="2" opacity="0.35"/>
        <rect x="0" y="182" width="800" height="58" fill="${p.ink}"/>
        <line x1="0" y1="192" x2="800" y2="192" stroke="${p.accent}" stroke-width="3" stroke-dasharray="18 10" opacity="0.7"/>`;
    } else if (motif === 'castle') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <circle cx="585" cy="64" r="36" fill="${p.hi}" opacity="0.16"/>
        <circle cx="585" cy="64" r="22" fill="${p.hi}" opacity="0.58"/>
        <path d="M0 198 L130 165 L205 165 L205 92 L228 92 L228 110 L255 110 L255 72 L292 42 L328 72 L328 114 L388 114 L388 86 L430 56 L472 86 L472 132 L540 132 L540 166 L800 182 L800 240 L0 240 Z" fill="${p.ink}"/>
        <rect x="285" y="88" width="14" height="24" rx="7" fill="${p.accent}" opacity="0.8"/>
        <rect x="423" y="96" width="14" height="24" rx="7" fill="${p.glow}" opacity="0.65"/>`;
    } else if (motif === 'alley') {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <rect x="0" y="22" width="210" height="218" fill="${p.ink}"/>
        <rect x="565" y="12" width="235" height="228" fill="${p.ink}"/>
        <rect x="235" y="56" width="120" height="142" fill="${p.mid}"/>
        <rect x="440" y="64" width="110" height="134" fill="${p.mid}"/>
        <circle cx="400" cy="66" r="46" fill="url(#beam)" opacity="0.65"/>
        <circle cx="400" cy="66" r="6" fill="${p.accent}" opacity="0.95"/>
        <polygon points="210,240 340,165 460,165 565,240" fill="${p.mid}" opacity="0.72"/>
        <g stroke="${p.hi}" stroke-opacity="0.22" stroke-width="1">
          <line x1="280" y1="0" x2="252" y2="210"/><line x1="360" y1="0" x2="332" y2="210"/><line x1="470" y1="0" x2="442" y2="210"/><line x1="530" y1="0" x2="502" y2="210"/>
        </g>`;
    } else {
      scene = `
        <rect x="0" y="0" width="800" height="240" fill="url(#bg)"/>
        <rect x="44" y="34" width="240" height="148" rx="4" fill="${p.mid}" stroke="${p.hi}" stroke-opacity="0.16"/>
        <g stroke="${p.hi}" stroke-opacity="0.18" stroke-width="1.5">
          <line x1="68" y1="74" x2="260" y2="74"/><line x1="68" y1="108" x2="260" y2="108"/><line x1="68" y1="142" x2="260" y2="142"/>
        </g>
        <circle cx="560" cy="96" r="66" fill="url(#beam)" opacity="0.58"/>
        <path d="M510 56 L610 56 L582 86 L538 86 Z" fill="${p.accent}" opacity="0.82"/>
        <rect x="0" y="176" width="800" height="64" fill="${p.ink}"/>
        <rect x="470" y="156" width="166" height="24" rx="2" fill="${p.hi}" opacity="0.72" transform="rotate(-2 553 168)"/>
        <circle cx="668" cy="158" r="14" fill="none" stroke="${p.accent}" stroke-width="2.5" opacity="0.8"/>`;
    }
    return `<svg viewBox="0 0 800 240" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="메인 스토리 대표 상황 일러스트">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${p.sky1}"/><stop offset="100%" stop-color="${p.sky2}"/>
        </linearGradient>
        <radialGradient id="beam" cx="50%" cy="35%" r="60%">
          <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="${p.accent}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${scene}
    </svg>`;
  }

  let illusCollapsed = false;
  try {
    illusCollapsed = localStorage.getItem('midnight.illusCollapsed') === '1';
  } catch { /* ignore */ }

  function renderStoryIllustration(room) {
    const box = $('#story-illus');
    const stage = $('#illus-stage');
    const actions = $('#illus-actions');
    const toggleBtn = $('#btn-illus-toggle');
    const refreshBtn = $('#btn-illus-refresh');
    if (!box || !stage) return;

    const il = room && room.illustration;
    if (!il || room.phase === 'lobby') {
      box.hidden = true;
      if (actions) actions.hidden = true;
      return;
    }
    box.hidden = false;
    if (actions) actions.hidden = false;
    box.classList.toggle('is-collapsed', illusCollapsed);
    if (toggleBtn) {
      toggleBtn.textContent = illusCollapsed ? '배경 켜기' : '배경 끄기';
      toggleBtn.setAttribute('aria-expanded', String(!illusCollapsed));
    }
    if (refreshBtn) {
      refreshBtn.disabled = Boolean(il.loading);
      refreshBtn.textContent = il.loading ? '그리는 중…' : '다시 그리기';
    }

    const renderKey = `${il.source}|${il.motif}|${il.mood}|${il.loading ? 1 : 0}|${il.dataUrl ? il.dataUrl.length : 0}`;
    if (stage.dataset.renderKey !== renderKey) {
      stage.dataset.renderKey = renderKey;
      const mediaHtml = il.dataUrl
        ? `<img src="${il.dataUrl}" alt="${esc(il.sceneTitle || '대표 상황 일러스트')}" />`
        : buildSceneIllustrationSvg(il.motif || 'archive', il.mood || room.mood || 'calm');
      stage.innerHTML = mediaHtml;
    }
  }

  function openIllustrationModal() {
    const room = state.room;
    const il = room && room.illustration;
    if (!il) return;
    const mediaHtml = il.dataUrl
      ? `<img src="${il.dataUrl}" alt="${esc(il.sceneTitle || '대표 상황 일러스트')}" />`
      : buildSceneIllustrationSvg(il.motif || 'archive', il.mood || room.mood || 'calm');
    openModal(
      il.sceneTitle ? `그 때 당시 상황 — ${il.sceneTitle}` : '그 때 당시 상황',
      `<div class="illus-modal-img">${mediaHtml}</div>
       <p class="illus-modal-cap">${esc(il.caption || '')}</p>`
    );
  }

  function openMapModal() {
    const room = state.room;
    if (!room) return;
    const built = buildDungeonGridHtml(room, { large: true });
    const discovered = (room.zones || []).filter((z) => z.discovered);
    const dirHtml = discovered
      .map((z) => {
        const st = { safe: '정상', clue: '단서', danger: '위험', corrupted: '오염' }[z.state] || '정상';
        const here = room.players.filter((p) => p.zone === z.id).map((p) => p.name).join(', ');
        return `<div class="map-dir-row ${esc(z.state)}">
          <span class="md-name">${esc(z.name)}</span>
          <span class="md-tag">${st}</span>
          ${here ? `<span class="md-who">${esc(here)}</span>` : ''}
          ${z.note ? `<span class="md-note">${esc(z.note)}</span>` : ''}
        </div>`;
      })
      .join('');
    openModal(
      '전체 던전 지도',
      `<div class="dnf-map-stage is-large">
        <div class="map-grid dnf-grid is-large" id="modal-map-grid" style="--map-cols:${built.cols};--map-rows:${built.rows}">${built.html}</div>
      </div>
      <div class="map-legend is-modal">
        <span><i class="lg now"></i>현재 위치</span>
        <span><i class="lg clear"></i>탐색 완료</span>
        <span><i class="lg clue"></i>단서 구역</span>
        <span><i class="lg danger"></i>위험 구역</span>
        <span><i class="lg fog"></i>미탐색</span>
      </div>
      <div class="map-dir">${dirHtml || '<p class="muted">아직 밝혀진 구역이 없습니다.</p>'}</div>`
    );
    const modalGrid = $('#modal-map-grid');
    if (modalGrid) wireMapClicks(modalGrid, { closeOnMove: true });
  }

  function entryHtml(e, isFresh = false) {
    if (e.type === 'narration') {
      return `<div class="entry narration${isFresh ? ' fx-narration-new' : ''}">
        <span class="n-kicker">${esc(e.sceneTitle || 'GM')}</span>
        <span class="n-text">${formatNarrationText(e.text)}</span>
        ${e.model ? `<span class="n-model">${esc(e.model === 'local' ? '기본 오프닝 · AI 열쇠 대기 중' : `GM · ${e.model}`)}</span>` : ''}
      </div>`;
    }
    if (e.type === 'action') {
      const fxKind = FX.classifyAction(e.text);
      return `<div class="entry action fx-kind-${fxKind.type}${e.kind === 'say' ? ' say' : ''}${isFresh ? ' fx-enter' : ''}">
        <div class="a-body">
          <div class="a-name">
            <span>${esc(e.playerName)}</span>
            <span class="a-cls">${esc(e.className || '')}</span>
            <span class="a-fx-tag ${fxKind.type}">${fxKind.badgeHtml}</span>
          </div>
          <div class="a-text">${esc(e.text)}</div>
        </div>
      </div>`;
    }
    if (e.type === 'dice') {
      const cls = e.crit ? 'crit' : e.fumble ? 'fumble' : '';
      const verdictText = e.crit
        ? '대성공'
        : e.fumble
          ? '대실패'
          : e.dc != null
            ? (e.success ? '성공' : '실패')
            : '';
      const verdict = verdictText
        ? `<span class="eq">=</span><span class="verdict ${e.crit || e.success ? 'win' : 'lose'}">${verdictText}</span>`
        : '';
      const is2d10 = Array.isArray(e.rolls) && e.rolls.length === 2;
      const statLabel = e.statKo || (e.stat ? statKo(e.stat) : '주사위');
      const totalVal = e.total != null ? e.total : e.value;
      const detailBits = [];
      if (is2d10) detailBits.push(`주사위 ${e.rolls[0]}+${e.rolls[1]}`);
      if (e.mod) detailBits.push(`보정 ${fmtMod(e.mod)}`);
      if (e.dc != null) detailBits.push(`목표 ${e.dc}`);
      const detailTip = detailBits.join(' · ');
      const metaBits = [];
      if (e.dc != null) metaBits.push(`목표 ${e.dc}`);
      if (e.label) metaBits.push(e.label);
      const metaHtml = metaBits.length ? `<span class="lbl">${esc(metaBits.join(' · '))}</span>` : '';
      return `<div class="entry dice${isFresh ? ' fx-enter' : ''}">
        <div class="dice-line ${cls}"${detailTip ? ` title="${esc(detailTip)}"` : ''}>
          <span class="who">${esc(e.playerName)}</span>
          <span class="die-tag">${esc(statLabel)}</span>
          <span class="roll">${totalVal}</span>
          ${verdict}
          ${metaHtml}
        </div>
      </div>`;
    }
    if (e.type === 'system') {
      return `<div class="entry system ${esc(e.kind || '')}${isFresh ? ' fx-enter' : ''}"><span class="s-text">${esc(e.text)}</span></div>`;
    }
    return '';
  }

  // ──────────────────── 세 창 분리: 사건 / 행동 / 채팅 ────────────────────

  // 사건창에 남는 시스템 기록(장면·단서·상태·이면세계). 메타 알림은 채팅창으로 보낸다.
  const CHAT_SYSTEM_KINDS = new Set(['open', 'join', 'leave', 'host', 'keys', 'vote', 'restart', 'boon', 'info']);

  function isCaseEntry(e) {
    if (!e) return false;
    if (e.type === 'narration') return true;
    if (e.type === 'system') return !CHAT_SYSTEM_KINDS.has(e.kind || 'info');
    return false;
  }

  function isActionEntry(e) {
    if (!e) return false;
    if (e.type === 'dice') return true;
    if (e.type === 'action') return e.kind !== 'say';
    if (e.type === 'system') {
      // 판정 결과는 dice 엔트리로 이미 한 줄 표시하므로 중복 시스템 줄은 행동창에서 제외한다.
      if (e.checkId || String(e.text || '').startsWith('판정 —')) return false;
      return e.kind === 'success' || e.kind === 'fail';
    }
    return false;
  }

  function lastNarrationIndex(log) {
    for (let i = log.length - 1; i >= 0; i -= 1) {
      if (log[i].type === 'narration') return i;
    }
    return -1;
  }

  // ① 사건창 — AI GM 서사와 사건의 상태 변화만
  function renderCase(room) {
    const stream = $('#case-stream');
    if (!stream) return;
    const nearBottom = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 90;
    const prevScroll = stream.scrollTop;

    const items = room.log.filter(isCaseEntry);

    if (!items.length) {
      stream.innerHTML = `<div class="log-empty">
        <b>아직 사건 기록이 없다.</b>
        방장이 「사건 시작」을 누르면 AI GM이 오프닝을 연다.<br>
        GM의 서사와 단서·이면세계 변화만 이 창에 쌓인다.
      </div>`;
      state.lastCaseId = null;
      return;
    }

    stream.innerHTML = items.map((e) => entryHtml(e, state.freshLogIds.has(e.id))).join('');

    const last = items[items.length - 1];
    if (nearBottom || state.lastCaseId === null) scrollPanelToBottom('#case-stream', false);
    else stream.scrollTop = prevScroll;
    state.lastCaseId = last.id;
  }

  // ② 행동창 — 이번 턴에 제출된 행동 선언과 주사위 판정 결과
  function renderAction(room) {
    const stream = $('#action-stream');
    if (!stream) return;
    const nearBottom = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 70;
    const prevScroll = stream.scrollTop;

    const boundary = lastNarrationIndex(room.log);
    const past = [];
    const current = [];
    room.log.forEach((e, i) => {
      if (!isActionEntry(e)) return;
      if (i > boundary) current.push(e);
      else past.push(e);
    });

    const hasOpenCheck = (room.checks || []).some((c) => !c.resolved);
    let html = '';
    if (!past.length && !current.length) {
      html = `<div class="log-empty small">
        <b>아직 제출된 행동이 없습니다.</b>
        아래 입력창에 캐릭터의 행동·대사를 적고 Enter를 누르면 AI GM에게 전달됩니다.<br>
        스토리와 무관한 잡담이나 작전 회의는 「파티 잡담」 창을 쓰세요.
      </div>`;
    } else {
      html = past.map((e) => entryHtml(e, false)).join('');
      html += `<div class="turn-divider"><span>이번 턴${current.length ? ` · ${current.length}건` : ''}</span></div>`;
      html += current.length
        ? current.map((e) => entryHtml(e, state.freshLogIds.has(e.id))).join('')
        : `<p class="stream-empty">${
            hasOpenCheck
              ? '이번 턴 대기 중 — 아래 붉은 「GM 판정 요구」 버튼을 눌러 주사위를 굴리거나, 다른 행동을 직접 입력하세요.'
              : '이번 턴 대기 중 — 아래 입력창에 캐릭터의 행동·대사를 적거나 추천 행동을 눌러 진행하세요.'
          }</p>`;
    }
    stream.innerHTML = html;

    const last = current.length ? current[current.length - 1] : null;
    const marker = last ? last.id : `turn${room.turn}`;
    if (nearBottom || state.lastActionId !== marker) scrollPanelToBottom('#action-stream', false);
    else stream.scrollTop = prevScroll;
    state.lastActionId = marker;

    renderTurnBar(room, room.log.slice(boundary + 1));
  }

  function renderTurnBar(room, turnLog) {
    const bar = $('#turn-bar');
    if (!bar) return;
    const submitted = new Set(
      (turnLog || [])
        .filter((e) => (e.type === 'action' && e.kind !== 'say') || (e.type === 'dice' && e.checkId))
        .map((e) => e.playerId)
    );
    const count = $('#action-count');

    if (room.phase === 'ended') {
      if (count) count.textContent = '';
      bar.innerHTML = '<span class="tb-hint">사건이 종결되었다. 「재시작」 투표로 새 사건을 열 수 있다.</span>';
      return;
    }

    const active = room.players.filter((p) => p.connected && !p.afk);
    if (room.phase === 'lobby') {
      if (count) count.textContent = '';
      bar.innerHTML = `<span class="tb-hint">「사건 시작」을 누르면 AI GM이 오프닝을 연다. 오프닝 전에도 행동을 적어 둘 수 있다.</span>`;
      return;
    }
    if (!active.length) {
      if (count) count.textContent = '';
      bar.innerHTML = '<span class="tb-hint">지금 활동 중인 조사자가 없다.</span>';
      return;
    }
    const doneCount = active.filter((p) => submitted.has(p.id)).length;
    if (count) count.textContent = doneCount ? `${doneCount}명 제출` : '';
    bar.innerHTML =
      `<span class="tb-label">제출 ${doneCount}/${active.length}</span>` +
      active
        .map(
          (p) =>
            `<span class="turn-chip${submitted.has(p.id) ? ' done' : ''}">${submitted.has(p.id) ? '✓' : '○'} ${esc(p.name)}</span>`
        )
        .join('');
  }

  function chatMsgHtml(m) {
    const mine = m.playerId === state.me.playerId;
    return `<div class="chat-msg${mine ? ' is-me' : ''}">
      <div class="cm-top"><span class="cm-name">${esc(m.name)}</span><span class="cm-time">${hhmm(m.t)}</span></div>
      <div class="cm-text">${esc(m.text)}</div>
    </div>`;
  }

  // ③ 채팅창 — 파티 잡담/OOC + 초대·입장 같은 메타 알림
  function renderChat(room) {
    const stream = $('#chat-stream');
    if (!stream) return;
    const nearBottom = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 70;
    const prevScroll = stream.scrollTop;

    const meta = room.log
      .filter((e) => e.type === 'system' && CHAT_SYSTEM_KINDS.has(e.kind || 'info'))
      .map((e) => ({ t: e.t, html: `<div class="chat-sys">${esc(e.text)}</div>` }));
    const msgs = (room.chat || []).map((m) => ({ t: m.t, html: chatMsgHtml(m) }));
    const items = meta.concat(msgs).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-200);

    $('#chat-count').textContent = String((room.chat || []).length);

    if (!items.length) {
      stream.innerHTML = `<div class="log-empty small">
        <b>파티 잡담 · 작전 회의 (OOC)</b>
        여기에 적은 대화는 AI GM에게 전달되지 않고 스토리에도 영향을 주지 않습니다. 친구들과 편하게 상의하세요.
      </div>`;
      state.lastChatId = null;
      return;
    }

    stream.innerHTML = items.map((i) => i.html).join('');
    const last = items[items.length - 1];
    const marker = `${last.t}|${last.html.length}`;
    if (nearBottom || state.lastChatId !== marker) scrollPanelToBottom('#chat-stream', false);
    else stream.scrollTop = prevScroll;
    state.lastChatId = marker;
  }

  function scrollPanelToBottom(sel, smooth) {
    const el = $(sel);
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  function renderChecks(room) {
    const box = $('#check-list');
    if (!box) return;
    if (!room.checks || !room.checks.length) {
      box.innerHTML = '<p class="check-empty">GM이 주사위 판정을 요구하면 여기에 표시됩니다. (행동창 위쪽 판정 버튼과 동일)</p>';
      return;
    }
    const me = room.players.find((p) => p.id === state.me.playerId) || null;
    box.innerHTML = room.checks
      .map((c) => {
        const statName = statKo(c.stat);
        const target = c.targetPlayerId ? room.players.find((p) => p.id === c.targetPlayerId) : null;
        const done = c.resolved;
        const myMod = me && me.mods && typeof me.mods[c.stat] === 'number' ? me.mods[c.stat] : null;
        const modTxt = myMod != null ? ` (${fmtMod(myMod)})` : '';
        const verdictTxt = done
          ? done.crit
            ? '= 대성공'
            : done.fumble
              ? '= 대실패'
              : done.success
                ? '= 성공'
                : '= 실패'
          : '';
        return `<div class="check-card${done ? ' done' : ''}">
          <div class="check-top">
            <span class="check-stat">${esc(statName)}</span>
            <span class="check-dc">목표 ${c.dc}</span>
            ${target ? `<span class="check-target">대상: ${esc(target.name)}</span>` : ''}
          </div>
          <div class="check-label">${esc(c.label)}</div>
          ${c.reason && c.reason !== c.label ? `<div class="check-reason">${esc(c.reason)}</div>` : ''}
          ${
            done
              ? `<div class="check-result ${done.success ? 'win' : 'lose'}">${esc(done.playerName)} · ${esc(statName)} ${done.total} ${verdictTxt}</div>`
              : `<button class="btn btn-ghost btn-sm check-btn" data-check="${c.id}">🎲 ${esc(statName)} 판정 굴리기${esc(modTxt)}</button>`
          }
        </div>`;
      })
      .join('');

    $$('.check-btn', box).forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const res = await emitAck('check:roll', { checkId: btn.dataset.check });
        if (!res || !res.ok) {
          btn.disabled = false;
          toast((res && res.error) || '판정을 굴리지 못했습니다.', 'error');
        }
      });
    });
  }

  function renderSuggestions(room) {
    const box = $('#suggestions');
    if (!room.suggestions || !room.suggestions.length) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML =
      '<span class="sug-label" title="클릭하면 위 입력창에 자동으로 채워집니다. 수정해서 보낼 수도 있습니다.">추천 행동 (클릭해 입력)</span>' +
      room.suggestions
        .map((s) => `<button type="button" class="sug" title="클릭하면 위 입력창에 채워집니다 (수정 후 Enter로 제출)">${esc(s)}</button>`)
        .join('');
    $$('.sug', box).forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = $('#composer-input');
        input.value = btn.textContent;
        input.style.height = 'auto';
        input.style.height = `${Math.min(120, input.scrollHeight)}px`;
        input.focus();
      });
    });
  }

  function renderKeyLine(room) {
    const el = $('#key-line');
    if (!el) return;
    const link = $('.key-sub .mini-link');
    if (link) link.hidden = Boolean(room.key.server);
    if (room.key.server) {
      el.className = 'key-line ok';
      el.textContent = '서버 공용 키 사용 중 — 따로 넣을 필요 없음';
    } else if (room.key.room) {
      el.className = 'key-line ok';
      el.textContent = '이 방 전용 키 연결됨 (서버 메모리에만 보관)';
    } else {
      el.className = 'key-line warn';
      el.textContent = '열쇠 없음 — 주사위·기록은 되지만 AI GM은 방장 키가 필요하다.';
    }
  }

  function renderComposerState(room) {
    const gm = $('#gm-status');
    const btn = $('#btn-gm');
    const autoOn = room.autoGm !== false;
    const autoBtn = $('#btn-auto-gm');
    if (autoBtn) {
      autoBtn.classList.toggle('is-on', autoOn);
      autoBtn.setAttribute('aria-pressed', String(autoOn));
      autoBtn.innerHTML = autoOn ? `${UI_ICONS.bolt}<span>자동 진행 켜짐</span>` : '<span>자동 진행 꺼짐</span>';
      autoBtn.title = autoOn
        ? '전원 행동 제출 또는 판정 완료 시 AI GM이 자동 진행합니다 (클릭해 수동 전환)'
        : 'AI GM 진행 버튼을 직접 눌러 진행합니다 (클릭해 자동 전환)';
    }

    const openChecks = (room.checks || []).filter((c) => !c.resolved);
    const input = $('#composer-input');
    if (input) {
      if (openChecks.length > 0 && room.phase === 'playing') {
        input.placeholder =
          '위 판정을 건너뛰고 다른 행동·대사를 하려면 여기에 직접 입력하세요 (Enter 제출 · Shift+Enter 줄바꿈)';
      } else if (autoOn && room.key.available && room.phase === 'playing') {
        input.placeholder =
          (room.activeCount || 1) <= 1
            ? '캐릭터가 할 행동이나 대사를 입력하고 Enter를 누르면 AI GM이 바로 다음 장면을 진행합니다 (Shift+Enter 줄바꿈)'
            : '캐릭터의 행동·대사를 입력하세요 · 전원 제출 시 AI GM 자동 진행 (Enter 제출 · Shift+Enter 줄바꿈)';
      } else {
        input.placeholder = '캐릭터가 할 행동이나 대사를 적어 주세요 (Enter 행동 제출 · Shift+Enter 줄바꿈)';
      }
    }

    const allChecksResolved = Boolean(room.checks && room.checks.length > 0 && openChecks.length === 0);
    if (room.gm.busy) {
      gm.className = 'gm-status busy';
      gm.textContent = 'AI GM이 장면을 쓰고 있다…';
      btn.disabled = true;
      btn.textContent = '장면 쓰는 중…';
    } else if (room.gm.autoPending) {
      gm.className = 'gm-status busy';
      gm.textContent = room.gm.lastError
        ? '응답 지연으로 곧 AI GM을 자동으로 한 번 더 시도합니다…'
        : allChecksResolved
          ? '판정 완료 — 곧 AI GM이 결과에 맞춰 다음 장면을 진행합니다…'
          : '행동 접수 완료 — 곧 AI GM이 다음 장면을 진행합니다…';
      btn.disabled = false;
      btn.textContent = '지금 바로 진행';
    } else if (room.gm.lastError && room.phase === 'playing') {
      gm.className = 'gm-status err';
      const detail = room.gm.lastErrorMsg || 'AI GM 자동 진행이 잠시 중단되었습니다.';
      gm.textContent = `${detail} — 「AI GM 다시 시도」를 눌러 이어가세요`;
      btn.disabled = false;
      btn.textContent = 'AI GM 다시 시도';
    } else {
      gm.className = 'gm-status';
      if (!room.key.available) {
        gm.textContent = 'AI GM 열쇠 없음 · 상단 「설정」에서 Gemini API 키를 입력해 주세요';
      } else if (room.phase === 'lobby') {
        gm.textContent = '로비 대기 중 · 인원이 모이면 상단 「사건 시작」을 눌러 주세요';
      } else if (openChecks.length > 0) {
        gm.textContent = autoOn
          ? '자동 진행 켜짐 — 위 판정 버튼으로 응수하거나, 아래에 다른 행동을 적어 Enter로 진행'
          : '수동 모드 — 위 판정을 굴리거나 아래에 행동을 적은 뒤 「AI GM 진행」을 누르세요';
      } else if (allChecksResolved) {
        gm.className = 'gm-status warn';
        gm.textContent = '판정이 완료되었습니다 — 「AI GM 진행」을 누르면 이 결과로 다음 장면이 열립니다';
      } else if (autoOn) {
        gm.textContent =
          (room.activeCount || 1) <= 1
            ? '자동 진행 켜짐 — 행동이나 대사를 입력해 Enter를 누르면 AI GM이 즉시 진행'
            : '자동 진행 켜짐 — 파티원 전원 제출 시 AI GM이 자동으로 다음 장면을 진행';
      } else {
        gm.textContent = '수동 모드 — 행동을 쌓고 「AI GM 진행」을 눌러 주세요';
      }
      btn.disabled = false;
      btn.textContent = 'AI GM 진행';
    }

    const afkBtn = $('#btn-gm-afk');
    if (afkBtn) {
      const afkCount = room.players.filter((p) => p.afk && p.connected).length;
      afkBtn.hidden = afkCount === 0;
      afkBtn.innerHTML = `${UI_ICONS.skip}<span>자리비움 ${afkCount}명 제외</span>`;
      afkBtn.disabled = room.gm.busy || room.phase === 'ended';
    }

    const pending = $('#pending-badge');
    if (room.pendingCount > 0) {
      pending.hidden = false;
      pending.textContent = `전달 대기 ${room.pendingCount}`;
    } else {
      pending.hidden = true;
    }
  }

  // ───────────────────────── 방 이벤트 ─────────────────────────

  function wireRoom() {
    $('#btn-leave').addEventListener('click', leaveRoom);
    $('#btn-copy-code').addEventListener('click', copyInvite);
    $('#btn-settings').addEventListener('click', openSettings);
    $('#btn-export').addEventListener('click', exportLog);
    $('#btn-edit-char').addEventListener('click', openCharEditor);
    const mapExpBtn = $('#btn-map-expand');
    if (mapExpBtn) mapExpBtn.addEventListener('click', openMapModal);

    const illusView = $('#btn-illus-view');
    if (illusView) illusView.addEventListener('click', openIllustrationModal);
    const illusToggle = $('#btn-illus-toggle');
    if (illusToggle) {
      illusToggle.addEventListener('click', () => {
        illusCollapsed = !illusCollapsed;
        try {
          localStorage.setItem('midnight.illusCollapsed', illusCollapsed ? '1' : '0');
        } catch { /* ignore */ }
        if (state.room) renderStoryIllustration(state.room);
      });
    }
    const illusRefresh = $('#btn-illus-refresh');
    if (illusRefresh) {
      illusRefresh.addEventListener('click', async () => {
        illusRefresh.disabled = true;
        const res = await emitAck('gm:illustrate', {});
        if (!res || !res.ok) {
          illusRefresh.disabled = false;
          toast((res && res.error) || '일러스트를 다시 그리지 못했습니다.', 'error');
        } else {
          toast('현재 상황 기준으로 대표 일러스트를 갱신합니다.', 'ok');
        }
      });
    }
    $('#btn-start').addEventListener('click', async () => {
      const res = await emitAck('gm:start', {});
      if (!res || !res.ok) toast((res && res.error) || '시작하지 못했습니다.', 'error');
    });

    const roll2d10Btn = $('#btn-roll-2d10');
    if (roll2d10Btn) {
      roll2d10Btn.addEventListener('click', () => {
        const statEl = $('#dice-stat');
        rollDice(statEl ? statEl.value || null : null);
      });
    }

    const statRollBtn = $('#btn-stat-roll');
    if (statRollBtn) {
      statRollBtn.addEventListener('click', () => {
        const statEl = $('#dice-stat');
        const stat = statEl ? statEl.value || null : null;
        if (!stat) {
          toast('능력치를 먼저 고르면 보정이 붙습니다.', 'error');
          return;
        }
        rollDice(stat);
      });
    }

    const dcInput = $('#dice-dc');
    if (dcInput) {
      dcInput.addEventListener('input', (e) => {
        e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
      });
    }

    $('#btn-act').addEventListener('click', () => sendAction('action'));
    $('#btn-chat-say').addEventListener('click', sendChat);

    const autoBtn = $('#btn-auto-gm');
    if (autoBtn) {
      autoBtn.addEventListener('click', async () => {
        if (!state.room) return;
        const next = state.room.autoGm === false;
        const res = await emitAck('room:autoGm', { enabled: next });
        if (!res || !res.ok) toast((res && res.error) || '설정을 바꾸지 못했습니다.', 'error');
      });
    }

    const runGm = async (btn) => {
      if (btn) btn.disabled = true;
      const res = await emitAck('gm:run', {});
      if (!res || !res.ok) {
        if (btn) btn.disabled = false;
        toast((res && res.error) || 'GM을 진행하지 못했습니다.', 'error');
      }
    };

    $('#btn-gm').addEventListener('click', (e) => runGm(e.currentTarget));
    $('#btn-gm-afk').addEventListener('click', (e) => runGm(e.currentTarget));

    $('#btn-vote').addEventListener('click', async () => {
      const res = await emitAck('vote:start', {});
      if (!res || !res.ok) toast((res && res.error) || '투표를 열지 못했습니다.', 'error');
      else toast('재시작 투표를 열었습니다. 과반수 찬성이 필요합니다.', 'ok');
    });

    $('#vote-yes').addEventListener('click', async () => {
      const res = await emitAck('vote:cast', { approve: true });
      if (!res || !res.ok) toast((res && res.error) || '투표하지 못했습니다.', 'error');
    });
    $('#vote-no').addEventListener('click', async () => {
      const res = await emitAck('vote:cast', { approve: false });
      if (!res || !res.ok) toast((res && res.error) || '투표하지 못했습니다.', 'error');
    });
    $('#vote-cancel').addEventListener('click', async () => {
      const res = await emitAck('vote:cancel', {});
      if (!res || !res.ok) toast((res && res.error) || '취소하지 못했습니다.', 'error');
    });

    const input = $('#composer-input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendAction('action');
      }
    });
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(120, input.scrollHeight)}px`;
      pingActivity();
    });

    const chatInput = $('#chat-input');
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendChat();
      }
    });
    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = `${Math.min(90, chatInput.scrollHeight)}px`;
      pingActivity();
    });

    $$('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        applyTab();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#modal-backdrop').hidden) closeModal();
    });
  }

  function applyTab() {
    $$('.tab-btn').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
    $$('.panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === state.tab));
    if (state.room) {
      if (state.tab === 'chat') state.chatSeen = (state.room.chat || []).length;
      updateTabBadges(state.room);
    }
  }

  function updateTabBadges(room) {
    if (!room) return;
    const actionBadge = $('#tab-action-badge');
    if (actionBadge) actionBadge.hidden = !(room.pendingCount > 0 && state.tab !== 'action');
    const chatBadge = $('#tab-chat-badge');
    const unseen = (room.chat || []).length - (state.chatSeen || 0);
    if (chatBadge) chatBadge.hidden = !(unseen > 0 && state.tab !== 'chat');
  }

  async function rollDice(stat) {
    if (!state.room) return;
    const dcEl = $('#dice-dc');
    const dcRaw = dcEl ? dcEl.value : '';
    const dc = dcRaw ? Number(dcRaw) : null;
    const res = await emitAck('dice:roll', { stat: stat || null, dc });
    if (!res || !res.ok) toast((res && res.error) || '주사위를 굴리지 못했습니다.', 'error');
  }

  async function sendAction(kind) {
    const input = $('#composer-input');
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    const res = await emitAck('log:action', { text, kind });
    if (!res || !res.ok) {
      toast((res && res.error) || '기록하지 못했습니다.', 'error');
      return;
    }
    input.value = '';
    input.style.height = 'auto';
    if (res.autoTriggered) {
      const gm = $('#gm-status');
      if (gm && state.room && !state.room.gm.busy) {
        gm.className = 'gm-status busy';
        gm.textContent = '행동 접수 완료 — 곧 AI GM이 다음 장면을 진행합니다…';
      }
    }
  }

  async function sendChat() {
    const input = $('#chat-input');
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    const res = await emitAck('chat:say', { text });
    if (!res || !res.ok) {
      toast((res && res.error) || '채팅을 보내지 못했습니다.', 'error');
      return;
    }
    input.value = '';
    input.style.height = 'auto';
  }

  async function copyInvite() {
    if (!state.room) return;
    const url = `${location.origin}/room/${state.room.code}`;
    const chip = $('#btn-copy-code');
    const codeEl = $('#room-code');
    try {
      await navigator.clipboard.writeText(url);
      if (chip && codeEl) {
        chip.dataset.copied = '1';
        codeEl.textContent = '링크 복사됨';
        setTimeout(() => {
          delete chip.dataset.copied;
          if (state.room) codeEl.textContent = state.room.code;
        }, 2000);
      } else {
        toast('초대 링크를 복사했습니다.', 'ok');
      }
    } catch {
      window.prompt('아래 링크를 복사해 주세요', url);
    }
  }

  function exportLog() {
    const room = state.room;
    if (!room) return;
    const lines = [];
    lines.push(`# 자정기록 — ${room.name}`);
    lines.push('');
    lines.push(`- 테마: ${room.themeLabel}`);
    lines.push(`- 참가 코드: ${room.code}`);
    lines.push(`- 장면: ${room.turn}${room.scene.title ? ` · ${room.scene.title}` : ''}`);
    lines.push('');
    lines.push('## 파티');
    for (const p of room.players) {
      lines.push(`- ${p.name} (${p.className}) HP ${p.hp.cur}/${p.hp.max}${p.status.length ? ` · ${p.status.join(', ')}` : ''}`);
    }
    lines.push('');
    lines.push('## 기록');
    for (const e of room.log) {
      const time = hhmm(e.t);
      if (e.type === 'narration') lines.push(`\n**[${time}] GM** — ${e.sceneTitle || ''}\n\n${e.text}\n`);
      else if (e.type === 'action') lines.push(`- [${time}] **${e.playerName}**: ${e.kind === 'say' ? `"${e.text}"` : e.text}`);
      else if (e.type === 'dice') {
        const sName = e.statKo || (e.stat ? statKo(e.stat) : '주사위');
        const vTxt = e.crit ? ' = 대성공' : e.fumble ? ' = 대실패' : e.dc != null ? ` = ${e.success ? '성공' : '실패'}` : '';
        lines.push(`- [${time}] 🎲 ${e.playerName} ${sName} ${e.total != null ? e.total : e.value}${vTxt}${e.dc != null ? ` (목표 ${e.dc})` : ''}`);
      } else if (e.type === 'system') lines.push(`  - _${e.text}_`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${room.name.replace(/[\\/:*?"<>|]/g, '_')}-기록.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ───────────────────────── 모달 ─────────────────────────

  let modalCloseTimer = null;
  let lastModalOpener = null;

  function openModal(title, html) {
    if (modalCloseTimer) {
      clearTimeout(modalCloseTimer);
      modalCloseTimer = null;
    }
    lastModalOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const bd = $('#modal-backdrop');
    bd.classList.remove('is-closing');
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    bd.hidden = false;
    const first = $('#modal-body input, #modal-body select, #modal-body button');
    if (first) setTimeout(() => first.focus(), 60);
  }

  function closeModal() {
    if (window.MidnightBGM) window.MidnightBGM.clearPreview();
    const bd = $('#modal-backdrop');
    if (bd.hidden) return;
    bd.classList.add('is-closing');
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(() => {
      modalCloseTimer = null;
      bd.hidden = true;
      bd.classList.remove('is-closing');
      $('#modal-body').innerHTML = '';
      if (lastModalOpener && lastModalOpener.isConnected) lastModalOpener.focus();
      lastModalOpener = null;
    }, 150);
  }

  function wireModal() {
    $('#modal-close').addEventListener('click', closeModal);
    $('#modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('#modal-backdrop')) closeModal();
    });
  }

  function openSettings() {
    const room = state.room;
    if (!room) return;
    const isHost = room.hostId === state.me.playerId;
    const invite = `${location.origin}/room/${room.code}`;
    const keySection = room.key.server
      ? `<p class="modal-note">서버 공용 Gemini 키를 쓰고 있습니다. 이 방에서는 따로 키를 넣을 필요가 없습니다.</p>`
      : isHost
        ? `<label class="field">
             <span class="field-label">Gemini API 키 ${room.key.room ? '(연결됨 — 새 값으로 교체 가능)' : ''}</span>
             <input id="set-key" type="password" placeholder="AIza..." autocomplete="off" spellcheck="false" />
           </label>
           <p class="modal-note">키는 <b>이 방의 서버 메모리에만</b> 저장되고 참가자 화면·기록에는 전혀 표시되지 않습니다. 방이 닫히면 함께 사라집니다. 무료 발급: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></p>
           <div class="modal-actions">
             ${room.key.room ? '<button class="btn btn-ghost btn-sm" id="clear-key">키 지우기</button>' : ''}
             <button class="btn btn-primary btn-sm" id="save-key">키 저장</button>
           </div>`
        : `<p class="modal-note">방장이 Gemini 키를 넣으면 AI GM이 작동합니다. 키 값은 방장만 입력할 수 있습니다.</p>`;

    const openrouterSection = room.key.openrouterServer
      ? `<p class="modal-note">OpenRouter 보조 폴백이 서버에 연결되어 있습니다. Gemini가 안전 필터로 차단되거나 한도가 차면 자동으로 이어갑니다.</p>`
      : isHost
        ? `<details class="key-box"${room.key.openrouterRoom ? ' open' : ''}>
             <summary>
               <span>OpenRouter 보조 폴백 <em>선택 · Gemini 차단/한도 시 자동 전환</em></span>
               <span class="key-state">${room.key.openrouterRoom ? '연결됨' : '미연결'}</span>
             </summary>
             <div class="key-body">
               <label class="field">
                 <span class="field-label">OpenRouter API 키 ${room.key.openrouterRoom ? '(연결됨 — 비우고 모델만 변경 가능)' : ''}</span>
                 <input id="set-or-key" type="password" placeholder="sk-or-v1-..." autocomplete="off" spellcheck="false" />
               </label>
               <label class="field">
                 <span class="field-label">선호 모델 <em>선택, 비우면 무료 자동 라우터(openrouter/free)</em></span>
                 <input id="set-or-model" type="text" maxlength="80" value="${esc(room.key.openrouterModel || '')}" placeholder="예: openrouter/free, x-ai/grok-4.6, qwen/qwen3.8-flash" autocomplete="off" spellcheck="false" />
               </label>
               <p class="modal-note">키는 <b>이 방의 서버 메모리에만</b> 남으며 다른 참가자 화면·기록·DB에는 전혀 저장되지 않습니다. 발급: <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai/keys</a></p>
               <div class="modal-actions">
                 ${room.key.openrouterRoom ? '<button class="btn btn-ghost btn-sm" id="clear-or-key">보조 키 지우기</button>' : ''}
                 <button class="btn btn-primary btn-sm" id="save-or-key">보조 키 저장</button>
               </div>
             </div>
           </details>`
        : room.key.openrouterRoom
          ? `<p class="modal-note">방장이 OpenRouter 보조 폴백을 연결해 두었습니다. (Gemini 차단·한도 시 자동 전환)</p>`
          : '';

    const bgm = window.MidnightBGM;
    const bgmSt = bgm ? bgm.getState() : null;
    const bgmVolPct = bgmSt ? Math.round(bgmSt.volume * 100) : 42;
    const bgmMoodRows = [
      { id: 'calm', label: '평온' },
      { id: 'mystery', label: '추리' },
      { id: 'tense', label: '긴박' },
      { id: 'horror', label: '공포' },
      { id: 'otherworld', label: '이계' },
    ];
    const bgmSection = bgm
      ? `<div class="bgm-panel">
           <div class="bgm-head">
             <span class="field-label" style="margin:0">배경음악 (클래식 13곡 · 무드별 랜덤)</span>
             <div class="bgm-head-btns">
               <button type="button" class="btn btn-ghost btn-sm" id="bgm-shuffle" title="현재 무드의 다른 곡으로 랜덤 전환">다른 곡</button>
               <button type="button" class="btn btn-ghost btn-sm" id="bgm-mute-toggle">${bgmSt.muted ? 'BGM 켜기' : 'BGM 끄기'}</button>
             </div>
           </div>
           <div class="bgm-now" id="bgm-now">${bgmSt.muted ? '꺼짐' : `재생 중: <strong>${esc(bgmSt.title || '대기')}</strong>`}</div>
           ${bgmSt.hasArranged
             ? `<div class="bgm-mode-row" id="bgm-settings-mode">
                  <span class="field-label" style="margin:0;min-width:34px">음원</span>
                  <div class="bgm-mode-seg" role="radiogroup" aria-label="배경음악 음원 방식">
                    <button type="button" class="bgm-mode-btn${bgmSt.mode === 'arrange' ? ' is-active' : ''}" data-bgm-settings-mode="arrange" role="radio" aria-checked="${bgmSt.mode === 'arrange'}">클래식 어레인지</button>
                    <button type="button" class="bgm-mode-btn${bgmSt.mode === '8bit' ? ' is-active' : ''}" data-bgm-settings-mode="8bit" role="radio" aria-checked="${bgmSt.mode === '8bit'}">8비트 칩튠</button>
                  </div>
                </div>`
             : ''}
           <div class="bgm-vol-row">
             <span class="field-label" style="margin:0;min-width:34px">음량</span>
             <input id="bgm-vol" type="range" min="0" max="100" step="1" value="${bgmVolPct}" aria-label="배경음악 음량" />
             <span class="bgm-vol-val" id="bgm-vol-val">${bgmVolPct}%</span>
             <button type="button" class="bgm-chip${!bgmSt.previewMood ? ' is-active' : ''}" data-bgm-auto="1" title="장면 분위기에 맞춰 랜덤 자동 전환">장면 자동</button>
           </div>
           <div class="bgm-groups" id="bgm-preview-row">
             ${bgmMoodRows
               .map((row) => {
                 const tracks = typeof bgm.getPlaylist === 'function' ? bgm.getPlaylist(row.id) : [];
                 return `<div class="bgm-group">
                   <span class="bgm-group-lbl">${row.label}</span>
                   <div class="bgm-preview-row">
                     ${tracks
                       .map(
                         (tr) =>
                           `<button type="button" class="bgm-chip${!bgmSt.muted && bgmSt.trackId === tr.id ? ' is-active' : ''}" data-bgm-preview="${row.id}" data-bgm-track="${esc(tr.id)}" title="${esc(tr.title.replace(/\s*\(8-bit\)\s*$/i, ''))}">${esc(tr.shortLabel || tr.title)}</button>`
                       )
                       .join('')}
                   </div>
                 </div>`;
               })
               .join('')}
           </div>
         </div>`
      : '';

    openModal('방 설정', `
      <label class="field">
        <span class="field-label">초대 링크</span>
        <div style="display:flex;gap:6px">
          <input id="invite-link" type="text" readonly value="${esc(invite)}" />
          <button class="btn btn-ghost btn-sm" id="copy-invite">복사</button>
        </div>
      </label>
      <label class="field">
        <span class="field-label">참가 코드</span>
        <input type="text" readonly value="${room.code}" style="font-family:var(--mono);letter-spacing:0.3em" />
      </label>
      ${bgmSection}
      ${keySection}
      ${openrouterSection}
      <p class="modal-note">모델 폴백 순서: ${room.modelChain.map((m) => esc(m)).join(' → ')}${room.key.openrouterAvailable ? ` → OpenRouter(${esc(room.key.openrouterModel || 'openrouter/free')})` : ''}. 앞 모델이 막히거나 실패하면 자동으로 다음 모델로 이어집니다.</p>
      <p class="modal-note">${
        state.persistence === 'upstash'
          ? `이 방의 상태(기록·캐릭터·스토리 노트)는 클라우드에 자동 저장되어 서버가 잠들어도 최대 ${state.roomTtlDays}일간 이어할 수 있습니다. (방장 개인 키는 메모리에만 유지)`
          : state.persistence === 'file'
            ? `이 방의 상태는 로컬 저장소에 자동 백업되어 재시작 후에도 최대 ${state.roomTtlDays}일간 이어할 수 있습니다.`
            : '이 방의 상태는 현재 서버 메모리에만 보관됩니다.'
      }</p>
      <div class="modal-actions">
        <button class="btn btn-ghost btn-sm" id="btn-reset-layout" title="드래그로 바꾼 패널 크기를 기본값으로 되돌립니다">창 크기 초기화</button>
        <button class="btn btn-ghost" id="modal-done">닫기</button>
      </div>
    `);

    const copyBtn = $('#copy-invite');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(invite);
          toast('초대 링크를 복사했습니다.', 'ok');
        } catch {
          $('#invite-link').select();
        }
      });
    }
    const save = $('#save-key');
    if (save) {
      save.addEventListener('click', async () => {
        const key = $('#set-key').value.trim();
        if (key.length < 20) {
          toast('키가 너무 짧습니다. 발급받은 키 전체를 붙여 넣어 주세요.', 'error');
          return;
        }
        const res = await emitAck('key:set', { apiKey: key });
        if (!res || !res.ok) return toast((res && res.error) || '키를 저장하지 못했습니다.', 'error');
        $('#set-key').value = '';
        toast('AI GM 열쇠를 이 방에 연결했습니다.', 'ok');
        closeModal();
      });
    }
    const clear = $('#clear-key');
    if (clear) {
      clear.addEventListener('click', async () => {
        const res = await emitAck('key:set', { clear: true });
        if (!res || !res.ok) return toast((res && res.error) || '키를 지우지 못했습니다.', 'error');
        toast('키를 지웠습니다.', 'ok');
        closeModal();
      });
    }
    const saveOr = $('#save-or-key');
    if (saveOr) {
      saveOr.addEventListener('click', async () => {
        const key = ($('#set-or-key') && $('#set-or-key').value.trim()) || '';
        const model = ($('#set-or-model') && $('#set-or-model').value.trim()) || '';
        if (!key && !room.key.openrouterRoom) {
          toast('OpenRouter API 키를 입력해 주세요.', 'error');
          return;
        }
        const res = await emitAck('openrouter:set', { apiKey: key, model });
        if (!res || !res.ok) return toast((res && res.error) || 'OpenRouter 보조 키를 저장하지 못했습니다.', 'error');
        if ($('#set-or-key')) $('#set-or-key').value = '';
        toast('OpenRouter 보조 폴백을 이 방에 연결했습니다.', 'ok');
        closeModal();
      });
    }
    const clearOr = $('#clear-or-key');
    if (clearOr) {
      clearOr.addEventListener('click', async () => {
        const res = await emitAck('openrouter:set', { clear: true });
        if (!res || !res.ok) return toast((res && res.error) || 'OpenRouter 보조 키를 지우지 못했습니다.', 'error');
        toast('OpenRouter 보조 키를 지웠습니다.', 'ok');
        closeModal();
      });
    }
    if (bgm) {
      const paintSettingsBgm = () => {
        const st = bgm.getState();
        const pct = Math.round(st.volume * 100);
        const nowEl = $('#bgm-now');
        const btnToggle = $('#bgm-mute-toggle');
        const valEl = $('#bgm-vol-val');
        const volEl = $('#bgm-vol');
        if (nowEl) {
          nowEl.innerHTML = st.muted
            ? '꺼짐'
            : `${st.previewMood ? '미리듣기' : '재생 중'}: <strong>${esc(st.title || '대기')}</strong>`;
        }
        if (btnToggle) btnToggle.textContent = st.muted ? 'BGM 켜기' : 'BGM 끄기';
        if (valEl) valEl.textContent = `${pct}%`;
        if (volEl && document.activeElement !== volEl) volEl.value = String(pct);
        $$('[data-bgm-preview]').forEach((b) => {
          b.classList.toggle('is-active', !st.muted && st.trackId === b.dataset.bgmTrack);
        });
        const autoBtn = $('[data-bgm-auto]');
        if (autoBtn) autoBtn.classList.toggle('is-active', !st.previewMood);
        $$('[data-bgm-settings-mode]').forEach((b) => {
          const active = st.mode === b.dataset.bgmSettingsMode;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-checked', String(active));
        });
      };
      const unsubSettingsBgm = bgm.onChange(() => {
        if (!$('#bgm-now')) {
          unsubSettingsBgm();
          return;
        }
        paintSettingsBgm();
      });
      $$('[data-bgm-settings-mode]').forEach((b) => {
        b.addEventListener('click', () => {
          if (typeof bgm.setMode === 'function') bgm.setMode(b.dataset.bgmSettingsMode);
          paintSettingsBgm();
        });
      });
      const volInput = $('#bgm-vol');
      if (volInput) {
        volInput.addEventListener('input', () => {
          bgm.setVolume(Number(volInput.value) / 100);
          paintSettingsBgm();
        });
      }
      const shuffleBtn = $('#bgm-shuffle');
      if (shuffleBtn) {
        shuffleBtn.addEventListener('click', () => {
          if (typeof bgm.nextTrack === 'function') bgm.nextTrack();
          paintSettingsBgm();
        });
      }
      const muteBtn = $('#bgm-mute-toggle');
      if (muteBtn) {
        muteBtn.addEventListener('click', () => {
          bgm.toggle();
          paintSettingsBgm();
        });
      }
      $$('[data-bgm-preview]').forEach((b) => {
        b.addEventListener('click', () => {
          bgm.preview(b.dataset.bgmPreview, b.dataset.bgmTrack || null);
          paintSettingsBgm();
        });
      });
      const autoBtn = $('[data-bgm-auto]');
      if (autoBtn) {
        autoBtn.addEventListener('click', () => {
          bgm.clearPreview();
          paintSettingsBgm();
        });
      }
    }

    const resetLayoutBtn = $('#btn-reset-layout');
    if (resetLayoutBtn) {
      resetLayoutBtn.addEventListener('click', () => {
        LayoutResizer.resetAll();
        toast('모든 패널 크기를 기본값으로 되돌렸습니다.', 'ok');
      });
    }

    const done = $('#modal-done');
    if (done) done.addEventListener('click', closeModal);
  }

  function openCharEditor() {
    const room = state.room;
    if (!room) return;
    const me = room.players.find((p) => p.id === state.me.playerId);
    if (!me) return;
    const draft = { ...me.stats };
    openModal('내 조사자', `
      <label class="field">
        <span class="field-label">이름</span>
        <input id="edit-name" type="text" maxlength="14" value="${esc(me.name)}" />
      </label>
      <label class="field">
        <span class="field-label">자유 직업명 <em>(선택 — 비우면 기본 직업명 사용)</em></span>
        <input id="edit-custom-class" type="text" maxlength="16" value="${esc(me.customClass || '')}" placeholder="${esc(me.className)}" />
      </label>
      <div class="field">
        <div class="field-label-row">
          <span class="field-label">능력치 <em>합계 75 이하</em></span>
          <span class="stat-total" id="edit-total">합계 ${Object.values(draft).reduce((a, b) => a + b, 0)}</span>
        </div>
        <div class="stats-editor" id="edit-stats"></div>
      </div>
      <label class="field">
        <span class="field-label">고유 특기</span>
        <input id="edit-specialty" type="text" maxlength="90" value="${esc(me.specialty)}" />
      </label>
      <p class="modal-note">HP 최대치는 건강(CON) 수정치로 자동 계산되며, 자유 직업명은 언제든 바꿀 수 있습니다.</p>
      <div class="modal-actions">
        <button class="btn btn-primary" id="save-char">저장</button>
      </div>
    `);

    const draw = () => {
      const box = $('#edit-stats');
      box.innerHTML = state.stats
        .map((s) => {
          const v = draft[s.id];
          return `<div class="stat-row" data-stat="${s.id}">
            <span class="stat-abbr">${s.id}</span>
            <span class="stat-name">${s.ko}</span>
            <span class="stat-stepper">
              <button type="button" data-step="-1">−</button>
              <span class="stat-val">${v}</span>
              <button type="button" data-step="1">+</button>
            </span>
            <span class="stat-mod">${fmtMod(Math.floor((v - 10) / 2))}</span>
          </div>`;
        })
        .join('');
      $$('.stat-row', box).forEach((row) => {
        const id = row.dataset.stat;
        $$('button', row).forEach((b) => {
          b.addEventListener('click', () => {
            const d = Number(b.dataset.step);
            const next = Math.max(3, Math.min(20, draft[id] + d));
            const total = Object.values({ ...draft, [id]: next }).reduce((a, b2) => a + b2, 0);
            if (d > 0 && total > 75) return toast('능력치 합계는 75를 넘을 수 없습니다.', 'error');
            draft[id] = next;
            draw();
          });
        });
      });
      const total = Object.values(draft).reduce((a, b) => a + b, 0);
      $('#edit-total').textContent = `합계 ${total}`;
    };
    draw();

    $('#save-char').addEventListener('click', async () => {
      const res = await emitAck('char:update', {
        name: $('#edit-name').value.trim(),
        customClass: ($('#edit-custom-class') && $('#edit-custom-class').value.trim()) || '',
        stats: draft,
        specialty: $('#edit-specialty').value.trim(),
      });
      if (!res || !res.ok) return toast((res && res.error) || '저장하지 못했습니다.', 'error');
      toast('조사자 정보를 저장했습니다.', 'ok');
      closeModal();
    });
  }

  // ───────────────────────── 주사위 연출 ─────────────────────────

  function enqueueDice(e) {
    state.diceQueue.push(e);
    if (!state.diceBusy) runDiceQueue();
  }

  async function runDiceQueue() {
    state.diceBusy = true;
    while (state.diceQueue.length) {
      const next = state.diceQueue.shift();
      await playDice(next);
    }
    state.diceBusy = false;
  }

  // ───────────────────────── 3D 정20면체 물리 주사위 엔진 ─────────────────────────

  const ICO = (() => {
    const t = (1 + Math.sqrt(5)) / 2;
    const rawV = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ].map(([x, y, z]) => {
      const l = Math.hypot(x, y, z);
      return [x / l, y / l, z / l];
    });
    const rawF = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
    ];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const norm = (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };

    // face 0이 정면(+Z)을 보고 꼭짓점이 위(-Y)를 향하도록 기저 정렬
    const f0 = rawF[0];
    const p0 = rawV[f0[0]];
    const p1 = rawV[f0[1]];
    const p2 = rawV[f0[2]];
    const ctr0 = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
    const zAxis = norm(ctr0);
    let xAxis = norm(sub(p1, p0));
    let yAxis = norm(cross(zAxis, xAxis));
    // 캔버스에서 위쪽은 -Y: 꼭짓점 p2가 위(-Y)로 오도록 정렬
    if (dot(sub(p2, ctr0), yAxis) > 0) {
      xAxis = [-xAxis[0], -xAxis[1], -xAxis[2]];
      yAxis = [-yAxis[0], -yAxis[1], -yAxis[2]];
    }
    const verts = rawV.map((v) => [dot(v, xAxis), dot(v, yAxis), dot(v, zAxis)]);
    return { verts, faces: rawF };
  })();

  function rotPoint(v, rx, ry, rz) {
    let [x, y, z] = v;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    let y1 = y * cx - z * sx;
    let z1 = y * sx + z * cx;
    y = y1; z = z1;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    let x2 = x * cy + z * sy;
    let z2 = -x * sy + z * cy;
    x = x2; z = z2;
    const cz = Math.cos(rz), sz = Math.sin(rz);
    return [x * cz - y * sz, x * sz + y * cz, z];
  }

  function makeFaceLabels(targetVal, maxNum) {
    // 20면체 각 면에 1~10(또는 1~maxNum) 숫자를 고르게 배치, 0번 면 = 실제 굴림 결과
    const pool = [];
    for (let i = 1; i <= maxNum; i += 1) pool.push(i);
    if (maxNum <= 10) {
      for (let i = 1; i <= maxNum; i += 1) pool.push(i);
    }
    const idx = pool.indexOf(targetVal);
    if (idx !== -1) pool.splice(idx, 1);
    const out = [targetVal];
    let s = targetVal * 7 + 3;
    while (out.length < 20) {
      s = (s * 11 + 5) % Math.max(1, pool.length);
      out.push(pool.length ? pool.splice(s, 1)[0] : ((out.length % maxNum) + 1));
    }
    return out;
  }

  function bounceAltitude(p) {
    if (p < 0.36) return Math.sin((p / 0.36) * Math.PI) * 126;
    if (p < 0.64) return Math.sin(((p - 0.36) / 0.28) * Math.PI) * 54;
    if (p < 0.82) return Math.sin(((p - 0.64) / 0.18) * Math.PI) * 18;
    return 0;
  }

  function dicePalette(isLight, crit, fumble) {
    if (crit) {
      return isLight
        ? { base: [242, 206, 118], hi: [255, 246, 205], edge: 'rgba(148, 95, 10, 0.85)', ink: '#4a2e00', glow: 'rgba(217, 155, 20, 0.35)', spark: '#d97706', shadow: 'rgba(74, 46, 0, 0.24)' }
        : { base: [198, 152, 54], hi: [255, 240, 184], edge: 'rgba(255, 232, 160, 0.92)', ink: '#fffaf0', glow: 'rgba(245, 198, 86, 0.45)', spark: '#fcd34d', shadow: 'rgba(0, 0, 0, 0.56)' };
    }
    if (fumble) {
      return isLight
        ? { base: [196, 62, 54], hi: [240, 128, 118], edge: 'rgba(118, 22, 18, 0.85)', ink: '#fff5f4', glow: 'rgba(184, 41, 32, 0.3)', spark: '#dc2626', shadow: 'rgba(90, 18, 14, 0.28)' }
        : { base: [148, 34, 28], hi: [232, 86, 74], edge: 'rgba(255, 134, 120, 0.85)', ink: '#ffecea', glow: 'rgba(220, 56, 46, 0.42)', spark: '#f87171', shadow: 'rgba(0, 0, 0, 0.62)' };
    }
    return isLight
      ? { base: [56, 63, 78], hi: [112, 124, 148], edge: 'rgba(248, 245, 236, 0.65)', ink: '#fffaf0', glow: 'rgba(184, 41, 32, 0.16)', spark: '#b82920', shadow: 'rgba(24, 25, 29, 0.26)' }
      : { base: [44, 49, 62], hi: [108, 118, 142], edge: 'rgba(237, 231, 214, 0.55)', ink: '#f8f3e4', glow: 'rgba(240, 106, 94, 0.22)', spark: '#f06a5e', shadow: 'rgba(0, 0, 0, 0.58)' };
  }

  function drawIcosahedron(ctx, cx, cy, z, radius, rx, ry, rz, labels, palette, settledAmt) {
    // 1) 바닥 그림자 (높이 z에 따라 크기·투명도 변화)
    const altitudeFactor = Math.max(0.28, 1 - z / 220);
    const shX = cx + z * 0.22;
    const shY = cy + radius * 0.86 + z * 0.14;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(shX, shY, radius * (0.92 + z * 0.0022), radius * (0.34 + z * 0.0012), 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.shadow;
    ctx.globalAlpha = 0.72 * altitudeFactor;
    ctx.fill();
    ctx.restore();

    // 2) 투영 중심 (높이 z만큼 위로 띄우고 약간 확대)
    const drawY = cy - z * 0.78;
    const drawR = radius * (1 + z * 0.0018);
    const camDist = 4.6;
    const light = [-0.42, -0.62, 0.66];
    const lightLen = Math.hypot(light[0], light[1], light[2]);
    const L = [light[0] / lightLen, light[1] / lightLen, light[2] / lightLen];

    const transformed = ICO.verts.map((v) => rotPoint(v, rx, ry, rz));
    const projected = transformed.map(([vx, vy, vz]) => {
      const s = (camDist / (camDist - vz)) * drawR;
      return [cx + vx * s, drawY + vy * s, vz];
    });

    const visible = [];
    for (let i = 0; i < ICO.faces.length; i += 1) {
      const [a, b, c] = ICO.faces[i];
      const va = transformed[a], vb = transformed[b], vc = transformed[c];
      const nx = (va[0] + vb[0] + vc[0]) / 3;
      const ny = (va[1] + vb[1] + vc[1]) / 3;
      const nz = (va[2] + vb[2] + vc[2]) / 3;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const ux = nx / nLen, uy = ny / nLen, uz = nz / nLen;
      if (uz <= 0.06) continue;
      visible.push({
        idx: i,
        a, b, c,
        ux, uy, uz,
        depth: nz,
      });
    }
    visible.sort((f1, f2) => f1.depth - f2.depth);

    for (const f of visible) {
      const pa = projected[f.a], pb = projected[f.b], pc = projected[f.c];
      const ndl = Math.max(0, f.ux * L[0] + f.uy * L[1] + f.uz * L[2]);
      const shade = 0.42 + ndl * 0.58;
      const spec = Math.pow(Math.max(0, ndl), 5) * 0.35;
      const isFront = f.idx === 0 && settledAmt > 0.35;
      const frontBoost = isFront ? 0.14 * settledAmt : 0;

      const r = Math.min(255, Math.round(palette.base[0] * shade + (palette.hi[0] - palette.base[0]) * (spec + frontBoost)));
      const g = Math.min(255, Math.round(palette.base[1] * shade + (palette.hi[1] - palette.base[1]) * (spec + frontBoost)));
      const bl = Math.min(255, Math.round(palette.base[2] * shade + (palette.hi[2] - palette.base[2]) * (spec + frontBoost)));

      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.lineTo(pc[0], pc[1]);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.fill();
      ctx.lineJoin = 'round';
      ctx.lineWidth = isFront ? 1.8 : 1.15;
      ctx.strokeStyle = palette.edge;
      ctx.stroke();

      // 각 보이는 삼각형 면에 숫자 투영 (정면일수록 선명하게)
      if (f.uz > 0.32) {
        const fx = (pa[0] + pb[0] + pc[0]) / 3;
        const fy = (pa[1] + pb[1] + pc[1]) / 3;
        const alpha = isFront ? 1 : Math.min(0.85, (f.uz - 0.3) * 1.45);
        ctx.save();
        ctx.translate(fx, fy);
        // 면의 기울기에 따라 살짝 회전 + 원근 압축
        const ang = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);
        if (!isFront) {
          ctx.rotate(ang);
          ctx.scale(1, Math.max(0.42, f.uz));
        } else {
          ctx.rotate(rz * 0.35);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = palette.ink;
        ctx.font = `700 ${Math.round(drawR * (isFront ? 0.48 : 0.34))}px "Share Tech Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (isFront) {
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 10;
        }
        ctx.fillText(String(labels[f.idx]), 0, 1);
        ctx.restore();
      }
    }
  }

  function playDice(e) {
    return new Promise((resolve) => {
      const layer = $('#dice-layer');
      const pop = document.createElement('div');
      pop.className = `dice-pop dice-pop-3d${e.crit ? ' crit' : ''}${e.fumble ? ' fumble' : ''}`;
      const is2d10 = Array.isArray(e.rolls) && e.rolls.length === 2;
      const rolls = is2d10 ? e.rolls : [Number(e.value) || 1];
      const maxNum = is2d10 ? 10 : Number(e.sides) || 20;
      const statOnlyKo = e.statKo || (e.stat ? statKo(e.stat) : '');
      const rollTitle = statOnlyKo ? `${esc(statOnlyKo)} 판정` : '주사위 굴림';

      pop.innerHTML = `
        <div class="dp-rays"></div>
        <div class="dp-who"><b>${esc(e.playerName)}</b> · ${rollTitle}</div>
        <div class="dp-stage-wrap">
          <canvas class="dp-canvas" aria-hidden="true"></canvas>
          <span class="dp-stage-plus" aria-hidden="true">${is2d10 ? '+' : ''}</span>
        </div>
        <div class="dp-total"></div>
        <div class="dp-verdict"></div>
        <div class="dp-label">${esc(e.label || '')}</div>
        <div class="dp-stamp"></div>`;
      layer.appendChild(pop);

      const canvas = $('.dp-canvas', pop);
      const plusEl = $('.dp-stage-plus', pop);
      const totalEl = $('.dp-total', pop);
      const verdictEl = $('.dp-verdict', pop);
      const stampEl = $('.dp-stamp', pop);

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = is2d10 ? 460 : 320;
      const H = 220;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      const isLight = document.documentElement.dataset.theme === 'light';
      const palette = dicePalette(isLight, e.crit, e.fumble);
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const diceList = rolls.map((val, idx) => {
        const fromLeft = idx % 2 === 0;
        const targetX = is2d10 ? (fromLeft ? W * 0.30 : W * 0.70) : W * 0.50;
        const startX = is2d10 ? (fromLeft ? -36 : W + 36) : -40;
        return {
          val,
          labels: makeFaceLabels(val, maxNum),
          delay: idx * 95,
          duration: 1380 + idx * 90,
          startX,
          startY: H * 0.78 + (idx ? 10 : -4),
          targetX,
          targetY: H * 0.58,
          radius: is2d10 ? 48 : 56,
          rx0: (fromLeft ? 1 : -1) * (Math.PI * 5.2 + Math.random() * 1.4),
          ry0: (fromLeft ? 1 : -1) * (Math.PI * 4.4 + Math.random() * 1.4),
          rz0: (fromLeft ? -1 : 1) * (Math.PI * 3.1 + Math.random() * 1.1),
          bouncesHit: [false, false, false],
        };
      });

      const particles = [];
      const rings = [];

      function spawnRing(x, y, maxR, color) {
        rings.push({ x, y, r: 10, maxR, alpha: 0.75, color });
      }
      function spawnBurst(x, y, count, color) {
        for (let i = 0; i < count; i += 1) {
          const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
          const spd = 1.8 + Math.random() * 4.2;
          particles.push({
            x, y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 1.2,
            size: 2.2 + Math.random() * 2.8,
            alpha: 1,
            color,
          });
        }
      }

      let settled = false;
      let finishAt = 0;
      const tStart = performance.now();

      function showSummary() {
        if (settled) return;
        settled = true;
        if (plusEl && is2d10) plusEl.classList.add('shown');

        const statPrefix = statOnlyKo ? `${esc(statOnlyKo)} ` : '';
        const detailSub = is2d10
          ? `<span class="mod"> (${rolls[0]}+${rolls[1]}${e.mod ? ` ${fmtMod(e.mod)}` : ''})</span>`
          : e.mod
            ? `<span class="mod"> (${e.value} ${fmtMod(e.mod)})</span>`
            : '';
        totalEl.innerHTML = `${statPrefix}<b>${e.total}</b>${detailSub}`;

        let stamp = '';
        if (e.crit) {
          verdictEl.textContent = '대성공';
          verdictEl.className = 'dp-verdict win';
          stamp = '대성공';
        } else if (e.fumble) {
          verdictEl.textContent = '대실패';
          verdictEl.className = 'dp-verdict lose';
          stamp = '대실패';
        } else if (e.dc != null) {
          verdictEl.textContent = e.success ? '성공' : '실패';
          verdictEl.className = `dp-verdict ${e.success ? 'win' : 'lose'}`;
          stamp = e.success ? '성공' : '실패';
        } else {
          verdictEl.textContent = '';
          verdictEl.className = 'dp-verdict';
        }

        if (e.crit) {
          Sound.crit();
          diceList.forEach((d) => {
            spawnRing(d.targetX, d.targetY, 105, palette.spark);
            spawnBurst(d.targetX, d.targetY, 22, palette.spark);
          });
        } else if (e.fumble) {
          Sound.fumble();
          pop.classList.add('shake-hit');
          diceList.forEach((d) => {
            spawnRing(d.targetX, d.targetY, 96, palette.spark);
            spawnBurst(d.targetX, d.targetY, 16, palette.spark);
          });
        } else if (e.dc != null) {
          e.success ? Sound.success() : Sound.fail();
          if (e.success) {
            diceList.forEach((d) => spawnRing(d.targetX, d.targetY, 82, palette.spark));
          }
        }

        if (stamp) {
          stampEl.textContent = stamp;
          stampEl.className = `dp-stamp shown${e.fumble ? ' bad' : e.crit ? ' gold' : e.dc != null && !e.success ? ' bad' : ''}`;
        }
        finishAt = performance.now() + (e.crit || e.fumble ? 2000 : 1350);
      }

      function frame(now) {
        ctx.clearRect(0, 0, W, H);

        // 은은한 테이블 보드 원형 조명
        const grd = ctx.createRadialGradient(W * 0.5, H * 0.62, 10, W * 0.5, H * 0.62, W * 0.48);
        grd.addColorStop(0, palette.glow);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);

        // 충격파 링 렌더
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const rg = rings[i];
          rg.r += (rg.maxR - rg.r) * 0.14;
          rg.alpha -= 0.032;
          if (rg.alpha <= 0.01) {
            rings.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(rg.x, rg.y + 26, rg.r, rg.r * 0.38, 0, 0, Math.PI * 2);
          ctx.strokeStyle = rg.color;
          ctx.globalAlpha = rg.alpha;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        let allDone = true;
        for (const d of diceList) {
          const elapsed = reduced ? d.duration : Math.max(0, now - tStart - d.delay);
          const p = Math.min(1, elapsed / d.duration);
          if (p < 1) allDone = false;

          // 바운스 충돌 시 효과음 + 충격파
          if (!reduced) {
            if (!d.bouncesHit[0] && p >= 0.36) {
              d.bouncesHit[0] = true;
              Sound.clack(1.0);
              spawnRing(d.startX + (d.targetX - d.startX) * (1 - Math.pow(1 - 0.36, 2.4)), d.targetY + 12, 58, palette.edge);
            }
            if (!d.bouncesHit[1] && p >= 0.64) {
              d.bouncesHit[1] = true;
              Sound.clack(0.55);
              spawnRing(d.startX + (d.targetX - d.startX) * (1 - Math.pow(1 - 0.64, 2.4)), d.targetY + 8, 42, palette.edge);
            }
            if (!d.bouncesHit[2] && p >= 0.82) {
              d.bouncesHit[2] = true;
              Sound.clack(0.28);
            }
          }

          const moveEase = 1 - Math.pow(1 - p, 2.4);
          const x = d.startX + (d.targetX - d.startX) * moveEase;
          const y = d.startY + (d.targetY - d.startY) * moveEase;
          const z = reduced ? 0 : bounceAltitude(p);

          // 회전 감쇠 → 0,0,0 정면 착지 (마지막 살짝 흔들림 포함)
          const rotEase = 1 - Math.pow(1 - p, 3.1);
          const rem = 1 - rotEase;
          const wobble = p > 0.82 && p < 1 ? Math.sin((p - 0.82) * 32) * (1 - p) * 0.45 : 0;
          const rx = d.rx0 * rem + wobble;
          const ry = d.ry0 * rem + wobble * 0.7;
          const rz = d.rz0 * rem;
          const settledAmt = p > 0.78 ? (p - 0.78) / 0.22 : 0;

          drawIcosahedron(ctx, x, y, z, d.radius, rx, ry, rz, d.labels, palette, settledAmt);
        }

        // 파티클 렌더
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const pt = particles[i];
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vy += 0.14;
          pt.alpha -= 0.022;
          if (pt.alpha <= 0.01) {
            particles.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = pt.alpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (allDone && !settled) showSummary();

        if (settled && now >= finishAt) {
          pop.classList.add('out');
          setTimeout(() => {
            pop.remove();
            resolve();
          }, 300);
          return;
        }
        requestAnimationFrame(frame);
      }

      requestAnimationFrame(frame);
    });
  }

  // ───────────────────────── 패널 크기 드래그 조절 (개인 브라우저 저장) ─────────────────────────

  const LayoutResizer = (() => {
    const STORAGE_KEY = 'midnight.layout';
    const DEFAULTS = { colLeft: 320, colRight: 316, hMap: 47, hAction: 40 };
    const LABELS = {
      'col-left': '좌측 패널 너비',
      'col-right': '우측 채팅창 너비',
      'h-map': '파티 · 던전 지도 높이',
      'h-action': '사건 기록 · 행동창 높이',
    };
    let saved = {};

    function load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') saved = parsed;
        }
      } catch {
        saved = {};
      }
    }

    function persist() {
      try {
        if (Object.keys(saved).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        else localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }

    function clampNum(v, lo, hi) {
      return Math.max(lo, Math.min(hi, v));
    }

    function apply() {
      const grid = $('.room-grid');
      if (!grid) return;
      const gw = grid.clientWidth || window.innerWidth || 1280;
      const minCenter = gw <= 1220 ? 300 : 360;
      const maxColCap = Math.max(240, Math.min(520, gw - minCenter - 260));

      if (Number.isFinite(saved.colLeft)) {
        const v = Math.round(clampNum(saved.colLeft, 220, maxColCap));
        grid.style.setProperty('--col-left', `${v}px`);
      } else {
        grid.style.removeProperty('--col-left');
      }

      if (Number.isFinite(saved.colRight)) {
        const curLeft = Number.isFinite(saved.colLeft) ? saved.colLeft : DEFAULTS.colLeft;
        const maxR = Math.max(220, Math.min(520, gw - minCenter - curLeft - 48));
        const v = Math.round(clampNum(saved.colRight, 220, maxR));
        grid.style.setProperty('--col-right', `${v}px`);
      } else {
        grid.style.removeProperty('--col-right');
      }

      if (Number.isFinite(saved.hMap)) {
        const v = Math.round(clampNum(saved.hMap, 22, 72) * 10) / 10;
        grid.style.setProperty('--h-map', `${v}%`);
      } else {
        grid.style.removeProperty('--h-map');
      }

      if (Number.isFinite(saved.hAction)) {
        const v = Math.round(clampNum(saved.hAction, 24, 75) * 10) / 10;
        grid.style.setProperty('--h-action', `${v}%`);
      } else {
        grid.style.removeProperty('--h-action');
      }
    }

    function resetKey(splitKey) {
      const map = { 'col-left': 'colLeft', 'col-right': 'colRight', 'h-map': 'hMap', 'h-action': 'hAction' };
      const prop = map[splitKey];
      if (!prop) return;
      delete saved[prop];
      persist();
      apply();
    }

    function resetAll() {
      saved = {};
      persist();
      apply();
    }

    function wire() {
      load();
      apply();
      const grid = $('.room-grid');
      if (!grid) return;

      const splitters = $$('.panel-splitter[data-split]');
      splitters.forEach((el) => {
        const kind = el.dataset.split;
        const isCol = kind === 'col-left' || kind === 'col-right';

        el.addEventListener('dblclick', () => {
          resetKey(kind);
          toast(`${LABELS[kind] || '패널 크기'}를 기본값으로 되돌렸습니다.`, 'ok');
        });

        el.addEventListener('keydown', (e) => {
          const step = isCol ? 20 : 3;
          let delta = 0;
          if (isCol) {
            if (e.key === 'ArrowRight') delta = kind === 'col-left' ? step : -step;
            else if (e.key === 'ArrowLeft') delta = kind === 'col-left' ? -step : step;
          } else {
            if (e.key === 'ArrowUp') delta = step;
            else if (e.key === 'ArrowDown') delta = -step;
          }
          if (e.key === 'Home') {
            e.preventDefault();
            resetKey(kind);
            return;
          }
          if (!delta) return;
          e.preventDefault();
          if (kind === 'col-left') saved.colLeft = (Number.isFinite(saved.colLeft) ? saved.colLeft : DEFAULTS.colLeft) + delta;
          else if (kind === 'col-right') saved.colRight = (Number.isFinite(saved.colRight) ? saved.colRight : DEFAULTS.colRight) + delta;
          else if (kind === 'h-map') saved.hMap = (Number.isFinite(saved.hMap) ? saved.hMap : DEFAULTS.hMap) + delta;
          else if (kind === 'h-action') saved.hAction = (Number.isFinite(saved.hAction) ? saved.hAction : DEFAULTS.hAction) + delta;
          apply();
          persist();
        });

        el.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          el.classList.add('is-dragging');
          document.body.classList.add(isCol ? 'is-resizing-col' : 'is-resizing-row');
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }

          const startX = e.clientX;
          const startY = e.clientY;
          const leftCol = $('.room-left');
          const rightCol = $('.room-side');
          const centerCol = $('.room-center');
          const mapPanel = $('.panel-map');
          const actionPanel = $('.panel-action');

          const initColLeft = leftCol ? leftCol.getBoundingClientRect().width : DEFAULTS.colLeft;
          const initColRight = rightCol ? rightCol.getBoundingClientRect().width : DEFAULTS.colRight;
          const leftH = leftCol ? Math.max(200, leftCol.getBoundingClientRect().height) : 600;
          const centerH = centerCol ? Math.max(200, centerCol.getBoundingClientRect().height) : 600;
          const initMapPct = mapPanel ? (mapPanel.getBoundingClientRect().height / leftH) * 100 : DEFAULTS.hMap;
          const initActionPct = actionPanel ? (actionPanel.getBoundingClientRect().height / centerH) * 100 : DEFAULTS.hAction;

          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            const gw = grid.clientWidth || window.innerWidth || 1280;
            const minCenter = gw <= 1220 ? 300 : 360;
            if (kind === 'col-left') {
              const curR = rightCol ? rightCol.getBoundingClientRect().width : DEFAULTS.colRight;
              const maxL = Math.max(220, Math.min(520, gw - curR - minCenter - 48));
              saved.colLeft = Math.round(clampNum(initColLeft + dx, 220, maxL));
            } else if (kind === 'col-right') {
              const curL = leftCol ? leftCol.getBoundingClientRect().width : DEFAULTS.colLeft;
              const maxR = Math.max(220, Math.min(520, gw - curL - minCenter - 48));
              saved.colRight = Math.round(clampNum(initColRight - dx, 220, maxR));
            } else if (kind === 'h-map') {
              saved.hMap = Math.round(clampNum(initMapPct - (dy / leftH) * 100, 22, 72) * 10) / 10;
            } else if (kind === 'h-action') {
              saved.hAction = Math.round(clampNum(initActionPct - (dy / centerH) * 100, 24, 75) * 10) / 10;
            }
            apply();
          };

          const onUp = () => {
            el.classList.remove('is-dragging');
            document.body.classList.remove('is-resizing-col', 'is-resizing-row');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            persist();
          };

          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        });
      });

      window.addEventListener('resize', apply, { passive: true });
    }

    return { wire, resetAll, apply };
  })();

  function wireLayoutResizers() {
    LayoutResizer.wire();
  }

  // ───────────────────────── 테마 (다크 / 일반 모드) ─────────────────────────

  const ICON_SUN = '<svg class="theme-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const ICON_MOON = '<svg class="theme-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    const root = document.documentElement;
    if (root.dataset.theme !== next) {
      root.classList.add('theme-switching');
      root.dataset.theme = next;
      void root.offsetWidth;
      requestAnimationFrame(() => root.classList.remove('theme-switching'));
    } else {
      root.dataset.theme = next;
    }
    try {
      localStorage.setItem('midnight.theme', next);
    } catch {
      /* ignore */
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#eef0f3' : '#0f1217');
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      const toLight = next === 'dark';
      btn.innerHTML = `${toLight ? ICON_SUN : ICON_MOON}<span class="theme-lbl">${toLight ? '일반' : '다크'}</span>`;
      btn.setAttribute('aria-pressed', String(next === 'light'));
      btn.title = toLight ? '일반(라이트) 모드로 전환' : '다크 모드로 전환';
    });
  }

  function wireTheme() {
    let initial = document.documentElement.dataset.theme;
    if (initial !== 'light' && initial !== 'dark') {
      try {
        initial = localStorage.getItem('midnight.theme') === 'light' ? 'light' : 'dark';
      } catch {
        initial = 'dark';
      }
    }
    applyTheme(initial);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        applyTheme(cur === 'light' ? 'dark' : 'light');
      });
    });
  }

  // ───────────────────────── 배경음악 · 효과음 토글 ─────────────────────────

  function wireBgm() {
    const btn = $('#btn-bgm');
    const openrouterSection = room.key.openrouterServer
      ? `<p class="modal-note">OpenRouter 보조 폴백이 서버에 연결되어 있습니다. Gemini가 안전 필터로 차단되거나 한도가 차면 자동으로 이어갑니다.</p>`
      : isHost
        ? `<details class="key-box"${room.key.openrouterRoom ? ' open' : ''}>
             <summary>
               <span>OpenRouter 보조 폴백 <em>선택 · Gemini 차단/한도 시 자동 전환</em></span>
               <span class="key-state">${room.key.openrouterRoom ? '연결됨' : '미연결'}</span>
             </summary>
             <div class="key-body">
               <label class="field">
                 <span class="field-label">OpenRouter API 키 ${room.key.openrouterRoom ? '(연결됨 — 비우고 모델만 변경 가능)' : ''}</span>
                 <input id="set-or-key" type="password" placeholder="sk-or-v1-..." autocomplete="off" spellcheck="false" />
               </label>
               <label class="field">
                 <span class="field-label">선호 모델 <em>선택, 비우면 무료 자동 라우터(openrouter/free)</em></span>
                 <input id="set-or-model" type="text" maxlength="80" value="${esc(room.key.openrouterModel || '')}" placeholder="예: openrouter/free, x-ai/grok-4.6, qwen/qwen3.8-flash" autocomplete="off" spellcheck="false" />
               </label>
               <p class="modal-note">키는 <b>이 방의 서버 메모리에만</b> 남으며 다른 참가자 화면·기록·DB에는 전혀 저장되지 않습니다. 발급: <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai/keys</a></p>
               <div class="modal-actions">
                 ${room.key.openrouterRoom ? '<button class="btn btn-ghost btn-sm" id="clear-or-key">보조 키 지우기</button>' : ''}
                 <button class="btn btn-primary btn-sm" id="save-or-key">보조 키 저장</button>
               </div>
             </div>
           </details>`
        : room.key.openrouterRoom
          ? `<p class="modal-note">방장이 OpenRouter 보조 폴백을 연결해 두었습니다. (Gemini 차단·한도 시 자동 전환)</p>`
          : '';

    const bgm = window.MidnightBGM;
    if (!btn || !bgm) return;
    const popTitle = $('#bgm-pop-title');
    const popMode = $('#bgm-pop-mode');
    const popModeBtns = $$('[data-bgm-mode]');
    const popVol = $('#bgm-pop-vol');
    const popPct = $('#bgm-pop-pct');
    const popNext = $('#bgm-pop-next');

    const paint = () => {
      const st = bgm.getState();
      const pct = Math.round(st.volume * 100);
      const modeLabel = st.source === 'audio' ? '클래식 어레인지' : '8비트 클래식';
      btn.innerHTML = st.muted ? UI_ICONS.bgmOff : UI_ICONS.bgmOn;
      btn.classList.toggle('is-on', !st.muted);
      btn.classList.toggle('is-muted', st.muted);
      btn.setAttribute('aria-pressed', String(!st.muted));
      btn.title = st.muted
        ? `${modeLabel} BGM 켜기 (마우스 올려 음량·음원 조절)`
        : `BGM 끄기${st.title ? ` · ${st.title}` : ''}`;
      if (popTitle) {
        popTitle.textContent = st.muted ? '배경음악 꺼짐' : (st.title || `${modeLabel} BGM`);
        popTitle.title = st.title || '';
      }
      if (popMode) {
        popMode.hidden = !st.hasArranged;
      }
      popModeBtns.forEach((b) => {
        const active = st.mode === b.dataset.bgmMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-checked', String(active));
      });
      if (popPct) popPct.textContent = st.muted ? '음소거' : `${pct}%`;
      if (popVol && document.activeElement !== popVol) popVol.value = String(st.muted ? 0 : pct);
    };
    paint();
    bgm.onChange(paint);

    btn.addEventListener('click', () => {
      const muted = bgm.toggle();
      paint();
      const st = bgm.getState();
      const tag = st.source === 'audio' ? '클래식 어레인지' : '8비트';
      toast(
        muted
          ? '배경음악을 껐습니다.'
          : `${tag} BGM 켜짐${st.title ? ` — ${st.title}` : ''}`,
        'ok'
      );
    });

    popModeBtns.forEach((b) => {
      b.addEventListener('click', () => {
        if (typeof bgm.setMode !== 'function') return;
        const target = b.dataset.bgmMode;
        if (bgm.getState().mode === target) return;
        const st = bgm.setMode(target);
        paint();
        toast(
          st.mode === 'arrange'
            ? '클래식 어레인지 음원으로 전환했습니다.'
            : '8비트 칩튠 신스로 전환했습니다.',
          'ok'
        );
      });
    });

    if (popVol) {
      popVol.addEventListener('input', () => {
        const pct = Number(popVol.value);
        const val = pct / 100;
        if (val > 0 && bgm.muted) bgm.toggle();
        else if (val === 0 && !bgm.muted) bgm.toggle();
        if (val > 0) bgm.setVolume(val);
        paint();
      });
    }

    if (popNext) {
      popNext.addEventListener('click', () => {
        if (typeof bgm.nextTrack === 'function') bgm.nextTrack();
        paint();
      });
    }
  }

  function wireSound() {
    const btn = $('#btn-sound');
    if (!btn) return;
    const paint = () => {
      btn.innerHTML = Sound.muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
      btn.classList.toggle('is-muted', Sound.muted);
      btn.setAttribute('aria-pressed', String(!Sound.muted));
      btn.title = Sound.muted ? '효과음 켜기' : '효과음 끄기';
    };
    paint();
    btn.addEventListener('click', () => {
      Sound.toggle();
      paint();
    });
  }

  function wireFx() {
    const btn = $('#btn-fx');
    if (!btn) return;
    const paint = () => {
      const on = FX.enabled;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? '화면·텍스트 이펙트 켜짐 (클릭해 끄기)' : '화면·텍스트 이펙트 꺼짐 (클릭해 켜기)';
      document.body.dataset.fx = on ? 'on' : 'off';
    };
    paint();
    btn.addEventListener('click', () => {
      const on = FX.toggle();
      paint();
      toast(on ? '화면·텍스트 이펙트를 켰습니다.' : '화면·텍스트 이펙트를 껐습니다.', 'ok');
    });
  }

  // ───────────────────────── 귓속말(개인 환각) ─────────────────────────

  function showWhisper(w) {
    if (!w || !w.text) return;
    Sound.whisper();
    const layer = $('#whisper-layer');
    const el = document.createElement('div');
    el.className = 'whisper';
    el.innerHTML = `<span class="wh-label">WHISPER · ${esc(w.playerName || '')}</span><p>${esc(w.text)}</p>`;
    layer.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 700);
    }, 7000);
  }

  // ───────────────────────── 사건 종결 보고서 ─────────────────────────

  function buildEndingText(e) {
    const lines = [];
    lines.push(`■ 자정기록 사건 종결 보고서 — ${e.title}`);
    lines.push(`판정: ${e.type === 'victory' ? '해결(VICTORY)' : e.type === 'open' ? '열린 결말(OPEN)' : '파멸(DOOM)'} · 장면 ${e.turns} · 파멸도 ${e.doom}%`);
    lines.push('');
    if (e.summary) lines.push(e.summary, '');
    lines.push(`생존자: ${e.survivors.length ? e.survivors.join(', ') : '없음'}`);
    lines.push(`희생자: ${e.deceased.length ? e.deceased.join(', ') : '없음'}`);
    if (e.clues.length) {
      lines.push('', '수집 단서:');
      e.clues.forEach((c, i) => lines.push(` ${i + 1}. ${c}`));
    }
    if (e.mvp) lines.push('', `MVP: ${e.mvp.name} (${e.mvp.score}점)`);
    return lines.join('\n');
  }

  function openEnding(e) {
    const survivors = e.survivors.length ? e.survivors.map(esc).join(' · ') : '없음';
    const deceased = e.deceased.length ? e.deceased.map(esc).join(' · ') : '없음';
    const clues = e.clues.length
      ? `<ul class="end-clues">${e.clues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`
      : '<p class="end-empty">확보한 단서가 없다.</p>';

    openModal('사건 종결 보고서', `
      <div class="ending-card ${e.type}">
        <div class="end-head">
          <span class="end-stamp">${e.type === 'victory' ? 'CASE CLOSED' : e.type === 'open' ? 'EPILOGUE' : 'DOOM'}</span>
          <span class="end-id">${esc(String(e.id || '').toUpperCase())}</span>
        </div>
        <h4 class="end-title">${esc(e.title)}</h4>
        <p class="end-summary">${esc(e.summary || '기록이 남지 않았다.')}</p>
        <div class="end-stats">
          <div><span>장면</span><b>${e.turns}</b></div>
          <div><span>파멸도</span><b>${e.doom}%</b></div>
          <div><span>생존</span><b>${e.survivors.length}</b></div>
          <div><span>희생</span><b>${e.deceased.length}</b></div>
        </div>
        <div class="end-sec"><h5>생존자</h5><p>${survivors}</p></div>
        <div class="end-sec"><h5>희생자</h5><p>${deceased}</p></div>
        <div class="end-sec"><h5>수집 단서 (${e.clues.length})</h5>${clues}</div>
        <div class="end-sec"><h5>MVP</h5><p>${e.mvp ? `${esc(e.mvp.name)} · ${e.mvp.score}점` : '기록 없음'}</p></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" id="end-copy">요약 복사</button>
          <button class="btn btn-primary" id="end-new">새 게임 시작</button>
        </div>
      </div>
    `);

    const copy = $('#end-copy');
    if (copy) {
      copy.addEventListener('click', async () => {
        const text = buildEndingText(e);
        try {
          await navigator.clipboard.writeText(text);
          toast('종결 보고서를 복사했습니다.', 'ok');
        } catch {
          window.prompt('아래 내용을 복사해 주세요', text);
        }
      });
    }
    const fresh = $('#end-new');
    if (fresh) {
      fresh.addEventListener('click', async () => {
        const res = await emitAck('vote:start', {});
        if (!res || !res.ok) toast((res && res.error) || '새 게임을 시작하지 못했습니다.', 'error');
        else {
          closeModal();
          toast('재시작 투표를 열었습니다. 과반수 찬성이 필요합니다.', 'ok');
        }
      });
    }
  }

  function maybeShowEnding(room) {
    if (!room || !room.ending) return;
    if (state.shownEnding === room.ending.id) return;
    state.shownEnding = room.ending.id;
    Sound.otherworld();
    setTimeout(() => openEnding(room.ending), 400);
  }

  // ───────────────────────── 토스트 ─────────────────────────

  function toast(text, kind = 'ok') {
    if (!text) return;
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    }, kind === 'error' ? 4600 : 2800);
  }

  // ───────────────────────── 시작 ─────────────────────────

  window.addEventListener('DOMContentLoaded', boot);
  if (document.readyState === 'interactive' || document.readyState === 'complete') boot();
})();
