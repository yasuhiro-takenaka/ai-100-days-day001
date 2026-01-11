(() => {
  // ===== Config =====
  const COLS = 10;
  const ROWS = 20;
  const CELL = 30; // px
  const DROP_START_MS = 750;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const nextCanvas = document.getElementById("next");
  const nextCtx = nextCanvas.getContext("2d");

  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;

  const elScore = document.getElementById("score");
  const elLines = document.getElementById("lines");
  const elLevel = document.getElementById("level");

  const btnStart = document.getElementById("btnStart");
  const btnPause = document.getElementById("btnPause");
  const btnReset = document.getElementById("btnReset");

  const COLORS = {
    I: "#4dd0e1",
    O: "#ffd54f",
    T: "#ba68c8",
    S: "#81c784",
    Z: "#e57373",
    J: "#64b5f6",
    L: "#ffb74d",
    X: "#111827" // grid bg
  };

  // 4x4 matrices
  const SHAPES = {
    I: [
      [0,0,0,0],
      [1,1,1,1],
      [0,0,0,0],
      [0,0,0,0]
    ],
    O: [
      [0,1,1,0],
      [0,1,1,0],
      [0,0,0,0],
      [0,0,0,0]
    ],
    T: [
      [0,1,0,0],
      [1,1,1,0],
      [0,0,0,0],
      [0,0,0,0]
    ],
    S: [
      [0,1,1,0],
      [1,1,0,0],
      [0,0,0,0],
      [0,0,0,0]
    ],
    Z: [
      [1,1,0,0],
      [0,1,1,0],
      [0,0,0,0],
      [0,0,0,0]
    ],
    J: [
      [1,0,0,0],
      [1,1,1,0],
      [0,0,0,0],
      [0,0,0,0]
    ],
    L: [
      [0,0,1,0],
      [1,1,1,0],
      [0,0,0,0],
      [0,0,0,0]
    ]
  };

  const PIECES = Object.keys(SHAPES);

  // ===== State =====
  let board = makeBoard();
  let current = null;
  let next = randomPiece();

  let score = 0;
  let lines = 0;
  let level = 1;

  let dropMs = DROP_START_MS;
  let lastTime = 0;
  let acc = 0;

  let running = false;
  let paused = false;
  let gameOver = false;

  // ===== Helpers =====
  function makeBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function cloneMatrix(m) {
    return m.map(row => row.slice());
  }

  function randomPiece() {
    const type = PIECES[(Math.random() * PIECES.length) | 0];
    return {
      type,
      matrix: cloneMatrix(SHAPES[type]),
      x: 3,
      y: 0
    };
  }

  function rotateCW(matrix) {
    const N = matrix.length; // 4
    const out = Array.from({ length: N }, () => Array(N).fill(0));
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        out[x][N - 1 - y] = matrix[y][x];
      }
    }
    return out;
  }

  function collides(piece, dx = 0, dy = 0, testMatrix = piece.matrix) {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (!testMatrix[y][x]) continue;
        const nx = piece.x + x + dx;
        const ny = piece.y + y + dy;

        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function merge(piece) {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (!piece.matrix[y][x]) continue;
        const bx = piece.x + x;
        const by = piece.y + y;
        if (by >= 0) board[by][bx] = piece.type;
      }
    }
  }

  function clearLines() {
    let cleared = 0;
    outer: for (let y = ROWS - 1; y >= 0; y--) {
      for (let x = 0; x < COLS; x++) {
        if (!board[y][x]) continue outer;
      }
      // full row
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(null));
      cleared++;
      y++; // re-check same y after unshift
    }

    if (cleared > 0) {
      lines += cleared;

      // scoring (classic-ish)
      const lineScore = [0, 100, 300, 500, 800][cleared] || (cleared * 200);
      score += lineScore * level;

      // level up every 10 lines
      const newLevel = Math.floor(lines / 10) + 1;
      if (newLevel !== level) {
        level = newLevel;
        dropMs = Math.max(100, DROP_START_MS - (level - 1) * 60);
      }
      syncUI();
    }
  }

  function spawn() {
    current = next;
    current.x = 3;
    current.y = -1; // allow spawn partially above
    next = randomPiece();

    if (collides(current, 0, 0)) {
      gameOver = true;
      running = false;
    }
  }

  function hardDrop() {
    if (!current) return;
    let d = 0;
    while (!collides(current, 0, d + 1)) d++;
    current.y += d;
    tickLock();
  }

  function tickLock() {
    // lock current
    merge(current);
    clearLines();
    spawn();
  }

  function syncUI() {
    elScore.textContent = String(score);
    elLines.textContent = String(lines);
    elLevel.textContent = String(level);
  }

  // ===== Drawing =====
  function drawCell(g, x, y, color) {
    g.fillStyle = color;
    g.fillRect(x * CELL, y * CELL, CELL, CELL);
    g.strokeStyle = "rgba(255,255,255,0.08)";
    g.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
  }

  function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // background grid
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const v = board[y][x];
        if (v) drawCell(ctx, x, y, COLORS[v]);
        else {
          // subtle grid
          ctx.strokeStyle = "rgba(255,255,255,0.04)";
          ctx.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
        }
      }
    }

    // current piece
    if (current) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if (!current.matrix[y][x]) continue;
          const px = current.x + x;
          const py = current.y + y;
          if (py >= 0) drawCell(ctx, px, py, COLORS[current.type]);
        }
      }

      // ghost piece
      let d = 0;
      while (!collides(current, 0, d + 1)) d++;
      ctx.globalAlpha = 0.25;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if (!current.matrix[y][x]) continue;
          const px = current.x + x;
          const py = current.y + y + d;
          if (py >= 0) drawCell(ctx, px, py, COLORS[current.type]);
        }
      }
      ctx.globalAlpha = 1;
    }

    if (paused) overlay("PAUSED");
    if (gameOver) overlay("GAME OVER");
  }

  function overlay(text) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#e9eefc";
    ctx.font = "bold 36px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    ctx.font = "14px system-ui";
    ctx.fillStyle = "rgba(233,238,252,0.85)";
    ctx.fillText("Enter: Start / R: Reset", canvas.width / 2, canvas.height / 2 + 34);
    ctx.textAlign = "start";
  }

  function drawNext() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    const size = 24;
    const offsetX = 12;
    const offsetY = 12;

    // draw 4x4
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (next.matrix[y][x]) {
          nextCtx.fillStyle = COLORS[next.type];
          nextCtx.fillRect(offsetX + x * size, offsetY + y * size, size, size);
          nextCtx.strokeStyle = "rgba(255,255,255,0.10)";
          nextCtx.strokeRect(offsetX + x * size + 0.5, offsetY + y * size + 0.5, size - 1, size - 1);
        } else {
          nextCtx.strokeStyle = "rgba(255,255,255,0.04)";
          nextCtx.strokeRect(offsetX + x * size + 0.5, offsetY + y * size + 0.5, size - 1, size - 1);
        }
      }
    }
  }

  // ===== Game Loop =====
  function update(ts) {
    if (!running) {
      drawBoard();
      drawNext();
      return;
    }
    if (paused) {
      drawBoard();
      drawNext();
      requestAnimationFrame(update);
      return;
    }

    const delta = ts - lastTime;
    lastTime = ts;
    acc += delta;

    while (acc >= dropMs) {
      stepDown();
      acc -= dropMs;
    }

    drawBoard();
    drawNext();
    requestAnimationFrame(update);
  }

  function stepDown() {
    if (!current) return;
    if (!collides(current, 0, 1)) {
      current.y += 1;
    } else {
      tickLock();
    }
  }

  // ===== Controls =====
  function matrixMinXY(m){
    let minX = 99, minY = 99;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (!m[y][x]) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
      }
    }
    if (minX === 99) minX = 0;
    if (minY === 99) minY = 0;
    return { minX, minY };
  }
  
  function onKeyDown(e) {
    const key = e.key;
  
    // ---- グローバル操作 ----
    if (key === "Enter") start();
    if (key.toLowerCase() === "r") reset();
    if (key.toLowerCase() === "p") togglePause();
  
    if (!running || paused || gameOver) return;
  
    // ---- 移動 ----
    if (key === "ArrowLeft") {
      if (!collides(current, -1, 0)) {
        current.x -= 1;
      }
  
    } else if (key === "ArrowRight") {
      if (!collides(current, 1, 0)) {
        current.x += 1;
      }
  
    // ---- ソフトドロップ ----
    } else if (key === "ArrowDown") {
      if (!collides(current, 0, 1)) {
        current.y += 1;
        score += 1;
        syncUI();
      }
  
    // ---- 回転（★ここが修正ポイント）----
    } else if (key === "ArrowUp") {
      const before = matrixMinXY(current.matrix);
      const rotated = rotateCW(current.matrix);
      const after = matrixMinXY(rotated);
  
      // 回転前後の「詰まり位置」の差分を吸収
      const baseDx = before.minX - after.minX;
      const baseDy = before.minY - after.minY;
  
      // 壁蹴り（左右）＋補正
      const kicks = [0, -1, 1, -2, 2];
      for (const k of kicks) {
        const dx = baseDx + k;
        const dy = baseDy;
  
        if (!collides(current, dx, dy, rotated)) {
          current.matrix = rotated;
          current.x += dx;
          current.y += dy;
          break;
        }
      }
  
    // ---- ハードドロップ ----
    } else if (key === " ") {
      e.preventDefault();
      hardDrop();
    }
  }
  

  // ===== Buttons =====
  function start() {
    if (gameOver) reset();
    if (!running) {
      running = true;
      paused = false;
      if (!current) spawn();
      lastTime = performance.now();
      requestAnimationFrame(update);
    }
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
  }

  function reset() {
    board = makeBoard();
    current = null;
    next = randomPiece();
    score = 0;
    lines = 0;
    level = 1;
    dropMs = DROP_START_MS;
    running = false;
    paused = false;
    gameOver = false;
    syncUI();
    drawBoard();
    drawNext();
  }

  // ===== Init =====
  document.addEventListener("keydown", onKeyDown);
  btnStart.addEventListener("click", start);
  btnPause.addEventListener("click", togglePause);
  btnReset.addEventListener("click", reset);

  reset();
  drawBoard();
  drawNext();
})();


