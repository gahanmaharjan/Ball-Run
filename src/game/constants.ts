export const CANVAS_WIDTH = 360;
export const CANVAS_HEIGHT = 640;

export const SURVIVE_SECONDS = 60;

export const BALL_RADIUS = 14;
export const BALL_SPEED = 300; // px/s base speed at 1x
export const BALL_START_X = CANVAS_WIDTH / 2;
export const BALL_START_Y = 516;
export const BALL_MIN_Y = 88; // keeps ball clear of top HUD/spawn edge
export const BALL_MAX_Y = CANVAS_HEIGHT - BALL_RADIUS - 12;

export const WALL_HEIGHT = 24;
export const WALL_SPACING = 220; // vertical distance between consecutive walls
export const WALL_SPEED_START = 180; // px/s at t = 0
export const WALL_SPEED_END = 360; // px/s at t = 60 s

export const GAP_WIDTH = 110;
export const MAX_GAP_SHIFT = 120;
export const GAP_EDGE_MARGIN = 18; // keeps left and right wall caps clearly visible

export const CHECKPOINT_TIMES = [15, 30, 45] as const;
export const TOTAL_CHECKPOINTS = CHECKPOINT_TIMES.length;
// Doubles (2x) at every checkpoint: 1x -> 2x -> 4x -> 8x
export const CHECKPOINT_SPEED_MULTIPLIERS = [1, 2, 4, 8] as const;

export const HAZARD_HEIGHT = 10;
export const HAZARD_EDGE_MARGIN = 16;
// Indexed by checkpointsReached (0..3)
export const HAZARD_SPEEDS = [85, 135, 180, 225] as const;

export const RESTART_LOCKOUT_MS = 280; // prevents accidental instant skip on hold

export interface BallTierColor {
  name: string;
  core: string;
  rim: string;
  spec: string;
  shadow: string;
  rgb: string; // "r, g, b" for translucent trails/rings
}

// Distinct ball color unlocked at each checkpoint
export const BALL_TIERS: readonly BallTierColor[] = [
  {
    name: 'Vermilion',
    core: '#FF5A26',
    rim: '#FF865E',
    spec: '#FFD5C7',
    shadow: 'rgba(255, 90, 38, 0.28)',
    rgb: '255, 90, 38',
  },
  {
    name: 'Amber',
    core: '#F59E0B',
    rim: '#FCD34D',
    spec: '#FEF3C7',
    shadow: 'rgba(245, 158, 11, 0.34)',
    rgb: '245, 158, 11',
  },
  {
    name: 'Cyan',
    core: '#06B6D4',
    rim: '#67E8F9',
    spec: '#CFFAFE',
    shadow: 'rgba(6, 182, 212, 0.36)',
    rgb: '6, 182, 212',
  },
  {
    name: 'Magenta',
    core: '#D946EF',
    rim: '#F0ABFC',
    spec: '#FAE8FF',
    shadow: 'rgba(217, 70, 239, 0.38)',
    rgb: '217, 70, 239',
  },
] as const;

export const PALETTE = {
  outerBg: '#0D1015',
  arenaBg: '#141922',
  arenaGrid: 'rgba(148, 163, 184, 0.065)',
  arenaTick: 'rgba(148, 163, 184, 0.14)',
  midline: 'rgba(148, 163, 184, 0.09)',
  wallFace: '#E6EAF0',
  wallHighlight: '#FFFFFF',
  wallBevel: '#8F9BAC',
  wallShadow: 'rgba(5, 8, 12, 0.52)',
  wallCap: '#2B3544',
  hazardFace: '#F43F5E',
  hazardHighlight: '#FDA4AF',
  hazardBevel: '#9F1239',
  hazardTrack: 'rgba(244, 63, 94, 0.14)',
  hazardShadow: 'rgba(244, 63, 94, 0.25)',
  textPrimary: '#F3F6FA',
  textMuted: '#98A4B3',
  winAccent: '#22C55E',
  winRim: '#86EFAC',
  touchFlash: 'rgba(255, 255, 255, 0.03)',
  scrim: 'rgba(11, 15, 21, 0.72)',
} as const;
