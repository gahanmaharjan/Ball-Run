/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  RESTART_LOCKOUT_MS,
  SURVIVE_SECONDS,
  TOTAL_CHECKPOINTS,
} from './game/constants';
import {
  createEngine,
  GameSnapshot,
  getSnapshot,
  MoveInput,
  renderEngine,
  resetAndStart,
  stepEngine,
} from './game/engine';

function isLeftKey(e: KeyboardEvent): boolean {
  return e.code === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a';
}

function isRightKey(e: KeyboardEvent): boolean {
  return e.code === 'ArrowRight' || e.code === 'KeyD' || e.key === 'ArrowRight' || e.key.toLowerCase() === 'd';
}

function isUpKey(e: KeyboardEvent): boolean {
  return e.code === 'ArrowUp' || e.code === 'KeyW' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w';
}

function isDownKey(e: KeyboardEvent): boolean {
  return e.code === 'ArrowDown' || e.code === 'KeyS' || e.key === 'ArrowDown' || e.key.toLowerCase() === 's';
}

function isStartKey(e: KeyboardEvent): boolean {
  return e.code === 'Space' || e.key === ' ' || e.code === 'Enter' || e.key === 'Enter';
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef(createEngine());

  // Input tracking kept in refs for zero-latency 60fps reading
  const leftKeysRef = useRef(new Set<string>());
  const rightKeysRef = useRef(new Set<string>());
  const upKeysRef = useRef(new Set<string>());
  const downKeysRef = useRef(new Set<string>());
  const lastXKeyDirRef = useRef<-1 | 0 | 1>(0);
  const lastYKeyDirRef = useRef<-1 | 0 | 1>(0);
  const pointersRef = useRef(new Map<number, 'left' | 'right'>());
  const lastPointerDirRef = useRef<-1 | 0 | 1>(0);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() =>
    getSnapshot(engineRef.current),
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const focusStage = () => {
      try {
        stage.focus({ preventScroll: true });
      } catch {
        // Ignore focus errors in restricted frames
      }
    };

    // Focus immediately so Arrow/WASD/Space work right away on load
    focusStage();

    const getInput = (): MoveInput => {
      const hasLeftKey = leftKeysRef.current.size > 0;
      const hasRightKey = rightKeysRef.current.size > 0;
      let keyX: -1 | 0 | 1 = 0;
      if (hasLeftKey && hasRightKey) {
        keyX = lastXKeyDirRef.current;
      } else if (hasLeftKey) {
        keyX = -1;
      } else if (hasRightKey) {
        keyX = 1;
      }

      const hasUpKey = upKeysRef.current.size > 0;
      const hasDownKey = downKeysRef.current.size > 0;
      let keyY: -1 | 0 | 1 = 0;
      if (hasUpKey && hasDownKey) {
        keyY = lastYKeyDirRef.current;
      } else if (hasUpKey) {
        keyY = -1;
      } else if (hasDownKey) {
        keyY = 1;
      }

      let x: -1 | 0 | 1 = keyX;
      if (x === 0) {
        let hasLeftPtr = false;
        let hasRightPtr = false;
        pointersRef.current.forEach((side) => {
          if (side === 'left') hasLeftPtr = true;
          if (side === 'right') hasRightPtr = true;
        });

        if (hasLeftPtr && hasRightPtr) {
          x = lastPointerDirRef.current;
        } else if (hasLeftPtr) {
          x = -1;
        } else if (hasRightPtr) {
          x = 1;
        }
      }

      return { x, y: keyY };
    };

    const canStartOrRestart = (nowMs: number): boolean => {
      const engine = engineRef.current;
      if (engine.phase === 'READY') return true;
      if (engine.phase === 'WON' || engine.phase === 'LOST') {
        return nowMs - engine.endedAtMs >= RESTART_LOCKOUT_MS;
      }
      return false;
    };

    const tryStartOrRestart = (nowMs: number): boolean => {
      if (!canStartOrRestart(nowMs)) return false;
      resetAndStart(engineRef.current);
      setSnapshot(getSnapshot(engineRef.current));
      return true;
    };

    const sideForClientX = (clientX: number): 'left' | 'right' => {
      const rect = stage.getBoundingClientRect();
      const midline = rect.left + rect.width / 2;
      return clientX < midline ? 'left' : 'right';
    };

    const updateCanvasResolution = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(CANVAS_WIDTH * dpr);
      canvas.height = Math.round(CANVAS_HEIGHT * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderEngine(ctx, engineRef.current, getInput());
    };

    updateCanvasResolution();
    window.addEventListener('resize', updateCanvasResolution);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isStartKey(e)) {
        e.preventDefault();
        if (!e.repeat) {
          tryStartOrRestart(performance.now());
        }
        return;
      }

      const token = e.code || e.key.toLowerCase();

      if (isLeftKey(e)) {
        e.preventDefault();
        leftKeysRef.current.add(token);
        lastXKeyDirRef.current = -1;
      } else if (isRightKey(e)) {
        e.preventDefault();
        rightKeysRef.current.add(token);
        lastXKeyDirRef.current = 1;
      } else if (isUpKey(e)) {
        e.preventDefault();
        upKeysRef.current.add(token);
        lastYKeyDirRef.current = -1;
      } else if (isDownKey(e)) {
        e.preventDefault();
        downKeysRef.current.add(token);
        lastYKeyDirRef.current = 1;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const token = e.code || e.key.toLowerCase();

      if (isLeftKey(e)) {
        leftKeysRef.current.delete(token);
      } else if (isRightKey(e)) {
        rightKeysRef.current.delete(token);
      } else if (isUpKey(e)) {
        upKeysRef.current.delete(token);
      } else if (isDownKey(e)) {
        downKeysRef.current.delete(token);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) {
        return;
      }
      // Explicitly move focus into the game stage so keyboard controls always respond after clicking
      focusStage();
      e.preventDefault();
      const nowMs = performance.now();
      const engine = engineRef.current;

      if (engine.phase !== 'PLAYING') {
        tryStartOrRestart(nowMs);
        return;
      }

      const side = sideForClientX(e.clientX);
      pointersRef.current.set(e.pointerId, side);
      lastPointerDirRef.current = side === 'left' ? -1 : 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointersRef.current.has(e.pointerId)) {
        return;
      }
      const side = sideForClientX(e.clientX);
      const prev = pointersRef.current.get(e.pointerId);
      if (prev !== side) {
        pointersRef.current.set(e.pointerId, side);
        lastPointerDirRef.current = side === 'left' ? -1 : 1;
      }
    };

    const releasePointer = (e: PointerEvent) => {
      pointersRef.current.delete(e.pointerId);
    };

    const clearInputs = () => {
      leftKeysRef.current.clear();
      rightKeysRef.current.clear();
      upKeysRef.current.clear();
      downKeysRef.current.clear();
      pointersRef.current.clear();
      lastXKeyDirRef.current = 0;
      lastYKeyDirRef.current = 0;
      lastPointerDirRef.current = 0;
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false, capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);

    stage.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);

    // Main animation loop
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      const input = getInput();
      const changed = stepEngine(engineRef.current, dt, input, now);
      if (changed) {
        setSnapshot(getSnapshot(engineRef.current));
      }
      renderEngine(ctx, engineRef.current, input);

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateCanvasResolution);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stage.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
    };
  }, []);

  const isReady = snapshot.phase === 'READY';
  const isLost = snapshot.phase === 'LOST';
  const isWon = snapshot.phase === 'WON';

  return (
    <main
      ref={stageRef}
      tabIndex={0}
      className="relative flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-[#0D1015] p-3 outline-none select-none touch-none sm:p-6"
    >
      <div className="relative aspect-[9/16] w-[min(100%,calc((100dvh-1.5rem)*9/16))] max-h-full shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:w-[min(100%,calc((100dvh-3rem)*9/16))]">
        <canvas
          ref={canvasRef}
          aria-label="Ball Run game canvas"
          className="block h-full w-full cursor-pointer"
        />

        {/* Ready overlay — direct start, no menus */}
        {isReady && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <div className="-translate-y-9">
              <h1 className="text-[44px] font-bold tracking-[-0.03em] leading-none text-[#F3F6FA]">
                Ball Run
              </h1>
              <p className="mt-3 text-[15px] font-medium text-[#A6B2C1]">
                Steer through gaps and survive {SURVIVE_SECONDS} seconds
              </p>
              <p className="mt-1.5 text-[12px] text-[#FCD34D]/90">
                2x speed, new color &amp; more moving obstacles every 15s
              </p>
              <p className="mt-8 text-[13px] font-medium tracking-[0.01em] text-[#FF865E]">
                Press Space or tap to start
              </p>
              <p className="mt-3 text-[12px] text-[#7D8A9B]">
                Arrow keys <span className="mx-1.5 opacity-50">·</span> WASD{' '}
                <span className="mx-1.5 opacity-50">·</span> Hold either side
              </p>
            </div>
          </div>
        )}

        {/* End state overlay (Win / Lose) */}
        {(isLost || isWon) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0B0F15]/72 px-7 text-center">
            <h2
              className={`text-[36px] font-bold tracking-[-0.03em] leading-none ${
                isWon ? 'text-[#4ADE80]' : 'text-[#F3F6FA]'
              }`}
            >
              {isWon
                ? 'You survived'
                : snapshot.lossReason === 'obstacle'
                  ? 'Hit an obstacle'
                  : 'Hit a wall'}
            </h2>

            <div className="mt-8 flex w-full max-w-[292px] items-baseline justify-center gap-5 border-t border-b border-white/10 py-5">
              <div className="flex flex-col items-center">
                <span className="font-mono-num text-[24px] font-bold leading-none text-[#F3F6FA]">
                  {snapshot.score}
                </span>
                <span className="mt-1.5 text-[11px] text-[#98A4B3]">
                  {snapshot.score === 1 ? 'wall' : 'walls'}
                </span>
              </div>

              <div className="h-8 w-px bg-white/10" aria-hidden="true" />

              <div className="flex flex-col items-center">
                <span className="font-mono-num text-[24px] font-bold leading-none text-[#FCD34D]">
                  {snapshot.checkpointsReached}/{TOTAL_CHECKPOINTS}
                </span>
                <span className="mt-1.5 text-[11px] text-[#98A4B3]">
                  checkpoints
                </span>
              </div>

              <div className="h-8 w-px bg-white/10" aria-hidden="true" />

              <div className="flex flex-col items-center">
                <span className="font-mono-num text-[24px] font-bold leading-none text-[#F3F6FA]">
                  {snapshot.elapsed.toFixed(1)}s
                </span>
                <span className="mt-1.5 text-[11px] text-[#98A4B3]">
                  of {SURVIVE_SECONDS}s
                </span>
              </div>
            </div>

            <p className="mt-8 text-[13px] font-medium tracking-[0.01em] text-[#FF865E]">
              Press Space or tap to restart
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