// ===== Mobile Buttons =====
function act(action){
    if (action === "pause") { togglePause(); return; }
  
    // ゲーム開始系（スマホだとEnterが無いので）
    if (!running && !gameOver) start();
    if (gameOver && action !== "pause") { reset(); start(); }
  
    if (!running || paused || gameOver) return;
  
    if (action === "left") {
      if (!collides(current, -1, 0)) current.x -= 1;
    } else if (action === "right") {
      if (!collides(current, 1, 0)) current.x += 1;
    } else if (action === "down") {
      if (!collides(current, 0, 1)) {
        current.y += 1;
        score += 1;
        syncUI();
      }
    } else if (action === "rotate") {
      // キーボードのArrowUpと同じ処理にしたいので、ここは「疑似キー」で呼ぶのが簡単
      // 既存の回転処理が onKeyDown の ArrowUp にある前提
      onKeyDown({ key: "ArrowUp", preventDefault: ()=>{} });
    } else if (action === "drop") {
      hardDrop();
    }
  }
  
  document.querySelectorAll(".ctrl").forEach(btn => {
    const action = btn.dataset.act;
  
    // クリックよりタッチ優先（iOSの遅延回避）
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      act(action);
    });
  });

  
  // ===== Swipe on canvas (optional) =====
let touchStartX = null;
let touchStartY = null;
let lastMoveTs = 0;

canvas.addEventListener("pointerdown", (e) => {
  // タッチ開始
  touchStartX = e.clientX;
  touchStartY = e.clientY;
});

canvas.addEventListener("pointermove", (e) => {
  if (touchStartX == null || touchStartY == null) return;

  const dx = e.clientX - touchStartX;
  const dy = e.clientY - touchStartY;

  // 連続移動の暴発防止（ミリ秒制限）
  const now = performance.now();
  if (now - lastMoveTs < 60) return;

  // 横スワイプ：左右移動
  if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) {
    act(dx > 0 ? "right" : "left");
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    lastMoveTs = now;
  }

  // 下スワイプ：ソフトドロップ
  if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx) && dy > 0) {
    act("down");
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    lastMoveTs = now;
  }
});

canvas.addEventListener("pointerup", () => {
  touchStartX = null;
  touchStartY = null;
});

// タップ：回転（ちょい便利）
canvas.addEventListener("click", () => act("rotate"));
