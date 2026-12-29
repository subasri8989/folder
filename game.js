(() => {
  'use strict';

  // Logical arena coordinates (16:9 arcade arena scaled cleanly with DPR)
  const ARENA_W = 960;
  const ARENA_H = 540;
  const WALL_PAD = 18;

  // DOM References
  const canvas = document.getElementById('arenaCanvas');
  const ctx = canvas.getContext('2d');
  const canvasFrame = document.getElementById('canvasFrame');
  const hud = document.getElementById('hud');
  const activeZoneName = document.getElementById('activeZoneName');
  const activeAbilityName = document.getElementById('activeAbilityName');
  const activeAbilityDesc = document.getElementById('activeAbilityDesc');
  const abilityMeterFill = document.getElementById('abilityMeterFill');
  const scoreValue = document.getElementById('scoreValue');
  const spaceHint = document.getElementById('spaceHint');
  const soundToggle = document.getElementById('soundToggle');
  const resetBtn = document.getElementById('resetBtn');
  const pillMap = {
    speed: document.querySelector('[data-zone-pill="speed"]'),
    shield: document.querySelector('[data-zone-pill="shield"]'),
    pulse: document.querySelector('[data-zone-pill="pulse"]'),
  };

  // Three Distinct Coloured Zones
  const ZONES = [
    {
      id: 'speed',
      label: 'CRIMSON ZONE',
      shortLabel: 'SPEED',
      ability: 'Turbo Dash',
      desc: '1.85× speed · SPACE: Dash burst',
      spaceHint: 'Dash Burst',
      color: '#ff4757',
      rgb: '255, 71, 87',
      x: 158,
      y: 162,
      r: 86,
      glyph: '⚡',
    },
    {
      id: 'shield',
      label: 'AZURE ZONE',
      shortLabel: 'SHIELD',
      ability: 'Aegis Guard',
      desc: 'Blocks sparks · SPACE: Shockwave',
      spaceHint: 'Shockwave',
      color: '#1ed6ff',
      rgb: '30, 214, 255',
      x: 802,
      y: 162,
      r: 86,
      glyph: '⛨',
    },
    {
      id: 'pulse',
      label: 'EMERALD ZONE',
      shortLabel: 'PULSE',
      ability: 'Magnet Pull',
      desc: 'Pulls energy orbs · SPACE: Nova',
      spaceHint: 'Emerald Nova',
      color: '#2ed573',
      rgb: '46, 213, 115',
      x: 480,
      y: 416,
      r: 88,
      glyph: '◎',
    },
  ];

  // Solid interior arcade bumpers/pillars to showcase smooth sliding collision
  const OBSTACLES = [
    { x: 318, y: 128, w: 68, h: 28, r: 9 },
    { x: 574, y: 128, w: 68, h: 28, r: 9 },
    { x: 454, y: 210, w: 52, h: 52, r: 12 }, // Center arena monolith
    { x: 184, y: 344, w: 30, h: 86, r: 9 },
    { x: 746, y: 344, w: 30, h: 86, r: 9 },
  ];

  // ==================== AUDIO SYNTH ====================
  const audio = {
    enabled: true,
    ctx: null,
    unlock() {
      if (!this.enabled) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, endFreq, duration, type = 'triangle', volume = 0.08) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
    zoneEnter(id) {
      if (id === 'speed') {
        this.tone(360, 620, 0.14, 'sawtooth', 0.05);
      } else if (id === 'shield') {
        this.tone(420, 560, 0.18, 'sine', 0.08);
      } else if (id === 'pulse') {
        this.tone(280, 480, 0.18, 'triangle', 0.08);
      }
    },
    zoneExit() {
      this.tone(280, 190, 0.1, 'sine', 0.04);
    },
    pickup() {
      this.tone(660, 990, 0.1, 'triangle', 0.065);
    },
    dash() {
      this.tone(540, 160, 0.16, 'sawtooth', 0.06);
    },
    shockwave() {
      this.tone(220, 640, 0.2, 'sine', 0.08);
    },
    nova() {
      this.tone(320, 740, 0.24, 'triangle', 0.08);
    },
    bump() {
      this.tone(150, 90, 0.06, 'square', 0.025);
    },
    deflect() {
      this.tone(520, 880, 0.12, 'triangle', 0.07);
    },
  };

  // ==================== INPUT ====================
  const keys = new Set();
  let lastBumpSfxAt = 0;

  function isGameKey(code) {
    return (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD'
    );
  }

  window.addEventListener('keydown', (e) => {
    audio.unlock();
    if (isGameKey(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Space' && !e.repeat) {
      triggerZoneAbility();
    }
    if (e.code === 'KeyR' && !e.repeat) {
      resetArena();
    }
    if (e.code === 'KeyM' && !e.repeat) {
      toggleSound();
    }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  soundToggle.addEventListener('click', () => {
    audio.unlock();
    toggleSound();
  });
  resetBtn.addEventListener('click', () => {
    audio.unlock();
    resetArena();
  });

  function toggleSound() {
    audio.enabled = !audio.enabled;
    soundToggle.textContent = audio.enabled ? '🔊' : '🔇';
    soundToggle.title = audio.enabled ? 'Mute Sound (M)' : 'Unmute Sound (M)';
  }

  // ==================== GAME STATE ====================
  let player;
  let orbs = [];
  let sparks = [];
  let particles = [];
  let rings = [];
  let trails = [];
  let score = 0;
  let elapsed = 0;
  let screenShake = 0;
  let lastZoneId = null;

  function createInitialPlayer() {
    return {
      x: ARENA_W / 2,
      y: 88,
      vx: 0,
      vy: 0,
      r: 17,
      angle: Math.PI / 2,
      baseSpeed: 238,
      accel: 2200,
      friction: 11.5,
      activeZone: null,
      zoneCharge: 0, // 0..1 while inside a zone
      cooldown: 0,
      maxCooldown: 0.75,
      dashTimer: 0,
      hitFlash: 0,
      squash: 0,
      shieldSpin: 0,
    };
  }

  function resetArena() {
    player = createInitialPlayer();
    orbs = [];
    sparks = [];
    particles = [];
    rings = [];
    trails = [];
    score = 0;
    screenShake = 0;
    lastZoneId = null;
    scoreValue.textContent = '0';

    // Spawn initial collectible orbs spread cleanly around the arena
    for (let i = 0; i < 10; i++) {
      spawnOrb();
    }

    // Spawn 3 gentle patrolling sparks to give the Shield and Pulse zones tactile purpose
    spawnSpark(265, 250, 74, 52);
    spawnSpark(690, 260, -78, 48);
    spawnSpark(480, 320, 62, -62);

    updateHUD(null, 0);
  }

  // Check if circle hits any obstacle rect
  function circleHitsObstacle(x, y, r, pad = 0) {
    for (const o of OBSTACLES) {
      const cx = Math.max(o.x - pad, Math.min(x, o.x + o.w + pad));
      const cy = Math.max(o.y - pad, Math.min(y, o.y + o.h + pad));
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  function spawnOrb() {
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = 7;
      const x = WALL_PAD + 34 + Math.random() * (ARENA_W - (WALL_PAD + 34) * 2);
      const y = WALL_PAD + 34 + Math.random() * (ARENA_H - (WALL_PAD + 34) * 2);
      if (circleHitsObstacle(x, y, r, 14)) continue;
      if (Math.hypot(x - player.x, y - player.y) < 60) continue;
      if (orbs.some((o) => Math.hypot(o.x - x, o.y - y) < 34)) continue;

      const palette = ['#ffd166', '#ff9f43', '#f8fafc', '#ffeaa7'];
      orbs.push({
        x,
        y,
        r,
        color: palette[Math.floor(Math.random() * palette.length)],
        phase: Math.random() * Math.PI * 2,
        pulled: false,
      });
      return;
    }
  }

  function spawnSpark(x, y, vx, vy) {
    sparks.push({
      x,
      y,
      vx,
      vy,
      r: 11,
      angle: Math.random() * Math.PI * 2,
      respawnFlash: 0.6,
    });
  }

  function addParticles(x, y, color, count, speedMin = 40, speedMax = 190, life = 0.45) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2 + Math.random() * 3.5,
        color,
        life,
        maxLife: life,
      });
    }
  }

  function addRing(x, y, color, startR, endR, lineWidth = 4, duration = 0.42) {
    rings.push({ x, y, color, startR, endR, lineWidth, t: 0, duration });
  }

  // ==================== COLLISION HELPERS ====================
  function resolveCircleAABB(entity, rect) {
    // Closest point on the axis-aligned rectangle
    const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
    let dx = entity.x - closestX;
    let dy = entity.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= entity.r * entity.r) return false;

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      // Smooth radial push-out enables effortless sliding around corners
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = entity.r - dist;
      entity.x += nx * overlap;
      entity.y += ny * overlap;

      // Remove only the velocity component pointing into the wall so player slides freely
      const vn = entity.vx * nx + entity.vy * ny;
      if (vn < 0) {
        entity.vx -= vn * nx;
        entity.vy -= vn * ny;
      }
    } else {
      // Deep inside fallback: push out along shortest axis
      const left = entity.x - rect.x;
      const right = rect.x + rect.w - entity.x;
      const top = entity.y - rect.y;
      const bottom = rect.y + rect.h - entity.y;
      const min = Math.min(left, right, top, bottom);
      if (min === left) {
        entity.x = rect.x - entity.r;
        if (entity.vx > 0) entity.vx = 0;
      } else if (min === right) {
        entity.x = rect.x + rect.w + entity.r;
        if (entity.vx < 0) entity.vx = 0;
      } else if (min === top) {
        entity.y = rect.y - entity.r;
        if (entity.vy > 0) entity.vy = 0;
      } else {
        entity.y = rect.y + rect.h + entity.r;
        if (entity.vy < 0) entity.vy = 0;
      }
    }
    return true;
  }

  function resolveArenaWalls(entity, bounce = 0) {
    let hit = false;
    const minX = WALL_PAD + entity.r;
    const maxX = ARENA_W - WALL_PAD - entity.r;
    const minY = WALL_PAD + entity.r;
    const maxY = ARENA_H - WALL_PAD - entity.r;

    if (entity.x < minX) {
      entity.x = minX;
      entity.vx = bounce ? Math.abs(entity.vx) * bounce : Math.max(0, entity.vx);
      hit = true;
    } else if (entity.x > maxX) {
      entity.x = maxX;
      entity.vx = bounce ? -Math.abs(entity.vx) * bounce : Math.min(0, entity.vx);
      hit = true;
    }

    if (entity.y < minY) {
      entity.y = minY;
      entity.vy = bounce ? Math.abs(entity.vy) * bounce : Math.max(0, entity.vy);
      hit = true;
    } else if (entity.y > maxY) {
      entity.y = maxY;
      entity.vy = bounce ? -Math.abs(entity.vy) * bounce : Math.min(0, entity.vy);
      hit = true;
    }
    return hit;
  }

  // ==================== ZONE DETECTION & ABILITY ====================
  function detectActiveZone(px, py) {
    let closest = null;
    let bestDist = Infinity;
    for (const z of ZONES) {
      const d = Math.hypot(px - z.x, py - z.y);
      // Enter cleanly as player overlaps the zone interior
      if (d <= z.r && d < bestDist) {
        closest = z;
        bestDist = d;
      }
    }
    return closest;
  }

  function triggerZoneAbility() {
    const z = player.activeZone;
    if (!z || player.cooldown > 0) return;

    if (z.id === 'speed') {
      // Turbo Dash burst in facing/input direction
      const { ix, iy } = getMoveInput();
      const dirAngle = ix !== 0 || iy !== 0 ? Math.atan2(iy, ix) : player.angle;
      player.vx = Math.cos(dirAngle) * 690;
      player.vy = Math.sin(dirAngle) * 690;
      player.dashTimer = 0.2;
      player.cooldown = 0.55;
      player.maxCooldown = 0.55;
      player.squash = 0.35;
      screenShake = Math.max(screenShake, 4.5);
      addParticles(player.x, player.y, z.color, 18, 90, 260, 0.38);
      addRing(player.x, player.y, z.color, 18, 56, 4, 0.28);
      audio.dash();
    } else if (z.id === 'shield') {
      // Aegis Shockwave — deflects nearby sparks away strongly
      player.cooldown = 0.8;
      player.maxCooldown = 0.8;
      player.squash = 0.28;
      screenShake = Math.max(screenShake, 5);
      addRing(player.x, player.y, z.color, 22, 165, 5, 0.42);
      addParticles(player.x, player.y, z.color, 20, 80, 240, 0.45);
      for (const s of sparks) {
        const dx = s.x - player.x;
        const dy = s.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 175) {
          const nx = dist > 0.1 ? dx / dist : 1;
          const ny = dist > 0.1 ? dy / dist : 0;
          s.vx = nx * 240;
          s.vy = ny * 240;
          score += 15;
          addParticles(s.x, s.y, z.color, 10, 60, 170, 0.35);
        }
      }
      scoreValue.textContent = String(score);
      audio.shockwave();
    } else if (z.id === 'pulse') {
      // Emerald Nova — pulls all orbs strongly inward and awards bonus charge
      player.cooldown = 0.9;
      player.maxCooldown = 0.9;
      player.squash = 0.26;
      screenShake = Math.max(screenShake, 4);
      addRing(player.x, player.y, z.color, 16, 225, 4.5, 0.48);
      addParticles(player.x, player.y, z.color, 18, 70, 210, 0.48);
      for (const o of orbs) {
        const d = Math.hypot(o.x - player.x, o.y - player.y);
        if (d < 290) {
          o.novaBoost = 0.55;
        }
      }
      audio.nova();
    }
  }

  function getMoveInput() {
    let ix = 0;
    let iy = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) iy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iy += 1;
    if (ix !== 0 && iy !== 0) {
      const inv = 1 / Math.SQRT2;
      ix *= inv;
      iy *= inv;
    }
    return { ix, iy };
  }

  // ==================== HUD SYNC ====================
  function updateHUD(zone, charge) {
    const id = zone ? zone.id : 'neutral';
    hud.dataset.zone = id;

    if (zone) {
      activeZoneName.textContent = zone.label;
      activeAbilityName.textContent = zone.ability;
      activeAbilityDesc.textContent = zone.desc;
      spaceHint.textContent = zone.spaceHint;
    } else {
      activeZoneName.textContent = 'NEUTRAL';
      activeAbilityName.textContent = 'No Ability Active';
      activeAbilityDesc.textContent = 'Stand inside a coloured zone';
      spaceHint.textContent = 'Zone Burst';
    }

    for (const key of Object.keys(pillMap)) {
      pillMap[key].classList.toggle('active', id === key);
    }

    abilityMeterFill.style.width = `${Math.round(Math.max(0, Math.min(1, charge)) * 100)}%`;
  }

  // ==================== UPDATE LOOP ====================
  function update(dt) {
    elapsed += dt;
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 22);
    if (player.cooldown > 0) player.cooldown = Math.max(0, player.cooldown - dt);
    if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    player.squash *= Math.exp(-12 * dt);
    player.shieldSpin += dt * 2.9;

    // Detect active zone based on player position
    const zone = detectActiveZone(player.x, player.y);
    const currentId = zone ? zone.id : null;
    if (currentId !== lastZoneId) {
      if (zone) {
        addRing(zone.x, zone.y, zone.color, zone.r * 0.45, zone.r * 1.12, 3.5, 0.36);
        addParticles(player.x, player.y, zone.color, 12, 50, 140, 0.35);
        audio.zoneEnter(zone.id);
      } else if (lastZoneId) {
        audio.zoneExit();
      }
      lastZoneId = currentId;
    }

    player.activeZone = zone;
    if (zone) {
      player.zoneCharge = Math.min(1, player.zoneCharge + dt * 5.2);
    } else {
      player.zoneCharge = Math.max(0, player.zoneCharge - dt * 4.5);
    }
    updateHUD(zone, player.zoneCharge);

    // Compute smooth movement with Speed Zone multiplier
    const { ix, iy } = getMoveInput();
    const speedMult = zone && zone.id === 'speed' ? 1.85 : 1.0;
    const maxSpeed = player.baseSpeed * speedMult;

    if (player.dashTimer <= 0) {
      if (ix !== 0 || iy !== 0) {
        const targetVx = ix * maxSpeed;
        const targetVy = iy * maxSpeed;
        const blend = 1 - Math.exp(-14 * dt);
        player.vx += (targetVx - player.vx) * blend;
        player.vy += (targetVy - player.vy) * blend;
      } else {
        const decay = Math.exp(-player.friction * dt);
        player.vx *= decay;
        player.vy *= decay;
        if (Math.hypot(player.vx, player.vy) < 4) {
          player.vx = 0;
          player.vy = 0;
        }
      }
    } else {
      // Dash air drag
      const decay = Math.exp(-3.8 * dt);
      player.vx *= decay;
      player.vy *= decay;
    }

    // Rotate sprite smoothly toward velocity direction
    const speedMag = Math.hypot(player.vx, player.vy);
    if (speedMag > 16) {
      const targetAngle = Math.atan2(player.vy, player.vx);
      let diff = targetAngle - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += diff * (1 - Math.exp(-16 * dt));
    }

    // Move player & perform smooth collision resolution (2 passes for rock-solid corners)
    const preSpeed = speedMag;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    let hitSolid = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const rect of OBSTACLES) {
        if (resolveCircleAABB(player, rect)) hitSolid = true;
      }
      if (resolveArenaWalls(player, 0)) hitSolid = true;
    }

    if (hitSolid && preSpeed > 180 && elapsed - lastBumpSfxAt > 0.14) {
      lastBumpSfxAt = elapsed;
      player.squash = 0.18;
      audio.bump();
    }

    // Speed trail afterimages while inside Crimson Zone or dashing
    if ((zone && zone.id === 'speed' && speedMag > 110) || player.dashTimer > 0) {
      trails.push({
        x: player.x,
        y: player.y,
        r: player.r * 0.92,
        color: zone ? zone.color : '#ff4757',
        life: 0.22,
        maxLife: 0.22,
      });
    }

    // Update orbs (Emerald Pulse zone activates Magnet Pull!)
    const magnetActive = zone && zone.id === 'pulse';
    const magnetRadius = magnetActive ? 255 : 0;

    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.phase += dt * 4;
      const dx = player.x - o.x;
      const dy = player.y - o.y;
      const dist = Math.hypot(dx, dy);

      const pulling = (magnetActive && dist < magnetRadius) || (o.novaBoost && o.novaBoost > 0);
      o.pulled = pulling;

      if (o.novaBoost && o.novaBoost > 0) {
        o.novaBoost = Math.max(0, o.novaBoost - dt);
      }

      if (pulling && dist > 1) {
        const pullSpeed = o.novaBoost > 0 ? 480 : 270;
        o.x += (dx / dist) * pullSpeed * dt;
        o.y += (dy / dist) * pullSpeed * dt;
      }

      // Collect orb
      if (dist <= player.r + o.r + 3) {
        const bonus = pulling ? 20 : 10;
        score += bonus;
        scoreValue.textContent = String(score);
        addParticles(o.x, o.y, pulling ? '#2ed573' : o.color, 10, 45, 145, 0.35);
        orbs.splice(i, 1);
        audio.pickup();
        spawnOrb();
      }
    }

    // Update patrolling arena sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.angle += dt * 3.8;
      if (s.respawnFlash > 0) s.respawnFlash = Math.max(0, s.respawnFlash - dt);

      s.x += s.vx * dt;
      s.y += s.vy * dt;

      // Keep spark speed gentle and consistent over time
      const spd = Math.hypot(s.vx, s.vy);
      if (spd > 96) {
        const damp = Math.exp(-2.8 * dt);
        s.vx *= damp;
        s.vy *= damp;
      }

      // Bounce off arena walls and obstacles smoothly
      if (s.x < WALL_PAD + s.r) {
        s.x = WALL_PAD + s.r;
        s.vx = Math.abs(s.vx);
      } else if (s.x > ARENA_W - WALL_PAD - s.r) {
        s.x = ARENA_W - WALL_PAD - s.r;
        s.vx = -Math.abs(s.vx);
      }
      if (s.y < WALL_PAD + s.r) {
        s.y = WALL_PAD + s.r;
        s.vy = Math.abs(s.vy);
      } else if (s.y > ARENA_H - WALL_PAD - s.r) {
        s.y = ARENA_H - WALL_PAD - s.r;
        s.vy = -Math.abs(s.vy);
      }

      for (const rect of OBSTACLES) {
        const cx = Math.max(rect.x, Math.min(s.x, rect.x + rect.w));
        const cy = Math.max(rect.y, Math.min(s.y, rect.y + rect.h));
        const dx = s.x - cx;
        const dy = s.y - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq < s.r * s.r) {
          const d = Math.sqrt(dSq) || 0.001;
          const nx = dx / d;
          const ny = dy / d;
          s.x = cx + nx * s.r;
          s.y = cy + ny * s.r;
          const dot = s.vx * nx + s.vy * ny;
          if (dot < 0) {
            s.vx -= 2 * dot * nx;
            s.vy -= 2 * dot * ny;
          }
        }
      }

      // Player vs spark interaction
      const pdx = s.x - player.x;
      const pdy = s.y - player.y;
      const pDist = Math.hypot(pdx, pdy);
      const shieldRadius = zone && zone.id === 'shield' ? player.r + 14 : player.r;

      if (pDist < shieldRadius + s.r) {
        const nx = pDist > 0.01 ? pdx / pDist : 1;
        const ny = pDist > 0.01 ? pdy / pDist : 0;

        if (zone && zone.id === 'shield') {
          // Aegis Shield blocks and deflects spark for bonus score!
          s.x = player.x + nx * (shieldRadius + s.r + 2);
          s.y = player.y + ny * (shieldRadius + s.r + 2);
          s.vx = nx * 210;
          s.vy = ny * 210;
          score += 25;
          scoreValue.textContent = String(score);
          screenShake = Math.max(screenShake, 3.5);
          addParticles(
            player.x + nx * shieldRadius,
            player.y + ny * shieldRadius,
            '#1ed6ff',
            12,
            60,
            180,
            0.35
          );
          addRing(player.x, player.y, '#1ed6ff', shieldRadius, shieldRadius + 24, 3, 0.25);
          audio.deflect();
        } else {
          // Gentle non-lethal arcade knockback
          s.x = player.x + nx * (player.r + s.r + 2);
          s.y = player.y + ny * (player.r + s.r + 2);
          s.vx = nx * 130;
          s.vy = ny * 130;
          player.vx = -nx * 190;
          player.vy = -ny * 190;
          player.hitFlash = 0.25;
          screenShake = Math.max(screenShake, 3);
          addParticles(player.x + nx * player.r, player.y + ny * player.r, '#fbbf24', 8, 50, 140, 0.28);
          audio.bump();
        }
      }
    }

    // Update trails
    for (let i = trails.length - 1; i >= 0; i--) {
      trails[i].life -= dt;
      if (trails[i].life <= 0) trails.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-5 * dt);
      p.vy *= Math.exp(-5 * dt);
    }

    // Update expanding rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt / r.duration;
      if (r.t >= 1) rings.splice(i, 1);
    }
  }

  // ==================== RENDERING ====================
  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function renderArenaFloor() {
    // Deep slate arena base
    const grad = ctx.createRadialGradient(
      ARENA_W / 2,
      ARENA_H / 2,
      60,
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_W * 0.65
    );
    grad.addColorStop(0, '#121b31');
    grad.addColorStop(1, '#090f1d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Subtle arcade grid
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.lineWidth = 1;
    const grid = 40;
    for (let x = WALL_PAD; x <= ARENA_W - WALL_PAD; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, WALL_PAD);
      ctx.lineTo(x, ARENA_H - WALL_PAD);
      ctx.stroke();
    }
    for (let y = WALL_PAD; y <= ARENA_H - WALL_PAD; y += grid) {
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, y);
      ctx.lineTo(ARENA_W - WALL_PAD, y);
      ctx.stroke();
    }
    ctx.restore();

    // Arena center markings
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ARENA_W / 2, 236, 98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Spawn pad indicator at top-center
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.16)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ARENA_W / 2, 88, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function renderZones() {
    for (const z of ZONES) {
      const isActive = player.activeZone && player.activeZone.id === z.id;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * (isActive ? 6.5 : 2.8));

      ctx.save();

      // Soft ambient outer glow when active
      if (isActive) {
        const outerGlow = ctx.createRadialGradient(z.x, z.y, z.r * 0.65, z.x, z.y, z.r * 1.4);
        outerGlow.addColorStop(0, `rgba(${z.rgb}, 0.28)`);
        outerGlow.addColorStop(1, `rgba(${z.rgb}, 0)`);
        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main coloured zone disc
      const fillGrad = ctx.createRadialGradient(z.x, z.y, 12, z.x, z.y, z.r);
      fillGrad.addColorStop(0, `rgba(${z.rgb}, ${isActive ? 0.36 : 0.19})`);
      fillGrad.addColorStop(0.75, `rgba(${z.rgb}, ${isActive ? 0.24 : 0.11})`);
      fillGrad.addColorStop(1, `rgba(${z.rgb}, ${isActive ? 0.42 : 0.22})`);
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed inner ring
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.rotate(elapsed * (isActive ? 1.15 : 0.32) * (z.id === 'shield' ? -1 : 1));
      ctx.strokeStyle = `rgba(${z.rgb}, ${isActive ? 0.85 : 0.42})`;
      ctx.lineWidth = isActive ? 2.6 : 1.7;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, z.r - 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Crisp outer border ring
      ctx.strokeStyle = isActive
        ? z.color
        : `rgba(${z.rgb}, ${0.58 + pulse * 0.22})`;
      ctx.lineWidth = isActive ? 4 : 2.5;
      if (isActive) {
        ctx.shadowColor = z.color;
        ctx.shadowBlur = 18;
      }
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Zone glyph & crisp label
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 28px "Segoe UI Symbol", "Segoe UI", sans-serif';
      ctx.fillStyle = `rgba(${z.rgb}, ${isActive ? 0.98 : 0.72})`;
      ctx.fillText(z.glyph, z.x, z.y - 12);

      ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = isActive ? '#ffffff' : `rgba(241, 245, 249, 0.86)`;
      ctx.fillText(z.shortLabel, z.x, z.y + 15);

      ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = isActive ? z.color : `rgba(${z.rgb}, 0.85)`;
      ctx.fillText(isActive ? 'ACTIVE' : z.ability.toUpperCase(), z.x, z.y + 30);

      ctx.restore();
    }
  }

  function renderMagnetTethers() {
    if (!player.activeZone || player.activeZone.id !== 'pulse') return;
    ctx.save();
    // Subtle magnetic field radius indicator around player
    ctx.strokeStyle = 'rgba(46, 213, 115, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, 255, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active tether lines to pulled orbs
    for (const o of orbs) {
      if (!o.pulled) continue;
      ctx.strokeStyle = 'rgba(46, 213, 115, 0.52)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(o.x, o.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderObstacles() {
    for (const o of OBSTACLES) {
      ctx.save();
      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      drawRoundedRect(o.x + 3, o.y + 5, o.w, o.h, o.r);
      ctx.fill();

      // Pillar body
      const grad = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.h);
      grad.addColorStop(0, '#2a3958');
      grad.addColorStop(1, '#18233a');
      ctx.fillStyle = grad;
      drawRoundedRect(o.x, o.y, o.w, o.h, o.r);
      ctx.fill();

      // Specular bevel highlight
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1.8;
      drawRoundedRect(o.x + 0.5, o.y + 0.5, o.w - 1, o.h - 1, o.r);
      ctx.stroke();

      // Inner accent strip
      ctx.strokeStyle = 'rgba(30, 214, 255, 0.16)';
      ctx.lineWidth = 1;
      drawRoundedRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10, Math.max(4, o.r - 4));
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderArenaBorder() {
    const activeColor = player.activeZone ? player.activeZone.color : '#475569';
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = activeColor;
    if (player.activeZone) {
      ctx.shadowColor = activeColor;
      ctx.shadowBlur = 16;
    }
    drawRoundedRect(WALL_PAD, WALL_PAD, ARENA_W - WALL_PAD * 2, ARENA_H - WALL_PAD * 2, 14);
    ctx.stroke();
    ctx.restore();
  }

  function renderOrbs() {
    for (const o of orbs) {
      const bob = Math.sin(o.phase) * 2.2;
      const drawR = o.r + Math.sin(o.phase * 1.5) * 0.9;
      ctx.save();
      ctx.shadowColor = o.pulled ? '#2ed573' : o.color;
      ctx.shadowBlur = o.pulled ? 16 : 10;
      ctx.fillStyle = o.pulled ? '#2ed573' : o.color;
      ctx.beginPath();
      ctx.arc(o.x, o.y + bob, drawR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(o.x - 2, o.y + bob - 2, drawR * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderSparks() {
    for (const s of sparks) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);

      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      const spikes = 6;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? s.r + 2 : s.r * 0.56;
        const a = (i * Math.PI) / spikes;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderTrails() {
    for (const t of trails) {
      const alpha = (t.life / t.maxLife) * 0.38;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * (t.life / t.maxLife), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderPlayer() {
    const z = player.activeZone;
    const accent = z ? z.color : '#e2e8f0';
    const spd = Math.hypot(player.vx, player.vy);

    ctx.save();
    ctx.translate(player.x, player.y);

    // Cooldown ring indicator around player while ability recharges
    if (player.cooldown > 0 && z) {
      const pct = 1 - player.cooldown / player.maxCooldown;
      ctx.save();
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 10, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Shield hex barrier
    if (z && z.id === 'shield') {
      ctx.save();
      ctx.rotate(player.shieldSpin);
      const sr = player.r + 14;
      ctx.strokeStyle = '#1ed6ff';
      ctx.fillStyle = 'rgba(30, 214, 255, 0.14)';
      ctx.lineWidth = 2.8;
      ctx.shadowColor = '#1ed6ff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const hx = Math.cos(a) * sr;
        const hy = Math.sin(a) * sr;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Active zone aura halo
    if (z) {
      ctx.save();
      ctx.strokeStyle = `rgba(${z.rgb}, 0.42)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 6 + Math.sin(elapsed * 8) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Rotate sprite and apply subtle squash-and-stretch
    ctx.rotate(player.angle);
    const stretch = 1 + player.squash + Math.min(0.14, spd / 2400);
    const compress = 1 / stretch;
    ctx.scale(stretch, compress);

    // Thruster flame behind sprite when moving
    if (spd > 28) {
      const flameLen = 8 + Math.min(18, spd / 22) + Math.random() * 4;
      ctx.fillStyle = z ? z.color : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-player.r + 2, -6);
      ctx.lineTo(-player.r - flameLen, 0);
      ctx.lineTo(-player.r + 2, 6);
      ctx.closePath();
      ctx.fill();
    }

    // Main circular arcade runner body
    ctx.shadowColor = player.hitFlash > 0 ? '#fbbf24' : accent;
    ctx.shadowBlur = z ? 18 : 10;
    ctx.fillStyle = player.hitFlash > 0 ? '#fef08a' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, player.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Color-coded outer ring / trim
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, player.r - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    // Forward directional visor
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(2, -8, 11, 16, 5);
    ctx.fill();

    // Glowing visor eyes tinted by active zone
    ctx.fillStyle = z ? z.color : '#38bdf8';
    ctx.beginPath();
    ctx.arc(8.5, -3.5, 2.4, 0, Math.PI * 2);
    ctx.arc(8.5, 3.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderRings() {
    for (const r of rings) {
      const radius = r.startR + (r.endR - r.startR) * (1 - Math.pow(1 - r.t, 3));
      const alpha = 1 - r.t;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderParticles() {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    if (screenShake > 0.1) {
      const sx = (Math.random() - 0.5) * screenShake * 1.4;
      const sy = (Math.random() - 0.5) * screenShake * 1.4;
      ctx.translate(sx, sy);
    }

    renderArenaFloor();
    renderZones();
    renderMagnetTethers();
    renderObstacles();
    renderOrbs();
    renderTrails();
    renderRings();
    renderSparks();
    renderPlayer();
    renderParticles();
    renderArenaBorder();

    ctx.restore();
  }

  // ==================== RESPONSIVE DPR CANVAS SIZING ====================
  function resizeCanvas() {
    const rect = canvasFrame.getBoundingClientRect();
    const aspect = ARENA_W / ARENA_H;
    let cssW = rect.width;
    let cssH = cssW / aspect;
    if (cssH > rect.height) {
      cssH = rect.height;
      cssW = cssH * aspect;
    }
    cssW = Math.max(320, Math.floor(cssW));
    cssH = Math.max(180, Math.floor(cssH));

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(ARENA_W * dpr);
    canvas.height = Math.round(ARENA_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resizeCanvas);

  // ==================== MAIN LOOP ====================
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // Boot
  resetArena();
  resizeCanvas();
  requestAnimationFrame(frame);
})();
