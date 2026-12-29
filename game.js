const canvas = document.getElementById("arena-canvas");
const ctx = canvas.getContext("2d");
const zoneIndicator = document.getElementById("zone-indicator");
const zoneDot = document.getElementById("zone-dot");
const zoneText = document.getElementById("zone-text");
const abilityIndicator = document.getElementById("ability-indicator");
const abilityDot = document.getElementById("ability-dot");
const abilityText = document.getElementById("ability-text");
const scoreDisplay = document.getElementById("score-display");
const timerDisplay = document.getElementById("timer-display");
const hpDisplay = document.getElementById("hp-display");
const levelBadge = document.querySelector(".badge");
const endOverlay = document.getElementById("end-overlay");
const endTitle = document.getElementById("end-title");
const endSubtitle = document.getElementById("end-subtitle");
const endScore = document.getElementById("end-score");
const endTime = document.getElementById("end-time");
const endHp = document.getElementById("end-hp");
const restartBtn = document.getElementById("restart-btn");
const nextLevelBtn = document.getElementById("next-level-btn");

const ARENA = {
  width: canvas.width,
  height: canvas.height,
  padding: 16,
  gridSize: 45,
};

const player = {
  x: ARENA.width / 2,
  y: ARENA.height / 2 + 150,
  radius: 16,
  baseMaxSpeed: 300,
  baseAccel: 1800,
  maxSpeed: 300, // pixels per second
  accel: 1800,   // acceleration rate
  friction: 12,  // damping factor when no input
  vx: 0,
  vy: 0,
  angle: -Math.PI / 2,
  color: "#f8fafc",
  glow: "#38bdf8",
  activeAbility: null,
  abilityTimer: 0,
  abilityTimeLeft: 0,
  abilityDuration: 5.0,
  hp: 100,
  maxHp: 100,
  invulnTimer: 0,
};

// Lightweight Web Audio synthesizer for crisp arcade sound effects (zero external assets)
let audioCtx = null;
function playTone(freq, duration = 0.12, type = "sine", volume = 0.08) {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}

const MAX_LEVEL = 5;
let currentLevel = 5;
const TIME_LIMIT = 60;
let endScreenShown = false;
let levelComplete = false;
let gameOver = false;
let gameOverReason = "Hit by arena hazard";
let score = 0;
let elapsedTime = 0;
let bonusAwarded = false;
let hazardWarningTime = 2.2;
const activatedAbilities = new Set();
const zoneCooldowns = {
  crimson: 0,
  cobalt: 0,
  emerald: 0,
};
const ZONE_COOLDOWN_DURATION = 4.0;
const targetSequence = ["crimson", "cobalt", "emerald"];
let sequenceStep = 0;
let sequenceBonusAwarded = false;

// Phase 15 collectible items that award bonus score when collected with the matching zone ability
const collectibles = [
  { id: "gem-red", required: "crimson", x: 195, y: 425, radius: 10, color: "#ef4444", value: 50, collected: false },
  { id: "gem-blue", required: "cobalt", x: 450, y: 270, radius: 10, color: "#3b82f6", value: 50, collected: false },
  { id: "gem-green", required: "emerald", x: 715, y: 425, radius: 10, color: "#22c55e", value: 50, collected: false },
];

