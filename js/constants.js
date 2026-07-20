// ============================================================
// BURST FIGHTERS - 定数・キャラクター定義
// フレームデータはすべて 60fps 基準
// ============================================================

const STAGE = {
  WIDTH: 960,
  HEIGHT: 540,
  FLOOR_Y: 470,        // 地面のY座標
  WALL_MARGIN: 30,     // 画面端の壁
};

const ROUND = {
  TIME_LIMIT: 99,      // 秒
  WINS_NEEDED: 2,      // 2本先取(BO3)
  INTRO_FRAMES: 150,   // "ROUND N ... FIGHT!" の表示時間
  KO_FRAMES: 120,      // K.O. 演出時間
};

const PHYSICS = {
  GRAVITY: 0.7,
  FRICTION: 0.85,
};

// 攻撃定義:
//   startup:  発生前フレーム(この間は攻撃判定なし)
//   active:   攻撃判定が有効なフレーム数
//   recovery: 硬直フレーム
//   damage:   基本ダメージ
//   hitstun:  ヒット時に相手が固まるフレーム
//   blockstun:ガード時に相手が固まるフレーム
//   knockback:ヒット時のノックバック速度
//   hitbox:   攻撃判定 { x, y, w, h } (キャラ原点=足元中心、右向き基準)
const CHARACTERS = {
  hayate: {
    id: "hayate",
    name: "HAYATE",
    description: "スピード型。手数で押すテクニカルキャラ。",
    color: "#3fa7ff",
    subColor: "#1c5f9e",
    maxHp: 100,
    walkSpeed: 3.4,
    jumpVelocity: -15,
    width: 44,
    height: 110,
    crouchHeight: 66,
    attacks: {
      light: {
        name: "ジャブ",
        startup: 4, active: 3, recovery: 7,
        damage: 5, chipDamage: 0,
        hitstun: 14, blockstun: 8,
        knockback: 2.5,
        hitbox: { x: 20, y: -95, w: 46, h: 22 },
      },
      heavy: {
        name: "回し蹴り",
        startup: 10, active: 4, recovery: 16,
        damage: 12, chipDamage: 0,
        hitstun: 22, blockstun: 12,
        knockback: 7,
        hitbox: { x: 24, y: -100, w: 58, h: 34 },
      },
      special: {
        name: "疾風弾",
        type: "projectile",
        startup: 12, active: 2, recovery: 22,
        damage: 8, chipDamage: 2,
        hitstun: 18, blockstun: 14,
        knockback: 5,
        projectile: { speed: 7, w: 34, h: 20, y: -78, color: "#7fd4ff" },
      },
    },
  },

  ganzan: {
    id: "ganzan",
    name: "GANZAN",
    description: "パワー型。一撃が重いが足が遅い。",
    color: "#ff6b3f",
    subColor: "#9e3a1c",
    maxHp: 120,
    walkSpeed: 2.2,
    jumpVelocity: -13,
    width: 56,
    height: 118,
    crouchHeight: 74,
    attacks: {
      light: {
        name: "掌打",
        startup: 6, active: 3, recovery: 9,
        damage: 7, chipDamage: 0,
        hitstun: 15, blockstun: 9,
        knockback: 3.5,
        hitbox: { x: 22, y: -100, w: 48, h: 26 },
      },
      heavy: {
        name: "岩砕き",
        startup: 14, active: 5, recovery: 20,
        damage: 18, chipDamage: 0,
        hitstun: 26, blockstun: 15,
        knockback: 9,
        hitbox: { x: 26, y: -108, w: 62, h: 44 },
      },
      special: {
        name: "地烈波",
        type: "projectile",
        startup: 16, active: 2, recovery: 26,
        damage: 11, chipDamage: 3,
        hitstun: 20, blockstun: 16,
        knockback: 6,
        projectile: { speed: 5, w: 40, h: 26, y: -40, color: "#ffb46b" },
      },
    },
  },
};

// ファイター状態一覧(デバッグHUDにもこの名前が出る)
const STATE = {
  IDLE: "idle",
  WALK: "walk",
  JUMP: "jump",
  CROUCH: "crouch",
  ATTACK: "attack",
  BLOCK: "block",
  BLOCKSTUN: "blockstun",
  HITSTUN: "hitstun",
  KNOCKDOWN: "knockdown",
  KO: "ko",
};

// ゲームシーン
const SCENE = {
  TITLE: "title",
  CHAR_SELECT: "char_select",
  ROUND_INTRO: "round_intro",
  FIGHT: "fight",
  KO: "ko",
  ROUND_END: "round_end",
  MATCH_END: "match_end",
};
