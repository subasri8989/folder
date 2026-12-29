const canvas = document.getElementById("arena-canvas");
const ctx = canvas.getContext("2d");
const zoneIndicator = document.getElementById("zone-indicator");

const ARENA = {
  width: canvas.width,
  height: canvas.height,
  padding: 16,
  gridSize: 45,
};

const player = {
  x: ARENA.width / 2,
  y: ARENA.height / 2 + 120,
  radius: 16,
  speed: 280, // pixels per second
  vx: 0,
  vy: 0,
  color: "#f8fafc",
  glow: "#38bdf8",
};

const zones = [
  {
    id: "crimson",
    name: "RED ZONE",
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

function update(dt) {
  let moveX = 0;
  let moveY = 0;

  if (keys.has("a") || keys.has("arrowleft")) moveX -= 1;
  if (keys.has("d") || keys.has("arrowright")) moveX += 1;
  if (keys.has("w") || keys.has("arrowup")) moveY -= 1;
  if (keys.has("s") || keys.has("arrowdown")) moveY += 1;

  // Normalize diagonal movement so speed stays consistent in all directions.
  if (moveX !== 0 && moveY !== 0) {
    const invSqrt2 = 1 / Math.SQRT2;
    moveX *= invSqrt2;
    moveY *= invSqrt2;
  }

  player.vx = moveX * player.speed;
  player.vy = moveY * player.speed;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const minX = ARENA.padding + player.radius;
  const maxX = ARENA.width - ARENA.padding - player.radius;
  const minY = ARENA.padding + player.radius;
  const maxY = ARENA.height - ARENA.padding - player.radius;

  player.x = Math.max(minX, Math.min(maxX, player.x));
  player.y = Math.max(minY, Math.min(maxY, player.y));

  const activeZone = zones.find(isPlayerInZone);
  if (activeZone) {
    zoneIndicator.textContent = activeZone.name;
    zoneIndicator.style.backgroundColor = activeZone.stroke;
    zoneIndicator.style.color = "#0b0e17";
    zoneIndicator.style.boxShadow = `0 0 14px ${activeZone.stroke}`;
  } else {
    zoneIndicator.textContent = "NEUTRAL";
    zoneIndicator.style.backgroundColor = "#1e293b";
    zoneIndicator.style.color = "#cbd5e1";
    zoneIndicator.style.boxShadow = "none";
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

function drawPlayer() {
  ctx.save();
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

  // Small center core
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(player.x, player.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, ARENA.width, ARENA.height);
  drawGrid();
  drawZones();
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