// Level 3 & 4 moving hazards combining multiple movement patterns countered by specific zone abilities
const hazards = [
  { id: "speed-drone", pattern: "horizontal", counter: "crimson", label: "SPEED", x: 180, y: 265, baseY: 265, radius: 14, vx: 210, vy: 0, color: "#ef4444", damage: 20 },
  { id: "shield-orb", pattern: "horizontal", counter: "cobalt", label: "SHIELD", x: 720, y: 315, baseY: 315, radius: 15, vx: -170, vy: 0, color: "#3b82f6", damage: 20 },
  { id: "pulse-sweeper", pattern: "wave", counter: "emerald", label: "PULSE", x: 450, y: 415, baseY: 415, radius: 14, vx: 140, vy: 0, color: "#22c55e", damage: 20 },
  { id: "vertical-red", pattern: "vertical", counter: "crimson", label: "SPEED", x: 315, y: 180, baseY: 180, radius: 13, vx: 0, vy: 155, color: "#ef4444", damage: 20 },
  { id: "vertical-blue", pattern: "vertical", counter: "cobalt", label: "SHIELD", x: 585, y: 420, baseY: 420, radius: 13, vx: 0, vy: -155, color: "#3b82f6", damage: 20 },
];

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const mins = String(Math.floor(total / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function resetGame() {
  player.x = ARENA.width / 2;
  player.y = ARENA.height / 2 + 150;
  player.vx = 0;
  player.vy = 0;
  player.activeAbility = null;
  player.abilityTimer = 0;
  player.abilityTimeLeft = 0;
  player.hp = player.maxHp;
  player.invulnTimer = 0;
  score = 0;
  elapsedTime = 0;
  levelComplete = false;
  gameOver = false;
  gameOverReason = "Hit by arena hazard";
  bonusAwarded = false;
  hazardWarningTime = 2.2;
  activatedAbilities.clear();
  zoneCooldowns.crimson = 0;
  zoneCooldowns.cobalt = 0;
  zoneCooldowns.emerald = 0;
  sequenceStep = 0;
  sequenceBonusAwarded = false;
  for (const gate of gateObstacles) {
    gate.cleared = false;
  }
  for (const item of collectibles) {
    item.collected = false;
  }
  scoreDisplay.textContent = "0";
  timerDisplay.textContent = formatTime(TIME_LIMIT);
  timerDisplay.style.color = "#cbd5e1";
  timerDisplay.style.borderColor = "#334155";
  hpDisplay.textContent = String(player.maxHp);
  hpDisplay.style.color = "#cbd5e1";
  hpDisplay.style.borderColor = "#334155";
  levelBadge.textContent = `LEVEL ${currentLevel}`;
  endOverlay.classList.add("hidden");
  endScreenShown = false;
}

function showEndScreen(isWin) {
  if (endScreenShown) return;
  endScreenShown = true;
  endTitle.textContent = isWin
    ? currentLevel >= MAX_LEVEL
      ? "FINAL ARENA COMPLETE!"
      : `LEVEL ${currentLevel} COMPLETE!`
    : "GAME OVER";
  endTitle.style.color = isWin ? "#22c55e" : "#ef4444";
  endSubtitle.textContent = isWin
    ? "All zone abilities and gates mastered."
    : gameOverReason;
  endScore.textContent = String(score);
  endTime.textContent = formatTime(elapsedTime);
  endHp.textContent = `${player.hp}/${player.maxHp}`;
  nextLevelBtn.classList.toggle("hidden", !(isWin && currentLevel < MAX_LEVEL));
  endOverlay.classList.remove("hidden");
  if (isWin) {
    playTone(523, 0.14, "triangle", 0.09);
    setTimeout(() => playTone(659, 0.18, "triangle", 0.09), 110);
    setTimeout(() => playTone(784, 0.28, "triangle", 0.1), 230);
  } else {
    playTone(220, 0.22, "sawtooth", 0.08);
    setTimeout(() => playTone(150, 0.3, "sawtooth", 0.08), 160);
  }
}

restartBtn.addEventListener("click", () => {
  resetGame();
});

nextLevelBtn.addEventListener("click", () => {
  if (currentLevel < MAX_LEVEL) {
    currentLevel += 1;
  }
  resetGame();
});

// Level 2 zone-gated obstacles (require switching between arena zones to progress)
const gateObstacles = [
  {
    id: "red-gate",
    required: "crimson",
    label: "SPEED GATE",
    x: 90,
    y: 350,
    width: 190,
    height: 36,
    color: "#ef4444",
    cleared: false,
  },
  {
    id: "blue-barrier",
    required: "cobalt",
    label: "SHIELD BARRIER",
    x: 355,
    y: 350,
    width: 190,
    height: 36,
    color: "#3b82f6",
    cleared: false,
  },
  {
    id: "green-lock",
    required: "emerald",
    label: "PULSE LOCK",
    x: 620,
    y: 350,
    width: 190,
    height: 36,
    color: "#22c55e",
    cleared: false,
  },
];

// Solid bumper obstacles for smooth collision & sliding
const obstacles = [
  { type: "circle", x: 315, y: 368, radius: 20, color: "#f59e0b" },
  { type: "circle", x: 585, y: 368, radius: 20, color: "#f59e0b" },
];

// Safe Zone where players can recover and plan their next move (pauses ability decay)
const safeZone = {
  id: "safe",
  name: "SAFE ZONE",
  x: 330,
  y: 445,
  width: 240,
  height: 82,
  fill: "rgba(20, 184, 166, 0.14)",
  activeFill: "rgba(20, 184, 166, 0.28)",
  stroke: "#14b8a6",
  text: "#5eead4",
};

const zones = [
  {
    id: "crimson",
    name: "RED ZONE",
    ability: "SPEED BOOST",
    x: 90,
    y: 90,
    width: 210,
    height: 150,
    fill: "rgba(239, 68, 68, 0.18)",
    activeFill: "rgba(239, 68, 68, 0.34)",
    stroke: "#ef4444",
    text: "#fca5a5",
  },
  {
    id: "cobalt",
    name: "BLUE ZONE",
    ability: "ENERGY SHIELD",
    x: 345,
    y: 90,
    width: 210,
    height: 150,
    fill: "rgba(59, 130, 246, 0.18)",
    activeFill: "rgba(59, 130, 246, 0.34)",
    stroke: "#3b82f6",
    text: "#93c5fd",
  },
  {
    id: "emerald",
    name: "GREEN ZONE",
    ability: "PULSE REGEN",
    x: 600,
    y: 90,
    width: 210,
    height: 150,
    fill: "rgba(34, 197, 94, 0.18)",
    activeFill: "rgba(34, 197, 94, 0.34)",
    stroke: "#22c55e",
    text: "#86efac",
  },
];

const keys = new Set();

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "r" && (levelComplete || gameOver)) {
    resetGame();
    return;
  }
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
    event.preventDefault();
    keys.add(key);
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

function isPlayerInZone(zone) {
  return (
    player.x >= zone.x &&
    player.x <= zone.x + zone.width &&
    player.y >= zone.y &&
    player.y <= zone.y + zone.height
  );
}

function resolveCircleCollision(px, py, pr, ox, oy, or) {
  const dx = px - ox;
  const dy = py - oy;
  const distSq = dx * dx + dy * dy;
  const minDist = pr + or;

  if (distSq >= minDist * minDist || distSq === 0) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  player.x += nx * overlap;
  player.y += ny * overlap;

  // Slide smoothly by removing only the velocity component into the obstacle
  const dot = player.vx * nx + player.vy * ny;
  if (dot < 0) {
    player.vx -= dot * nx;
    player.vy -= dot * ny;
  }
}

function resolveRectCollision(px, py, pr, rect) {
  const closestX = Math.max(rect.x, Math.min(px, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(py, rect.y + rect.height));
  const dx = px - closestX;
  const dy = py - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= pr * pr) return;

  if (distSq > 0) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = pr - dist;

    player.x += nx * overlap;
    player.y += ny * overlap;

    const dot = player.vx * nx + player.vy * ny;
    if (dot < 0) {
      player.vx -= dot * nx;
      player.vy -= dot * ny;
    }
  }
}

