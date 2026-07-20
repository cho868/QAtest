// ============================================================
// メインゲームループ・シーン管理・ラウンド管理
// ============================================================

class Game {
  constructor() {
    this.canvas = document.getElementById("game");
    this.ctx = this.canvas.getContext("2d");
    this.scene = SCENE.TITLE;
    this.globalFrame = 0;
    this.sceneFrame = 0;

    this.vsCpu = true;               // タイトルで選ぶモード
    this.titleCursor = 0;            // 0: VS CPU, 1: VS PLAYER
    this.selectCursor = [0, 0];      // キャラ選択カーソル (P1, P2)
    this.selectConfirmed = [false, false];
    this.charList = Object.values(CHARACTERS);

    this.p1 = null;
    this.p2 = null;
    this.cpuBrain = null;
    this.projectiles = [];
    this.effects = [];               // ヒットスパーク等
    this.shakeFrames = 0;

    this.roundNumber = 1;
    this.timeLeft = ROUND.TIME_LIMIT;
    this.timerAccumulator = 0;
    this.roundResultText = "";
    this.matchWinner = null;

    this.slowMotionCounter = 0;
  }

  log(message, type = "system") {
    Debug.addLog(message, type);
  }

  spawnProjectile(p) {
    this.projectiles.push(p);
  }

  spawnHitSpark(x, y, big, blocked) {
    this.effects.push({
      x, y, frame: 0,
      maxFrame: big ? 16 : 10,
      radius: big ? 34 : 20,
      color: blocked ? "#7fd4ff" : (big ? "#ffd24a" : "#ffffff"),
    });
  }

  setScene(scene) {
    this.scene = scene;
    this.sceneFrame = 0;
  }

  // ----------------------------------------------------------
  // シーン: タイトル
  // ----------------------------------------------------------
  updateTitle() {
    const p1 = Input.p1(), p2 = Input.p2();
    if (Input.wasPressed("KeyW") || Input.wasPressed("KeyS") ||
        Input.wasPressed("ArrowUp") || Input.wasPressed("ArrowDown")) {
      this.titleCursor = 1 - this.titleCursor;
      Sound.select();
    }
    if (p1.lightPressed || p2.lightPressed || Input.wasPressed("Enter")) {
      this.vsCpu = this.titleCursor === 0;
      this.selectCursor = [0, 1];
      this.selectConfirmed = [false, false];
      this.setScene(SCENE.CHAR_SELECT);
      Sound.roundStart();
      this.log(`モード選択: ${this.vsCpu ? "VS CPU" : "VS PLAYER"}`, "round");
    }
  }

  drawTitle(ctx) {
    this.drawStageBackground(ctx, true);
    ctx.save();
    ctx.textAlign = "center";

    ctx.font = "bold 72px 'Segoe UI', sans-serif";
    const grad = ctx.createLinearGradient(0, 140, 0, 230);
    grad.addColorStop(0, "#ffdf6b");
    grad.addColorStop(1, "#ff6b3f");
    ctx.fillStyle = grad;
    ctx.fillText("BURST FIGHTERS", STAGE.WIDTH / 2, 210);

    ctx.font = "16px sans-serif";
    ctx.fillStyle = "#9aa0b8";
    ctx.fillText("- QA Test Fighting Game -", STAGE.WIDTH / 2, 245);

    const items = ["VS CPU (ひとりで)", "VS PLAYER (ふたりで)"];
    ctx.font = "bold 26px sans-serif";
    items.forEach((item, i) => {
      const y = 340 + i * 48;
      ctx.fillStyle = this.titleCursor === i ? "#ffdf6b" : "#8890a8";
      ctx.fillText((this.titleCursor === i ? "▶ " : "") + item, STAGE.WIDTH / 2, y);
    });

    ctx.font = "14px sans-serif";
    ctx.fillStyle = "#666e88";
    ctx.fillText("W/S または ↑/↓ で選択、 F / K / Enter で決定", STAGE.WIDTH / 2, 470);
    if (Math.floor(this.sceneFrame / 30) % 2 === 0) {
      ctx.fillStyle = "#c8b866";
      ctx.fillText("[0]キーでいつでもデバッグパネルを開けます", STAGE.WIDTH / 2, 500);
    }
    ctx.restore();
  }

