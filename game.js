(() => {
  const canvas = document.getElementById("gameCanvas");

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

  // Road & lane constants (world units)
  const LANE_COUNT = 3;
  const LANE_WIDTH = 3.0;
  const ROAD_WIDTH = LANE_COUNT * LANE_WIDTH; // 9.0
  const ROAD_HALF = ROAD_WIDTH / 2; // 4.5
  const LANE_CENTERS = [-LANE_WIDTH, 0, LANE_WIDTH];
  const ROAD_LENGTH = 220;
  const SPAWN_Z = -110;
  const DESPAWN_Z = 18;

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
  let baseSpeed = 24;
  let spawnTimer = 0;
  let coinTimer = 0;
  let lastTime = 0;
  let animFrameId = null;

  // --- Three.js Setup ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1120);
  scene.fog = new THREE.Fog(0x0b1120, 45, 130);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  camera.position.set(0, 4.4, 8.6);
  camera.lookAt(0, 0.9, -14);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  function resizeRenderer() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  window.addEventListener("resize", resizeRenderer);
  if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
    new ResizeObserver(resizeRenderer).observe(canvas.parentElement);
  }
  resizeRenderer();

  // --- Lighting ---
  const ambientLight = new THREE.AmbientLight(0xcbd5e1, 0.7);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.55);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
  dirLight.position.set(12, 24, 14);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 90;
  dirLight.shadow.camera.left = -20;
  dirLight.shadow.camera.right = 20;
  dirLight.shadow.camera.top = 30;
  dirLight.shadow.camera.bottom = -30;
  scene.add(dirLight);

  // --- Static Road & Ground ---
  const groundGeo = new THREE.PlaneGeometry(160, ROAD_LENGTH);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 1 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, -ROAD_LENGTH / 2 + 25);
  ground.receiveShadow = true;
  scene.add(ground);

  const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -ROAD_LENGTH / 2 + 25);
  road.receiveShadow = true;
  scene.add(road);

  // Side curbs / guardrails
  const curbGeo = new THREE.BoxGeometry(0.35, 0.25, ROAD_LENGTH);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
  const leftCurb = new THREE.Mesh(curbGeo, curbMat);
  leftCurb.position.set(-ROAD_HALF - 0.18, 0.12, -ROAD_LENGTH / 2 + 25);
  leftCurb.receiveShadow = true;
  scene.add(leftCurb);

  const rightCurb = new THREE.Mesh(curbGeo, curbMat);
  rightCurb.position.set(ROAD_HALF + 0.18, 0.12, -ROAD_LENGTH / 2 + 25);
  rightCurb.receiveShadow = true;
  scene.add(rightCurb);

  // Scrolling lane dashes & roadside light posts
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const dashGeo = new THREE.PlaneGeometry(0.16, 2.6);
  const dashes = [];
  const DASH_SPACING = 6.5;
  const DASH_COUNT = 26;

  for (let i = 0; i < DASH_COUNT; i++) {
    const z = 18 - i * DASH_SPACING;
    for (const laneDividerX of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(laneDividerX, 0.01, z);
      scene.add(dash);
      dashes.push(dash);
    }
  }

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.5 });
  const lampGeo = new THREE.BoxGeometry(0.6, 0.15, 0.25);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const poles = [];
  const POLE_SPACING = 18;
  const POLE_COUNT = 9;

  for (let i = 0; i < POLE_COUNT; i++) {
    const z = 16 - i * POLE_SPACING;
    for (const side of [-1, 1]) {
      const poleGroup = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 2.1;
      poleGroup.add(pole);

      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(-side * 0.35, 4.15, 0);
      poleGroup.add(lamp);

      poleGroup.position.set(side * (ROAD_HALF + 0.85), 0, z);
      scene.add(poleGroup);
      poles.push(poleGroup);
    }
  }

  // --- 3D Mesh Builders ---
  function createCarMesh(colorHex, isPlayer = false) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.35,
      metalness: 0.45,
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.2,
      metalness: 0.8,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

    // Lower chassis
    const bodyGeo = new THREE.BoxGeometry(1.5, 0.55, 3.1);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.48;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Cabin
    const cabinGeo = new THREE.BoxGeometry(1.22, 0.46, 1.55);
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 0.95, isPlayer ? 0.1 : -0.1);
    cabin.castShadow = true;
    group.add(cabin);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelPositions = [
      [-0.76, 0.32, -0.95],
      [0.76, 0.32, -0.95],
      [-0.76, 0.32, 0.95],
      [0.76, 0.32, 0.95],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, wy, wz);
      wheel.castShadow = true;
      group.add(wheel);
    }

    // Headlights & Taillights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const lightGeo = new THREE.BoxGeometry(0.32, 0.14, 0.08);

    const frontZ = isPlayer ? -1.56 : 1.56;
    const backZ = isPlayer ? 1.56 : -1.56;

    for (const lx of [-0.48, 0.48]) {
      const head = new THREE.Mesh(lightGeo, headMat);
      head.position.set(lx, 0.52, frontZ);
      group.add(head);

      const tail = new THREE.Mesh(lightGeo, tailMat);
      tail.position.set(lx, 0.52, backZ);
      group.add(tail);
    }

    if (isPlayer) {
      const flameGeo = new THREE.ConeGeometry(0.22, 0.9, 10);
      flameGeo.rotateX(Math.PI / 2);
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(0, 0.42, 1.95);
      flame.visible = false;
      flame.name = "boostFlame";
      group.add(flame);
    }

    return group;
  }

  function createConeMesh() {
    const group = new THREE.Group();
    const coneGeo = new THREE.ConeGeometry(0.45, 1.05, 14);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = 0.525;
    cone.castShadow = true;
    group.add(cone);

    const baseGeo = new THREE.BoxGeometry(1.0, 0.1, 1.0);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.05;
    group.add(base);

    return group;
  }

  function createCoinMesh() {
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 0.16, 18);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.25,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.75;
    mesh.castShadow = true;
    return mesh;
  }

  // --- Player ---
  const playerMesh = createCarMesh(0x38bdf8, true);
  playerMesh.position.set(0, 0, 2.5);
  scene.add(playerMesh);
  const boostFlame = playerMesh.getObjectByName("boostFlame");

  const player = {
    x: 0,
    vx: 0,
    steerSpeed: 10.5,
    halfW: 0.72,
    halfD: 1.45,
  };

  let obstacles = [];
  let coins = [];

  function clearEntities() {
    for (const o of obstacles) scene.remove(o.mesh);
    for (const c of coins) scene.remove(c.mesh);
    obstacles = [];
    coins = [];
  }

  function resetGame() {
    clearEntities();
    score = 0;
    level = 1;
    baseSpeed = 24;
    spawnTimer = 0.6;
    coinTimer = 1.4;
    player.x = 0;
    player.vx = 0;
    playerMesh.position.x = 0;
    playerMesh.rotation.set(0, 0, 0);
    if (boostFlame) boostFlame.visible = false;
    camera.fov = 60;
    camera.updateProjectionMatrix();
    updateHud(baseSpeed);
  }

  function startGame() {
    resetGame();
    state = "playing";
    overlay.classList.add("hidden");
    finalStats.classList.add("hidden");
    pauseBtn.textContent = "⏸";
    lastTime = performance.now();
    if (animFrameId) cancelAnimationFrame(animFrameId);
    animFrameId = requestAnimationFrame(loop);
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
      animFrameId = requestAnimationFrame(loop);
    }
  }

  function gameOver() {
    state = "gameover";
    if (boostFlame) boostFlame.visible = false;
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
    const mph = Math.round(currentSpeed * 2.5);
    speedEl.textContent = `${mph} mph`;
  }

  function spawnObstacle() {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const x = LANE_CENTERS[lane];
    const isCone = Math.random() < 0.25;

    // Avoid spawning directly on top of another obstacle near the horizon
    const tooClose = obstacles.some((o) => o.z < SPAWN_Z + 14 && Math.abs(o.x - x) < 1.5);
    if (tooClose) return;

    const palette = [0xef4444, 0xa855f7, 0x22c55e, 0xf97316];
    const mesh = isCone
      ? createConeMesh()
      : createCarMesh(palette[Math.floor(Math.random() * palette.length)], false);

    mesh.position.set(x, 0, SPAWN_Z);
    scene.add(mesh);

    obstacles.push({
      mesh,
      x,
      z: SPAWN_Z,
      halfW: isCone ? 0.42 : 0.72,
      halfD: isCone ? 0.42 : 1.45,
      speedFactor: isCone ? 1 : 0.7 + Math.random() * 0.25,
    });
  }

  function spawnCoin() {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const x = LANE_CENTERS[lane];
    const mesh = createCoinMesh();
    mesh.position.set(x, 0.75, SPAWN_Z);
    scene.add(mesh);

    coins.push({
      mesh,
      x,
      z: SPAWN_Z,
      radius: 0.65,
    });
  }

  function update(dt) {
    const boostMultiplier = input.boost ? 1.45 : 1;
    const currentSpeed = baseSpeed * boostMultiplier;

    // Boost flame & dynamic FOV
    if (boostFlame) {
      boostFlame.visible = input.boost;
      if (input.boost) {
        boostFlame.scale.z = 0.85 + Math.random() * 0.4;
      }
    }
    const targetFov = input.boost ? 68 : 60;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
      camera.updateProjectionMatrix();
    }

    // Score & level progression
    score += dt * 15 * boostMultiplier;
    const nextLevel = 1 + Math.floor(score / 500);
    if (nextLevel > level) {
      level = nextLevel;
      baseSpeed = 24 + (level - 1) * 3.2;
    }

    // Player steering
    let targetVx = 0;
    if (input.left) targetVx -= player.steerSpeed;
    if (input.right) targetVx += player.steerSpeed;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * 14);
    player.x += player.vx * dt;

    const maxOffset = ROAD_HALF - player.halfW - 0.2;
    if (player.x < -maxOffset) {
      player.x = -maxOffset;
      player.vx = 0;
    } else if (player.x > maxOffset) {
      player.x = maxOffset;
      player.vx = 0;
    }

    playerMesh.position.x = player.x;
    playerMesh.rotation.z = -player.vx * 0.025;
    playerMesh.rotation.y = -player.vx * 0.018;

    // Subtle camera follow
    camera.position.x += (player.x * 0.45 - camera.position.x) * Math.min(1, dt * 6);

    // Scroll lane dashes
    const dashLoopSpan = DASH_COUNT * DASH_SPACING;
    for (const dash of dashes) {
      dash.position.z += currentSpeed * dt;
      if (dash.position.z > 20) {
        dash.position.z -= dashLoopSpan;
      }
    }

    // Scroll roadside light poles
    const poleLoopSpan = POLE_COUNT * POLE_SPACING;
    for (const pole of poles) {
      pole.position.z += currentSpeed * dt;
      if (pole.position.z > 20) {
        pole.position.z -= poleLoopSpan;
      }
    }

    // Spawning
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      const minInterval = Math.max(0.35, 1.05 - level * 0.06);
      spawnTimer = minInterval + Math.random() * 0.45;
    }

    coinTimer -= dt;
    if (coinTimer <= 0) {
      spawnCoin();
      coinTimer = 1.6 + Math.random() * 1.4;
    }

    // Update obstacles & check collisions
    const playerZ = playerMesh.position.z;
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.z += currentSpeed * o.speedFactor * dt;
      o.mesh.position.z = o.z;

      const hitX = Math.abs(player.x - o.x) < player.halfW + o.halfW - 0.12;
      const hitZ = Math.abs(playerZ - o.z) < player.halfD + o.halfD - 0.15;
      if (hitX && hitZ) {
        gameOver();
        return;
      }

      if (o.z > DESPAWN_Z) {
        scene.remove(o.mesh);
        obstacles.splice(i, 1);
      }
    }

    // Update coins & check pickups
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.z += currentSpeed * dt;
      c.mesh.position.z = c.z;
      c.mesh.rotation.z += dt * 4.5;

      const hitX = Math.abs(player.x - c.x) < player.halfW + c.radius;
      const hitZ = Math.abs(playerZ - c.z) < player.halfD + c.radius;
      if (hitX && hitZ) {
        score += 50;
        scene.remove(c.mesh);
        coins.splice(i, 1);
        continue;
      }

      if (c.z > DESPAWN_Z) {
        scene.remove(c.mesh);
        coins.splice(i, 1);
      }
    }

    updateHud(currentSpeed);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (state === "playing") {
      update(dt);
      renderer.render(scene, camera);
      if (state === "playing") {
        animFrameId = requestAnimationFrame(loop);
      }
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

  // Initial 3D render behind menu overlay
  renderer.render(scene, camera);
})();