function update(dt) {
  let moveX = 0;
  let moveY = 0;

  if (keys.has("a") || keys.has("arrowleft")) moveX -= 1;
  if (keys.has("d") || keys.has("arrowright")) moveX += 1;
  if (keys.has("w") || keys.has("arrowup")) moveY -= 1;
  if (keys.has("s") || keys.has("arrowdown")) moveY += 1;

  // Normalize diagonal input so acceleration is uniform in all directions
  if (moveX !== 0 && moveY !== 0) {
    const invSqrt2 = 1 / Math.SQRT2;
    moveX *= invSqrt2;
    moveY *= invSqrt2;
  }

  if (moveX !== 0 || moveY !== 0) {
    player.vx += moveX * player.accel * dt;
    player.vy += moveY * player.accel * dt;

    const speed = Math.hypot(player.vx, player.vy);
    if (speed > player.maxSpeed) {
      player.vx = (player.vx / speed) * player.maxSpeed;
      player.vy = (player.vy / speed) * player.maxSpeed;
    }
    player.angle = Math.atan2(player.vy, player.vx);
  } else {
    const damping = Math.exp(-player.friction * dt);
    player.vx *= damping;
    player.vy *= damping;
    if (Math.hypot(player.vx, player.vy) < 2) {
      player.vx = 0;
      player.vy = 0;
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Smooth sprite collision against arena obstacles
  for (const obs of obstacles) {
    if (obs.type === "circle") {
      resolveCircleCollision(player.x, player.y, player.radius, obs.x, obs.y, obs.radius);
    } else {
      resolveRectCollision(player.x, player.y, player.radius, obs);
    }
  }

  // Level 2 zone-gated obstacles: pass through only with the matching active ability
  for (const gate of gateObstacles) {
    if (gate.cleared) continue;

    const closestX = Math.max(gate.x, Math.min(player.x, gate.x + gate.width));
    const closestY = Math.max(gate.y, Math.min(player.y, gate.y + gate.height));
    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const touching = dx * dx + dy * dy < player.radius * player.radius;

    if (touching) {
      if (player.activeAbility === gate.required) {
        gate.cleared = true;
        score += 100;
        scoreDisplay.textContent = String(score);
        playTone(587, 0.14, "triangle", 0.08);
      } else {
        resolveRectCollision(player.x, player.y, player.radius, gate);
      }
    }
  }

  // Phase 15 collectible items: collect only with the matching zone ability active
  for (const item of collectibles) {
    if (item.collected) continue;
    const dx = player.x - item.x;
    const dy = player.y - item.y;
    const minDist = player.radius + item.radius;
    if (dx * dx + dy * dy < minDist * minDist && player.activeAbility === item.required) {
      item.collected = true;
      score += item.value;
      scoreDisplay.textContent = String(score);
      playTone(880, 0.12, "sine", 0.08);
    }
  }

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }

  if (hazardWarningTime > 0) {
    hazardWarningTime = Math.max(0, hazardWarningTime - dt);
  }

  // Gradually scale hazard speed over time (capped at 2.0x for Phase 18 difficulty)
  const hazardSpeedScale = Math.min(2.0, 1 + elapsedTime * 0.025);

  // Update moving hazards and check collision / zone-ability counters
  for (const hazard of hazards) {
    if (hazardWarningTime > 0) continue;

    // GREEN ZONE (PULSE REGEN) slows nearby pulse-counter hazards
    const playerDist = Math.hypot(player.x - hazard.x, player.y - hazard.y);
    const speedFactor =
      (player.activeAbility === "emerald" && hazard.counter === "emerald" && playerDist < 140
        ? 0.35
        : 1) * hazardSpeedScale;

    hazard.x += hazard.vx * speedFactor * dt;
    hazard.y += hazard.vy * speedFactor * dt;

    if (hazard.pattern === "wave") {
      hazard.y = hazard.baseY + Math.sin(elapsedTime * 3.2) * 26;
    }

    if (hazard.pattern === "vertical") {
      if (hazard.y - hazard.radius < ARENA.padding) {
        hazard.y = ARENA.padding + hazard.radius;
        hazard.vy = Math.abs(hazard.vy);
      } else if (hazard.y + hazard.radius > ARENA.height - ARENA.padding) {
        hazard.y = ARENA.height - ARENA.padding - hazard.radius;
        hazard.vy = -Math.abs(hazard.vy);
      }
    } else if (hazard.x - hazard.radius < ARENA.padding) {
      hazard.x = ARENA.padding + hazard.radius;
      hazard.vx = Math.abs(hazard.vx);
    } else if (hazard.x + hazard.radius > ARENA.width - ARENA.padding) {
      hazard.x = ARENA.width - ARENA.padding - hazard.radius;
      hazard.vx = -Math.abs(hazard.vx);
    }

    if (!gameOver && !levelComplete && player.invulnTimer === 0) {
      const dx = player.x - hazard.x;
      const dy = player.y - hazard.y;
      const minDist = player.radius + hazard.radius;
      if (dx * dx + dy * dy < minDist * minDist) {
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        const inSafe = isPlayerInZone(safeZone);
        const countered = player.activeAbility === hazard.counter;

        if (countered) {
          // Matching zone ability overcomes the hazard (deflect / phase safely)
          if (hazard.counter === "cobalt") {
            hazard.vx = -hazard.vx;
          }
          player.invulnTimer = 0.25;
        } else if (!inSafe) {
          player.vx += nx * 240;
          player.vy += ny * 240;
          player.hp = Math.max(0, player.hp - hazard.damage);
          player.invulnTimer = 1.0;
          hpDisplay.textContent = String(player.hp);
          hpDisplay.style.color = player.hp <= 40 ? "#fca5a5" : "#cbd5e1";
          hpDisplay.style.borderColor = player.hp <= 40 ? "#ef4444" : "#334155";
          playTone(170, 0.16, "square", 0.07);
          if (player.hp === 0) {
            gameOver = true;
          }
        }
      }
    }
  }

  if (!levelComplete && !gameOver) {
    elapsedTime += dt;
    const timeRemaining = Math.max(0, TIME_LIMIT - elapsedTime);
    timerDisplay.textContent = formatTime(timeRemaining);
    if (timeRemaining <= 15) {
      timerDisplay.style.color = "#fca5a5";
      timerDisplay.style.borderColor = "#ef4444";
    }
    if (timeRemaining === 0) {
      gameOver = true;
      gameOverReason = "Time's up!";
    }
  }

  const allAbilitiesActivated = zones.every((z) => activatedAbilities.has(z.id));
  const allGatesCleared = gateObstacles.every((gate) => gate.cleared);
  levelComplete = allAbilitiesActivated && allGatesCleared;
  if (levelComplete && !bonusAwarded) {
    bonusAwarded = true;
    const timeBonus = Math.max(0, Math.round(300 - elapsedTime * 10));
    score += timeBonus;
    scoreDisplay.textContent = String(score);
    showEndScreen(true);
  }
  if (gameOver) {
    showEndScreen(false);
  }

  // Smooth arena boundary clamping
  const minX = ARENA.padding + player.radius;
  const maxX = ARENA.width - ARENA.padding - player.radius;
  const minY = ARENA.padding + player.radius;
  const maxY = ARENA.height - ARENA.padding - player.radius;

  if (player.x < minX) {
    player.x = minX;
    if (player.vx < 0) player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    if (player.vx > 0) player.vx = 0;
  }

  if (player.y < minY) {
    player.y = minY;
    if (player.vy < 0) player.vy = 0;
  } else if (player.y > maxY) {
    player.y = maxY;
    if (player.vy > 0) player.vy = 0;
  }

  // Tick down temporary zone cooldowns
  for (const id of Object.keys(zoneCooldowns)) {
    if (zoneCooldowns[id] > 0) {
      zoneCooldowns[id] = Math.max(0, zoneCooldowns[id] - dt);
    }
  }

  const activeZone = zones.find(isPlayerInZone);
  const inSafeZone = isPlayerInZone(safeZone);

  if (activeZone && zoneCooldowns[activeZone.id] === 0) {
    const isNewActivation = player.activeAbility !== activeZone.id;
    player.activeAbility = activeZone.id;
    player.abilityTimeLeft = player.abilityDuration;
    player.abilityTimer += dt;
    activatedAbilities.add(activeZone.id);

    // Phase 16 sequence objective: RED -> BLUE -> GREEN
    if (isNewActivation && !sequenceBonusAwarded) {
      if (activeZone.id === targetSequence[sequenceStep]) {
        sequenceStep += 1;
        if (sequenceStep === targetSequence.length) {
          sequenceBonusAwarded = true;
          score += 75;
          scoreDisplay.textContent = String(score);
        }
      } else if (activeZone.id === targetSequence[0]) {
        sequenceStep = 1;
      } else {
        sequenceStep = 0;
      }
    }
  } else if (inSafeZone) {
    // Pause ability countdown inside the Safe Zone so players can plan their next move
    player.abilityTimer += dt * 0.5;
  } else if (player.abilityTimeLeft > 0) {
    player.abilityTimeLeft = Math.max(0, player.abilityTimeLeft - dt);
    player.abilityTimer += dt;
    if (player.abilityTimeLeft === 0) {
      if (player.activeAbility) {
        zoneCooldowns[player.activeAbility] = ZONE_COOLDOWN_DURATION;
      }
      player.activeAbility = null;
      player.abilityTimer = 0;
    }
  }

  const abilityZone = zones.find((z) => z.id === player.activeAbility);

  if (activeZone) {
    zoneText.textContent = activeZone.name;
    zoneDot.style.backgroundColor = activeZone.stroke;
    zoneDot.style.boxShadow = `0 0 8px ${activeZone.stroke}`;
    zoneIndicator.style.backgroundColor = activeZone.activeFill;
    zoneIndicator.style.borderColor = activeZone.stroke;
    zoneIndicator.style.color = activeZone.text;
    zoneIndicator.style.boxShadow = `0 0 14px ${activeZone.stroke}`;
  } else if (inSafeZone) {
    zoneText.textContent = safeZone.name;
    zoneDot.style.backgroundColor = safeZone.stroke;
    zoneDot.style.boxShadow = `0 0 8px ${safeZone.stroke}`;
    zoneIndicator.style.backgroundColor = safeZone.activeFill;
    zoneIndicator.style.borderColor = safeZone.stroke;
    zoneIndicator.style.color = safeZone.text;
    zoneIndicator.style.boxShadow = `0 0 14px ${safeZone.stroke}`;
  } else {
    zoneText.textContent = "NEUTRAL";
    zoneDot.style.backgroundColor = "#64748b";
    zoneDot.style.boxShadow = "none";
    zoneIndicator.style.backgroundColor = "#1e293b";
    zoneIndicator.style.borderColor = "#334155";
    zoneIndicator.style.color = "#cbd5e1";
    zoneIndicator.style.boxShadow = "none";
  }

  if (abilityZone) {
    if (abilityZone.id === "crimson") {
      player.maxSpeed = player.baseMaxSpeed * 1.6;
      player.accel = player.baseAccel * 1.6;
      player.glow = "#ef4444";
    } else if (abilityZone.id === "cobalt") {
      player.maxSpeed = player.baseMaxSpeed;
      player.accel = player.baseAccel;
      player.glow = "#3b82f6";
    } else if (abilityZone.id === "emerald") {
      player.maxSpeed = player.baseMaxSpeed;
      player.accel = player.baseAccel;
      player.glow = "#22c55e";
    }

    const secondsLeft = player.abilityTimeLeft.toFixed(1);
    abilityText.textContent = activeZone
      ? abilityZone.ability
      : inSafeZone
      ? `${abilityZone.ability} (HOLD)`
      : `${abilityZone.ability} (${secondsLeft}s)`;
    abilityDot.style.backgroundColor = abilityZone.stroke;
    abilityDot.style.boxShadow = `0 0 8px ${abilityZone.stroke}`;
    abilityIndicator.style.backgroundColor = abilityZone.activeFill;
    abilityIndicator.style.borderColor = abilityZone.stroke;
    abilityIndicator.style.color = abilityZone.text;
    abilityIndicator.style.boxShadow = `0 0 14px ${abilityZone.stroke}`;
  } else {
    player.maxSpeed = player.baseMaxSpeed;
    player.accel = player.baseAccel;
    player.glow = inSafeZone ? safeZone.stroke : "#38bdf8";

    abilityText.textContent = "NONE";
    abilityDot.style.backgroundColor = "#64748b";
    abilityDot.style.boxShadow = "none";
    abilityIndicator.style.backgroundColor = "#1e293b";
    abilityIndicator.style.borderColor = "#334155";
    abilityIndicator.style.color = "#cbd5e1";
    abilityIndicator.style.boxShadow = "none";
  }
}

function drawGrid() {
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1;

  for (let x = ARENA.gridSize; x < ARENA.width; x += ARENA.gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA.height);
    ctx.stroke();
  }

  for (let y = ARENA.gridSize; y < ARENA.height; y += ARENA.gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA.width, y);
    ctx.stroke();
  }

  // Arena inner boundary
  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 2;
  ctx.strokeRect(
    ARENA.padding,
    ARENA.padding,
    ARENA.width - ARENA.padding * 2,
    ARENA.height - ARENA.padding * 2
  );
}

