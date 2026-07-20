// ============================================================
// QA向けデバッグ機能
//  [0] デバッグパネル表示切替   [1] 当たり判定の可視化
//  [2] スローモーション(1/4速) [3] ポーズ
//  [4] コマ送り(ポーズ中)      [5] HP全回復
//  [6] P1のHPを1に             [7] P2のHPを1に
//  [8] タイマー停止             [9] CPU無効化
// ============================================================

const Debug = {
  panelVisible: false,
  showHitboxes: false,
  slowMotion: false,
  paused: false,
  stepOneFrame: false,
  freezeTimer: false,
  cpuDisabled: false,
  logEntries: [],

  els: {
    panel: document.getElementById("debug-panel"),
    frame: document.getElementById("debug-frame"),
    p1: document.getElementById("debug-p1"),
    p2: document.getElementById("debug-p2"),
    log: document.getElementById("debug-log"),
  },

  handleKeys(game) {
    if (Input.wasPressed("Digit0")) {
      this.panelVisible = !this.panelVisible;
      this.els.panel.classList.toggle("hidden", !this.panelVisible);
      game.log(`デバッグパネル: ${this.panelVisible ? "ON" : "OFF"}`, "system");
    }
    if (Input.wasPressed("Digit1")) {
      this.showHitboxes = !this.showHitboxes;
      game.log(`当たり判定表示: ${this.showHitboxes ? "ON" : "OFF"}`, "system");
    }
    if (Input.wasPressed("Digit2")) {
      this.slowMotion = !this.slowMotion;
      game.log(`スローモーション: ${this.slowMotion ? "ON" : "OFF"}`, "system");
    }
    if (Input.wasPressed("Digit3")) {
      this.paused = !this.paused;
      game.log(`ポーズ: ${this.paused ? "ON" : "OFF"}`, "system");
    }
    if (Input.wasPressed("Digit4") && this.paused) {
      this.stepOneFrame = true;
    }
    if (Input.wasPressed("Digit5") && game.p1 && game.p2) {
      game.p1.hp = game.p1.def.maxHp;
      game.p2.hp = game.p2.def.maxHp;
      game.log("両者のHPを全回復", "system");
    }
    if (Input.wasPressed("Digit6") && game.p1) {
      game.p1.hp = 1;
      game.log("P1のHPを1に設定", "system");
    }
    if (Input.wasPressed("Digit7") && game.p2) {
      game.p2.hp = 1;
      game.log("P2のHPを1に設定", "system");
    }
    if (Input.wasPressed("Digit8")) {
      this.freezeTimer = !this.freezeTimer;
      game.log(`タイマー停止: ${this.freezeTimer ? "ON" : "OFF"}`, "system");
    }
    if (Input.wasPressed("Digit9")) {
      this.cpuDisabled = !this.cpuDisabled;
      game.log(`CPU無効化: ${this.cpuDisabled ? "ON" : "OFF"}`, "system");
    }
  },

  addLog(message, type) {
    const time = new Date().toLocaleTimeString("ja-JP", { hour12: false });
    this.logEntries.push({ time, message, type });
    if (this.logEntries.length > 20) this.logEntries.shift();
    this.renderLog();
  },

  renderLog() {
    if (!this.panelVisible) return;
    this.els.log.innerHTML = this.logEntries
      .map(e => `<div class="log-${e.type}">[${e.time}] ${escapeHtml(e.message)}</div>`)
      .reverse()
      .join("");
  },

  fighterInfo(f) {
    if (!f) return "-";
    const a = f.currentAttack;
    let attackInfo = "-";
    if (a && f.state === STATE.ATTACK) {
      let phase;
      if (f.stateFrame < a.startup) phase = "発生前";
      else if (f.stateFrame < a.startup + a.active) phase = "判定中";
      else phase = "硬直";
      attackInfo = `${a.name} F${f.stateFrame} (${phase})`;
    }
    return [
      `<b>${f.label} ${f.def.name}</b>`,
      `state: ${f.state} (${f.stateFrame}F)`,
      `HP: ${f.hp}/${f.def.maxHp}`,
      `pos: (${f.x.toFixed(1)}, ${f.y.toFixed(1)})`,
      `vel: (${f.vx.toFixed(2)}, ${f.vy.toFixed(2)})`,
      `facing: ${f.facing === 1 ? "→" : "←"}  grounded: ${f.grounded}`,
      `attack: ${attackInfo}`,
      `stun: ${Math.max(0, f.stunFrames)}F  combo受: ${f.comboCount}`,
      `rounds: ${f.roundsWon}`,
    ].join("<br>");
  },

  updatePanel(game) {
    if (!this.panelVisible) return;
    const flags = [
      this.slowMotion ? "SLOW" : "",
      this.paused ? "PAUSE" : "",
      this.freezeTimer ? "TIMER-FREEZE" : "",
      this.cpuDisabled ? "CPU-OFF" : "",
    ].filter(Boolean).join(" ");
    this.els.frame.textContent =
      `frame ${game.globalFrame} / ${game.scene}${flags ? " / " + flags : ""}`;
    this.els.p1.innerHTML = this.fighterInfo(game.p1);
    this.els.p2.innerHTML = this.fighterInfo(game.p2);
  },

  // 当たり判定の可視化(緑=食らい判定, 赤=攻撃判定, 黄=飛び道具)
  drawHitboxes(ctx, game) {
    if (!this.showHitboxes) return;
    ctx.save();
    ctx.lineWidth = 2;
    for (const f of [game.p1, game.p2]) {
      if (!f) continue;
      const hurt = f.hurtbox();
      ctx.strokeStyle = "rgba(80, 255, 120, 0.9)";
      ctx.fillStyle = "rgba(80, 255, 120, 0.12)";
      ctx.fillRect(hurt.x, hurt.y, hurt.w, hurt.h);
      ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);

      const hit = f.activeHitbox();
      if (hit) {
        ctx.strokeStyle = "rgba(255, 60, 60, 0.95)";
        ctx.fillStyle = "rgba(255, 60, 60, 0.25)";
        ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
        ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      }
      // 原点(足元中心)
      ctx.fillStyle = "#fff";
      ctx.fillRect(f.x - 2, f.y - 2, 4, 4);
    }
    for (const p of game.projectiles) {
      const r = p.rect();
      ctx.strokeStyle = "rgba(255, 220, 60, 0.95)";
      ctx.fillStyle = "rgba(255, 220, 60, 0.2)";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
    ctx.restore();
  },
};

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
