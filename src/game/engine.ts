import {
  BALL_MAX_Y,
  BALL_MIN_Y,
  BALL_RADIUS,
  BALL_SPEED,
  BALL_START_X,
  BALL_START_Y,
  BALL_TIERS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CHECKPOINT_SPEED_MULTIPLIERS,
  CHECKPOINT_TIMES,
  GAP_EDGE_MARGIN,
  GAP_WIDTH,
  HAZARD_EDGE_MARGIN,
  HAZARD_HEIGHT,
  HAZARD_SPEEDS,
  MAX_GAP_SHIFT,
  PALETTE,
  SURVIVE_SECONDS,
  TOTAL_CHECKPOINTS,
  WALL_HEIGHT,
  WALL_SPACING,
  WALL_SPEED_END,
  WALL_SPEED_START,
} from './constants';

export interface MoveInput {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export type GamePhase = 'READY' | 'PLAYING' | 'WON' | 'LOST';

export interface Wall {
  id: number;
  y: number;
  gapCenter: number;
  passed: boolean;
  flash: number; // 0..1 brief visual pulse when cleared
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
  rgb: string;
}

interface CheckpointLine {
  y: number;
  alpha: number;
  color: string;
  rgb: string;
}

interface CheckpointBanner {
  title: string;
  subtitle: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Hazard {
  id: number;
  x: number;
  y: number;
  width: number;
  vx: number;
  minX: number;
  maxX: number;
  tier: number;
}

export type LossReason = 'wall' | 'obstacle' | null;

export interface GameSnapshot {
  phase: GamePhase;
  score: number;
  elapsed: number;
  remaining: number;
  speed: number;
  checkpointsReached: number;
  speedMultiplier: number;
  lossReason: LossReason;
  endedAtMs: number;
}

export interface BallRunEngine {
  phase: GamePhase;
  elapsed: number;
  score: number;
  speed: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  walls: Wall[];
  hazards: Hazard[];
  nextHazardId: number;
  lastGapCenter: number;
  nextWallId: number;
  scrollOffset: number;
  idleTime: number;
  shakeTime: number;
  shakeMagnitude: number;
  scorePulse: number;
  checkpointsReached: number;
  speedMultiplier: number;
  boostPulse: number; // 0..1 brief surge ring on checkpoint upgrade
  lossReason: LossReason;
  checkpointLines: CheckpointLine[];
  checkpointBanner: CheckpointBanner | null;
  hitPoint: { x: number; y: number } | null;
  endedAtMs: number;
  particles: Particle[];
  trail: TrailPoint[];
  victoryRings: { radius: number; alpha: number; rgb: string }[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getTierColor(checkpointsReached: number) {
  const index = clamp(checkpointsReached, 0, BALL_TIERS.length - 1);
  return BALL_TIERS[index];
}

function computeWallSpeed(elapsed: number): number {
  const t = clamp(elapsed / SURVIVE_SECONDS, 0, 1);
  return WALL_SPEED_START + (WALL_SPEED_END - WALL_SPEED_START) * t;
}

function pickNextGapCenter(prevCenter: number): number {
  const minCenter = GAP_EDGE_MARGIN + GAP_WIDTH / 2;
  const maxCenter = CANVAS_WIDTH - GAP_EDGE_MARGIN - GAP_WIDTH / 2;
  const rangeMin = Math.max(minCenter, prevCenter - MAX_GAP_SHIFT);
  const rangeMax = Math.min(maxCenter, prevCenter + MAX_GAP_SHIFT);
  return rangeMin + Math.random() * (rangeMax - rangeMin);
}

function circleIntersectsRect(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  if (rw <= 0 || rh <= 0) {
    return false;
  }
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

function closestPointOnRect(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): { x: number; y: number } {
  return {
    x: clamp(cx, rx, rx + rw),
    y: clamp(cy, ry, ry + rh),
  };
}

export function createEngine(): BallRunEngine {
  return {
    phase: 'READY',
    elapsed: 0,
    score: 0,
    speed: WALL_SPEED_START,
    ballX: BALL_START_X,
    ballY: BALL_START_Y,
    ballVx: 0,
    ballVy: 0,
    walls: [],
    hazards: [],
    nextHazardId: 1,
    lastGapCenter: CANVAS_WIDTH / 2,
    nextWallId: 1,
    scrollOffset: 0,
    idleTime: 0,
    shakeTime: 0,
    shakeMagnitude: 0,
    scorePulse: 0,
    checkpointsReached: 0,
    speedMultiplier: CHECKPOINT_SPEED_MULTIPLIERS[0],
    boostPulse: 0,
    lossReason: null,
    checkpointLines: [],
    checkpointBanner: null,
    hitPoint: null,
    endedAtMs: 0,
    particles: [],
    trail: [],
    victoryRings: [],
  };
}

function addHazardOnTrack(
  engine: BallRunEngine,
  centerY: number,
  width: number,
  speed: number,
  minX: number,
  maxX: number,
  direction: 1 | -1,
  tier: number,
): void {
  const usable = Math.max(0, maxX - minX - width);
  const startX = minX + Math.random() * usable;
  engine.hazards.push({
    id: engine.nextHazardId++,
    x: startX,
    y: centerY - HAZARD_HEIGHT / 2,
    width,
    vx: direction * speed,
    minX,
    maxX,
    tier,
  });
}

function spawnHazardsInCorridor(
  engine: BallRunEngine,
  wallY: number,
): void {
  const tier = clamp(engine.checkpointsReached, 0, TOTAL_CHECKPOINTS);
  const speed = HAZARD_SPEEDS[tier];
  const fullMinX = HAZARD_EDGE_MARGIN;
  const fullMaxX = CANVAS_WIDTH - HAZARD_EDGE_MARGIN;
  const corridorTop = wallY + WALL_HEIGHT; // 196px vertical open corridor
  const midSign: 1 | -1 = engine.nextHazardId % 2 === 0 ? 1 : -1;

  if (tier === 0) {
    // 1 gentle moving bar right in the center of the corridor
    addHazardOnTrack(engine, corridorTop + 98, 38, speed, fullMinX, fullMaxX, midSign, 0);
  } else if (tier === 1) {
    // 2 opposing moving bars (upper & lower lanes)
    addHazardOnTrack(engine, corridorTop + 56, 40, speed, fullMinX, fullMaxX, midSign, 1);
    addHazardOnTrack(
      engine,
      corridorTop + 140,
      40,
      speed,
      fullMinX,
      fullMaxX,
      (midSign * -1) as 1 | -1,
      1,
    );
  } else if (tier === 2) {
    // 3 staggered moving bars across upper, middle, and lower lanes
    addHazardOnTrack(engine, corridorTop + 48, 38, speed, fullMinX, fullMaxX, midSign, 2);
    addHazardOnTrack(
      engine,
      corridorTop + 98,
      36,
      speed * 1.1,
      fullMinX,
      fullMaxX,
      (midSign * -1) as 1 | -1,
      2,
    );
    addHazardOnTrack(engine, corridorTop + 148, 38, speed, fullMinX, fullMaxX, midSign, 2);
  } else {
    // 4 moving bars: split upper pair (never overlapping) + opposing mid & lower sweepers
    const halfMid = CANVAS_WIDTH / 2;
    addHazardOnTrack(engine, corridorTop + 48, 32, speed * 0.9, fullMinX, halfMid - 6, 1, 3);
    addHazardOnTrack(engine, corridorTop + 48, 32, speed * 0.9, halfMid + 6, fullMaxX, -1, 3);
    addHazardOnTrack(
      engine,
      corridorTop + 98,
      42,
      speed,
      fullMinX,
      fullMaxX,
      (midSign * -1) as 1 | -1,
      3,
    );
    addHazardOnTrack(engine, corridorTop + 148, 42, speed, fullMinX, fullMaxX, midSign, 3);
  }
}

export function resetAndStart(engine: BallRunEngine): void {
  engine.phase = 'PLAYING';
  engine.elapsed = 0;
  engine.score = 0;
  engine.speed = WALL_SPEED_START;
  engine.ballX = BALL_START_X;
  engine.ballY = BALL_START_Y;
  engine.ballVx = 0;
  engine.ballVy = 0;
  engine.lastGapCenter = CANVAS_WIDTH / 2;
  engine.nextWallId = 1;
  engine.hazards = [];
  engine.nextHazardId = 1;
  engine.scrollOffset = 0;
  engine.shakeTime = 0;
  engine.shakeMagnitude = 0;
  engine.scorePulse = 0;
  engine.checkpointsReached = 0;
  engine.speedMultiplier = CHECKPOINT_SPEED_MULTIPLIERS[0];
  engine.boostPulse = 0;
  engine.lossReason = null;
  engine.checkpointLines = [];
  engine.checkpointBanner = null;
  engine.hitPoint = null;
  engine.endedAtMs = 0;
  engine.particles = [];
  engine.trail = [];
  engine.victoryRings = [];

  // Place first two walls cleanly above viewport with a gentle moving obstacle in the second corridor.
  const firstGap = CANVAS_WIDTH / 2;
  const secondGap = pickNextGapCenter(firstGap);
  engine.lastGapCenter = secondGap;
  const firstY = -WALL_HEIGHT - 16;
  const secondY = firstY - WALL_SPACING;
  engine.walls = [
    {
      id: engine.nextWallId++,
      y: firstY,
      gapCenter: firstGap,
      passed: false,
      flash: 0,
    },
    {
      id: engine.nextWallId++,
      y: secondY,
      gapCenter: secondGap,
      passed: false,
      flash: 0,
    },
  ];
  spawnHazardsInCorridor(engine, secondY);
}

export function getSnapshot(engine: BallRunEngine): GameSnapshot {
  return {
    phase: engine.phase,
    score: engine.score,
    elapsed: engine.elapsed,
    remaining: Math.max(0, SURVIVE_SECONDS - engine.elapsed),
    speed: engine.speed,
    checkpointsReached: engine.checkpointsReached,
    speedMultiplier: engine.speedMultiplier,
    lossReason: engine.lossReason,
    endedAtMs: engine.endedAtMs,
  };
}

function spawnImpactParticles(
  engine: BallRunEngine,
  x: number,
  y: number,
  accentColor: string,
): void {
  const count = 18;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
    const speed = 70 + Math.random() * 190;
    const maxLife = 0.35 + Math.random() * 0.3;
    engine.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      size: 2.5 + Math.random() * 3.5,
      alpha: 1,
      life: maxLife,
      maxLife,
      color: i % 3 === 0 ? PALETTE.wallFace : accentColor,
    });
  }
}

function spawnPassParticles(engine: BallRunEngine, gapCenter: number, wallY: number): void {
  const tier = getTierColor(engine.checkpointsReached);
  const halfGap = GAP_WIDTH / 2;
  for (const edgeX of [gapCenter - halfGap, gapCenter + halfGap]) {
    for (let i = 0; i < 3; i++) {
      const spread = (Math.random() - 0.5) * 50;
      const maxLife = 0.25 + Math.random() * 0.15;
      engine.particles.push({
        x: edgeX,
        y: wallY + WALL_HEIGHT * 0.5,
        vx: edgeX < gapCenter ? 25 + Math.random() * 30 : -25 - Math.random() * 30,
        vy: spread + 60,
        size: 2 + Math.random() * 1.5,
        alpha: 0.9,
        life: maxLife,
        maxLife,
        color: tier.rim,
      });
    }
  }
}

function spawnCheckpointBurst(engine: BallRunEngine, checkpointNumber: number): void {
  const mult = CHECKPOINT_SPEED_MULTIPLIERS[checkpointNumber] ?? 8;
  const tier = getTierColor(checkpointNumber);
  const obstacleCount = checkpointNumber + 1;
  const subtitle = `${mult}x speed · ${tier.name} · ${obstacleCount} moving obstacles`;

  engine.boostPulse = 1;
  engine.victoryRings.push({
    radius: BALL_RADIUS + 2,
    alpha: 0.95,
    rgb: tier.rgb,
  });
  engine.checkpointLines.push({
    y: engine.ballY,
    alpha: 0.95,
    color: tier.core,
    rgb: tier.rgb,
  });
  engine.checkpointBanner = {
    title: `Checkpoint ${checkpointNumber} of ${TOTAL_CHECKPOINTS}`,
    subtitle,
    color: tier.rim,
    life: 1.85,
    maxLife: 1.85,
  };
  for (let i = 0; i < 24; i++) {
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
    const speed = 90 + Math.random() * 185;
    const maxLife = 0.42 + Math.random() * 0.35;
    engine.particles.push({
      x: engine.ballX,
      y: engine.ballY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2.2 + Math.random() * 3,
      alpha: 1,
      life: maxLife,
      maxLife,
      color: i % 2 === 0 ? tier.core : tier.rim,
    });
  }
}

function spawnVictoryBurst(engine: BallRunEngine): void {
  engine.victoryRings.push({ radius: BALL_RADIUS, alpha: 0.95, rgb: '34, 197, 94' });
  engine.victoryRings.push({ radius: BALL_RADIUS + 18, alpha: 0.65, rgb: '34, 197, 94' });
  for (let i = 0; i < 28; i++) {
    const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.2;
    const speed = 80 + Math.random() * 210;
    const maxLife = 0.6 + Math.random() * 0.5;
    engine.particles.push({
      x: engine.ballX,
      y: engine.ballY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      size: 2.5 + Math.random() * 3.5,
      alpha: 1,
      life: maxLife,
      maxLife,
      color: i % 2 === 0 ? PALETTE.winAccent : PALETTE.wallFace,
    });
  }
}

function checkBallCollisionAt(
  engine: BallRunEngine,
  x: number,
  y: number,
): { reason: 'wall' | 'obstacle'; contact: { x: number; y: number } } | null {
  for (const wall of engine.walls) {
    const gapLeft = wall.gapCenter - GAP_WIDTH / 2;
    const gapRight = wall.gapCenter + GAP_WIDTH / 2;

    if (circleIntersectsRect(x, y, BALL_RADIUS, 0, wall.y, gapLeft, WALL_HEIGHT)) {
      return {
        reason: 'wall',
        contact: closestPointOnRect(x, y, 0, wall.y, gapLeft, WALL_HEIGHT),
      };
    }
    if (
      circleIntersectsRect(
        x,
        y,
        BALL_RADIUS,
        gapRight,
        wall.y,
        CANVAS_WIDTH - gapRight,
        WALL_HEIGHT,
      )
    ) {
      return {
        reason: 'wall',
        contact: closestPointOnRect(
          x,
          y,
          gapRight,
          wall.y,
          CANVAS_WIDTH - gapRight,
          WALL_HEIGHT,
        ),
      };
    }
  }

  for (const hazard of engine.hazards) {
    if (
      circleIntersectsRect(
        x,
        y,
        BALL_RADIUS,
        hazard.x,
        hazard.y,
        hazard.width,
        HAZARD_HEIGHT,
      )
    ) {
      return {
        reason: 'obstacle',
        contact: closestPointOnRect(
          x,
          y,
          hazard.x,
          hazard.y,
          hazard.width,
          HAZARD_HEIGHT,
        ),
      };
    }
  }

  return null;
}

export function stepEngine(
  engine: BallRunEngine,
  dt: number,
  input: MoveInput,
  nowMs: number,
): boolean {
  let stateChanged = false;
  engine.idleTime += dt;

  // Update visual effects regardless of phase
  if (engine.shakeTime > 0) {
    engine.shakeTime = Math.max(0, engine.shakeTime - dt);
  }
  if (engine.scorePulse > 0) {
    engine.scorePulse = Math.max(0, engine.scorePulse - dt * 3.8);
  }
  if (engine.boostPulse > 0) {
    engine.boostPulse = Math.max(0, engine.boostPulse - dt * 1.5);
  }

  for (let i = engine.particles.length - 1; i >= 0; i--) {
    const p = engine.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
    p.alpha = clamp(p.life / p.maxLife, 0, 1);
    if (p.life <= 0) {
      engine.particles.splice(i, 1);
    }
  }

  for (let i = engine.victoryRings.length - 1; i >= 0; i--) {
    const r = engine.victoryRings[i];
    r.radius += dt * 210;
    r.alpha -= dt * 0.85;
    if (r.alpha <= 0) {
      engine.victoryRings.splice(i, 1);
    }
  }

  for (let i = engine.checkpointLines.length - 1; i >= 0; i--) {
    const line = engine.checkpointLines[i];
    line.y += Math.max(engine.speed, 180) * 0.65 * dt;
    line.alpha -= dt * 1.1;
    if (line.alpha <= 0 || line.y > CANVAS_HEIGHT + 20) {
      engine.checkpointLines.splice(i, 1);
    }
  }

  if (engine.checkpointBanner) {
    engine.checkpointBanner.life -= dt;
    if (engine.checkpointBanner.life <= 0) {
      engine.checkpointBanner = null;
    }
  }

  for (let i = engine.trail.length - 1; i >= 0; i--) {
    const decay = engine.checkpointsReached > 0 ? 4.2 : 6.5;
    engine.trail[i].alpha -= dt * decay;
    if (engine.trail[i].alpha <= 0) {
      engine.trail.splice(i, 1);
    }
  }

  if (engine.phase === 'READY') {
    engine.scrollOffset = (engine.scrollOffset + 42 * dt) % WALL_SPACING;
    return false;
  }

  if (engine.phase !== 'PLAYING') {
    return false;
  }

  // Advance survival clock and wall speed
  const nextElapsed = engine.elapsed + dt;
  engine.elapsed = Math.min(SURVIVE_SECONDS, nextElapsed);
  engine.speed = computeWallSpeed(engine.elapsed);
  engine.scrollOffset = (engine.scrollOffset + engine.speed * dt) % WALL_SPACING;

  // Trigger checkpoints at 15s, 30s, 45s — doubles speed (2x) and changes ball color each time
  while (
    engine.checkpointsReached < TOTAL_CHECKPOINTS &&
    engine.elapsed >= CHECKPOINT_TIMES[engine.checkpointsReached]
  ) {
    engine.checkpointsReached += 1;
    engine.speedMultiplier =
      CHECKPOINT_SPEED_MULTIPLIERS[engine.checkpointsReached] ?? 8;
    spawnCheckpointBurst(engine, engine.checkpointsReached);
    stateChanged = true;
  }

  const tierColor = getTierColor(engine.checkpointsReached);

  // Advance walls
  for (const wall of engine.walls) {
    wall.y += engine.speed * dt;
    if (wall.flash > 0) {
      wall.flash = Math.max(0, wall.flash - dt * 3.5);
    }
  }

  // Advance moving hazard bars inside their track bounds
  for (const hazard of engine.hazards) {
    hazard.y += engine.speed * dt;
    hazard.x += hazard.vx * dt;
    const rightBound = hazard.maxX - hazard.width;
    if (hazard.x <= hazard.minX) {
      hazard.x = hazard.minX;
      hazard.vx = Math.abs(hazard.vx);
    } else if (hazard.x >= rightBound) {
      hazard.x = rightBound;
      hazard.vx = -Math.abs(hazard.vx);
    }
  }

  // Spawn next wall and corridor moving obstacles
  let topMostWallY = Infinity;
  for (const wall of engine.walls) {
    if (wall.y < topMostWallY) {
      topMostWallY = wall.y;
    }
  }
  while (topMostWallY > -WALL_HEIGHT) {
    const newY = topMostWallY - WALL_SPACING;
    const gapCenter = pickNextGapCenter(engine.lastGapCenter);
    engine.lastGapCenter = gapCenter;
    engine.walls.push({
      id: engine.nextWallId++,
      y: newY,
      gapCenter,
      passed: false,
      flash: 0,
    });
    spawnHazardsInCorridor(engine, newY);
    topMostWallY = newY;
  }

  // Remove walls and hazards completely off-screen below
  engine.walls = engine.walls.filter((wall) => wall.y < CANVAS_HEIGHT + WALL_HEIGHT + 24);
  engine.hazards = engine.hazards.filter((h) => h.y < CANVAS_HEIGHT + HAZARD_HEIGHT + 24);

  // Compute ball displacement and sub-step collision checks so high speeds (up to 8x) never tunnel
  const activeBallSpeed = BALL_SPEED * engine.speedMultiplier;
  const mag = Math.hypot(input.x, input.y);
  const nx = mag > 0 ? input.x / mag : 0;
  const ny = mag > 0 ? input.y / mag : 0;
  engine.ballVx = nx * activeBallSpeed;
  engine.ballVy = ny * activeBallSpeed;

  const targetX = clamp(
    engine.ballX + engine.ballVx * dt,
    BALL_RADIUS,
    CANVAS_WIDTH - BALL_RADIUS,
  );
  const targetY = clamp(
    engine.ballY + engine.ballVy * dt,
    BALL_MIN_Y,
    BALL_MAX_Y,
  );

  const moveDist = Math.hypot(targetX - engine.ballX, targetY - engine.ballY);
  const steps = Math.max(1, Math.ceil(moveDist / 6));
  const stepX = (targetX - engine.ballX) / steps;
  const stepY = (targetY - engine.ballY) / steps;

  let hit: { reason: 'wall' | 'obstacle'; contact: { x: number; y: number } } | null = null;
  for (let s = 0; s < steps; s++) {
    const nextX = engine.ballX + stepX;
    const nextY = engine.ballY + stepY;
    const col = checkBallCollisionAt(engine, nextX, nextY);
    engine.ballX = nextX;
    engine.ballY = nextY;
    if (col) {
      hit = col;
      break;
    }
  }

  // Also check static overlap if player held still and a wall/hazard moved into them
  if (!hit && moveDist === 0) {
    hit = checkBallCollisionAt(engine, engine.ballX, engine.ballY);
  }

  // Record smooth trail points tinted with the current checkpoint color
  if (mag > 0) {
    engine.trail.push({
      x: engine.ballX,
      y: engine.ballY,
      alpha: Math.min(0.78, 0.42 + engine.checkpointsReached * 0.09),
      rgb: tierColor.rgb,
    });
    const maxTrail = 10 + engine.checkpointsReached * 4;
    while (engine.trail.length > maxTrail) {
      engine.trail.shift();
    }
  }

  if (hit) {
    engine.phase = 'LOST';
    engine.lossReason = hit.reason;
    engine.endedAtMs = nowMs;
    engine.shakeTime = hit.reason === 'obstacle' ? 0.26 : 0.24;
    engine.shakeMagnitude = hit.reason === 'obstacle' ? 8 : 7;
    engine.hitPoint = hit.contact;
    spawnImpactParticles(
      engine,
      hit.contact.x,
      hit.contact.y,
      hit.reason === 'obstacle' ? PALETTE.hazardFace : tierColor.core,
    );
    return true;
  }

  // Score walls cleared by the ball
  for (const wall of engine.walls) {
    if (!wall.passed && wall.y > engine.ballY + BALL_RADIUS) {
      wall.passed = true;
      wall.flash = 1;
      engine.score += 1;
      engine.scorePulse = 1;
      spawnPassParticles(engine, wall.gapCenter, wall.y);
      stateChanged = true;
    }
  }

  // Check 60s win condition
  if (engine.elapsed >= SURVIVE_SECONDS) {
    engine.phase = 'WON';
    engine.endedAtMs = nowMs;
    spawnVictoryBurst(engine);
    stateChanged = true;
  }

  return stateChanged;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderEngine(
  ctx: CanvasRenderingContext2D,
  engine: BallRunEngine,
  input: MoveInput,
): void {
  const tierColor = getTierColor(engine.checkpointsReached);
  const speedTier = engine.checkpointsReached;

  ctx.save();

  // Micro screen-shake on collision
  if (engine.shakeTime > 0) {
    const intensity = engine.shakeMagnitude * (engine.shakeTime / 0.24);
    const ox = (Math.random() * 2 - 1) * intensity;
    const oy = (Math.random() * 2 - 1) * intensity;
    ctx.translate(ox, oy);
  }

  // 1. Arena background
  ctx.fillStyle = PALETTE.arenaBg;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle vertical lane rails for spatial precision
  ctx.strokeStyle = PALETTE.arenaGrid;
  ctx.lineWidth = 1;
  for (let x = 60; x < CANVAS_WIDTH; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, CANVAS_HEIGHT);
    ctx.stroke();
  }

  // Subtle scrolling horizontal tick marks tied to current wall speed
  ctx.strokeStyle = PALETTE.arenaTick;
  ctx.lineWidth = 1;
  const tickSpacing = WALL_SPACING / 2;
  const startTick = (engine.scrollOffset % tickSpacing) - tickSpacing;
  for (let y = startTick; y < CANVAS_HEIGHT + tickSpacing; y += tickSpacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(8, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH - 8, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }

  // Quiet midline reference during active horizontal steering
  if (engine.phase === 'PLAYING' && input.x !== 0) {
    ctx.fillStyle = PALETTE.touchFlash;
    if (input.x < 0) {
      ctx.fillRect(0, 0, CANVAS_WIDTH / 2, CANVAS_HEIGHT);
    } else {
      ctx.fillRect(CANVAS_WIDTH / 2, 0, CANVAS_WIDTH / 2, CANVAS_HEIGHT);
    }
  }

  // 2. Ball track guide line (ultra-subtle baseline at current ballY)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(BALL_RADIUS, engine.ballY);
  ctx.lineTo(CANVAS_WIDTH - BALL_RADIUS, engine.ballY);
  ctx.stroke();

  // 2.5 Non-colliding checkpoint horizontal sweep lines (tinted in new tier color)
  for (const line of engine.checkpointLines) {
    ctx.save();
    ctx.globalAlpha = line.alpha;
    ctx.fillStyle = line.color;
    ctx.fillRect(0, line.y - 1.5, CANVAS_WIDTH, 3);
    const glow = ctx.createLinearGradient(0, line.y - 18, 0, line.y + 18);
    glow.addColorStop(0, `rgba(${line.rgb}, 0)`);
    glow.addColorStop(0.5, `rgba(${line.rgb}, 0.28)`);
    glow.addColorStop(1, `rgba(${line.rgb}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, line.y - 18, CANVAS_WIDTH, 36);
    ctx.restore();
  }

  // 3. Falling walls
  for (const wall of engine.walls) {
    const gapLeft = wall.gapCenter - GAP_WIDTH / 2;
    const gapRight = wall.gapCenter + GAP_WIDTH / 2;
    const rightWidth = CANVAS_WIDTH - gapRight;

    ctx.fillStyle = PALETTE.wallShadow;
    if (gapLeft > 0) {
      ctx.fillRect(0, wall.y + WALL_HEIGHT, gapLeft, 9);
    }
    if (rightWidth > 0) {
      ctx.fillRect(gapRight, wall.y + WALL_HEIGHT, rightWidth, 9);
    }

    if (gapLeft > 0) {
      ctx.fillStyle = PALETTE.wallFace;
      drawRoundedRect(ctx, -4, wall.y, gapLeft + 4, WALL_HEIGHT, 4);
      ctx.fill();

      ctx.fillStyle = PALETTE.wallHighlight;
      ctx.fillRect(0, wall.y, Math.max(0, gapLeft - 3), 2);

      ctx.fillStyle = PALETTE.wallBevel;
      ctx.fillRect(0, wall.y + WALL_HEIGHT - 4, Math.max(0, gapLeft - 2), 4);

      ctx.fillStyle = wall.flash > 0 ? tierColor.core : PALETTE.wallCap;
      ctx.fillRect(gapLeft - 5, wall.y + 6, 2, WALL_HEIGHT - 12);
    }

    if (rightWidth > 0) {
      ctx.fillStyle = PALETTE.wallFace;
      drawRoundedRect(ctx, gapRight, wall.y, rightWidth + 4, WALL_HEIGHT, 4);
      ctx.fill();

      ctx.fillStyle = PALETTE.wallHighlight;
      ctx.fillRect(gapRight + 3, wall.y, Math.max(0, rightWidth - 3), 2);

      ctx.fillStyle = PALETTE.wallBevel;
      ctx.fillRect(gapRight + 2, wall.y + WALL_HEIGHT - 4, Math.max(0, rightWidth - 2), 4);

      ctx.fillStyle = wall.flash > 0 ? tierColor.core : PALETTE.wallCap;
      ctx.fillRect(gapRight + 3, wall.y + 6, 2, WALL_HEIGHT - 12);
    }

    if (wall.flash > 0) {
      ctx.fillStyle = `rgba(${tierColor.rgb}, ${wall.flash * 0.16})`;
      ctx.fillRect(gapLeft, wall.y + 2, GAP_WIDTH, WALL_HEIGHT - 4);
    }
  }

  // 3.5 Moving hazard bars patrolling inside corridors between walls
  for (const hazard of engine.hazards) {
    // Subtle hairline patrol track showing the obstacle's exact travel bounds
    ctx.strokeStyle = PALETTE.hazardTrack;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hazard.minX, hazard.y + HAZARD_HEIGHT / 2);
    ctx.lineTo(hazard.maxX, hazard.y + HAZARD_HEIGHT / 2);
    ctx.stroke();

    // Drop glow
    ctx.fillStyle = PALETTE.hazardShadow;
    ctx.fillRect(hazard.x - 1.5, hazard.y - 1.5, hazard.width + 3, HAZARD_HEIGHT + 4);

    // Body
    ctx.fillStyle = PALETTE.hazardFace;
    drawRoundedRect(ctx, hazard.x, hazard.y, hazard.width, HAZARD_HEIGHT, 3.5);
    ctx.fill();

    // Crisp highlight & bevel
    ctx.fillStyle = PALETTE.hazardHighlight;
    ctx.fillRect(hazard.x + 2.5, hazard.y + 1, Math.max(0, hazard.width - 5), 1.5);
    ctx.fillStyle = PALETTE.hazardBevel;
    ctx.fillRect(hazard.x + 2.5, hazard.y + HAZARD_HEIGHT - 2.5, Math.max(0, hazard.width - 5), 2);

    // Subtle center notch for instant visual separation from walls
    ctx.fillStyle = '#FFE4E6';
    ctx.fillRect(hazard.x + hazard.width / 2 - 3.5, hazard.y + HAZARD_HEIGHT / 2 - 1, 7, 2);
  }

  // 4. Victory & checkpoint expanding rings
  for (const ring of engine.victoryRings) {
    ctx.beginPath();
    ctx.arc(engine.ballX, engine.ballY, ring.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${ring.rgb}, ${ring.alpha})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // 5. Ball motion trail (preserves each point's checkpoint color so transitions look awesome)
  for (let i = 0; i < engine.trail.length; i++) {
    const pt = engine.trail[i];
    const ratio = (i + 1) / engine.trail.length;
    const radius = BALL_RADIUS * (0.42 + (speedTier > 0 ? 0.56 : 0.45) * ratio);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${pt.rgb}, ${pt.alpha * ratio * 0.58})`;
    ctx.fill();
  }

  // 6. Ball
  const breathe =
    engine.phase === 'READY' ? Math.sin(engine.idleTime * 3.2) * 0.5 : 0;
  const ballDrawRadius = BALL_RADIUS + breathe * 0.6;
  const ballColor = engine.phase === 'WON' ? PALETTE.winAccent : tierColor.core;
  const ballRim = engine.phase === 'WON' ? PALETTE.winRim : tierColor.rim;
  const ballSpec = engine.phase === 'WON' ? '#DCFCE7' : tierColor.spec;

  // Soft glow beneath the ball (grows subtly with checkpoint tier)
  ctx.beginPath();
  ctx.arc(
    engine.ballX,
    engine.ballY,
    ballDrawRadius + 6 + speedTier * 1.6,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle =
    engine.phase === 'WON' ? 'rgba(34, 197, 94, 0.24)' : tierColor.shadow;
  ctx.fill();

  // Brief surge ring on checkpoint speed/color upgrade
  if (engine.boostPulse > 0 && engine.phase === 'PLAYING') {
    ctx.beginPath();
    ctx.arc(
      engine.ballX,
      engine.ballY,
      ballDrawRadius + 5 + (1 - engine.boostPulse) * 16,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = `rgba(${tierColor.rgb}, ${engine.boostPulse * 0.9})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Main sphere body
  ctx.beginPath();
  ctx.arc(engine.ballX, engine.ballY, ballDrawRadius, 0, Math.PI * 2);
  ctx.fillStyle = ballColor;
  ctx.fill();

  // Subtle top-left rim sheen for tactile spherical readability
  ctx.beginPath();
  ctx.arc(engine.ballX - 3.5, engine.ballY - 3.5, ballDrawRadius * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = ballRim;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(engine.ballX - 4.5, engine.ballY - 4.5, ballDrawRadius * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = ballSpec;
  ctx.fill();

  // Highlight exact impact contact point on loss
  if (engine.phase === 'LOST' && engine.hitPoint) {
    ctx.beginPath();
    ctx.arc(engine.hitPoint.x, engine.hitPoint.y, 7, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.wallHighlight;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 7. Particles
  for (const p of engine.particles) {
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 8. Top survival progress hairline bar with color-coded checkpoint ticks (15s, 30s, 45s)
  const progress = clamp(engine.elapsed / SURVIVE_SECONDS, 0, 1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, 4);
  if (progress > 0) {
    ctx.fillStyle = engine.phase === 'WON' ? PALETTE.winAccent : tierColor.core;
    ctx.fillRect(0, 0, CANVAS_WIDTH * progress, 4);
  }
  CHECKPOINT_TIMES.forEach((cpTime, idx) => {
    const tx = (cpTime / SURVIVE_SECONDS) * CANVAS_WIDTH;
    const reached = engine.elapsed >= cpTime;
    const cpColor = BALL_TIERS[idx + 1]?.rim ?? PALETTE.textPrimary;
    ctx.fillStyle = reached ? cpColor : 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(tx - 1, 0, 2, reached ? 7 : 6);
  });

  // 9. Minimal top HUD (unboxed numerals)
  if (engine.phase === 'PLAYING') {
    const remaining = Math.max(0, SURVIVE_SECONDS - engine.elapsed);

    const topScrim = ctx.createLinearGradient(0, 0, 0, 74);
    topScrim.addColorStop(0, 'rgba(13, 16, 21, 0.84)');
    topScrim.addColorStop(0.65, 'rgba(13, 16, 21, 0.4)');
    topScrim.addColorStop(1, 'rgba(13, 16, 21, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 4, CANVAS_WIDTH, 70);

    // Left: countdown timer
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = remaining <= 10 ? tierColor.rim : PALETTE.textPrimary;
    ctx.fillText(remaining.toFixed(1), 16, 16);

    ctx.font = '500 11px "Outfit", system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText('seconds left', 16, 42);

    // Center: cumulative 2x speed multiplier + checkpoint count
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = speedTier > 0 ? tierColor.rim : PALETTE.textMuted;
    ctx.fillText(`${engine.speedMultiplier}x`, CANVAS_WIDTH / 2, 18);
    ctx.font = '500 11px "Outfit", system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      `cp ${engine.checkpointsReached}/${TOTAL_CHECKPOINTS}`,
      CANVAS_WIDTH / 2,
      42,
    );

    // Right: score (walls passed)
    const scoreScale = 1 + engine.scorePulse * 0.16;
    ctx.save();
    ctx.translate(CANVAS_WIDTH - 16, 27);
    ctx.scale(scoreScale, scoreScale);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText(String(engine.score), 0, 0);
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = '500 11px "Outfit", system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(engine.score === 1 ? 'wall passed' : 'walls passed', CANVAS_WIDTH - 16, 42);
  }

  // 9.5 Transient checkpoint announcement tinted in the new tier color
  if (engine.checkpointBanner && engine.phase === 'PLAYING') {
    const b = engine.checkpointBanner;
    const t = b.life / b.maxLife;
    const alpha = t < 0.25 ? t / 0.25 : t > 0.85 ? (1 - t) / 0.15 : 1;
    const rise = (1 - t) * 14;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '700 18px "Outfit", system-ui, sans-serif';
    ctx.fillStyle = b.color;
    ctx.fillText(b.title, CANVAS_WIDTH / 2, 92 - rise);
    ctx.font = '500 12px "Outfit", system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText(b.subtitle, CANVAS_WIDTH / 2, 115 - rise);
    ctx.restore();
  }

  // 10. Subtle side chevrons on bottom edges during READY state to hint split-screen touch
  if (engine.phase === 'READY') {
    const pulse = 0.25 + 0.12 * Math.sin(engine.idleTime * 2.5);
    ctx.strokeStyle = `rgba(241, 245, 249, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(32, engine.ballY - 7);
    ctx.lineTo(24, engine.ballY);
    ctx.lineTo(32, engine.ballY + 7);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH - 32, engine.ballY - 7);
    ctx.lineTo(CANVAS_WIDTH - 24, engine.ballY);
    ctx.lineTo(CANVAS_WIDTH - 32, engine.ballY + 7);
    ctx.stroke();
  }

  // 11. Subtle hairline frame inside canvas edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, CANVAS_WIDTH - 1, CANVAS_HEIGHT - 1);

  ctx.restore();
}
