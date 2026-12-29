const canvas = document.getElementById("arena-canvas");
const ctx = canvas.getContext("2d");
const zoneIndicator = document.getElementById("zone-indicator");
const zoneDot = document.getElementById("zone-dot");
const zoneText = document.getElementById("zone-text");
const abilityIndicator = document.getElementById("ability-indicator");
const abilityDot = document.getElementById("ability-dot");
const abilityText = document.getElementById("ability-text");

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
};

// Solid obstacle sprites in the arena for smooth collision & sliding
const obstacles = [
  { type: "circle", x: 220, y: 340, radius: 28, color: "#f59e0b" },
  { type: "circle", x: 680, y: 340, radius: 28, color: "#f59e0b" },
  { type: "rect", x: 400, y: 315, width: 100, height: 50, color: "#94a3b8" },
];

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

  const activeZone = zones.find(isPlayerInZone);
  if (activeZone) {
    player.activeAbility = activeZone.id;
    player.abilityTimer += dt;

    // Apply unique ability per zone
    if (activeZone.id === "crimson") {
      player.maxSpeed = player.baseMaxSpeed * 1.6;
      player.accel = player.baseAccel * 1.6;
      player.glow = "#ef4444";
    } else if (activeZone.id === "cobalt") {
      player.maxSpeed = player.baseMaxSpeed;
      player.accel = player.baseAccel;
      player.glow = "#3b82f6";
    } else if (activeZone.id === "emerald") {
      player.maxSpeed = player.baseMaxSpeed;
      player.accel = player.baseAccel;
      player.glow = "#22c55e";
    }

    zoneText.textContent = activeZone.name;
    zoneDot.style.backgroundColor = activeZone.stroke;
    zoneDot.style.boxShadow = `0 0 8px ${activeZone.stroke}`;
    zoneIndicator.style.backgroundColor = activeZone.activeFill;
    zoneIndicator.style.borderColor = activeZone.stroke;
    zoneIndicator.style.color = activeZone.text;
    zoneIndicator.style.boxShadow = `0 0 14px ${activeZone.stroke}`;

    abilityText.textContent = activeZone.ability;
    abilityDot.style.backgroundColor = activeZone.stroke;
    abilityDot.style.boxShadow = `0 0 8px ${activeZone.stroke}`;
    abilityIndicator.style.backgroundColor = activeZone.activeFill;
    abilityIndicator.style.borderColor = activeZone.stroke;
    abilityIndicator.style.color = activeZone.text;
    abilityIndicator.style.boxShadow = `0 0 14px ${activeZone.stroke}`;
  } else {
    player.activeAbility = null;
    player.abilityTimer = 0;
    player.maxSpeed = player.baseMaxSpeed;
    player.accel = player.baseAccel;
    player.glow = "#38bdf8";

    zoneText.textContent = "NEUTRAL";
    zoneDot.style.backgroundColor = "#64748b";
    zoneDot.style.boxShadow = "none";
    zoneIndicator.style.backgroundColor = "#1e293b";
    zoneIndicator.style.borderColor = "#334155";
    zoneIndicator.style.color = "#cbd5e1";
    zoneIndicator.style.boxShadow = "none";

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

function drawZones() {
  for (const zone of zones) {
    const active = isPlayerInZone(zone);

    ctx.save();
    ctx.fillStyle = active ? zone.activeFill : zone.fill;
    ctx.strokeStyle = zone.stroke;
    ctx.lineWidth = active ? 3 : 2;

    if (active) {
      ctx.shadowColor = zone.stroke;
      ctx.shadowBlur = 18;
    }

    ctx.beginPath();
    ctx.roundRect(zone.x, zone.y, zone.width, zone.height, 12);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = zone.text;
    ctx.font = "700 14px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(zone.name, zone.x + zone.width / 2, zone.y + zone.height / 2 + 5);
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

function render() {
  ctx.clearRect(0, 0, ARENA.width, ARENA.height);
  drawGrid();
  drawZones();
  drawObstacles();
  drawPlayer();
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
