// ============================================================
// CPU 対戦相手の簡易AI
// 数十フレームごとに状況を見て行動を決める状態機械
// ============================================================

class CpuBrain {
  constructor(fighter) {
    this.fighter = fighter;
    this.decisionCooldown = 0;
    this.plan = "approach";       // approach | retreat | pressure | zone
    this.planFrames = 0;
    this.virtualInput = this.emptyInput();
    this.enabled = true;
  }

  emptyInput() {
    return {
      left: false, right: false, up: false, down: false,
      lightPressed: false, heavyPressed: false, specialPressed: false,
    };
  }

  // 毎フレーム呼ばれ、仮想入力を返す
  think(opponent, projectiles) {
    const input = this.emptyInput();
    if (!this.enabled) return input;

    const me = this.fighter;
    const dist = Math.abs(opponent.x - me.x);
    const towardDir = opponent.x > me.x ? 1 : -1;
    const toward = towardDir === 1 ? "right" : "left";
    const away = towardDir === 1 ? "left" : "right";

    // 飛び道具が近づいていたら反応(ガード or ジャンプ)
    const incoming = projectiles.find(p =>
      p.owner !== me &&
      Math.abs(p.x - me.x) < 140 &&
      Math.sign(me.x - p.x) === p.dir);
    if (incoming && me.grounded) {
      if (Math.random() < 0.5) {
        input[away] = true; // ガード方向に入れる
      } else if (Math.abs(incoming.x - me.x) < 90) {
        input.up = true;
      }
      return input;
    }

    // 相手の攻撃発生中は一定確率でガード
    if (opponent.state === STATE.ATTACK && dist < 160 && me.grounded &&
        Math.random() < 0.35) {
      input[away] = true;
      return input;
    }

    // プラン切り替え
    this.planFrames--;
    if (this.planFrames <= 0) {
      const roll = Math.random();
      if (dist > 350)      this.plan = roll < 0.55 ? "approach" : "zone";
      else if (dist > 150) this.plan = roll < 0.7 ? "approach" : "zone";
      else                 this.plan = roll < 0.65 ? "pressure" : "retreat";
      this.planFrames = 30 + Math.floor(Math.random() * 45);
    }

    this.decisionCooldown--;

    switch (this.plan) {
      case "approach":
        input[toward] = true;
        // 接近しながらたまに飛び込み
        if (dist < 220 && dist > 120 && Math.random() < 0.01) input.up = true;
        break;
      case "retreat":
        input[away] = true;
        break;
      case "zone":
        if (this.decisionCooldown <= 0 && me.canAct()) {
          input.specialPressed = true;
          this.decisionCooldown = 60;
        } else if (dist < 200) {
          input[away] = true;
        }
        break;
      case "pressure":
        if (dist > 95) {
          input[toward] = true;
        } else if (this.decisionCooldown <= 0 && me.canAct()) {
          const roll = Math.random();
          if (roll < 0.55) input.lightPressed = true;
          else if (roll < 0.9) input.heavyPressed = true;
          else input.down = true;
          this.decisionCooldown = 18 + Math.floor(Math.random() * 20);
        }
        break;
    }

    return input;
  }
}