function drawSafeZone() {
  const active = isPlayerInZone(safeZone);
  ctx.save();
  ctx.fillStyle = active ? safeZone.activeFill : safeZone.fill;
  ctx.strokeStyle = safeZone.stroke;
  ctx.lineWidth = active ? 3 : 2;
  ctx.setLineDash([8, 6]);

  if (active) {
    ctx.shadowColor = safeZone.stroke;
    ctx.shadowBlur = 16;
  }

  ctx.beginPath();
  ctx.roundRect(safeZone.x, safeZone.y, safeZone.width, safeZone.height, 14);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.shadowBlur = 0;
  ctx.fillStyle = safeZone.text;
  ctx.font = "700 13px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(safeZone.name, safeZone.x + safeZone.width / 2, safeZone.y + safeZone.height / 2 - 4);
  ctx.fillStyle = "rgba(203, 213, 225, 0.78)";
  ctx.font = "500 11px 'Segoe UI', sans-serif";
  ctx.fillText("Ability timer paused • Plan next move", safeZone.x + safeZone.width / 2, safeZone.y + safeZone.height / 2 + 16);
  ctx.restore();
}

function drawZones() {
  for (const zone of zones) {
    const active = isPlayerInZone(zone);
    const cooldown = zoneCooldowns[zone.id];

    ctx.save();
    ctx.fillStyle = cooldown > 0 ? "rgba(15, 23, 42, 0.55)" : active ? zone.activeFill : zone.fill;
    ctx.strokeStyle = cooldown > 0 ? "rgba(100, 116, 139, 0.6)" : zone.stroke;
    ctx.lineWidth = active && cooldown === 0 ? 3 : 2;

    if (active && cooldown === 0) {
      ctx.shadowColor = zone.stroke;
      ctx.shadowBlur = 18;
    }

    ctx.beginPath();
    ctx.roundRect(zone.x, zone.y, zone.width, zone.height, 12);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = cooldown > 0 ? "#94a3b8" : zone.text;
    ctx.font = "700 14px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(zone.name, zone.x + zone.width / 2, zone.y + zone.height / 2 + (cooldown > 0 ? -4 : 5));

    if (cooldown > 0) {
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 11px 'Segoe UI', sans-serif";
      ctx.fillText(`COOLDOWN ${cooldown.toFixed(1)}s`, zone.x + zone.width / 2, zone.y + zone.height / 2 + 16);
    }
    ctx.restore();
  }
}

