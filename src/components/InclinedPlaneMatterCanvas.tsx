import { useEffect, useMemo, useRef, useState } from 'react';
import Matter from 'matter-js';
import { SimulationOutcome } from '../types/kalakriti';

interface InclinedPlaneMatterCanvasProps {
  angleDegrees: number;
  massKg: number;
  frictionCoeff: number;
  gravityMps2: number;
  assumedFrictionless: boolean;
  isPlaying: boolean;
  resetSignal: number;
  onOutcomeChange?: (outcome: SimulationOutcome) => void;
  onReachBottom?: () => void;
}

export function computeInclinedPlaneOutcome(
  angleDegrees: number,
  massKg: number,
  frictionCoeff: number,
  gravityMps2: number,
  assumedFrictionless: boolean
): SimulationOutcome {
  const rad = (angleDegrees * Math.PI) / 180;
  const weightN = massKg * gravityMps2;
  const normalN = weightN * Math.cos(rad);
  const parallelForceN = weightN * Math.sin(rad);
  const maxFrictionN = frictionCoeff * normalN;
  const isMoving = parallelForceN > maxFrictionN + 0.001;
  const netForceN = isMoving ? parallelForceN - maxFrictionN : 0;
  const accelerationMps2 = isMoving ? netForceN / massKg : 0;

  return {
    angle_degrees: angleDegrees,
    mass_kg: massKg,
    friction_coefficient: frictionCoeff,
    gravity_mps2: gravityMps2,
    assumedFrictionless,
    weightN,
    normalN,
    parallelForceN,
    maxFrictionN,
    netForceN,
    accelerationMps2,
    isMoving,
  };
}

function drawVectorArrow(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  color: string,
  label: string,
  labelOffsetX: number,
  labelOffsetY: number,
  dashed = false
) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;

  const angle = Math.atan2(dy, dx);
  const headLen = 9;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  if (dashed) {
    ctx.setLineDash([5, 4]);
  }

  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - headLen * Math.cos(angle - Math.PI / 6), toY - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(toX - headLen * Math.cos(angle + Math.PI / 6), toY - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();

  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(label, toX + labelOffsetX, toY + labelOffsetY);
  ctx.restore();
}

