(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const levelEl = document.getElementById("levelValue");
  const speedEl = document.getElementById("speedValue");
  const bestEl = document.getElementById("bestValue");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const finalStats = document.getElementById("finalStats");
  const finalScoreEl = document.getElementById("finalScore");
  const finalLevelEl = document.getElementById("finalLevel");
  const startBtn = document.getElementById("startBtn");
  const pauseBtn = document.getElementById("pauseBtn");

  const leftBtn = document.getElementById("leftBtn");
  const rightBtn = document.getElementById("rightBtn");
  const boostBtn = document.getElementById("boostBtn");

  const ROAD_LEFT = 44;
  const ROAD_RIGHT = canvas.width - 44;
  const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT;
  const LANE_COUNT = 3;
  const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;

  const BEST_KEY = "turbo_lane_best_score";
  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  bestEl.textContent = bestScore;

  const input = {
    left: false,
    right: false,
    boost: false,
  };

  let state = "menu"; // menu | playing | paused | gameover
  let score = 0;
  let level = 1;
  let baseSpeed = 240;
  let roadOffset = 0;
  let spawnTimer = 0;
  let coinTimer = 0;
  let lastTime = 0;

  const player = {
    width: 44,
    height: 76,
    x: canvas.width / 2 - 22,
    y: canvas.height - 104,
    vx: 0,
    speed: 320,
    color: "#38bdf8",
  };

  let obstacles = [];
  let coins = [];

  function resetGame() {
    score = 0;
    level = 1;
    baseSpeed = 240;
    roadOffset = 0;
    spawnTimer = 0.6;
    coinTimer = 1.5;
    obstacles = [];
    coins = [];
    player.x = canvas.width / 2 - player.width / 2;
    player.vx = 0;
    updateHud(baseSpeed);
  }

  function startGame() {
    resetGame();
    state = "playing";
    overlay.classList.add("hidden");
    finalStats.classList.add("hidden");
    pauseBtn.textContent = "⏸";
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      pauseBtn.textContent = "▶";
      overlayTitle.textContent = "PAUSED";
      overlaySubtitle.textContent = "Take a breather. Ready when you are.";
      finalStats.classList.add("hidden");
      startBtn.textContent = "RESUME";
      overlay.classList.remove("hidden");
    } else if (state === "paused") {
      state = "playing";
      pauseBtn.textContent = "⏸";
      overlay.classList.add("hidden");
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function gameOver() {
    state = "gameover";
    if (score > bestScore) {
      bestScore = Math.floor(score);
      localStorage.setItem(BEST_KEY, String(bestScore));
      bestEl.textContent = bestScore;
    }
    overlayTitle.textContent = "CRASHED!";
    overlaySubtitle.textContent = "Watch out for oncoming traffic and road cones.";
    finalScoreEl.textContent = Math.floor(score);
    finalLevelEl.textContent = level;
    finalStats.classList.remove("hidden");
    startBtn.textContent = "RACE AGAIN";
    overlay.classList.remove("hidden");
  }

  function updateHud(currentSpeed) {
    scoreEl.textContent = Math.floor(score);
    levelEl.textContent = level;
    const mph = Math.round(currentSpeed / 4);
    speedEl.textContent = `${mph} mph`;
  }

  function spawnObstacle() {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const isCone = Math.random() < 0.25;
    const width = isCone ? 30 : 44;
    const height = isCone ? 30 : 74;
    const x = ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - width) / 2;

    // Avoid spawning directly on top of another obstacle near the top
    const tooClose = obstacles.some((o) => o.y < 130 && Math.abs(o.x - x) < 40);
    if (tooClose) return;

    const palette = ["#ef4444", "#a855f7", "#22c55e", "#f97316"];
    obstacles.push({
      x,
      y: -height - 10,
      width,
      height,
      type: isCone ? "cone" : "car",
      color: isCone ? "#f59e0b" : palette[Math.floor(Math.random() * palette.length)],
      speedFactor: isCone ? 1 : 0.72 + Math.random() * 0.25,
    });
  }

  function spawnCoin() {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const size = 22;
    const x = ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - size) / 2;
    coins.push({
      x,
      y: -size - 10,
      size,
    });
  }

  function rectsOverlap(a, b) {
    const pad = 5;
    return (
      a.x + pad < b.x + b.width - pad &&
      a.x + a.width - pad > b.x + pad &&
      a.y + pad < b.y + b.height - pad &&
      a.y + a.height - pad > b.y + pad
    );
  }

  function update(dt) {
    level = 1 + Math.floor(score / 250);
    baseSpeed = 240 + (level - 1) * 32;
    const currentSpeed = input.boost ? baseSpeed * 1.45 : baseSpeed;

    roadOffset = (roadOffset + currentSpeed * dt) % 64;
    score += (currentSpeed / 30) * dt;

    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;

    player.x += moveDir * player.speed * dt;
    if (player.x < ROAD_LEFT + 6) player.x = ROAD_LEFT + 6;
    if (player.x + player.width > ROAD_RIGHT - 6) {
      player.x = ROAD_RIGHT - 6 - player.width;
    }

    spawnTimer -= dt;
    const spawnInterval = Math.max(0.45, 1.25 - (level - 1) * 0.08);
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = spawnInterval * (0.8 + Math.random() * 0.4);
    }

    coinTimer -= dt;
    if (coinTimer <= 0) {
      spawnCoin();
      coinTimer = 1.6 + Math.random() * 1.4;
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.y += currentSpeed * o.speedFactor * dt;

      if (rectsOverlap(player, o)) {
        gameOver();
        return;
      }

      if (o.y > canvas.height + 40) {
        obstacles.splice(i, 1);
      }
    }

    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.y += currentSpeed * dt;

      const coinBox = { x: c.x, y: c.y, width: c.size, height: c.size };
      if (rectsOverlap(player, coinBox)) {
        score += 50;
        coins.splice(i, 1);
        continue;
      }

      if (c.y > canvas.height + 30) {
        coins.splice(i, 1);
      }
    }

    updateHud(currentSpeed);
  }

  function drawCar(x, y, w, h, color, isPlayer = false) {
    // Body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();

    // Windshield
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(x + 6, y + (isPlayer ? 14 : h - 30), w - 12, 16, 4);
    ctx.fill();

    // Headlights / Taillights
    ctx.fillStyle = isPlayer ? "#fef08a" : "#fca5a5";
    const lightY = isPlayer ? y + 3 : y + h - 6;
    ctx.fillRect(x + 6, lightY, 8, 4);
    ctx.fillRect(x + w - 14, lightY, 8, 4);
  }

  function draw() {
    // Grass shoulders
    ctx.fillStyle = "#14532d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Road
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, canvas.height);

    // Road borders
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(ROAD_LEFT - 4, 0, 4, canvas.height);
    ctx.fillRect(ROAD_RIGHT, 0, 4, canvas.height);

    // Dashed lane dividers
    ctx.fillStyle = "rgba(248, 250, 252, 0.55)";
    for (let lane = 1; lane < LANE_COUNT; lane++) {
      const lx = ROAD_LEFT + lane * LANE_WIDTH - 2;
      for (let y = -64 + roadOffset; y < canvas.height; y += 64) {
        ctx.fillRect(lx, y, 4, 34);
      }
    }

    // Coins
    for (const c of coins) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(c.x + c.size / 2, c.y + c.size / 2, c.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Obstacles
    for (const o of obstacles) {
      if (o.type === "cone") {
        ctx.fillStyle = o.color;
        ctx.beginPath();
        ctx.moveTo(o.x + o.width / 2, o.y);
        ctx.lineTo(o.x + o.width, o.y + o.height);
        ctx.lineTo(o.x, o.y + o.height);
        ctx.closePath();
        ctx.fill();
      } else {
        drawCar(o.x, o.y, o.width, o.height, o.color, false);
      }
    }

    // Player car
    drawCar(player.x, player.y, player.width, player.height, player.color, true);

    // Boost flame
    if (input.boost && state === "playing") {
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(player.x + 12, player.y + player.height);
      ctx.lineTo(player.x + player.width / 2, player.y + player.height + 16 + Math.random() * 6);
      ctx.lineTo(player.x + player.width - 12, player.y + player.height);
      ctx.closePath();
      ctx.fill();
    }
  }

  function loop(now) {
    if (state !== "playing") return;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    draw();

    if (state === "playing") {
      requestAnimationFrame(loop);
    }
  }

  // Keyboard controls
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") input.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") input.right = true;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") input.boost = true;
    if (e.code === "Space") {
      e.preventDefault();
      if (state === "menu" || state === "gameover") {
        startGame();
      } else {
        togglePause();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") input.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") input.right = false;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") input.boost = false;
  });

  // Touch / pointer controls
  function bindHold(btn, key) {
    const on = (e) => {
      e.preventDefault();
      input[key] = true;
    };
    const off = (e) => {
      e.preventDefault();
      input[key] = false;
    };
    btn.addEventListener("pointerdown", on);
    btn.addEventListener("pointerup", off);
    btn.addEventListener("pointercancel", off);
    btn.addEventListener("pointerleave", off);
  }

  bindHold(leftBtn, "left");
  bindHold(rightBtn, "right");
  bindHold(boostBtn, "boost");

  startBtn.addEventListener("click", () => {
    if (state === "paused") {
      togglePause();
    } else {
      startGame();
    }
  });

  pauseBtn.addEventListener("click", togglePause);

  // Initial render
  draw();
})();
