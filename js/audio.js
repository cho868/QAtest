// ============================================================
// 効果音 (WebAudio オシレーターのみ・外部アセット不要)
// ============================================================

const Sound = (() => {
  let ctx = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function beep(freq, duration, type = "square", volume = 0.08, slide = 0) {
    const c = ensureCtx();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slide !== 0) {
      osc.frequency.linearRampToValueAtTime(
        Math.max(30, freq + slide), c.currentTime + duration);
    }
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + duration);
  }

  return {
    // ユーザー操作を検知した時点で AudioContext を起こす
    unlock: ensureCtx,
    hitLight()   { beep(220, 0.08, "square", 0.10, -80); },
    hitHeavy()   { beep(120, 0.16, "sawtooth", 0.14, -60); },
    block()      { beep(500, 0.05, "triangle", 0.08); },
    whiff()      { beep(700, 0.04, "sine", 0.03, -200); },
    jump()       { beep(300, 0.10, "sine", 0.05, 220); },
    projectile() { beep(420, 0.15, "sawtooth", 0.06, -180); },
    ko()         { beep(90, 0.5, "sawtooth", 0.16, -50); },
    roundStart() { beep(660, 0.12, "square", 0.08); setTimeout(() => beep(880, 0.2, "square", 0.08), 140); },
    select()     { beep(760, 0.06, "square", 0.06); },
    timeTick()   { beep(980, 0.05, "sine", 0.05); },
  };
})();