export function InclinedPlaneMatterCanvas({
  angleDegrees,
  massKg,
  frictionCoeff,
  gravityMps2,
  assumedFrictionless,
  isPlaying,
  resetSignal,
  onOutcomeChange,
  onReachBottom,
}: InclinedPlaneMatterCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [distanceM, setDistanceM] = useState(0);
  const [velocityMps, setVelocityMps] = useState(0);
  const [reachedBottom, setReachedBottom] = useState(false);

  const outcome = useMemo(
    () =>
      computeInclinedPlaneOutcome(
        angleDegrees,
        massKg,
        frictionCoeff,
        gravityMps2,
        assumedFrictionless
      ),
    [angleDegrees, massKg, frictionCoeff, gravityMps2, assumedFrictionless]
  );

  // Sync outcome upstream whenever deterministic parameters change
  useEffect(() => {
    onOutcomeChange?.(outcome);
  }, [outcome, onOutcomeChange]);

  // Mutable simulation state shared with Matter.js render callback
  const simRef = useRef({
    distanceM: 0,
    velocityMps: 0,
    reachedBottom: false,
    isPlaying,
    outcome,
  });

  simRef.current.isPlaying = isPlaying;
  simRef.current.outcome = outcome;

  // Reset position when user clicks Reset
  useEffect(() => {
    simRef.current.distanceM = 0;
    simRef.current.velocityMps = 0;
    simRef.current.reachedBottom = false;
    setDistanceM(0);
    setVelocityMps(0);
    setReachedBottom(false);
  }, [resetSignal]);

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const WIDTH = 680;
    const HEIGHT = 420;
    const BASE_Y = 352;
    const BASE_RIGHT_X = 560;
    const RAMP_LEN_PX = 340;
    const MAX_TRAVEL_M = 4.5;
    const PX_PER_M = (RAMP_LEN_PX - 86) / MAX_TRAVEL_M;

    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 0 }, // Controlled deterministically below
    });

    const render = Matter.Render.create({
      element: host,
      engine,
      options: {
        width: WIDTH,
        height: HEIGHT,
        wireframes: false,
        background: '#13202B',
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      },
    });

    render.canvas.style.width = '100%';
    render.canvas.style.height = 'auto';
    render.canvas.style.display = 'block';

    // Static ground & block managed inside Matter.js world
    const ground = Matter.Bodies.rectangle(WIDTH / 2, BASE_Y + 26, WIDTH, 52, {
      isStatic: true,
      render: {
        fillStyle: '#1B2A36',
        strokeStyle: '#3E5263',
        lineWidth: 1.5,
      },
    });

    const block = Matter.Bodies.rectangle(260, 180, 56, 40, {
      isStatic: true,
      chamfer: { radius: 4 },
      render: {
        fillStyle: '#1B2A36',
        strokeStyle: '#7BC49D',
        lineWidth: 2.5,
      },
    });

    let currentRamp: Matter.Body | null = null;
    let lastRampAngle = -1;

    const rebuildRamp = (deg: number) => {
      if (currentRamp) {
        Matter.Composite.remove(engine.world, currentRamp);
      }
      const rad = (deg * Math.PI) / 180;
      const topX = BASE_RIGHT_X - RAMP_LEN_PX * Math.cos(rad);
      const topY = BASE_Y - RAMP_LEN_PX * Math.sin(rad);
      const vertices = [
        { x: topX, y: topY },
        { x: BASE_RIGHT_X, y: BASE_Y },
        { x: topX, y: BASE_Y },
      ];
      const cx = (topX + BASE_RIGHT_X + topX) / 3;
      const cy = (topY + BASE_Y + BASE_Y) / 3;
      currentRamp = Matter.Bodies.fromVertices(cx, cy, [vertices], {
        isStatic: true,
        render: {
          fillStyle: 'rgba(53, 102, 76, 0.24)',
          strokeStyle: '#7BC49D',
          lineWidth: 2,
        },
      });
      // Align exact bounding vertex corner to BASE_Y
      const bounds = currentRamp.bounds;
      const dy = BASE_Y - bounds.max.y;
      const dx = BASE_RIGHT_X - bounds.max.x;
      Matter.Body.translate(currentRamp, { x: dx, y: dy });
      Matter.Composite.add(engine.world, currentRamp);
      lastRampAngle = deg;
    };

    Matter.Composite.add(engine.world, [ground, block]);
    rebuildRamp(simRef.current.outcome.angle_degrees);

    // Draw grid background & educational force vectors via Matter.js render hooks
    Matter.Events.on(render, 'beforeRender', () => {
      const ctx = render.context;
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 212, 198, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= WIDTH; x += 34) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y <= HEIGHT; y += 34) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WIDTH, y);
        ctx.stroke();
      }
      ctx.restore();
    });

    Matter.Events.on(render, 'afterRender', () => {
      const ctx = render.context;
      const { outcome: o } = simRef.current;
      const rad = (o.angle_degrees * Math.PI) / 180;
      const topX = BASE_RIGHT_X - RAMP_LEN_PX * Math.cos(rad);
      const topY = BASE_Y - RAMP_LEN_PX * Math.sin(rad);

      // Angle arc
      ctx.save();
      ctx.strokeStyle = '#E2AA7E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(BASE_RIGHT_X, BASE_Y, 54, Math.PI, Math.PI + rad, false);
      ctx.stroke();
      ctx.fillStyle = '#E2AA7E';
      ctx.font = '500 14px "IBM Plex Mono", monospace';
      ctx.fillText(`θ=${o.angle_degrees}°`, BASE_RIGHT_X - 88, BASE_Y - 12);
      ctx.restore();

      // Block mass label
      const bx = block.position.x;
      const by = block.position.y;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rad);
      ctx.fillStyle = '#F6F2E9';
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${o.mass_kg.toFixed(1).replace(/\.0$/, '')}kg`, 0, 0);
      ctx.restore();

      // Deterministic force vectors
      const tx = Math.cos(rad);
      const ty = Math.sin(rad);
      const nx = Math.sin(rad);
      const ny = -Math.cos(rad);

      const maxF = Math.max(o.weightN, 25);
      const vecLen = (f: number) => Math.min(110, Math.max(18, (f / maxF) * 100));

      const wLen = vecLen(o.weightN);
      const nLen = vecLen(o.normalN);
      const pLen = vecLen(o.parallelForceN);
      const fActual = o.isMoving ? o.maxFrictionN : o.parallelForceN;
      const fLen = fActual > 0.1 ? vecLen(fActual) : 0;

      // 1. Gravity mg
      drawVectorArrow(
        ctx,
        bx,
        by,
        bx,
        by + wLen,
        '#94A3B8',
        `mg (${o.weightN.toFixed(1)}N)`,
        8,
        -2
      );

      // 2. Normal Force N
      drawVectorArrow(
        ctx,
        bx,
        by,
        bx + nLen * nx,
        by + nLen * ny,
        '#7BC49D',
        `N (${o.normalN.toFixed(1)}N)`,
        8,
        -4
      );

      // 3. Parallel Force mg sin(theta)
      drawVectorArrow(
        ctx,
        bx,
        by,
        bx + pLen * tx,
        by + pLen * ty,
        '#7BC49D',
        `mg·sinθ (${o.parallelForceN.toFixed(1)}N)`,
        8,
        14,
        true
      );

      // 4. Friction Force f
      if (fLen > 0) {
        drawVectorArrow(
          ctx,
          bx,
          by,
          bx - fLen * tx,
          by - fLen * ty,
          '#E2AA7E',
          `f (${fActual.toFixed(1)}N)`,
          -72,
          -10
        );
      }

      // Ramp top marker
      ctx.save();
      ctx.fillStyle = '#7BC49D';
      ctx.beginPath();
      ctx.arc(topX, topY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    let rafId = 0;
    let lastTs: number | null = null;
    let uiSyncAccum = 0;

    const step = (ts: number) => {
      const dt = lastTs !== null ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
      lastTs = ts;

      const state = simRef.current;
      if (lastRampAngle !== state.outcome.angle_degrees) {
        rebuildRamp(state.outcome.angle_degrees);
      }

      if (state.isPlaying && !state.reachedBottom) {
        if (state.outcome.isMoving) {
          state.velocityMps += state.outcome.accelerationMps2 * dt;
          state.distanceM += state.velocityMps * dt;
          if (state.distanceM >= MAX_TRAVEL_M) {
            state.distanceM = MAX_TRAVEL_M;
            state.reachedBottom = true;
            setReachedBottom(true);
            onReachBottom?.();
          }
        } else {
          state.velocityMps = 0;
        }
      }

      const rad = (state.outcome.angle_degrees * Math.PI) / 180;
      const topX = BASE_RIGHT_X - RAMP_LEN_PX * Math.cos(rad);
      const topY = BASE_Y - RAMP_LEN_PX * Math.sin(rad);
      const tx = Math.cos(rad);
      const ty = Math.sin(rad);
      const nx = Math.sin(rad);
      const ny = -Math.cos(rad);

      const offsetAlongRamp = 48 + state.distanceM * PX_PER_M;
      const bx = topX + offsetAlongRamp * tx + 21 * nx;
      const by = topY + offsetAlongRamp * ty + 21 * ny;

      Matter.Body.setPosition(block, { x: bx, y: by });
      Matter.Body.setAngle(block, rad);

      Matter.Engine.update(engine, 1000 / 60);
      Matter.Render.world(render);

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.08) {
        uiSyncAccum = 0;
        setDistanceM(state.distanceM);
        setVelocityMps(state.velocityMps);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      Matter.Render.stop(render);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
      if (render.canvas && render.canvas.parentNode === host) {
        host.removeChild(render.canvas);
      }
    };
  }, [onReachBottom]);

  return (
    <div className="space-y-2.5">
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-xl border border-[#2C3E4D] bg-[#13202B]"
        aria-label="Matter.js interactive inclined-plane physics simulation"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-300">
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span>d = {distanceM.toFixed(2)} m</span>
          <span>v = {velocityMps.toFixed(2)} m/s</span>
        </div>
        {reachedBottom ? (
          <span className="font-mono text-[#E2AA7E]">
            Reached base of ramp — press Reset to replay
          </span>
        ) : null}
      </div>
    </div>
  );
}