  // ----------------------------------------------------------
  // シーン: キャラクター選択
  // ----------------------------------------------------------
  updateCharSelect() {
    const inputs = [Input.p1(), Input.p2()];
    const players = this.vsCpu ? [0] : [0, 1];

    for (const pi of players) {
      const input = inputs[pi];
      if (this.selectConfirmed[pi]) continue;
      const moved = (pi === 0)
        ? (Input.wasPressed("KeyA") || Input.wasPressed("KeyD"))
        : (Input.wasPressed("ArrowLeft") || Input.wasPressed("ArrowRight"));
      if (moved) {
        this.selectCursor[pi] = (this.selectCursor[pi] + 1) % this.charList.length;
        Sound.select();
      }
      if (input.lightPressed) {
        this.selectConfirmed[pi] = true;
        Sound.roundStart();
      }
    }

    // CPU戦: P2 は P1 決定後にランダムで自動選択
    if (this.vsCpu && this.selectConfirmed[0] && !this.selectConfirmed[1]) {
      this.selectCursor[1] = Math.floor(Math.random() * this.charList.length);
      this.selectConfirmed[1] = true;
    }

    if (this.selectConfirmed[0] && this.selectConfirmed[1]) {
      this.startMatch();
    }
  }

  drawCharSelect(ctx) {
    this.drawStageBackground(ctx, true);
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 36px sans-serif";
    ctx.fillStyle = "#e0e0e0";
    ctx.fillText("CHARACTER SELECT", STAGE.WIDTH / 2, 90);

    const boxW = 300, boxH = 260, gap = 60;
    const startX = STAGE.WIDTH / 2 - boxW - gap / 2;
    this.charList.forEach((def, i) => {
      const x = startX + i * (boxW + gap);
      const y = 140;
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      roundRect(ctx, x, y, boxW, boxH, 10);
      ctx.fill();

      // カーソル枠
      const borders = [];
      if (this.selectCursor[0] === i) borders.push("#3fa7ff");
      if ((!this.vsCpu || this.selectConfirmed[1]) && this.selectCursor[1] === i) {
        borders.push("#ff6b3f");
      }
      borders.forEach((color, bi) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        roundRect(ctx, x - bi * 6, y - bi * 6, boxW + bi * 12, boxH + bi * 12, 10);
        ctx.stroke();
      });

      // キャラの絵(その場に立たせて描画)
      const preview = new Fighter(def, 0);
      preview.x = x + boxW / 2;
      preview.y = y + boxH - 40;
      preview.facing = 1;
      preview.draw(ctx);

      ctx.font = "bold 24px sans-serif";
      ctx.fillStyle = def.color;
      ctx.fillText(def.name, x + boxW / 2, y + 40);
      ctx.font = "13px sans-serif";
      ctx.fillStyle = "#9aa0b8";
      ctx.fillText(def.description, x + boxW / 2, y + boxH - 12);
    });

