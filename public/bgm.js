/* 자정기록 · MIDNIGHT RECORD — Classical Arrangement & 8-bit Hybrid BGM Engine (13-Track Random Playlist) */
(() => {
  'use strict';

  const MOODS = ['calm', 'mystery', 'tense', 'horror', 'otherworld'];
  const STORAGE_MUTE = 'midnight.bgmMuted';
  const STORAGE_VOL = 'midnight.bgmVol';
  const STORAGE_MODE = 'midnight.bgmMode';
  const DEFAULT_VOL = 0.42;

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function createPulseWave(ctx, duty) {
    const harmonics = 32;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n += 1) {
      const roll = Math.pow(0.955, n - 1);
      imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) * roll;
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  function createCelestaWave(ctx) {
    const harmonics = 24;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n += 1) {
      imag[n] = n === 1 ? 1.0 : n === 2 ? 0.52 : n === 3 ? 0.38 : n === 5 ? 0.24 : 0.14 / n;
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  function createNesTriangleWave(ctx) {
    const harmonics = 16;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n += 2) {
      const sign = ((n - 1) / 2) % 2 === 0 ? 1 : -1;
      imag[n] = sign * (8 / (Math.PI * Math.PI * n * n));
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  const MidnightBGM = (() => {
    let ctx = null;
    let masterGain = null;
    let limiter = null;
    let waves = null;
    let customFiles = {};
    let customTracks = {};

    let muted = false;
    let volume = DEFAULT_VOL;
    let mode = 'arrange';
    try {
      muted = localStorage.getItem(STORAGE_MUTE) === '1';
      const savedVol = Number(localStorage.getItem(STORAGE_VOL));
      if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) volume = savedVol;
      const savedMode = localStorage.getItem(STORAGE_MODE);
      if (savedMode === '8bit' || savedMode === 'arrange') mode = savedMode;
    } catch {
      /* ignore */
    }

    let roomActive = false;
    let roomMood = 'calm';
    let previewMood = null;
    let previewTrackId = null;
    let currentMood = null;
    let currentTrack = null;
    const lastPlayedByMood = {};
    let activeEngine = null;
    const listeners = new Set();
    let unlockBound = false;

    function getPlaylistRaw(mood) {
      const m = MOODS.includes(mood) ? mood : 'calm';
      const pls = window.MIDNIGHT_BGM_PLAYLISTS;
      if (pls && Array.isArray(pls[m]) && pls[m].length) return pls[m];
      const sc = window.MIDNIGHT_BGM_SCORES && (window.MIDNIGHT_BGM_SCORES[m] || window.MIDNIGHT_BGM_SCORES.calm);
      return sc ? [sc] : [];
    }

    function pickTrack(mood, { trackId = null, excludeId = null } = {}) {
      const list = getPlaylistRaw(mood);
      if (!list.length) return null;
      if (trackId) {
        const hit = list.find((t) => t.id === trackId);
        if (hit) return hit;
      }
      if (list.length === 1) return list[0];
      const avoid = excludeId || lastPlayedByMood[mood] || null;
      const pool = avoid ? list.filter((t) => t.id !== avoid) : list;
      const candidates = pool.length ? pool : list;
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    function hasArrangedTracks() {
      return Object.keys(customTracks).length > 0 || Object.keys(customFiles).length > 0;
    }

    function resolveAudioUrl(mood, track, desiredTrackId) {
      if (mode === '8bit') return null;
      if (track && customTracks[track.id]) return customTracks[track.id];
      if (!desiredTrackId && customFiles && customFiles[mood]) return customFiles[mood];
      return null;
    }

    function formatTrackTitle(track, source) {
      if (!track || !track.title) return '';
      if (source === 'audio') {
        if (/\(8-bit\)\s*$/i.test(track.title)) {
          return track.title.replace(/\s*\(8-bit\)\s*$/i, ' (어레인지)');
        }
        return `${track.title} (어레인지)`;
      }
      return track.title;
    }

    function notify() {
      const info = getState();
      listeners.forEach((fn) => {
        try {
          fn(info);
        } catch {
          /* ignore */
        }
      });
    }

    function ensureContext() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 12;
        limiter.ratio.value = 6;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.12;

        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : volume;
        masterGain.connect(limiter);
        limiter.connect(ctx.destination);

        waves = {
          pulse12: createPulseWave(ctx, 0.125),
          pulse25: createPulseWave(ctx, 0.25),
          pulse50: createPulseWave(ctx, 0.5),
          celesta: createCelestaWave(ctx),
          triangle: createNesTriangleWave(ctx),
        };
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function bindAutoUnlock() {
      if (unlockBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
      unlockBound = true;
      const unlock = () => {
        if (muted || (!roomActive && !previewMood)) return;
        const c = ensureContext();
        if (c && c.state === 'suspended') {
          c.resume().then(() => syncPlayback()).catch(() => {});
        } else {
          syncPlayback();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }

    function startAudioFileEngine(mood, url, { trackId = null, autoRotate = true, onFallback = null } = {}) {
      if (typeof Audio !== 'function') return null;
      const audio = new Audio(url);
      const canRotate = Boolean(autoRotate && trackId && customTracks[trackId] && getPlaylistRaw(mood).length > 1);
      audio.loop = !canRotate;
      audio.preload = 'auto';
      audio.volume = 0;

      let stopped = false;
      let fadeTimer = null;
      let needsUnlock = false;
      let rotated = false;
      let fellBack = false;
      const targetVol = () => (muted ? 0 : Math.max(0, Math.min(1, volume * 0.85)));

      function rampTo(target, ms, done) {
        if (fadeTimer) clearInterval(fadeTimer);
        const start = audio.volume;
        const steps = Math.max(1, Math.round(ms / 35));
        let step = 0;
        fadeTimer = setInterval(() => {
          step += 1;
          const p = Math.min(1, step / steps);
          audio.volume = Math.max(0, Math.min(1, start + (target - start) * p));
          if (p >= 1) {
            clearInterval(fadeTimer);
            fadeTimer = null;
            if (done) done();
          }
        }, 35);
      }

      const handleEnded = () => {
        if (stopped || !canRotate || rotated) return;
        rotated = true;
        if (currentMood === mood && currentTrack && currentTrack.id === trackId) {
          syncPlayback({ forceNewTrack: true });
        }
      };

      const handleError = () => {
        if (stopped || fellBack) return;
        fellBack = true;
        stopped = true;
        if (fadeTimer) {
          clearInterval(fadeTimer);
          fadeTimer = null;
        }
        if (typeof onFallback === 'function') onFallback();
      };

      if (typeof audio.addEventListener === 'function') {
        audio.addEventListener('ended', handleEnded);
        audio.addEventListener('error', handleError);
      }

      function tryPlay(fadeMs = 600) {
        if (stopped) return;
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            needsUnlock = false;
            if (!stopped) rampTo(targetVol(), fadeMs);
          }).catch(() => {
            if (!stopped) needsUnlock = true;
          });
        } else {
          needsUnlock = false;
          if (!stopped) rampTo(targetVol(), fadeMs);
        }
      }

      tryPlay(600);

      return {
        kind: 'audio',
        mood,
        trackId: trackId || `custom-${mood}`,
        setVolume() {
          if (!stopped) audio.volume = targetVol();
        },
        resume() {
          if (!stopped && (needsUnlock || audio.paused)) {
            tryPlay(420);
          }
        },
        stop(fadeSec = 0.6) {
          if (stopped) return;
          stopped = true;
          if (typeof audio.removeEventListener === 'function') {
            audio.removeEventListener('ended', handleEnded);
            audio.removeEventListener('error', handleError);
          }
          rampTo(0, Math.max(80, fadeSec * 1000), () => {
            try {
              audio.pause();
              if (typeof audio.removeAttribute === 'function') audio.removeAttribute('src');
              else audio.src = '';
              if (typeof audio.load === 'function') audio.load();
            } catch {
              /* ignore */
            }
          });
        },
      };
    }

    function startSynthEngine(mood, score, { autoRotate = true } = {}) {
      const c = ensureContext();
      if (!c || !score) return null;

      const trackGain = c.createGain();
      trackGain.gain.setValueAtTime(0.0001, c.currentTime);
      trackGain.gain.linearRampToValueAtTime(score.gain || 0.85, c.currentTime + 0.55);

      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = score.cutoff || 3000;
      lp.Q.value = 0.7;

      const dryGain = c.createGain();
      dryGain.gain.value = 0.90;

      const delay = c.createDelay(0.4);
      delay.delayTime.value = mood === 'calm' || mood === 'otherworld' ? 0.165 : 0.105;
      const fb = c.createGain();
      fb.gain.value = mood === 'otherworld' ? 0.28 : 0.16;
      const wetGain = c.createGain();
      wetGain.gain.value = mood === 'otherworld' ? 0.18 : 0.11;

      lp.connect(dryGain);
      dryGain.connect(trackGain);
      lp.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wetGain);
      wetGain.connect(trackGain);
      trackGain.connect(masterGain);

      const voiceChannels = score.voices.map((v) => {
        const g = c.createGain();
        g.gain.value = v.vol || 0.25;
        if (typeof c.createStereoPanner === 'function' && v.pan) {
          const pan = c.createStereoPanner();
          pan.pan.value = Math.max(-0.5, Math.min(0.5, v.pan));
          g.connect(pan);
          pan.connect(lp);
        } else {
          g.connect(lp);
        }
        return {
          def: v,
          out: g,
          cycle: 0,
          cursor: 0,
        };
      });

      const loopSec = Math.max(4, Number(score.loopSec) || 60);
      const startOrigin = c.currentTime + 0.08;
      let stopped = false;
      let rotated = false;
      const activeOscs = new Set();
      const canRotate = autoRotate && getPlaylistRaw(mood).length > 1;

      function scheduleNote(ch, when, durSec, midi) {
        if (stopped || when < c.currentTime - 0.05) return;
        const t0 = Math.max(c.currentTime + 0.005, when);
        const osc = c.createOscillator();
        const env = c.createGain();
        const waveKey = ch.def.wave || 'pulse25';
        if (waves && waves[waveKey]) {
          osc.setPeriodicWave(waves[waveKey]);
        } else {
          osc.type = waveKey === 'triangle' ? 'triangle' : 'square';
        }
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const mode = ch.def.env || 'sustain';
        const d = Math.max(0.04, durSec);
        env.gain.setValueAtTime(0.0001, t0);

        if (mode === 'pluck') {
          env.gain.linearRampToValueAtTime(1.0, t0 + 0.006);
          env.gain.exponentialRampToValueAtTime(0.32, t0 + Math.min(0.14, d * 0.55));
          env.gain.exponentialRampToValueAtTime(0.0008, t0 + d + 0.055);
        } else if (mode === 'staccato') {
          env.gain.linearRampToValueAtTime(1.0, t0 + 0.007);
          env.gain.exponentialRampToValueAtTime(0.55, t0 + Math.min(0.12, d * 0.6));
          env.gain.exponentialRampToValueAtTime(0.0008, t0 + d * 0.92 + 0.03);
        } else if (mode === 'harp') {
          env.gain.linearRampToValueAtTime(0.95, t0 + 0.015);
          env.gain.exponentialRampToValueAtTime(0.42, t0 + Math.min(0.35, d * 0.7));
          env.gain.exponentialRampToValueAtTime(0.0008, t0 + d + 0.09);
        } else {
          env.gain.linearRampToValueAtTime(0.95, t0 + 0.022);
          env.gain.setValueAtTime(0.84, t0 + Math.max(0.03, d * 0.78));
          env.gain.exponentialRampToValueAtTime(0.0008, t0 + d + 0.08);
        }

        osc.connect(env);
        env.connect(ch.out);
        const stopAt = t0 + d + 0.11;
        osc.start(t0);
        osc.stop(stopAt);
        activeOscs.add(osc);
        osc.onended = () => {
          activeOscs.delete(osc);
          try {
            osc.disconnect();
            env.disconnect();
          } catch {
            /* ignore */
          }
        };
      }

      function tick() {
        if (stopped || !ctx || ctx.state !== 'running') return;
        const now = c.currentTime;
        const horizon = now + 0.34;

        // If mood has multiple tracks and autoRotate is enabled, smoothly shuffle to another track after 1 full cycle!
        if (canRotate && !rotated && now - startOrigin >= loopSec - 0.15) {
          rotated = true;
          setTimeout(() => {
            if (!stopped && currentMood === mood && currentTrack && currentTrack.id === score.id) {
              syncPlayback({ forceNewTrack: true });
            }
          }, 120);
          return;
        }

        const curCycle = Math.max(0, Math.floor((now - startOrigin) / loopSec));

        for (let vi = 0; vi < voiceChannels.length; vi += 1) {
          const ch = voiceChannels[vi];
          const notes = ch.def.notes;
          const len = notes.length;
          if (!len) continue;

          if (ch.cycle < curCycle - 1) {
            ch.cycle = curCycle;
            ch.cursor = 0;
          }

          let safety = 0;
          while (safety < 256) {
            safety += 1;
            if (ch.cursor >= len) {
              if (canRotate) break; // Wait cleanly for rotation at end of cycle
              ch.cursor = 0;
              ch.cycle += 1;
            }
            const when = startOrigin + ch.cycle * loopSec + notes[ch.cursor] / 100;
            if (when > horizon) break;
            const dSec = notes[ch.cursor + 1] / 100;
            const midi = notes[ch.cursor + 2];
            if (when >= now - 0.04) {
              scheduleNote(ch, when, dSec, midi);
            }
            ch.cursor += 3;
          }
        }
      }

      const timer = setInterval(tick, 85);
      tick();

      return {
        kind: 'synth',
        mood,
        trackId: score.id,
        setVolume() {
          if (masterGain && ctx) {
            masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.04);
          }
        },
        stop(fadeSec = 0.65) {
          if (stopped) return;
          stopped = true;
          clearInterval(timer);
          if (ctx) {
            const tNow = ctx.currentTime;
            try {
              trackGain.gain.cancelScheduledValues(tNow);
              trackGain.gain.setValueAtTime(trackGain.gain.value, tNow);
              trackGain.gain.linearRampToValueAtTime(0.0001, tNow + Math.max(0.06, fadeSec));
            } catch {
              /* ignore */
            }
          }
          setTimeout(() => {
            activeOscs.forEach((osc) => {
              try {
                osc.stop();
                osc.disconnect();
              } catch {
                /* ignore */
              }
            });
            activeOscs.clear();
            try {
              trackGain.disconnect();
              lp.disconnect();
              delay.disconnect();
            } catch {
              /* ignore */
            }
          }, Math.round(fadeSec * 1000) + 120);
        },
      };
    }

    function syncPlayback({ forceNewTrack = false, forceRestart = false } = {}) {
      const targetMood = previewMood || (roomActive ? roomMood : null);
      if (muted || !targetMood) {
        if (activeEngine) {
          activeEngine.stop(0.45);
          activeEngine = null;
        }
        currentMood = null;
        notify();
        return;
      }

      const desiredTrackId = previewMood ? previewTrackId : null;
      const sameMood = currentMood === targetMood;
      const sameTrack = !desiredTrackId || (currentTrack && currentTrack.id === desiredTrackId);

      if (!forceNewTrack && !forceRestart && activeEngine && sameMood && sameTrack) {
        activeEngine.setVolume();
        if (typeof activeEngine.resume === 'function') activeEngine.resume();
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
        notify();
        return;
      }

      const prevId = currentTrack ? currentTrack.id : lastPlayedByMood[targetMood] || null;
      const nextTrack =
        forceRestart && !forceNewTrack && sameMood && currentTrack && sameTrack
          ? currentTrack
          : pickTrack(targetMood, {
              trackId: desiredTrackId,
              excludeId: forceNewTrack || !sameMood ? prevId : null,
            });

      if (activeEngine) {
        activeEngine.stop(forceRestart ? 0.45 : 0.7);
        activeEngine = null;
      }

      currentMood = targetMood;
      currentTrack = nextTrack;
      if (nextTrack) lastPlayedByMood[targetMood] = nextTrack.id;

      const audioUrl = resolveAudioUrl(targetMood, nextTrack, desiredTrackId);
      if (audioUrl) {
        const started = startAudioFileEngine(targetMood, audioUrl, {
          trackId: nextTrack ? nextTrack.id : null,
          autoRotate: !desiredTrackId,
          onFallback() {
            if (currentMood === targetMood && currentTrack === nextTrack && !muted) {
              activeEngine = startSynthEngine(targetMood, nextTrack, { autoRotate: !desiredTrackId });
              notify();
            }
          },
        });
        if (started) {
          activeEngine = started;
        } else if (nextTrack) {
          activeEngine = startSynthEngine(targetMood, nextTrack, { autoRotate: !desiredTrackId });
        }
      } else if (nextTrack) {
        // Lock loop on specific preview track; auto-rotate randomly in normal gameplay!
        activeEngine = startSynthEngine(targetMood, nextTrack, { autoRotate: !desiredTrackId });
      }
      notify();
    }

    function getState() {
      const activeMood = previewMood || (roomActive ? roomMood : null);
      const track = currentTrack || (activeMood ? pickTrack(activeMood, { trackId: previewTrackId }) : null);
      const desiredTrackId = previewMood ? previewTrackId : null;
      const plannedUrl = activeMood ? resolveAudioUrl(activeMood, track, desiredTrackId) : null;
      const source = activeEngine
        ? activeEngine.kind === 'audio'
          ? 'audio'
          : '8bit'
        : plannedUrl
          ? 'audio'
          : '8bit';
      return {
        muted,
        volume,
        mode,
        hasArranged: hasArrangedTracks(),
        roomActive,
        roomMood,
        previewMood,
        previewTrackId,
        playingMood: currentMood,
        trackId: track ? track.id : null,
        title: formatTrackTitle(track, source),
        shortLabel: track ? (track.shortLabel || track.title) : '',
        source,
      };
    }

    bindAutoUnlock();

    return {
      MOODS,
      get muted() {
        return muted;
      },
      get volume() {
        return volume;
      },
      get mode() {
        return mode;
      },
      hasArrangedTracks,
      getState,
      getPlaylist(mood) {
        return getPlaylistRaw(mood).map((t) => ({
          id: t.id,
          mood: t.mood || mood,
          title: t.title,
          shortLabel: t.shortLabel || t.title,
          composer: t.composer,
          work: t.work,
          loopSec: t.loopSec,
          hasAudio: Boolean(customTracks && customTracks[t.id]),
        }));
      },
      getTrackMeta(mood) {
        const list = getPlaylistRaw(mood);
        const sc = list[0];
        if (!sc) return null;
        return {
          id: sc.id,
          title: sc.title,
          composer: sc.composer,
          work: sc.work,
          loopSec: sc.loopSec,
          count: list.length,
          custom: Boolean((customFiles && customFiles[mood]) || list.some((t) => customTracks && customTracks[t.id])),
        };
      },
      setCustomFiles(map) {
        if (map && typeof map === 'object') {
          customFiles = { ...map };
          if (activeEngine && mode === 'arrange') {
            syncPlayback({ forceRestart: true });
          } else {
            notify();
          }
        }
      },
      setCustomTracks(map) {
        if (map && typeof map === 'object') {
          customTracks = { ...map };
          if (activeEngine && mode === 'arrange' && activeEngine.kind !== 'audio') {
            syncPlayback({ forceRestart: true });
          } else {
            notify();
          }
        }
      },
      setMode(nextMode) {
        const normalized = nextMode === '8bit' ? '8bit' : 'arrange';
        const changed = mode !== normalized;
        mode = normalized;
        try {
          localStorage.setItem(STORAGE_MODE, mode);
        } catch {
          /* ignore */
        }
        if (changed && !muted && (roomActive || previewMood)) {
          if (mode === '8bit') ensureContext();
          syncPlayback({ forceRestart: true });
        } else {
          notify();
        }
        return getState();
      },
      toggleMode() {
        return this.setMode(mode === 'arrange' ? '8bit' : 'arrange');
      },
      setMood(mood) {
        const next = MOODS.includes(mood) ? mood : 'calm';
        const changed = roomMood !== next;
        roomActive = true;
        roomMood = next;
        if (!previewMood && (changed || !activeEngine)) {
          syncPlayback({ forceNewTrack: changed });
        }
      },
      nextTrack() {
        const target = previewMood || (roomActive ? roomMood : 'calm');
        if (previewMood) previewTrackId = null;
        if (muted) {
          muted = false;
          try {
            localStorage.setItem(STORAGE_MUTE, '0');
          } catch {
            /* ignore */
          }
        }
        ensureContext();
        if (!roomActive && !previewMood) {
          roomActive = true;
          roomMood = target;
        }
        syncPlayback({ forceNewTrack: true });
        return getState();
      },
      preview(mood, trackId = null) {
        const next = MOODS.includes(mood) ? mood : 'calm';
        previewMood = next;
        previewTrackId = trackId || null;
        if (muted) {
          muted = false;
          try {
            localStorage.setItem(STORAGE_MUTE, '0');
          } catch {
            /* ignore */
          }
        }
        ensureContext();
        syncPlayback({ forceNewTrack: !trackId });
      },
      clearPreview() {
        if (!previewMood && !previewTrackId) return;
        previewMood = null;
        previewTrackId = null;
        syncPlayback();
      },
      stop() {
        roomActive = false;
        previewMood = null;
        previewTrackId = null;
        currentTrack = null;
        syncPlayback();
      },
      toggle() {
        muted = !muted;
        try {
          localStorage.setItem(STORAGE_MUTE, muted ? '1' : '0');
        } catch {
          /* ignore */
        }
        if (!muted) ensureContext();
        syncPlayback();
        return muted;
      },
      setVolume(val) {
        const v = Math.max(0, Math.min(1, Number(val)));
        if (!Number.isFinite(v)) return;
        volume = v;
        try {
          localStorage.setItem(STORAGE_VOL, String(v));
        } catch {
          /* ignore */
        }
        if (masterGain && ctx) {
          masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.03);
        }
        if (activeEngine) activeEngine.setVolume();
        notify();
      },
      onChange(fn) {
        if (typeof fn === 'function') listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  })();

  window.MidnightBGM = MidnightBGM;
})();
