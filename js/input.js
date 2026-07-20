// ============================================================
// キーボード入力管理
// pressed: 今フレームで押された瞬間だけ true (エッジ検出)
// held:    押しっぱなしの間 true
// ============================================================

const Input = (() => {
  const held = new Set();
  const pressedThisFrame = new Set();

  const P1_KEYS = {
    left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS",
    light: "KeyF", heavy: "KeyG", special: "KeyH",
  };
  const P2_KEYS = {
    left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown",
    light: "KeyK", heavy: "KeyL", special: "Semicolon",
  };

  window.addEventListener("keydown", (e) => {
    // ゲーム操作キーのスクロール等を抑止
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (!held.has(e.code)) pressedThisFrame.add(e.code);
    held.add(e.code);
    Sound.unlock();
  });

  window.addEventListener("keyup", (e) => {
    held.delete(e.code);
  });

  // ウィンドウ非アクティブ時にキーが押しっぱなし扱いになるのを防ぐ
  window.addEventListener("blur", () => {
    held.clear();
    pressedThisFrame.clear();
  });

  function forPlayer(mapping) {
    return {
      left: held.has(mapping.left),
      right: held.has(mapping.right),
      up: held.has(mapping.up),
      down: held.has(mapping.down),
      lightPressed: pressedThisFrame.has(mapping.light),
      heavyPressed: pressedThisFrame.has(mapping.heavy),
      specialPressed: pressedThisFrame.has(mapping.special),
    };
  }

  return {
    p1: () => forPlayer(P1_KEYS),
    p2: () => forPlayer(P2_KEYS),
    isHeld: (code) => held.has(code),
    wasPressed: (code) => pressedThisFrame.has(code),
    // 毎フレームの最後に呼ぶ
    endFrame: () => pressedThisFrame.clear(),
  };
})();