    ctx.font = "15px sans-serif";
    ctx.fillStyle = "#9aa0b8";
    const p1State = this.selectConfirmed[0] ? "決定済み" : "A/D で選択, F で決定";
    const p2State = this.vsCpu
      ? "CPU (自動選択)"
      : (this.selectConfirmed[1] ? "決定済み" : "←/→ で選択, K で決定");
    ctx.fillText(`P1: ${p1State}    P2: ${p2State}`, STAGE.WIDTH / 2, 470);
    ctx.restore();
  }

  // ----------------------------------------------------------
  // マッチ・ラウンド管理
  // ----------------------------------------------------------
  startMatch() {
    this.p1 = new Fighter(this.charList[this.selectCursor[0]], 0);
    this.p2 = new Fighter(this.charList[this.selectCursor[1]], 1);
    this.cpuBrain = this.vsCpu ? new CpuBrain(this.p2) : null;
    this.roundNumber = 1;
    this.matchWinner = null;
    this.log(`マッチ開始: ${this.p1.def.name} vs ${this.p2.def.name}` +
      (this.vsCpu ? " (CPU)" : ""), "round");
    this.startRound();
  }

  startRound() {
    this.p1.reset(280, 1);
    this.p2.reset(STAGE.WIDTH - 280, -1);
    this.projectiles = [];
    this.effects = [];
    this.timeLeft = ROUND.TIME_LIMIT;
    this.timerAccumulator = 0;
    this.setScene(SCENE.ROUND_INTRO);
    this.log(`ROUND ${this.roundNumber} 開始`, "round");
    Sound.roundStart();
  }

  updateRoundIntro() {
    if (this.sceneFrame >= ROUND.INTRO_FRAMES) {
      this.setScene(SCENE.FIGHT);
    }
  }

  updateFight() {
    // タイマー(60フレーム=1秒)
    if (!Debug.freezeTimer) {
      this.timerAccumulator++;
      if (this.timerAccumulator >= 60) {
        this.timerAccumulator = 0;
        this.timeLeft--;
        if (this.timeLeft <= 5 && this.timeLeft > 0) Sound.timeTick();
        if (this.timeLeft <= 0) {
          this.resolveTimeUp();
          return;
        }
      }
    }

    const p1Input = Input.p1();
    let p2Input;
    if (this.vsCpu) {
      p2Input = (Debug.cpuDisabled)
        ? this.cpuBrain.emptyInput()
        : this.cpuBrain.think(this.p1, this.projectiles);
    } else {
      p2Input = Input.p2();
    }

    // ガード表示用フラグ(描画で使用)
    this.p1.blockingVisual = this.p1.isBlocking(p1Input) &&
      this.distance() < 200;
    this.p2.blockingVisual = this.p2.isBlocking(p2Input) &&
      this.distance() < 200;

    this.p1.update(p1Input, this.p2, this);
    this.p2.update(p2Input, this.p1, this);

    this.resolvePush();
    this.resolveAttacks(this.p1, this.p2, p2Input);
    this.resolveAttacks(this.p2, this.p1, p1Input);
    this.updateProjectiles(p1Input, p2Input);

    // KO判定
    const dead1 = this.p1.hp <= 0, dead2 = this.p2.hp <= 0;
    if (dead1 || dead2) {
      const winner = dead1 && dead2 ? null : (dead1 ? this.p2 : this.p1);
      this.endRound(winner, "K.O.");
    }
  }

  distance() {
    return Math.abs(this.p1.x - this.p2.x);
  }

  // キャラ同士の押し合い(重なり防止)
  resolvePush() {
    const a = this.p1, b = this.p2;
    if (a.state === STATE.KO || b.state === STATE.KO) return;
    const overlap = (a.def.width + b.def.width) / 2 - Math.abs(a.x - b.x);
    // 高さが被っている場合のみ
    const vertOverlap = Math.abs(a.y - b.y) < Math.min(a.currentHeight, b.currentHeight);
    if (overlap > 0 && vertOverlap) {
      const push = overlap / 2;
      const dir = a.x <= b.x ? 1 : -1;
      a.x -= dir * push;
      b.x += dir * push;
      a.clampToStage();
      b.clampToStage();
      // 画面端で重なったら内側のキャラを押し出す
      if (Math.abs(a.x - b.x) < (a.def.width + b.def.width) / 2 - 1) {
        if (a.x < STAGE.WIDTH / 2) b.x = a.x + (a.def.width + b.def.width) / 2;
        else b.x = a.x - (a.def.width + b.def.width) / 2;
        b.clampToStage();
      }
    }
  }

  resolveAttacks(attacker, defender, defenderInput) {
    const hitbox = attacker.activeHitbox();
    if (!hitbox) return;
    if (defender.state === STATE.KO || defender.state === STATE.KNOCKDOWN) return;
    if (!rectsOverlap(hitbox, defender.hurtbox())) return;

    attacker.attackHasHit = true;
    const blocked = defender.isBlocking(defenderInput);
    const result = defender.receiveHit(
      attacker.currentAttack, attacker.facing, blocked, this,
      `${attacker.label} ${attacker.def.name}`);

    if (!result.invincible) {
      const sparkX = hitbox.x + hitbox.w / 2;
      const sparkY = hitbox.y + hitbox.h / 2;
      this.spawnHitSpark(sparkX, sparkY, attacker.currentAttack.damage >= 10, blocked);
      if (!blocked && attacker.currentAttack.damage >= 10) this.shakeFrames = 8;
    }
  }

  updateProjectiles(p1Input, p2Input) {
    for (const p of this.projectiles) {
      p.update();
      if (!p.alive) continue;
      const defender = p.owner === this.p1 ? this.p2 : this.p1;
      const defenderInput = defender === this.p1 ? p1Input : p2Input;
      if (defender.state === STATE.KO || defender.state === STATE.KNOCKDOWN) continue;
      if (rectsOverlap(p.rect(), defender.hurtbox())) {
        p.alive = false;
        const blocked = defender.isBlocking(defenderInput);
        const result = defender.receiveHit(
          p.attack, p.dir, blocked, this, `${p.owner.label} ${p.owner.def.name}`);
        if (!result.invincible) {
          this.spawnHitSpark(p.x, p.y, false, blocked);
        }
        if (defender.hp <= 0) {
          const winner = defender === this.p1 ? this.p2 : this.p1;
          this.endRound(winner, "K.O.");
        }
      }
    }
    // 相殺: 飛び道具同士がぶつかったら両方消える
    for (let i = 0; i < this.projectiles.length; i++) {
      for (let j = i + 1; j < this.projectiles.length; j++) {
        const a = this.projectiles[i], b = this.projectiles[j];
        if (a.alive && b.alive && a.owner !== b.owner &&
            rectsOverlap(a.rect(), b.rect())) {
          a.alive = b.alive = false;
          this.spawnHitSpark((a.x + b.x) / 2, (a.y + b.y) / 2, false, true);
          this.log("飛び道具が相殺", "system");
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => p.alive);
  }

  resolveTimeUp() {
    let winner = null;
    if (this.p1.hp > this.p2.hp) winner = this.p1;
    else if (this.p2.hp > this.p1.hp) winner = this.p2;
    this.endRound(winner, "TIME UP");
  }

  endRound(winner, reason) {
    if (this.scene !== SCENE.FIGHT) return;
    if (winner) {
      winner.roundsWon++;
      this.roundResultText = `${reason}  ${winner.label} ${winner.def.name} の勝ち!`;
      this.log(`ROUND ${this.roundNumber}: ${winner.label} 勝利 (${reason})`, "ko");
    } else {
      // ダブルKO・引き分けは両者に1本
      this.p1.roundsWon++;
      this.p2.roundsWon++;
      this.roundResultText = `${reason}  引き分け (ダブルKO)`;
      this.log(`ROUND ${this.roundNumber}: 引き分け (${reason})`, "ko");
    }
    if (reason === "K.O.") Sound.ko();
    this.setScene(SCENE.KO);
  }

  updateKo() {
    // KO演出中もキャラの物理だけ動かす(倒れる・落下)
    this.p1.update(null, this.p2, this);
    this.p2.update(null, this.p1, this);
    if (this.sceneFrame >= ROUND.KO_FRAMES) {
      // マッチ決着判定
      const p1Win = this.p1.roundsWon >= ROUND.WINS_NEEDED;
      const p2Win = this.p2.roundsWon >= ROUND.WINS_NEEDED;
      if (p1Win || p2Win) {
        this.matchWinner = p1Win && p2Win ? null : (p1Win ? this.p1 : this.p2);
        this.setScene(SCENE.MATCH_END);
        this.log(this.matchWinner
          ? `マッチ終了: ${this.matchWinner.label} ${this.matchWinner.def.name} の勝利!`
          : "マッチ終了: 引き分け", "round");
      } else {
        this.roundNumber++;
        this.startRound();
      }
    }
  }

  updateMatchEnd() {
    const p1 = Input.p1(), p2 = Input.p2();
    if (this.sceneFrame > 60 &&
        (p1.lightPressed || p2.lightPressed || Input.wasPressed("Enter"))) {
      this.setScene(SCENE.TITLE);
      this.p1 = null;
      this.p2 = null;
      this.projectiles = [];
      Sound.select();
    }
  }

  // ----------------------------------------------------------
  // 描画
  // ----------------------------------------------------------
  drawStageBackground(ctx, dim) {
    // 空のグラデーション
    const sky = ctx.createLinearGradient(0, 0, 0, STAGE.HEIGHT);
    sky.addColorStop(0, "#1a1f3a");
    sky.addColorStop(0.7, "#3a2f4a");
    sky.addColorStop(1, "#5a3a3a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, STAGE.WIDTH, STAGE.HEIGHT);

    // 月
    ctx.fillStyle = "#f0e8c8";
    ctx.beginPath();
    ctx.arc(780, 100, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(26, 31, 58, 0.5)";
    ctx.beginPath();
    ctx.arc(795, 90, 38, 0, Math.PI * 2);
    ctx.fill();

    // 遠景ビル
    ctx.fillStyle = "#141828";
    const buildings = [
      [40, 260, 90], [150, 300, 70], [240, 230, 110], [370, 310, 60],
      [450, 250, 100], [570, 290, 80], [680, 240, 95], [800, 300, 75], [880, 260, 70],
    ];
    for (const [bx, bh, bw] of buildings) {
      ctx.fillRect(bx, STAGE.FLOOR_Y - bh, bw, bh);
    }
    // 窓明かり
    ctx.fillStyle = "rgba(255, 220, 130, 0.35)";
    for (const [bx, bh, bw] of buildings) {
      for (let wy = STAGE.FLOOR_Y - bh + 14; wy < STAGE.FLOOR_Y - 16; wy += 24) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 20) {
          if ((wx * 7 + wy * 13) % 5 < 2) ctx.fillRect(wx, wy, 8, 10);
        }
      }
    }

    // 地面
    ctx.fillStyle = "#2a2530";
    ctx.fillRect(0, STAGE.FLOOR_Y, STAGE.WIDTH, STAGE.HEIGHT - STAGE.FLOOR_Y);
    ctx.strokeStyle = "#4a4258";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, STAGE.FLOOR_Y);
    ctx.lineTo(STAGE.WIDTH, STAGE.FLOOR_Y);
    ctx.stroke();

    if (dim) {
      ctx.fillStyle = "rgba(10, 12, 20, 0.55)";
      ctx.fillRect(0, 0, STAGE.WIDTH, STAGE.HEIGHT);
    }
  }

  drawHud(ctx) {
    const barW = 380, barH = 26, margin = 30, top = 24;

    for (const [f, alignRight] of [[this.p1, false], [this.p2, true]]) {
      if (!f) continue;
      const x = alignRight ? STAGE.WIDTH - margin - barW : margin;
      // 枠
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(x - 3, top - 3, barW + 6, barH + 6);
      // 減った部分(赤)
      ctx.fillStyle = "#7a2020";
      ctx.fillRect(x, top, barW, barH);
      // 残りHP(黄→緑グラデ)
      const ratio = Math.max(0, f.hp / f.def.maxHp);
      const hpColor = ratio > 0.5 ? "#4ade4a" : (ratio > 0.25 ? "#ffd24a" : "#ff5a3a");
      ctx.fillStyle = hpColor;
      const fillW = barW * ratio;
      ctx.fillRect(alignRight ? x + barW - fillW : x, top, fillW, barH);

      // 名前
      ctx.font = "bold 15px sans-serif";
      ctx.fillStyle = "#fff";
      ctx.textAlign = alignRight ? "right" : "left";
      ctx.fillText(`${f.label} ${f.def.name}`, alignRight ? x + barW : x, top + barH + 18);

      // 取得ラウンド(★)
      ctx.font = "16px sans-serif";
      ctx.fillStyle = "#ffdf6b";
      const stars = "★".repeat(f.roundsWon) + "☆".repeat(ROUND.WINS_NEEDED - f.roundsWon);
      ctx.fillText(stars, alignRight ? x + barW : x, top + barH + 38);
    }

    // タイマー
    ctx.textAlign = "center";
    ctx.font = "bold 42px 'Consolas', monospace";
    ctx.fillStyle = this.timeLeft <= 10 ? "#ff5a3a" : "#fff";
    ctx.fillText(String(Math.max(0, this.timeLeft)).padStart(2, "0"),
      STAGE.WIDTH / 2, top + 38);
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#9aa0b8";
    ctx.fillText(`ROUND ${this.roundNumber}`, STAGE.WIDTH / 2, top + 56);
  }

  drawEffects(ctx) {
    for (const e of this.effects) {
      const t = e.frame / e.maxFrame;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 4 * (1 - t) + 1;
      // 放射状の線
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 / 6) * i + t * 0.5;
        const r1 = e.radius * t * 0.5;
        const r2 = e.radius * t;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(angle) * r1, e.y + Math.sin(angle) * r1);
        ctx.lineTo(e.x + Math.cos(angle) * r2, e.y + Math.sin(angle) * r2);
        ctx.stroke();
      }
      ctx.restore();
      e.frame++;
    }
    this.effects = this.effects.filter(e => e.frame < e.maxFrame);
  }

  drawCenterText(ctx, text, subText) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 64px sans-serif";
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#000";
    ctx.strokeText(text, STAGE.WIDTH / 2, STAGE.HEIGHT / 2 - 20);
    ctx.fillStyle = "#ffdf6b";
    ctx.fillText(text, STAGE.WIDTH / 2, STAGE.HEIGHT / 2 - 20);
    if (subText) {
      ctx.font = "bold 24px sans-serif";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 5;
      ctx.strokeText(subText, STAGE.WIDTH / 2, STAGE.HEIGHT / 2 + 30);
      ctx.fillStyle = "#fff";
      ctx.fillText(subText, STAGE.WIDTH / 2, STAGE.HEIGHT / 2 + 30);
    }
    ctx.restore();
  }

  drawFightScene(ctx) {
    ctx.save();
    // 画面揺れ
    if (this.shakeFrames > 0) {
      this.shakeFrames--;
      ctx.translate(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 8);
    }
    this.drawStageBackground(ctx, false);

    // 奥にいる方を先に描く(P2を奥とする)
    this.p2.draw(ctx);
    this.p1.draw(ctx);
    for (const p of this.projectiles) p.draw(ctx);
    this.drawEffects(ctx);
    Debug.drawHitboxes(ctx, this);
    ctx.restore();

    this.drawHud(ctx);
  }

  // ----------------------------------------------------------
  // メインループ
  // ----------------------------------------------------------
  updateAndDraw() {
    const ctx = this.ctx;

    // デバッグキーは常に受け付ける
    Debug.handleKeys(this);

    // ポーズ/スロー制御(戦闘系シーンのみ)
    const battleScene = this.scene === SCENE.FIGHT || this.scene === SCENE.KO ||
      this.scene === SCENE.ROUND_INTRO;
    let shouldUpdate = true;
    if (battleScene) {
      if (Debug.paused) {
        shouldUpdate = Debug.stepOneFrame;
        Debug.stepOneFrame = false;
      } else if (Debug.slowMotion) {
        this.slowMotionCounter = (this.slowMotionCounter + 1) % 4;
        shouldUpdate = this.slowMotionCounter === 0;
      }
    }

    if (shouldUpdate) {
      this.globalFrame++;
      this.sceneFrame++;
      switch (this.scene) {
        case SCENE.TITLE:       this.updateTitle(); break;
        case SCENE.CHAR_SELECT: this.updateCharSelect(); break;
        case SCENE.ROUND_INTRO: this.updateRoundIntro(); break;
        case SCENE.FIGHT:       this.updateFight(); break;
        case SCENE.KO:          this.updateKo(); break;
        case SCENE.MATCH_END:   this.updateMatchEnd(); break;
      }
    }

    // 描画は毎フレーム行う
    switch (this.scene) {
      case SCENE.TITLE:
        this.drawTitle(ctx);
        break;
      case SCENE.CHAR_SELECT:
        this.drawCharSelect(ctx);
        break;
      case SCENE.ROUND_INTRO:
        this.drawFightScene(ctx);
        if (this.sceneFrame < ROUND.INTRO_FRAMES * 0.6) {
          this.drawCenterText(ctx, `ROUND ${this.roundNumber}`);
        } else {
          this.drawCenterText(ctx, "FIGHT!");
        }
        break;
      case SCENE.FIGHT:
        this.drawFightScene(ctx);
        if (Debug.paused) {
          ctx.save();
          ctx.textAlign = "center";
          ctx.font = "bold 20px monospace";
          ctx.fillStyle = "#6fe36f";
          ctx.fillText("PAUSED ([4]でコマ送り)", STAGE.WIDTH / 2, STAGE.HEIGHT - 20);
          ctx.restore();
        }
        break;
      case SCENE.KO:
        this.drawFightScene(ctx);
        this.drawCenterText(ctx, this.roundResultText.split("  ")[0],
          this.roundResultText.split("  ")[1]);
        break;
      case SCENE.MATCH_END:
        this.drawFightScene(ctx);
        this.drawCenterText(ctx,
          this.matchWinner ? `${this.matchWinner.def.name} WINS!` : "DRAW",
          "F / K / Enter でタイトルへ");
        break;
    }

    Debug.updatePanel(this);
    Input.endFrame();
  }
}

// ============================================================
// 起動
// ============================================================
const game = new Game();
game.log("ゲーム起動完了", "system");

function mainLoop() {
  game.updateAndDraw();
  requestAnimationFrame(mainLoop);
}
requestAnimationFrame(mainLoop);
