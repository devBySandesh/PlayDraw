import { MouseEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';

export type DiagramType = 'incline' | 'pendulum' | 'projectile';
type ViewMode = 'sim' | 'split' | 'sketch';

interface PhysicsSandboxProps {
  diagram?: DiagramType;
  onDiagramChange?: (next: DiagramType) => void;
}

const GRAVITY_PRESETS = [
  { label: 'Earth', value: 9.8 },
  { label: 'Moon', value: 1.6 },
  { label: 'Mars', value: 3.7 },
];

export function PhysicsSandbox({ diagram: controlledDiagram, onDiagramChange }: PhysicsSandboxProps) {
  const uid = useId().replace(/:/g, '');
  const [internalDiagram, setInternalDiagram] = useState<DiagramType>('incline');
  const diagram = controlledDiagram ?? internalDiagram;

  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [splitPercent, setSplitPercent] = useState<number>(56);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  // Inclined Plane state: angle · mass · kinetic friction
  const [slopeAngle, setSlopeAngle] = useState<number>(28);
  const [mass, setMass] = useState<number>(6);
  const [friction, setFriction] = useState<number>(0.15);
  const [gravity, setGravity] = useState<number>(9.8);

  // Simple Pendulum state: length · angle · mass
  const [pendulumLength, setPendulumLength] = useState<number>(1.6);
  const [releaseAngle, setReleaseAngle] = useState<number>(24);
  const [pendulumMass, setPendulumMass] = useState<number>(2.5);

  // Projectile Motion state: velocity · angle · height
  const [launchSpeed, setLaunchSpeed] = useState<number>(24);
  const [launchAngle, setLaunchAngle] = useState<number>(44);
  const [launchHeight, setLaunchHeight] = useState<number>(6);

  // Simulation time state (in seconds)
  const [simTime, setSimTime] = useState<number>(0);
  const lastFrameRef = useRef<number | null>(null);

  // Reset sim time when controlled diagram changes externally
  useEffect(() => {
    setSimTime(0);
    setIsPlaying(true);
  }, [diagram]);

  // Derived physics calculations
  const inclinePhysics = useMemo(() => {
    const rad = (slopeAngle * Math.PI) / 180;
    const weight = mass * gravity;
    const normal = weight * Math.cos(rad);
    const fParallel = weight * Math.sin(rad);
    const fMaxFriction = friction * normal;
    const isMoving = fParallel > fMaxFriction + 0.001;
    const fActual = isMoving ? fMaxFriction : fParallel;
    const netForce = isMoving ? fParallel - fMaxFriction : 0;
    const acceleration = netForce / mass;
    return { rad, weight, normal, fParallel, fMaxFriction, fActual, netForce, acceleration, isMoving };
  }, [slopeAngle, mass, friction, gravity]);

  const projectilePhysics = useMemo(() => {
    const rad = (launchAngle * Math.PI) / 180;
    const v0x = launchSpeed * Math.cos(rad);
    const v0y = launchSpeed * Math.sin(rad);
    const totalTime = (v0y + Math.sqrt(v0y * v0y + 2 * gravity * launchHeight)) / gravity;
    const maxHeight = launchHeight + (v0y * v0y) / (2 * gravity);
    const range = v0x * totalTime;
    return { rad, v0x, v0y, totalTime, maxHeight, range };
  }, [launchSpeed, launchAngle, launchHeight, gravity]);

  const pendulumPhysics = useMemo(() => {
    const theta0Rad = (releaseAngle * Math.PI) / 180;
    const omega = Math.sqrt(gravity / pendulumLength);
    const period = 2 * Math.PI * Math.sqrt(pendulumLength / gravity);
    return { theta0Rad, omega, period };
  }, [pendulumLength, releaseAngle, gravity]);

  // Animation loop
  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }

    let frameId: number;
    const tick = (timestamp: number) => {
      if (lastFrameRef.current !== null) {
        const dt = Math.min((timestamp - lastFrameRef.current) / 1000, 0.05);
        setSimTime((prev) => prev + dt);
      }
      lastFrameRef.current = timestamp;
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      lastFrameRef.current = null;
    };
  }, [isPlaying]);

  const handleReset = () => {
    setSimTime(0);
    setIsPlaying(true);
  };

  const handleSwitchDiagram = (next: DiagramType) => {
    if (onDiagramChange) {
      onDiagramChange(next);
    } else {
      setInternalDiagram(next);
    }
    setSimTime(0);
    setIsPlaying(true);
  };

  const handleSvgTapSplit = (e: MouseEvent<SVGSVGElement>) => {
    if (viewMode !== 'split') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    setSplitPercent(Math.min(90, Math.max(10, pct)));
  };

  // Current animated positions
  const inclineState = useMemo(() => {
    const rampLenPx = 330;
    const maxTravelM = 5.0;
    const pxPerM = (rampLenPx - 90) / maxTravelM;
    const cycleDuration = inclinePhysics.isMoving
      ? Math.sqrt((2 * maxTravelM) / Math.max(inclinePhysics.acceleration, 0.1)) + 0.8
      : 4;
    const tCycle = inclinePhysics.isMoving ? simTime % cycleDuration : 0;
    const distM = inclinePhysics.isMoving
      ? Math.min(maxTravelM, 0.5 * inclinePhysics.acceleration * tCycle * tCycle)
      : 0;
    const velocity =
      inclinePhysics.isMoving && distM < maxTravelM ? inclinePhysics.acceleration * tCycle : 0;
    const slidePx = distM * pxPerM;
    return { rampLenPx, slidePx, distM, velocity };
  }, [inclinePhysics, simTime]);

  const projectileState = useMemo(() => {
    const cycleTime = projectilePhysics.totalTime + 0.7;
    const t = Math.min(simTime % cycleTime, projectilePhysics.totalTime);
    const x = projectilePhysics.v0x * t;
    const y = Math.max(0, launchHeight + projectilePhysics.v0y * t - 0.5 * gravity * t * t);
    const vx = projectilePhysics.v0x;
    const vy = projectilePhysics.v0y - gravity * t;
    const speed = Math.sqrt(vx * vx + vy * vy);
    return { t, x, y, vx, vy, speed };
  }, [projectilePhysics, launchHeight, gravity, simTime]);

  const pendulumState = useMemo(() => {
    const { theta0Rad, omega } = pendulumPhysics;
    const theta = theta0Rad * Math.cos(omega * simTime);
    const angularVel = -theta0Rad * omega * Math.sin(omega * simTime);
    const speed = Math.abs(angularVel) * pendulumLength;
    const maxHeight = pendulumLength * (1 - Math.cos(theta0Rad));
    const currentHeight = pendulumLength * (1 - Math.cos(theta));
    const peRatio = maxHeight > 0.0001 ? currentHeight / maxHeight : 0;
    const keRatio = 1 - peRatio;
    const tension = pendulumMass * (gravity * Math.cos(theta) + pendulumLength * angularVel * angularVel);
    return { theta, thetaDeg: (theta * 180) / Math.PI, speed, peRatio, keRatio, tension };
  }, [pendulumPhysics, pendulumLength, pendulumMass, gravity, simTime]);

  // SVG renderers with crisp mobile-legible text sizes
  const renderInclineLayer = (mode: 'sim' | 'sketch') => {
    const isSketch = mode === 'sketch';
    const { rad, weight, normal, fParallel, fActual } = inclinePhysics;
    const { rampLenPx, slidePx } = inclineState;

    const baseRightX = 548;
    const baseY = 348;
    const topX = baseRightX - rampLenPx * Math.cos(rad);
    const topY = baseY - rampLenPx * Math.sin(rad);

    const tx = Math.cos(rad);
    const ty = Math.sin(rad);
    const nx = Math.sin(rad);
    const ny = -Math.cos(rad);

    const startOffset = 58 + (isSketch ? 28 : slidePx);
    const halfH = 19;
    const cx = topX + startOffset * tx + halfH * nx;
    const cy = topY + startOffset * ty + halfH * ny;

    const maxF = Math.max(weight, 30);
    const vecLen = (f: number) => Math.min(112, Math.max(18, (f / maxF) * 102));
    const wLen = vecLen(weight);
    const nLen = vecLen(normal);
    const pLen = vecLen(fParallel);
    const fLen = fActual > 0.1 ? vecLen(fActual) : 0;

    const inkStroke = isSketch ? '#1B2A36' : '#64748B';
    const rampFill = isSketch ? 'rgba(224, 234, 226, 0.45)' : 'rgba(53, 102, 76, 0.18)';
    const rampStroke = isSketch ? '#1B2A36' : '#7BC49D';
    const blockFill = isSketch ? '#FBF9F4' : '#1B2A36';
    const blockStroke = isSketch ? '#1B2A36' : '#7BC49D';
    const textColor = isSketch ? '#1B2A36' : '#F6F2E9';
    const subTextColor = isSketch ? '#4F5B66' : '#CBD5E1';

    return (
      <g>
        <rect x="0" y="0" width="680" height="420" fill={isSketch ? '#FBF9F4' : '#13202B'} />
        <rect
          x="0"
          y="0"
          width="680"
          height="420"
          fill={`url(#${isSketch ? `grid-sketch-${uid}` : `grid-sim-${uid}`})`}
        />

        {isSketch ? (
          <text x="24" y="34" fill="#8C4E2C" fontSize="13.5" fontFamily="IBM Plex Mono, monospace">
            Sketch FBD · θ={slopeAngle}°, m={mass}kg, μ={friction.toFixed(2)}
          </text>
        ) : null}

        <line x1="70" y1={baseY} x2="610" y2={baseY} stroke={inkStroke} strokeWidth={isSketch ? 2 : 1.5} />

        <polygon
          points={`${topX},${topY} ${baseRightX},${baseY} ${topX},${baseY}`}
          fill={rampFill}
          stroke={rampStroke}
          strokeWidth={isSketch ? 2.2 : 2}
          strokeLinejoin="round"
        />

        <path
          d={`M ${baseRightX - 54} ${baseY} A 54 54 0 0 1 ${baseRightX - 54 * Math.cos(rad)} ${baseY - 54 * Math.sin(rad)}`}
          fill="none"
          stroke={isSketch ? '#965330' : '#E2AA7E'}
          strokeWidth="2"
        />
        <text
          x={baseRightX - 84}
          y={baseY - 12}
          fill={isSketch ? '#8C4E2C' : '#E2AA7E'}
          fontSize="14"
          fontWeight="500"
          fontFamily="IBM Plex Mono, monospace"
        >
          θ={slopeAngle}°
        </text>

        <g transform={`translate(${cx}, ${cy}) rotate(${slopeAngle})`}>
          <rect
            x="-26"
            y="-19"
            width="52"
            height="38"
            rx={isSketch ? 2 : 5}
            fill={blockFill}
            stroke={blockStroke}
            strokeWidth="2"
          />
          <text
            x="0"
            y="5"
            textAnchor="middle"
            fill={textColor}
            fontSize="14"
            fontWeight="600"
            fontFamily="IBM Plex Mono, monospace"
          >
            {mass}kg
          </text>
        </g>

        {/* Gravity mg */}
        <line
          x1={cx}
          y1={cy}
          x2={cx}
          y2={cy + wLen}
          stroke={isSketch ? '#1B2A36' : '#94A3B8'}
          strokeWidth="2.2"
          markerEnd={`url(#${isSketch ? `arrow-ink-${uid}` : `arrow-slate-${uid}`})`}
        />
        <text
          x={cx + 9}
          y={cy + wLen - 4}
          fill={subTextColor}
          fontSize="14"
          fontFamily="IBM Plex Mono, monospace"
        >
          mg ({weight.toFixed(0)}N)
        </text>

        {/* Normal N */}
        <line
          x1={cx}
          y1={cy}
          x2={cx + nLen * nx}
          y2={cy + nLen * ny}
          stroke={isSketch ? '#35664C' : '#7BC49D'}
          strokeWidth="2.4"
          markerEnd={`url(#${isSketch ? `arrow-sage-ink-${uid}` : `arrow-sage-${uid}`})`}
        />
        <text
          x={cx + nLen * nx + 10}
          y={cy + nLen * ny - 4}
          fill={isSketch ? '#35664C' : '#98D6B4'}
          fontSize="14"
          fontFamily="IBM Plex Mono, monospace"
        >
          N ({normal.toFixed(0)}N)
        </text>

        {/* Parallel component mg sin(theta) */}
        <line
          x1={cx}
          y1={cy}
          x2={cx + pLen * tx}
          y2={cy + pLen * ty}
          stroke={isSketch ? '#35664C' : '#7BC49D'}
          strokeWidth="2.4"
          strokeDasharray={isSketch ? '5 3' : undefined}
          markerEnd={`url(#${isSketch ? `arrow-sage-ink-${uid}` : `arrow-sage-${uid}`})`}
        />
        <text
          x={cx + pLen * tx + 10}
          y={cy + pLen * ty + 14}
          fill={isSketch ? '#35664C' : '#7BC49D'}
          fontSize="13.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          mg·sinθ ({fParallel.toFixed(0)}N)
        </text>

        {/* Friction f */}
        {fLen > 0 ? (
          <>
            <line
              x1={cx}
              y1={cy}
              x2={cx - fLen * tx}
              y2={cy - fLen * ty}
              stroke={isSketch ? '#965330' : '#E2AA7E'}
              strokeWidth="2.4"
              markerEnd={`url(#${isSketch ? `arrow-terra-ink-${uid}` : `arrow-terra-${uid}`})`}
            />
            <text
              x={cx - fLen * tx - 80}
              y={cy - fLen * ty - 8}
              fill={isSketch ? '#8C4E2C' : '#E2AA7E'}
              fontSize="14"
              fontFamily="IBM Plex Mono, monospace"
            >
              f ({fActual.toFixed(0)}N)
            </text>
          </>
        ) : null}
      </g>
    );
  };

  const renderProjectileLayer = (mode: 'sim' | 'sketch') => {
    const isSketch = mode === 'sketch';
    const { v0x, v0y, totalTime, maxHeight, range } = projectilePhysics;
    const { t, x, y, vx, vy } = projectileState;

    const originX = 82;
    const groundY = 352;
    const worldW = Math.max(range * 1.12, 35);
    const worldH = Math.max(maxHeight * 1.28, 20);
    const pxPerM = Math.min(530 / worldW, 265 / worldH);

    const toSvgX = (xm: number) => originX + xm * pxPerM;
    const toSvgY = (ym: number) => groundY - ym * pxPerM;

    const points: string[] = [];
    const activePoints: string[] = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const ti = (i / steps) * totalTime;
      const xi = v0x * ti;
      const yi = Math.max(0, launchHeight + v0y * ti - 0.5 * gravity * ti * ti);
      const px = toSvgX(xi).toFixed(1);
      const py = toSvgY(yi).toFixed(1);
      points.push(`${px},${py}`);
      if (!isSketch && ti <= t) {
        activePoints.push(`${px},${py}`);
      }
    }

    const sampleT = totalTime * 0.34;
    const ballX = isSketch ? toSvgX(v0x * sampleT) : toSvgX(x);
    const ballY = isSketch
      ? toSvgY(Math.max(0, launchHeight + v0y * sampleT - 0.5 * gravity * sampleT * sampleT))
      : toSvgY(y);

    const tApex = Math.max(0, v0y / gravity);
    const apexX = toSvgX(v0x * tApex);
    const apexY = toSvgY(maxHeight);

    const activeVx = isSketch ? v0x : vx;
    const activeVy = isSketch ? v0y - gravity * sampleT : vy;
    const vScale = 1.9;
    const launchY = toSvgY(launchHeight);

    return (
      <g>
        <rect x="0" y="0" width="680" height="420" fill={isSketch ? '#FBF9F4' : '#13202B'} />
        <rect
          x="0"
          y="0"
          width="680"
          height="420"
          fill={`url(#${isSketch ? `grid-sketch-${uid}` : `grid-sim-${uid}`})`}
        />

        {isSketch ? (
          <text x="24" y="34" fill="#8C4E2C" fontSize="13.5" fontFamily="IBM Plex Mono, monospace">
            Sketch Trajectory · v₀={launchSpeed}m/s, θ={launchAngle}°, h₀={launchHeight}m
          </text>
        ) : null}

        <line x1={originX} y1="54" x2={originX} y2={groundY} stroke={isSketch ? '#6C7680' : '#475569'} strokeWidth="1.5" />
        <line x1="50" y1={groundY} x2="640" y2={groundY} stroke={isSketch ? '#1B2A36' : '#64748B'} strokeWidth="2" />

        {launchHeight > 0 ? (
          <>
            <rect
              x={originX - 24}
              y={launchY}
              width="24"
              height={groundY - launchY}
              fill={isSketch ? 'rgba(244, 225, 210, 0.7)' : 'rgba(226, 170, 126, 0.16)'}
              stroke={isSketch ? '#965330' : '#E2AA7E'}
              strokeWidth="1.5"
            />
            <text
              x={originX - 30}
              y={(launchY + groundY) / 2 + 4}
              textAnchor="end"
              fill={isSketch ? '#8C4E2C' : '#E2AA7E'}
              fontSize="13"
              fontFamily="IBM Plex Mono, monospace"
            >
              h={launchHeight}m
            </text>
          </>
        ) : null}

        <polyline
          points={points.join(' ')}
          fill="none"
          stroke={isSketch ? '#1B2A36' : '#334155'}
          strokeWidth={isSketch ? 2 : 1.75}
          strokeDasharray="6 5"
        />

        {!isSketch && activePoints.length > 1 ? (
          <polyline
            points={activePoints.join(' ')}
            fill="none"
            stroke="#7BC49D"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        ) : null}

        <line
          x1={apexX}
          y1={apexY}
          x2={apexX}
          y2={groundY}
          stroke={isSketch ? '#DCD4C6' : '#2C3E4D'}
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <circle cx={apexX} cy={apexY} r="4.5" fill={isSketch ? '#965330' : '#E2AA7E'} />
        <text
          x={apexX}
          y={apexY - 12}
          textAnchor="middle"
          fill={isSketch ? '#8C4E2C' : '#E2AA7E'}
          fontSize="14"
          fontFamily="IBM Plex Mono, monospace"
        >
          H = {maxHeight.toFixed(1)}m
        </text>

        <text
          x={Math.min(toSvgX(range), 605)}
          y={groundY + 24}
          textAnchor="middle"
          fill={isSketch ? '#35664C' : '#98D6B4'}
          fontSize="14"
          fontFamily="IBM Plex Mono, monospace"
        >
          R = {range.toFixed(1)}m
        </text>

        <line
          x1={ballX}
          y1={ballY}
          x2={ballX + activeVx * vScale}
          y2={ballY}
          stroke={isSketch ? '#35664C' : '#7BC49D'}
          strokeWidth="2.2"
          markerEnd={`url(#${isSketch ? `arrow-sage-ink-${uid}` : `arrow-sage-${uid}`})`}
        />
        <line
          x1={ballX}
          y1={ballY}
          x2={ballX}
          y2={ballY - activeVy * vScale}
          stroke={isSketch ? '#965330' : '#E2AA7E'}
          strokeWidth="2.2"
          markerEnd={`url(#${isSketch ? `arrow-terra-ink-${uid}` : `arrow-terra-${uid}`})`}
        />
        <text
          x={ballX + activeVx * vScale + 8}
          y={ballY + 4}
          fill={isSketch ? '#35664C' : '#98D6B4'}
          fontSize="13.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          vx
        </text>
        <text
          x={ballX + 8}
          y={ballY - activeVy * vScale}
          fill={isSketch ? '#8C4E2C' : '#E2AA7E'}
          fontSize="13.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          vy
        </text>

        <circle
          cx={ballX}
          cy={ballY}
          r="10"
          fill={isSketch ? '#FBF9F4' : '#35664C'}
          stroke={isSketch ? '#1B2A36' : '#F6F2E9'}
          strokeWidth="2.5"
        />
      </g>
    );
  };

  const renderPendulumLayer = (mode: 'sim' | 'sketch') => {
    const isSketch = mode === 'sketch';
    const { theta0Rad } = pendulumPhysics;
    const { theta, peRatio, keRatio } = pendulumState;

    const pivotX = 340;
    const pivotY = 66;
    const rodPx = 70 + pendulumLength * 62;
    const bobRadius = 11 + pendulumMass * 0.9;

    const activeTheta = isSketch ? theta0Rad * 0.72 : theta;
    const bobX = pivotX + rodPx * Math.sin(activeTheta);
    const bobY = pivotY + rodPx * Math.cos(activeTheta);

    const arcLeftX = pivotX - rodPx * Math.sin(theta0Rad);
    const arcLeftY = pivotY + rodPx * Math.cos(theta0Rad);
    const arcRightX = pivotX + rodPx * Math.sin(theta0Rad);
    const arcRightY = pivotY + rodPx * Math.cos(theta0Rad);

    const ux = (pivotX - bobX) / rodPx;
    const uy = (pivotY - bobY) / rodPx;
    const vecLen = 68;

    return (
      <g>
        <rect x="0" y="0" width="680" height="420" fill={isSketch ? '#FBF9F4' : '#13202B'} />
        <rect
          x="0"
          y="0"
          width="680"
          height="420"
          fill={`url(#${isSketch ? `grid-sketch-${uid}` : `grid-sim-${uid}`})`}
        />

        {isSketch ? (
          <text x="24" y="34" fill="#8C4E2C" fontSize="13.5" fontFamily="IBM Plex Mono, monospace">
            Sketch Pendulum · L={pendulumLength.toFixed(1)}m, θ₀={releaseAngle}°, m={pendulumMass.toFixed(1)}kg
          </text>
        ) : null}

        <line x1="250" y1={pivotY} x2="430" y2={pivotY} stroke={isSketch ? '#1B2A36' : '#64748B'} strokeWidth="3" />
        <circle cx={pivotX} cy={pivotY} r="5" fill={isSketch ? '#1B2A36' : '#F6F2E9'} />

        <line
          x1={pivotX}
          y1={pivotY}
          x2={pivotX}
          y2={pivotY + rodPx + 35}
          stroke={isSketch ? '#DCD4C6' : '#2C3E4D'}
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />

        <path
          d={`M ${arcLeftX} ${arcLeftY} A ${rodPx} ${rodPx} 0 0 0 ${arcRightX} ${arcRightY}`}
          fill="none"
          stroke={isSketch ? '#6C7680' : '#3E5263'}
          strokeWidth="1.5"
          strokeDasharray="5 5"
        />

        <line x1={pivotX} y1={pivotY} x2={bobX} y2={bobY} stroke={isSketch ? '#1B2A36' : '#CBD5E1'} strokeWidth="2.4" />

        <line
          x1={bobX}
          y1={bobY}
          x2={bobX + ux * vecLen}
          y2={bobY + uy * vecLen}
          stroke={isSketch ? '#35664C' : '#7BC49D'}
          strokeWidth="2.4"
          markerEnd={`url(#${isSketch ? `arrow-sage-ink-${uid}` : `arrow-sage-${uid}`})`}
        />
        <text
          x={bobX + ux * vecLen + 10}
          y={bobY + uy * vecLen + 4}
          fill={isSketch ? '#35664C' : '#98D6B4'}
          fontSize="14"
          fontFamily="IBM Plex Mono, monospace"
        >
          T
        </text>

        <line
          x1={bobX}
          y1={bobY}
          x2={bobX}
          y2={bobY + 66}
          stroke={isSketch ? '#965330' : '#E2AA7E'}
          strokeWidth="2.4"
          markerEnd={`url(#${isSketch ? `arrow-terra-ink-${uid}` : `arrow-terra-${uid}`})`}
        />
        <text
          x={bobX + 10}
          y={bobY + 64}
          fill={isSketch ? '#8C4E2C' : '#E2AA7E'}
          fontSize="14"
          fontFamily="IBM Plex Mono, monospace"
        >
          mg
        </text>

        <circle
          cx={bobX}
          cy={bobY}
          r={bobRadius}
          fill={isSketch ? '#FBF9F4' : '#35664C'}
          stroke={isSketch ? '#1B2A36' : '#F6F2E9'}
          strokeWidth="2.5"
        />

        {!isSketch ? (
          <g transform="translate(22, 334)">
            <rect x="0" y="0" width="180" height="64" rx="8" fill="rgba(27, 42, 54, 0.92)" stroke="#2C3E4D" />
            <text x="12" y="23" fill="#CBD5E1" fontSize="12" fontFamily="IBM Plex Mono, monospace">
              KE {(keRatio * 100).toFixed(0)}%
            </text>
            <rect x="74" y="14" width="92" height="8" rx="4" fill="#13202B" />
            <rect x="74" y="14" width={Math.max(2, keRatio * 92)} height="8" rx="4" fill="#7BC49D" />

            <text x="12" y="47" fill="#CBD5E1" fontSize="12" fontFamily="IBM Plex Mono, monospace">
              PE {(peRatio * 100).toFixed(0)}%
            </text>
            <rect x="74" y="38" width="92" height="8" rx="4" fill="#13202B" />
            <rect x="74" y="38" width={Math.max(2, peRatio * 92)} height="8" rx="4" fill="#E2AA7E" />
          </g>
        ) : null}
      </g>
    );
  };

  const renderCanvasContent = (mode: 'sim' | 'sketch') => {
    if (diagram === 'incline') return renderInclineLayer(mode);
    if (diagram === 'pendulum') return renderPendulumLayer(mode);
    return renderProjectileLayer(mode);
  };

  const splitX = (splitPercent / 100) * 680;

  return (
    <div className="rounded-2xl border border-[#2C3E4D] bg-[#1B2A36] text-[#F6F2E9] shadow-lg">
      {/* Top Toolbar: Mobile-first grid tabs with 44px touch targets */}
      <div className="flex flex-col gap-3 border-b border-[#2C3E4D] p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
        <div
          className="grid w-full grid-cols-3 gap-1 rounded-lg bg-[#13202B] p-1 sm:flex sm:w-auto"
          role="tablist"
          aria-label="Physics Diagram Models"
        >
          {[
            { id: 'incline' as const, short: 'Incline', full: 'Inclined Plane' },
            { id: 'pendulum' as const, short: 'Pendulum', full: 'Simple Pendulum' },
            { id: 'projectile' as const, short: 'Projectile', full: 'Projectile Motion' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={diagram === item.id}
              onClick={() => handleSwitchDiagram(item.id)}
              className={`flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-md px-2 py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7BC49D] sm:min-h-[36px] sm:px-3.5 ${
                diagram === item.id
                  ? 'bg-[#35664C] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.full}</span>
            </button>
          ))}
        </div>

        <div
          className="grid w-full grid-cols-3 gap-1 rounded-lg bg-[#13202B] p-1 sm:flex sm:w-auto"
          role="group"
          aria-label="Diagram View Mode"
        >
          {[
            { id: 'sketch' as const, short: 'Sketch', full: 'Hand-Drawn Sketch' },
            { id: 'split' as const, short: 'Split', full: 'Split Compare' },
            { id: 'sim' as const, short: 'Live Sim', full: 'Interactive Sim' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-md px-2 py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7BC49D] sm:min-h-[36px] sm:px-3 ${
                viewMode === m.id
                  ? 'bg-[#2C3E4D] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span className="sm:hidden">{m.short}</span>
              <span className="hidden sm:inline">{m.full}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Two-Zone Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Zone: Stage */}
        <div className="relative border-b border-[#2C3E4D] p-3.5 sm:p-6 lg:col-span-8 lg:border-r lg:border-b-0">
          <div className="relative overflow-hidden rounded-xl border border-[#2C3E4D] bg-[#13202B]">
            <svg
              viewBox="0 0 680 420"
              onClick={handleSvgTapSplit}
              className={`block h-auto w-full touch-pan-y select-none ${viewMode === 'split' ? 'cursor-ew-resize' : ''}`}
              role="img"
              aria-label={`Interactive ${diagram} physics diagram`}
            >
              <defs>
                <pattern id={`grid-sim-${uid}`} width="34" height="34" patternUnits="userSpaceOnUse">
                  <path d="M 34 0 L 0 0 0 34" fill="none" stroke="rgba(220, 212, 198, 0.06)" strokeWidth="1" />
                </pattern>
                <pattern id={`grid-sketch-${uid}`} width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#EAE3D5" strokeWidth="1" />
                </pattern>

                <marker id={`arrow-sage-${uid}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#7BC49D" />
                </marker>
                <marker id={`arrow-terra-${uid}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#E2AA7E" />
                </marker>
                <marker id={`arrow-slate-${uid}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#94A3B8" />
                </marker>
                <marker id={`arrow-ink-${uid}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#1B2A36" />
                </marker>
                <marker id={`arrow-sage-ink-${uid}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#35664C" />
                </marker>
                <marker id={`arrow-terra-ink-${uid}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#965330" />
                </marker>

                <clipPath id={`split-clip-${uid}`}>
                  <rect x={splitX} y="0" width={680 - splitX} height="420" />
                </clipPath>
              </defs>

              {viewMode === 'sketch' && renderCanvasContent('sketch')}
              {viewMode === 'sim' && renderCanvasContent('sim')}
              {viewMode === 'split' && (
                <>
                  {renderCanvasContent('sketch')}
                  <g clipPath={`url(#split-clip-${uid})`}>
                    {renderCanvasContent('sim')}
                  </g>
                  <line x1={splitX} y1="0" x2={splitX} y2="420" stroke="#7BC49D" strokeWidth="2.2" />
                  <rect x={splitX - 40} y="10" width="80" height="24" rx="4" fill="#35664C" />
                  <text
                    x={splitX}
                    y="26"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    LIVE SIM
                  </text>
                </>
              )}
            </svg>
          </div>

          {/* Playback & Split Wipe Bar: Stacks cleanly on mobile */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#35664C] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#2B543E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7BC49D] sm:min-h-[40px]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#3E5263] bg-[#13202B] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-slate-400 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7BC49D] sm:min-h-[40px]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {viewMode === 'split' ? (
              <div className="flex flex-col gap-1.5 rounded-lg bg-[#13202B] px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:bg-transparent sm:p-0">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`split-range-${uid}`} className="font-medium text-slate-300 whitespace-nowrap">
                    Sketch / Sim Wipe
                  </label>
                  <span className="font-mono text-[#7BC49D] tabular-nums sm:hidden">{splitPercent}%</span>
                </div>
                <input
                  id={`split-range-${uid}`}
                  type="range"
                  min={10}
                  max={90}
                  value={splitPercent}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="kalakriti-slider w-full sm:w-40"
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ArrowRight className="h-3.5 w-3.5 text-[#7BC49D]" aria-hidden="true" />
                  Primary Force / Velocity
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ArrowRight className="h-3.5 w-3.5 text-[#E2AA7E]" aria-hidden="true" />
                  Friction / Gravity
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Zone: Controls */}
        <div className="flex flex-col justify-between p-4 sm:p-6 lg:col-span-4">
          <div>
            <div className="mb-4 flex items-baseline justify-between sm:mb-5">
              <h3 className="font-display text-lg font-semibold text-[#F6F2E9]">
                Adjust Variables
              </h3>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                t = {simTime.toFixed(1)} s
              </span>
            </div>

            <div className="space-y-4">
              {diagram === 'incline' && (
                <>
                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`slope-angle-${uid}`} className="font-medium text-slate-200">
                        Slope Angle (θ)
                      </label>
                      <span className="font-mono text-[#7BC49D] tabular-nums">{slopeAngle}°</span>
                    </div>
                    <input
                      id={`slope-angle-${uid}`}
                      type="range"
                      min={10}
                      max={55}
                      step={1}
                      value={slopeAngle}
                      onChange={(e) => setSlopeAngle(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>

                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`block-mass-${uid}`} className="font-medium text-slate-200">
                        Block Mass (m)
                      </label>
                      <span className="font-mono text-[#7BC49D] tabular-nums">{mass} kg</span>
                    </div>
                    <input
                      id={`block-mass-${uid}`}
                      type="range"
                      min={1}
                      max={25}
                      step={1}
                      value={mass}
                      onChange={(e) => setMass(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>

                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`friction-${uid}`} className="font-medium text-slate-200">
                        Kinetic Friction (μ)
                      </label>
                      <span className="font-mono text-[#E2AA7E] tabular-nums">{friction.toFixed(2)}</span>
                    </div>
                    <input
                      id={`friction-${uid}`}
                      type="range"
                      min={0}
                      max={0.6}
                      step={0.01}
                      value={friction}
                      onChange={(e) => setFriction(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>
                </>
              )}

              {diagram === 'pendulum' && (
                <>
                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`pendulum-len-${uid}`} className="font-medium text-slate-200">
                        String Length (L)
                      </label>
                      <span className="font-mono text-[#7BC49D] tabular-nums">{pendulumLength.toFixed(1)} m</span>
                    </div>
                    <input
                      id={`pendulum-len-${uid}`}
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      value={pendulumLength}
                      onChange={(e) => setPendulumLength(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>

                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`release-angle-${uid}`} className="font-medium text-slate-200">
                        Release Angle (θ₀)
                      </label>
                      <span className="font-mono text-[#7BC49D] tabular-nums">{releaseAngle}°</span>
                    </div>
                    <input
                      id={`release-angle-${uid}`}
                      type="range"
                      min={5}
                      max={45}
                      step={1}
                      value={releaseAngle}
                      onChange={(e) => setReleaseAngle(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>

                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`pendulum-mass-${uid}`} className="font-medium text-slate-200">
                        Bob Mass (m)
                      </label>
                      <span className="font-mono text-[#E2AA7E] tabular-nums">{pendulumMass.toFixed(1)} kg</span>
                    </div>
                    <input
                      id={`pendulum-mass-${uid}`}
                      type="range"
                      min={0.5}
                      max={10}
                      step={0.5}
                      value={pendulumMass}
                      onChange={(e) => setPendulumMass(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>
                </>
              )}

              {diagram === 'projectile' && (
                <>
                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`launch-speed-${uid}`} className="font-medium text-slate-200">
                        Launch Velocity (v₀)
                      </label>
                      <span className="font-mono text-[#7BC49D] tabular-nums">{launchSpeed} m/s</span>
                    </div>
                    <input
                      id={`launch-speed-${uid}`}
                      type="range"
                      min={10}
                      max={45}
                      step={1}
                      value={launchSpeed}
                      onChange={(e) => setLaunchSpeed(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>

                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`launch-angle-${uid}`} className="font-medium text-slate-200">
                        Launch Angle (θ)
                      </label>
                      <span className="font-mono text-[#7BC49D] tabular-nums">{launchAngle}°</span>
                    </div>
                    <input
                      id={`launch-angle-${uid}`}
                      type="range"
                      min={15}
                      max={80}
                      step={1}
                      value={launchAngle}
                      onChange={(e) => setLaunchAngle(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>

                  <div className="py-1">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <label htmlFor={`launch-height-${uid}`} className="font-medium text-slate-200">
                        Launch Height (h₀)
                      </label>
                      <span className="font-mono text-[#E2AA7E] tabular-nums">{launchHeight} m</span>
                    </div>
                    <input
                      id={`launch-height-${uid}`}
                      type="range"
                      min={0}
                      max={25}
                      step={1}
                      value={launchHeight}
                      onChange={(e) => setLaunchHeight(Number(e.target.value))}
                      className="kalakriti-slider w-full"
                    />
                  </div>
                </>
              )}

              {/* Gravity */}
              <div className="py-1">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <label htmlFor={`gravity-${uid}`} className="font-medium text-slate-200">
                    Gravity (g)
                  </label>
                  <span className="font-mono text-[#E2AA7E] tabular-nums">{gravity.toFixed(1)} m/s²</span>
                </div>
                <input
                  id={`gravity-${uid}`}
                  type="range"
                  min={1.6}
                  max={20.0}
                  step={0.1}
                  value={gravity}
                  onChange={(e) => setGravity(Number(e.target.value))}
                  className="kalakriti-slider w-full"
                />
                <div className="mt-3 grid grid-cols-3 gap-1.5 sm:flex sm:items-center">
                  {GRAVITY_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setGravity(preset.value)}
                      className={`min-h-[40px] rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 sm:min-h-0 sm:px-2.5 sm:py-1 ${
                        Math.abs(gravity - preset.value) < 0.05
                          ? 'bg-[#35664C] text-white'
                          : 'bg-[#13202B] text-slate-300 hover:bg-[#2C3E4D] hover:text-white'
                      }`}
                    >
                      {preset.label} ({preset.value})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Calculated Readout */}
          <div className="mt-5 border-t border-[#2C3E4D] pt-4">
            {diagram === 'incline' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Motion State</span>
                  <span className="inline-flex items-center gap-1.5 font-mono font-medium text-[#F6F2E9]">
                    {inclinePhysics.isMoving ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-[#E2AA7E]" aria-hidden="true" />
                        <span>ACCELERATING</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#7BC49D]" aria-hidden="true" />
                        <span>STATIC EQUILIBRIUM</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#13202B] p-3">
                    <div className="text-slate-300">Acceleration (a)</div>
                    <div className="mt-1 font-mono text-base font-medium text-[#7BC49D] tabular-nums">
                      {inclinePhysics.acceleration.toFixed(2)} m/s²
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#13202B] p-3">
                    <div className="text-slate-300">Net Force</div>
                    <div className="mt-1 font-mono text-base font-medium text-[#E2AA7E] tabular-nums">
                      {inclinePhysics.netForce.toFixed(1)} N
                    </div>
                  </div>
                </div>
              </div>
            )}

            {diagram === 'pendulum' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#13202B] p-3">
                    <div className="text-slate-300">Time Period (T)</div>
                    <div className="mt-1 font-mono text-base font-medium text-[#7BC49D] tabular-nums">
                      {pendulumPhysics.period.toFixed(2)} s
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#13202B] p-3">
                    <div className="text-slate-300">Tension (T)</div>
                    <div className="mt-1 font-mono text-base font-medium text-[#E2AA7E] tabular-nums">
                      {pendulumState.tension.toFixed(1)} N
                    </div>
                  </div>
                </div>
                <p className="font-mono text-xs text-slate-300">
                  T = 2π√(L / g) · Independent of mass
                </p>
              </div>
            )}

            {diagram === 'projectile' && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[#13202B] p-3">
                  <div className="text-slate-300">Max Height (H)</div>
                  <div className="mt-1 font-mono text-base font-medium text-[#E2AA7E] tabular-nums">
                    {projectilePhysics.maxHeight.toFixed(1)} m
                  </div>
                </div>
                <div className="rounded-lg bg-[#13202B] p-3">
                  <div className="text-slate-300">Total Range (R)</div>
                  <div className="mt-1 font-mono text-base font-medium text-[#7BC49D] tabular-nums">
                    {projectilePhysics.range.toFixed(1)} m
                  </div>
                </div>
                <div className="rounded-lg bg-[#13202B] p-3">
                  <div className="text-slate-300">Flight Time (T)</div>
                  <div className="mt-1 font-mono text-base font-medium text-[#F6F2E9] tabular-nums">
                    {projectilePhysics.totalTime.toFixed(2)} s
                  </div>
                </div>
                <div className="rounded-lg bg-[#13202B] p-3">
                  <div className="text-slate-300">Current Speed</div>
                  <div className="mt-1 font-mono text-base font-medium text-[#F6F2E9] tabular-nums">
                    {projectileState.speed.toFixed(1)} m/s
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
