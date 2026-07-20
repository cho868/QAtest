// ============================================================
// ファイター(キャラクター)本体
// 状態機械 + 物理 + 当たり判定 + 描画
// ============================================================

class Projectile {
  constructor(owner, attack) {
    const spec = attack.projectile;
    this.owner = owner;
    this.attack = attack;
    this.dir = owner.facing;
    this.x = owner.x + owner.facing * (owner.def.width / 2 + spec.w / 2);
    this.y = owner.y + spec.y;
    this.w = spec.w;
    this.h = spec.h;
    this.speed = spec.speed;
    this.color = spec.color;
    this.alive = true;
    this.age = 0;
  }

  update() {
    this.x += this.dir * this.speed;
    this.age++;
    if (this.x < -60 || this.x > STAGE.WIDTH + 60) this.alive = false;
  }

  rect() {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }

  draw(ctx) {
    const r = this.rect();
    ctx.save();
    // 本体
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y, this.w / 2, this.h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // 尾を引くエフェクト
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(this.x - this.dir * this.w * 0.7, this.y,
      this.w / 2.5, this.h / 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class Fighter {
  constructor(charDef, playerIndex) {
    this.def = charDef;
    this.playerIndex = playerIndex; // 0 = P1, 1 = P2
    this.label = playerIndex === 0 ? "P1" : "P2";
    this.reset(playerIndex === 0 ? 280 : STAGE.WIDTH - 280, playerIndex === 0 ? 1 : -1);
    this.hp = charDef.maxHp;
    this.roundsWon = 0;
  }

  // ラウンド開始位置に戻す(HPも全回復)
  reset(x, facing) {
    this.x = x;
    this.y = STAGE.FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.def.maxHp;
    this.state = STATE.IDLE;
    this.stateFrame = 0;       // 現在の状態に入ってからのフレーム数
    this.currentAttack = null; // 攻撃中の攻撃データ
    this.attackHasHit = false; // 同一攻撃の多段ヒット防止
    this.stunFrames = 0;       // hitstun / blockstun の残り
    this.comboCount = 0;       // 受けているコンボ数(被弾側でカウント)
    this.invincible = false;   // デバッグ用
    this.controlEnabled = true;
  }

  get grounded() { return this.y >= STAGE.FLOOR_Y; }
  get crouching() { return this.state === STATE.CROUCH; }
  get currentHeight() {
    return this.crouching ? this.def.crouchHeight : this.def.height;
  }

  // 食らい判定(足元中心の矩形)
  hurtbox() {
    const h = this.currentHeight;
    return { x: this.x - this.def.width / 2, y: this.y - h, w: this.def.width, h };
  }

  // 現在アクティブな攻撃判定。なければ null
  activeHitbox() {
    if (this.state !== STATE.ATTACK || !this.currentAttack) return null;
    const a = this.currentAttack;
    if (a.type === "projectile") return null; // 飛び道具は別管理
    const inActive = this.stateFrame >= a.startup &&
                     this.stateFrame < a.startup + a.active;
    if (!inActive || this.attackHasHit) return null;
    const hb = a.hitbox;
    const x = this.facing === 1 ? this.x + hb.x : this.x - hb.x - hb.w;
    // しゃがみ攻撃は判定を下げる
    const yOffset = this.attackFromCrouch ? this.def.height - this.def.crouchHeight : 0;
    return { x, y: this.y + hb.y + yOffset, w: hb.w, h: hb.h };
  }

  canAct() {
    return (this.state === STATE.IDLE || this.state === STATE.WALK ||
            this.state === STATE.CROUCH) && this.controlEnabled;
  }

  startAttack(kind, game) {
    const attack = this.def.attacks[kind];
    if (!attack) return;
    this.attackFromCrouch = this.crouching;
    this.state = STATE.ATTACK;
    this.stateFrame = 0;
    this.currentAttack = attack;
    this.attackKind = kind;
    this.attackHasHit = false;
    this.vx = 0;
    Sound.whiff();
    game.log(`${this.label} ${this.def.name}: ${attack.name} 発生`, "system");
  }

  update(input, opponent, game) {
    this.stateFrame++;

    // --- 重力・空中挙動 ---
    if (!this.grounded || this.vy < 0) {
      this.vy += PHYSICS.GRAVITY;
      this.y += this.vy;
      if (this.y >= STAGE.FLOOR_Y) {
        this.y = STAGE.FLOOR_Y;
        this.vy = 0;
        if (this.state === STATE.JUMP) this.setState(STATE.IDLE);
        if (this.state === STATE.KNOCKDOWN && this.stateFrame > 30) {
          // 受け身: 着地後に自動で起き上がる
          this.setState(STATE.IDLE);
          this.comboCount = 0;
        }
      }
    }

    // --- 硬直(のけぞり/ガード硬直)---
    if (this.state === STATE.HITSTUN || this.state === STATE.BLOCKSTUN) {
      this.stunFrames--;
      this.x += this.vx;
      this.vx *= PHYSICS.FRICTION;
      if (this.stunFrames <= 0) {
        this.setState(STATE.IDLE);
        this.comboCount = 0;
      }
      this.clampToStage();
      return;
    }

    if (this.state === STATE.KO || this.state === STATE.KNOCKDOWN) {
      this.x += this.vx;
      this.vx *= PHYSICS.FRICTION;
      this.clampToStage();
      return;
    }

    // --- 攻撃中 ---
    if (this.state === STATE.ATTACK) {
      const a = this.currentAttack;
      // 飛び道具は発生フレームちょうどで弾を生成
      if (a.type === "projectile" && this.stateFrame === a.startup) {
        game.spawnProjectile(new Projectile(this, a));
        Sound.projectile();
      }
      if (this.stateFrame >= a.startup + a.active + a.recovery) {
        this.setState(this.attackFromCrouch ? STATE.CROUCH : STATE.IDLE);
        this.currentAttack = null;
      }
      this.clampToStage();
      return;
    }

    if (!this.controlEnabled || !input) {
      if (this.grounded && this.state === STATE.WALK) this.setState(STATE.IDLE);
      this.clampToStage();
      return;
    }

    // --- 向きの自動更新(地上でニュートラルな時のみ)---
    if (this.grounded && this.state !== STATE.JUMP) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    // --- 攻撃入力 ---
    if (this.canAct()) {
      if (input.lightPressed)   { this.startAttack("light", game); return; }
      if (input.heavyPressed)   { this.startAttack("heavy", game); return; }
      if (input.specialPressed) { this.startAttack("special", game); return; }
    }

    // --- 地上移動 ---
    if (this.grounded && this.state !== STATE.JUMP) {
      if (input.down) {
        this.setStateIfChanged(STATE.CROUCH);
        this.vx = 0;
      } else if (input.up) {
        this.vy = this.def.jumpVelocity;
        this.y += this.vy; // 即座に浮かせて grounded を外す
        this.setState(STATE.JUMP);
        Sound.jump();
      } else if (input.left) {
        this.vx = -this.def.walkSpeed;
        this.setStateIfChanged(STATE.WALK);
      } else if (input.right) {
        this.vx = this.def.walkSpeed;
        this.setStateIfChanged(STATE.WALK);
      } else {
        this.vx = 0;
        this.setStateIfChanged(STATE.IDLE);
      }
    } else if (this.state === STATE.JUMP) {
      // 空中でも左右に少しだけ影響を与えられる
      if (input.left) this.vx = Math.max(this.vx - 0.4, -this.def.walkSpeed);
      if (input.right) this.vx = Math.min(this.vx + 0.4, this.def.walkSpeed);
    }

    this.x += this.vx;
    this.clampToStage();
  }

  // ガード成立判定: 地上で相手と反対方向に入力している
  isBlocking(input) {
    if (!input || !this.grounded) return false;
    if (this.state === STATE.ATTACK || this.state === STATE.HITSTUN ||
        this.state === STATE.KNOCKDOWN || this.state === STATE.KO) return false;
    return (this.facing === 1 && input.left) || (this.facing === -1 && input.right);
  }

  // 被弾処理。ガードしていれば blockstun、そうでなければ hitstun
  receiveHit(attack, attackerFacing, blocked, game, sourceLabel) {
    if (this.invincible) {
      game.log(`${this.label} は無敵のためノーダメージ`, "system");
      return { blocked: false, damage: 0, invincible: true };
    }

    const dir = attackerFacing;
    if (blocked) {
      const chip = attack.chipDamage || 0;
      this.hp = Math.max(0, this.hp - chip);
      this.setState(STATE.BLOCKSTUN);
      this.stunFrames = attack.blockstun;
      this.vx = dir * attack.knockback * 0.5;
      Sound.block();
      game.log(
        `${sourceLabel} の ${attack.name} を ${this.label} がガード` +
        (chip > 0 ? ` (削り ${chip})` : ""), "hit");
      return { blocked: true, damage: chip };
    }

    this.comboCount++;
    // コンボ補正: 2ヒット目以降はダメージ 80%, 60%, 50%(下限)
    const scaling = [1, 0.8, 0.6][this.comboCount - 1] ?? 0.5;
    const damage = Math.max(1, Math.round(attack.damage * scaling));
    this.hp = Math.max(0, this.hp - damage);
    this.vx = dir * attack.knockback;

    if (this.hp <= 0) {
      this.setState(STATE.KO);
      this.vy = -8;
      this.y -= 1;
      Sound.ko();
    } else if (attack.knockback >= 8 || !this.grounded) {
      // 強い攻撃・空中ヒットはダウン
      this.setState(STATE.KNOCKDOWN);
      this.vy = -6;
      this.y -= 1;
      Sound.hitHeavy();
    } else {
      this.setState(STATE.HITSTUN);
      this.stunFrames = attack.hitstun;
      attack.damage >= 10 ? Sound.hitHeavy() : Sound.hitLight();
    }

    game.log(
      `${sourceLabel} の ${attack.name} が ${this.label} にヒット! ` +
      `${damage}ダメージ (残HP ${this.hp})` +
      (this.comboCount > 1 ? ` [${this.comboCount}コンボ]` : ""), "hit");
    return { blocked: false, damage };
  }

  setState(state) {
    this.state = state;
    this.stateFrame = 0;
  }

  setStateIfChanged(state) {
    if (this.state !== state) this.setState(state);
  }

  clampToStage() {
    const half = this.def.width / 2;
    this.x = Math.max(STAGE.WALL_MARGIN + half,
             Math.min(STAGE.WIDTH - STAGE.WALL_MARGIN - half, this.x));
  }

  // ------------------------------------------------------------
  // 描画: シンプルなロボット風ファイター(外部画像不要)
  // ------------------------------------------------------------
  draw(ctx) {
    const { color, subColor } = this.def;
    const w = this.def.width;
    const h = this.currentHeight;
    const x = this.x;
    const footY = this.y;
    const f = this.facing;

    ctx.save();

    // KO/ダウン時は倒れた描画
    if (this.state === STATE.KO || this.state === STATE.KNOCKDOWN) {
      ctx.translate(x, footY - 14);
      ctx.rotate(-f * Math.PI / 2 * 0.92);
      this.drawBody(ctx, 0, 14, w, this.def.height, color, subColor, f, true);
      ctx.restore();
      return;
    }

    // のけぞり時は少し傾ける
    if (this.state === STATE.HITSTUN) {
      ctx.translate(x, footY);
      ctx.rotate(-f * 0.12);
      ctx.translate(-x, -footY);
    }

    this.drawBody(ctx, x, footY, w, h, color, subColor, f, false);

    // 攻撃時の手足エフェクト
    if (this.state === STATE.ATTACK && this.currentAttack &&
        this.currentAttack.type !== "projectile") {
      const a = this.currentAttack;
      const progress = Math.min(1, this.stateFrame / a.startup);
      const yOffset = this.attackFromCrouch ? this.def.height - this.def.crouchHeight : 0;
      const limbY = footY + a.hitbox.y + yOffset + a.hitbox.h / 2;
      const reach = (a.hitbox.x + a.hitbox.w * 0.8) * progress;
      ctx.strokeStyle = color;
      ctx.lineWidth = this.attackKind === "heavy" ? 12 : 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x + f * w * 0.2, limbY);
      ctx.lineTo(x + f * reach, limbY);
      ctx.stroke();
      // 拳
      ctx.fillStyle = "#f5e6c8";
      ctx.beginPath();
      ctx.arc(x + f * reach, limbY, this.attackKind === "heavy" ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // ガードエフェクト
    if (this.state === STATE.BLOCK || this.state === STATE.BLOCKSTUN ||
        this.blockingVisual) {
      ctx.strokeStyle = "rgba(120, 220, 255, 0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + f * (w / 2 + 8), footY - h * 0.55, h * 0.42,
        -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawBody(ctx, x, footY, w, h, color, subColor, f, lying) {
    const bodyW = w * 0.85;
    const headR = w * 0.28;
    const torsoTop = footY - h + headR * 2 + 4;
    const torsoH = h - headR * 2 - 4 - h * 0.32;

    // 脚
    ctx.strokeStyle = subColor;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    const legTop = footY - h * 0.32;
    const walkSwing = this.state === STATE.WALK ? Math.sin(this.stateFrame * 0.3) * 8 : 0;
    ctx.beginPath();
    ctx.moveTo(x - bodyW * 0.18, legTop);
    ctx.lineTo(x - bodyW * 0.22 + walkSwing, footY - 2);
    ctx.moveTo(x + bodyW * 0.18, legTop);
    ctx.lineTo(x + bodyW * 0.22 - walkSwing, footY - 2);
    ctx.stroke();

    // 胴体
    ctx.fillStyle = color;
    roundRect(ctx, x - bodyW / 2, torsoTop, bodyW, torsoH, 8);
    ctx.fill();
    // 胴のライン
    ctx.fillStyle = subColor;
    roundRect(ctx, x - bodyW / 2, torsoTop + torsoH * 0.55, bodyW, torsoH * 0.18, 4);
    ctx.fill();

    // 頭
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, footY - h + headR, headR, 0, Math.PI * 2);
    ctx.fill();
    // 目(バイザー)
    ctx.fillStyle = lying || this.state === STATE.KO ? "#333" : "#fff";
    const eyeW = headR * 0.9;
    ctx.fillRect(x + f * headR * 0.1 - (f === 1 ? 0 : eyeW),
      footY - h + headR * 0.75, eyeW, headR * 0.45);
  }
}

// Canvas 用の角丸矩形ヘルパー
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 矩形同士の当たり判定
function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}