function drawObstacles() {
  for (const obs of obstacles) {
    ctx.save();
    ctx.shadowColor = obs.color;
    ctx.shadowBlur = 12;

    if (obs.type === "circle") {
      ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
      ctx.strokeStyle = obs.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
      ctx.strokeStyle = obs.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlayer() {
  ctx.save();

  // Draw active zone ability aura around player
  if (player.activeAbility === "cobalt") {
    // Rotating energy shield ring
    ctx.strokeStyle = "#60a5fa";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -player.abilityTimer * 60;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (player.activeAbility === "emerald") {
    // Expanding pulse regen ring
    const pulse = (player.abilityTimer * 1.4) % 1;
    ctx.strokeStyle = `rgba(34, 197, 94, ${1 - pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 4 + pulse * 18, 0, Math.PI * 2);
    ctx.stroke();
  } else if (player.activeAbility === "crimson") {
    // Speed boost outer flare
    ctx.strokeStyle = "rgba(239, 68, 68, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.shadowColor = player.glow;
  ctx.shadowBlur = 16;

  ctx.fillStyle = player.color;
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = player.glow;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Facing direction indicator
  const dirX = player.x + Math.cos(player.angle) * (player.radius - 5);
  const dirY = player.y + Math.sin(player.angle) * (player.radius - 5);
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(dirX, dirY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCollectibles() {
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
  for (const item of collectibles) {
    if (item.collected) continue;
    const unlocked = player.activeAbility === item.required;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(Math.PI / 4);
    ctx.shadowColor = item.color;
    ctx.shadowBlur = unlocked ? 18 : 6;
    ctx.fillStyle = unlocked ? item.color : "rgba(15, 23, 42, 0.8)";
    ctx.strokeStyle = item.color;
    ctx.lineWidth = unlocked ? 2.5 : 2;
    const size = item.radius * (unlocked ? 1.15 + pulse * 0.15 : 1);
    ctx.fillRect(-size, -size, size * 2, size * 2);
    ctx.strokeRect(-size, -size, size * 2, size * 2);
    ctx.restore();
  }
}

function drawGates() {
  for (const gate of gateObstacles) {
    ctx.save();
    if (gate.cleared) {
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = gate.color;
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(gate.x, gate.y, gate.width, gate.height, 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CLEARED", gate.x + gate.width / 2, gate.y + gate.height / 2 + 4);
    } else {
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.strokeStyle = gate.color;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = gate.color;
      ctx.shadowBlur = player.activeAbility === gate.required ? 16 : 6;
      ctx.beginPath();
      ctx.roundRect(gate.x, gate.y, gate.width, gate.height, 8);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = gate.color;
      ctx.font = "700 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(gate.label, gate.x + gate.width / 2, gate.y + gate.height / 2 + 4);
    }
    ctx.restore();
  }
}

function drawLevelComplete() {
  if (!levelComplete) return;
  const gemsCollected = collectibles.filter((item) => item.collected).length;
  ctx.save();
  ctx.fillStyle = "rgba(11, 14, 23, 0.78)";
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  ctx.fillStyle = "#22c55e";
  ctx.font = "800 32px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("FINAL ARENA COMPLETE!", ARENA.width / 2, ARENA.height / 2 - 28);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 18px 'Segoe UI', sans-serif";
  ctx.fillText(`SCORE: ${score}  |  TIME: ${formatTime(elapsedTime)}`, ARENA.width / 2, ARENA.height / 2 + 8);
  ctx.fillStyle = "#93c5fd";
  ctx.font = "600 14px 'Segoe UI', sans-serif";
  ctx.fillText(
    `HP: ${player.hp}/${player.maxHp}  |  GEMS: ${gemsCollected}/${collectibles.length}  |  SEQ: ${sequenceBonusAwarded ? "DONE" : "INCOMPLETE"}`,
    ARENA.width / 2,
    ARENA.height / 2 + 36
  );
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 13px 'Segoe UI', sans-serif";
  ctx.fillText("Press R to play again", ARENA.width / 2, ARENA.height / 2 + 66);
  ctx.restore();
}

function drawAbilityChecklist() {
  const startX = ARENA.width / 2 - 125;
  const y = 42;
  ctx.save();
  ctx.font = "700 11px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";

  targetSequence.forEach((zoneId, index) => {
    const zone = zones.find((z) => z.id === zoneId);
    const cx = startX + index * 125;
    const completed = index < sequenceStep || sequenceBonusAwarded;
    const isNext = !sequenceBonusAwarded && index === sequenceStep;

    ctx.fillStyle = completed ? zone.activeFill : "rgba(15, 23, 42, 0.8)";
    ctx.strokeStyle = completed || isNext ? zone.stroke : "rgba(100, 116, 139, 0.45)";
    ctx.lineWidth = isNext ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 52, y - 14, 104, 24, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = completed || isNext ? zone.text : "#94a3b8";
    const shortName = zone.ability.split(" ")[0];
    ctx.fillText(completed ? `✓ ${index + 1}. ${shortName}` : `${index + 1}. ${shortName}`, cx, y + 2);

    if (index < targetSequence.length - 1) {
      ctx.fillStyle = "#64748b";
      ctx.fillText("→", cx + 62, y + 2);
    }
  });

  ctx.restore();
}

function drawHazards() {
  const warningActive = hazardWarningTime > 0;
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.012);

  for (const hazard of hazards) {
    ctx.save();

    if (warningActive) {
      // Draw telegraph travel lane across the arena
      ctx.strokeStyle = hazard.color;
      ctx.globalAlpha = 0.25 + pulse * 0.35;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(ARENA.padding, hazard.y);
      ctx.lineTo(ARENA.width - ARENA.padding, hazard.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pulsing warning ring around hazard
      ctx.globalAlpha = 0.5 + pulse * 0.5;
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.radius + 8 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.shadowColor = hazard.color;
    ctx.shadowBlur = warningActive ? 20 : 14;
    ctx.fillStyle = warningActive ? "rgba(244, 63, 94, 0.22)" : "rgba(244, 63, 94, 0.3)";
    ctx.strokeStyle = hazard.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    if (warningActive) {
      ctx.fillStyle = "#fef08a";
      ctx.font = "800 14px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", hazard.x, hazard.y + 5);
    } else {
      ctx.fillStyle = "#ffe4e6";
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawGameOver() {
  if (!gameOver) return;
  ctx.save();
  ctx.fillStyle = "rgba(11, 14, 23, 0.78)";
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  ctx.fillStyle = "#ef4444";
  ctx.font = "800 32px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("GAME OVER", ARENA.width / 2, ARENA.height / 2 - 14);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 14px 'Segoe UI', sans-serif";
  ctx.fillText(`${gameOverReason} • Press R to restart`, ARENA.width / 2, ARENA.height / 2 + 20);
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, ARENA.width, ARENA.height);
  drawGrid();
  drawZones();
  drawAbilityChecklist();
  drawSafeZone();
  drawGates();
  drawCollectibles();
  drawObstacles();
  drawHazards();
  drawPlayer();
  drawLevelComplete();
  drawGameOver();
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  update(dt);
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
