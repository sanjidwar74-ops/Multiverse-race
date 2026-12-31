import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Flame,
  Rocket,
  RefreshCw,
  Smartphone,
  Swords,
  Zap,
} from 'lucide-react';
import type { ArenaAttackKind, VehicleMode } from '../game/types';

export type TouchKey =
  | 'left'
  | 'right'
  | 'accel'
  | 'brake'
  | 'drift'
  | 'fire'
  | 'climb'
  | 'dive';

export type SteeringControlMode = 'arrows' | 'wheel' | 'tilt';

interface TouchControlsProps {
  mode: 'racing' | 'training' | 'arena';
  vehicleMode: VehicleMode;
  controlMode: SteeringControlMode;
  onChangeControlMode: (mode: SteeringControlMode) => void;
  missiles: number;
  powerCharge: number;
  powerName: string;
  onTouchKey: (key: TouchKey, pressed: boolean) => void;
  onTouchSteer: (value: number) => void;
  onFireMissile: () => void;
  onTriggerPower: () => void;
  onArenaMove: (kind: ArenaAttackKind) => void;
}

function haptic(ms = 10) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore unsupported vibration APIs
  }
}

function getScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const screenOrientation = window.screen?.orientation?.angle;
  if (typeof screenOrientation === 'number') return screenOrientation;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === 'number' ? legacy : 0;
}

/**
 * Realistic machined-billet motorsport Accelerator / Brake pedal with:
 * - True 3D perspective hinge depression (floor-hinged organ gas, top-hinged brake)
 * - Smooth spring-damped travel & subtle proportional finger-slide modulation
 * - Brushed metal sheen, recessed traction ribs, corner hex rivets & dynamic shadow
 * - Multi-touch safe pointer capture & tactile haptic click
 */
const MotorsportPedal: React.FC<{
  kind: 'accel' | 'brake';
  onPressChange: (pressed: boolean) => void;
}> = ({ kind, onPressChange }) => {
  const [pressed, setPressed] = useState(false);
  const [depth, setDepth] = useState(0); // 0..1 visual depression
  const pointerIdRef = useRef<number | null>(null);
  const pedalRef = useRef<HTMLButtonElement | null>(null);
  const onPressChangeRef = useRef(onPressChange);
  onPressChangeRef.current = onPressChange;
  const isGas = kind === 'accel';

  const calcDepthFromPointer = (clientY: number) => {
    const el = pedalRef.current;
    if (!el) return 1;
    const rect = el.getBoundingClientRect();
    // Normal tap anywhere depresses firmly (>=0.82); sliding toward hinge edge feathers smoothly
    const ratio = (clientY - rect.top) / Math.max(1, rect.height);
    if (isGas) {
      // Floor-hinged: higher press = more leverage = fuller depression (0.72..1.0)
      return Math.max(0.55, Math.min(1, 0.58 + (1 - ratio) * 0.56));
    }
    // Top-hinged brake: lower press = stronger leverage (0.72..1.0)
    return Math.max(0.58, Math.min(1, 0.56 + ratio * 0.58));
  };

  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore older WebView capture issues
    }
    setPressed(true);
    setDepth(calcDepthFromPointer(e.clientY));
    onPressChangeRef.current(true);
    haptic(isGas ? 9 : 14);
  };

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    setDepth(calcDepthFromPointer(e.clientY));
  };

  const handleRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current === null) return;
    if (pointerIdRef.current !== e.pointerId && e.type !== 'lostpointercapture') return;
    e.preventDefault();
    pointerIdRef.current = null;
    setPressed(false);
    setDepth(0);
    onPressChangeRef.current(false);
  };

  useEffect(() => {
    return () => {
      if (pointerIdRef.current !== null) {
        pointerIdRef.current = null;
        onPressChangeRef.current(false);
      }
    };
  }, []);

  const tiltDeg = isGas ? depth * 26 : -depth * 24;
  const shiftY = isGas ? depth * 7 : depth * 6;
  const scaleAmt = 1 - depth * (isGas ? 0.045 : 0.055);
  const transition = pressed
    ? 'transform 95ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 110ms ease-out, border-color 110ms ease-out'
    : 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease-out, border-color 180ms ease-out';

  return (
    <div
      className={`relative flex flex-col items-center justify-end select-none touch-none ${
        isGas ? 'w-[74px] h-[118px]' : 'w-[76px] h-[96px]'
      }`}
    >
      {/* Recessed pedal-box mount & dynamic floor shadow */}
      <div
        className={`pointer-events-none absolute inset-x-1 rounded-2xl border transition-opacity duration-150 ${
          isGas
            ? 'bottom-0 top-1.5 bg-[#04070e]/75 border-white/10'
            : 'bottom-0 top-2.5 bg-[#04070e]/75 border-white/10'
        }`}
        style={{
          boxShadow: isGas
            ? `inset 0 ${8 + depth * 12}px ${14 + depth * 8}px rgba(0,0,0,0.82)`
            : `inset 0 ${6 + depth * 12}px ${14 + depth * 8}px rgba(0,0,0,0.85)`,
        }}
      />

      {/* Steel articulated hinge arm behind the brake pedal */}
      {!isGas && (
        <div
          className="pointer-events-none absolute top-0 left-1/2 w-3.5 h-6 -translate-x-1/2 rounded-t-sm border border-white/15"
          style={{
            background: 'linear-gradient(90deg, #1e293b 0%, #64748b 48%, #0f172a 100%)',
            transform: `translate(-50%, ${depth * 3}px)`,
            transition,
          }}
        />
      )}

      {/* Active Travel Indicator Strip along outer rim */}
      <div
        className={`pointer-events-none absolute ${
          isGas ? 'right-0.5 bottom-3 top-5' : 'left-0.5 bottom-3 top-5'
        } w-1 rounded-full overflow-hidden bg-slate-900/90 border border-white/10`}
      >
        <div
          className="w-full absolute bottom-0 left-0 rounded-full"
          style={{
            height: `${Math.round(depth * 100)}%`,
            background: isGas
              ? 'linear-gradient(0deg, #10b981 0%, #34d399 65%, #7dd3fc 100%)'
              : 'linear-gradient(0deg, #dc2626 0%, #ef4444 65%, #fca5a5 100%)',
            transition: pressed ? 'height 85ms ease-out' : 'height 170ms ease-out',
          }}
        />
      </div>

      {/* Sculpted 3D Pedal Plate */}
      <button
        ref={pedalRef}
        type="button"
        aria-label={isGas ? 'Accelerate' : 'Brake / Reverse'}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onLostPointerCapture={handleRelease}
        onContextMenu={(e) => e.preventDefault()}
        className={`touch-none select-none relative z-10 flex flex-col items-center justify-between overflow-hidden cursor-pointer border ${
          isGas
            ? 'w-[60px] h-[106px] rounded-t-[18px] rounded-b-[10px] py-2.5 px-2'
            : 'w-[62px] h-[82px] rounded-t-[11px] rounded-b-[14px] py-2 px-2'
        }`}
        style={{
          transformOrigin: isGas ? '50% 92%' : '50% 10%',
          transform: `perspective(260px) rotateX(${tiltDeg}deg) translateY(${shiftY}px) scale(${scaleAmt})`,
          transition,
          borderColor: pressed
            ? isGas
              ? 'rgba(110, 231, 183, 0.92)'
              : 'rgba(252, 165, 165, 0.92)'
            : isGas
            ? 'rgba(52, 211, 153, 0.48)'
            : 'rgba(248, 113, 113, 0.46)',
          background: isGas
            ? pressed
              ? 'linear-gradient(168deg, #334155 0%, #0f172a 42%, #064e3b 100%)'
              : 'linear-gradient(168deg, #cbd5e1 0%, #64748b 16%, #1e293b 52%, #0f172a 100%)'
            : pressed
            ? 'linear-gradient(172deg, #450a0a 0%, #7f1d1d 42%, #1e293b 100%)'
            : 'linear-gradient(172deg, #94a3b8 0%, #334155 24%, #1e293b 62%, #0f172a 100%)',
          boxShadow: pressed
            ? isGas
              ? '0 2px 10px rgba(16,185,129,0.45), inset 0 2px 6px rgba(255,255,255,0.22)'
              : '0 2px 12px rgba(239,68,68,0.52), inset 0 2px 6px rgba(255,255,255,0.18)'
            : '0 8px 18px rgba(0,0,0,0.68), inset 0 1px 1px rgba(255,255,255,0.45)',
        }}
      >
        {/* Top metallic bevel sheen + corner rivets */}
        <div className="flex w-full items-center justify-between opacity-75">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-950 border border-white/40" />
          <span
            className={`text-[8px] font-mono-hud font-extrabold tracking-[0.18em] ${
              pressed
                ? isGas
                  ? 'text-emerald-200'
                  : 'text-rose-200'
                : 'text-slate-100/90'
            }`}
          >
            {isGas ? 'GAS' : 'BRK'}
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-slate-950 border border-white/40" />
        </div>

        {/* Machined traction grip slots (realistic rubber inserts) */}
        {isGas ? (
          <div className="flex flex-col gap-2 w-full px-0.5 my-1">
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="h-2.5 w-full rounded-full border border-white/15 -skew-x-12"
                style={{
                  background: pressed
                    ? 'linear-gradient(90deg, #020617 0%, #10b981 55%, #020617 100%)'
                    : 'linear-gradient(90deg, #020617 0%, #1e293b 50%, #020617 100%)',
                  opacity: pressed ? 0.96 : 0.85,
                }}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 w-full px-0.5 my-1">
            {[0, 1, 2, 3, 4, 5].map((hole) => (
              <div
                key={hole}
                className="h-3 rounded-sm border border-white/15"
                style={{
                  background: pressed
                    ? 'linear-gradient(180deg, #020617 0%, #dc2626 70%, #450a0a 100%)'
                    : 'linear-gradient(180deg, #020617 0%, #334155 100%)',
                }}
              />
            ))}
          </div>
        )}

        {/* Bottom hinge rivets & LED rim bar */}
        <div className="flex w-full items-center justify-between">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-950 border border-white/35" />
          <div
            className="h-1 w-6 rounded-full"
            style={{
              background: isGas
                ? pressed
                  ? '#34d399'
                  : 'rgba(52,211,153,0.45)'
                : pressed
                ? '#f87171'
                : 'rgba(248,113,113,0.45)',
            }}
          />
          <span className="w-1.5 h-1.5 rounded-full bg-slate-950 border border-white/35" />
        </div>
      </button>

      {/* Floor hinge axle bar for Accelerator pedal */}
      {isGas && (
        <div
          className="pointer-events-none absolute bottom-0 left-1/2 w-[54px] h-2 -translate-x-1/2 rounded-full border border-white/20"
          style={{
            background: 'linear-gradient(180deg, #475569 0%, #0f172a 100%)',
          }}
        />
      )}
    </div>
  );
};

/**
 * Interactive rotary virtual steering wheel with pointer tracking and spring-back return.
 */
const SteeringWheelPad: React.FC<{
  onSteer: (value: number) => void;
}> = ({ onSteer }) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const prevAngleRef = useRef(0);
  const totalAngleRef = useRef(0);
  const [angleDeg, setAngleDeg] = useState(0);
  const MAX_ANGLE = 105;

  const getPointerAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore older WebView capture issues
    }
    prevAngleRef.current = getPointerAngle(e.clientX, e.clientY);
    haptic(8);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const curr = getPointerAngle(e.clientX, e.clientY);
    let delta = curr - prevAngleRef.current;
    // Handle -180/180 wraparound cleanly
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    prevAngleRef.current = curr;

    const next = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, totalAngleRef.current + delta));
    totalAngleRef.current = next;
    setAngleDeg(next);
    onSteer(next / MAX_ANGLE);
  };

  const handleRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId && e.type !== 'lostpointercapture') return;
    e.preventDefault();
    draggingRef.current = false;
    pointerIdRef.current = null;
    totalAngleRef.current = 0;
    setAngleDeg(0);
    onSteer(0);
  };

  useEffect(() => {
    return () => onSteer(0);
  }, [onSteer]);

  const steerPct = Math.round((angleDeg / MAX_ANGLE) * 100);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        ref={wheelRef}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onLostPointerCapture={handleRelease}
        onContextMenu={(e) => e.preventDefault()}
        className="touch-none select-none relative w-[144px] h-[144px] flex items-center justify-center rounded-full bg-[#070b14]/55 border border-white/15 cursor-grab active:cursor-grabbing"
        aria-label="Virtual Steering Wheel"
      >
        <div
          className="w-[132px] h-[132px] flex items-center justify-center"
          style={{
            transform: `rotate(${angleDeg}deg)`,
            transition: draggingRef.current ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">
            {/* Outer carbon rim */}
            <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(15,23,42,0.92)" strokeWidth="14" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(226,232,240,0.65)" strokeWidth="2.5" />
            <circle cx="60" cy="60" r="45" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" />
            {/* Amber top center racing stripe */}
            <rect x="56" y="3" width="8" height="12" rx="2" fill="#f59e0b" />
            {/* Spokes */}
            <path d="M12 58 L46 60 L46 68 L14 68 Z" fill="rgba(203,213,225,0.75)" />
            <path d="M108 58 L74 60 L74 68 L106 68 Z" fill="rgba(203,213,225,0.75)" />
            <path d="M54 74 L66 74 L64 110 L56 110 Z" fill="rgba(203,213,225,0.7)" />
            {/* Center hub */}
            <circle cx="60" cy="60" r="15" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.5" />
            <circle cx="60" cy="60" r="5" fill="#38bdf8" />
          </svg>
        </div>
      </div>
      <div className="font-mono-hud text-[10px] text-slate-300 bg-[#070b14]/70 border border-white/10 px-2 py-0.5">
        WHEEL {steerPct > 0 ? `R ${steerPct}%` : steerPct < 0 ? `L ${Math.abs(steerPct)}%` : 'CTR'}
      </div>
    </div>
  );
};

/**
 * Phone Tilt (DeviceOrientation / Gyroscope) controller with landscape axis detection & calibration.
 */
const TiltSteerPad: React.FC<{
  onSteer: (value: number) => void;
}> = ({ onSteer }) => {
  const [status, setStatus] = useState<'listening' | 'needs_permission' | 'unavailable'>('listening');
  const [tiltValue, setTiltValue] = useState(0);
  const neutralRef = useRef<number | null>(null);
  const latestRawRef = useRef<number>(0);

  const readTiltAxis = useCallback((e: DeviceOrientationEvent): number | null => {
    const angle = getScreenAngle();
    // In landscape on Android/MagicOS & iOS:
    // screen rotated 90° (camera left): tilting left/right changes beta
    // screen rotated 270° / -90° (camera right): beta is inverted
    // portrait fallback: gamma controls left/right
    if (angle === 90) {
      return typeof e.beta === 'number' ? e.beta : null;
    }
    if (angle === 270 || angle === -90) {
      return typeof e.beta === 'number' ? -e.beta : null;
    }
    return typeof e.gamma === 'number' ? e.gamma : null;
  }, []);

  const attachListener = useCallback(() => {
    const handleOrientation = (e: DeviceOrientationEvent) => {
      const raw = readTiltAxis(e);
      if (raw === null) return;
      latestRawRef.current = raw;
      if (neutralRef.current === null) {
        neutralRef.current = raw;
      }
      const delta = raw - neutralRef.current;
      const deadzone = 3.2;
      const maxTilt = 26;
      let normalized = 0;
      if (Math.abs(delta) > deadzone) {
        const effective = (Math.abs(delta) - deadzone) / (maxTilt - deadzone);
        // Slightly gentle response curve near center
        normalized = Math.sign(delta) * Math.min(1, Math.pow(effective, 1.15));
      }
      setTiltValue(normalized);
      onSteer(normalized);
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
      onSteer(0);
    };
  }, [onSteer, readTiltAxis]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setStatus('unavailable');
      return;
    }
    const maybeIos = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof maybeIos.requestPermission === 'function') {
      setStatus('needs_permission');
      return;
    }
    setStatus('listening');
  }, []);

  const handleRequestPermission = async () => {
    const maybeIos = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    try {
      const res = await maybeIos.requestPermission?.();
      if (res === 'granted') {
        neutralRef.current = null;
        setStatus('listening');
      } else {
        setStatus('unavailable');
      }
    } catch {
      setStatus('unavailable');
    }
  };

  useEffect(() => {
    if (status === 'listening') {
      return attachListener();
    }
  }, [status, attachListener]);

  const handleCalibrate = () => {
    neutralRef.current = latestRawRef.current;
    setTiltValue(0);
    onSteer(0);
    haptic(12);
  };

  const indicatorLeftPct = 50 + tiltValue * 44;

  return (
    <div className="flex flex-col items-start gap-1.5 bg-[#070b14]/72 border border-white/20 px-3 py-2.5 rounded-xl min-w-[164px]">
      <div className="w-full flex items-center justify-between gap-2 text-[10px] font-semibold text-amber-300">
        <span className="flex items-center gap-1">
          <Smartphone className="w-3.5 h-3.5" />
          Tilt Steer
        </span>
        <button
          type="button"
          onClick={handleCalibrate}
          className="touch-none flex items-center gap-1 px-1.5 py-0.5 bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 rounded cursor-pointer"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          Zero
        </button>
      </div>

      {status === 'needs_permission' ? (
        <button
          type="button"
          onClick={handleRequestPermission}
          className="w-full py-1.5 px-2 text-[11px] font-bold bg-amber-500 text-slate-950 rounded cursor-pointer"
        >
          Enable Gyro Sensor
        </button>
      ) : status === 'unavailable' ? (
        <div className="text-[10px] text-rose-300 leading-tight">
          No tilt sensor detected — switch to Wheel or Arrows.
        </div>
      ) : (
        <>
          <div className="relative w-full h-3 bg-white/12 rounded-full overflow-hidden border border-white/15">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/40" />
            <div
              className="absolute top-0.5 bottom-0.5 w-3 -ml-1.5 rounded-full bg-amber-400 transition-all duration-75"
              style={{ left: `${indicatorLeftPct}%` }}
            />
          </div>
          <div className="w-full flex items-center justify-between text-[9px] font-mono-hud text-slate-400">
            <span>L</span>
            <span className="text-slate-200">
              {Math.abs(tiltValue) < 0.04
                ? 'LEVEL'
                : `${tiltValue < 0 ? 'LEFT' : 'RIGHT'} ${Math.round(Math.abs(tiltValue) * 100)}%`}
            </span>
            <span>R</span>
          </div>
        </>
      )}
    </div>
  );
};

interface PadButtonProps {
  label?: string;
  activeClass?: string;
  className?: string;
  onPressChange: (pressed: boolean) => void;
  children: React.ReactNode;
}

const HoldPad: React.FC<PadButtonProps> = ({
  label,
  activeClass = 'bg-amber-400/55 border-amber-300 text-white scale-95',
  className = '',
  onPressChange,
  children,
}) => {
  const [pressed, setPressed] = useState(false);

  const handleDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues on older WebViews
      }
      setPressed(true);
      haptic(8);
      onPressChange(true);
    },
    [onPressChange],
  );

  const handleUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setPressed(false);
      onPressChange(false);
    },
    [onPressChange],
  );

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-none select-none flex flex-col items-center justify-center border transition-transform active:scale-95 ${
        pressed ? activeClass : 'bg-[#070b14]/65 border-white/25 text-slate-100'
      } ${className}`}
    >
      {children}
    </button>
  );
};

interface TapPadProps {
  label: string;
  disabled?: boolean;
  className?: string;
  onTap: () => void;
  children: React.ReactNode;
}

const TapPad: React.FC<TapPadProps> = ({ label, disabled, className = '', onTap, children }) => {
  const [pressed, setPressed] = useState(false);

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        e.stopPropagation();
        setPressed(true);
        haptic(14);
        onTap();
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-none select-none flex flex-col items-center justify-center border transition-transform ${
        pressed ? 'scale-95 brightness-125' : ''
      } ${disabled ? 'opacity-40' : ''} ${className}`}
    >
      {children}
    </button>
  );
};

const CONTROL_MODE_TABS: { id: SteeringControlMode; label: string }[] = [
  { id: 'tilt', label: 'Tilt' },
  { id: 'wheel', label: 'Wheel' },
  { id: 'arrows', label: 'Arrows' },
];

export const TouchControls: React.FC<TouchControlsProps> = ({
  mode,
  vehicleMode,
  controlMode,
  onChangeControlMode,
  missiles,
  powerCharge,
  powerName,
  onTouchKey,
  onTouchSteer,
  onFireMissile,
  onTriggerPower,
  onArenaMove,
}) => {
  const isFly = vehicleMode === 'fly' && mode !== 'arena';
  const powerReady = powerCharge >= 40;

  const handleBrakePress = useCallback((p: boolean) => onTouchKey('brake', p), [onTouchKey]);
  const handleAccelPress = useCallback((p: boolean) => onTouchKey('accel', p), [onTouchKey]);

  // Ensure analog steering resets when switching control modes
  useEffect(() => {
    onTouchSteer(0);
    onTouchKey('left', false);
    onTouchKey('right', false);
  }, [controlMode, onTouchSteer, onTouchKey]);

  const modeSwitcher = (
    <div className="pointer-events-auto flex items-center gap-0.5 bg-[#070b14]/80 border border-white/15 p-0.5 rounded-lg">
      {CONTROL_MODE_TABS.map((tab) => {
        const active = tab.id === controlMode;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              haptic(8);
              onChangeControlMode(tab.id);
            }}
            className={`touch-none px-2 py-1 text-[10px] font-bold rounded transition-colors cursor-pointer ${
              active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  if (mode === 'arena') {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-25 flex items-end justify-between px-4 pb-3 safe-controls">
        {/* Left: D-Pad / Wheel / Tilt + Mode Switcher */}
        <div className="pointer-events-auto flex flex-col gap-2 items-start">
          {modeSwitcher}
          {controlMode === 'wheel' ? (
            <div className="flex items-end gap-2">
              <SteeringWheelPad onSteer={onTouchSteer} />
              <div className="flex flex-col gap-1.5">
                <HoldPad label="Move Forward" className="w-12 h-12 rounded-xl" onPressChange={(p) => onTouchKey('accel', p)}>
                  <ArrowUp className="w-5 h-5" />
                </HoldPad>
                <HoldPad label="Move Back" className="w-12 h-12 rounded-xl" onPressChange={(p) => onTouchKey('brake', p)}>
                  <ArrowDown className="w-5 h-5" />
                </HoldPad>
              </div>
            </div>
          ) : controlMode === 'tilt' ? (
            <div className="flex flex-col gap-2">
              <TiltSteerPad onSteer={onTouchSteer} />
              <div className="flex gap-2">
                <HoldPad label="Move Forward" className="w-16 h-12 rounded-xl" onPressChange={(p) => onTouchKey('accel', p)}>
                  <ArrowUp className="w-5 h-5" />
                </HoldPad>
                <HoldPad label="Move Back" className="w-16 h-12 rounded-xl" onPressChange={(p) => onTouchKey('brake', p)}>
                  <ArrowDown className="w-5 h-5" />
                </HoldPad>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 grid-rows-3 gap-1.5 w-[150px] h-[150px]">
              <div />
              <HoldPad label="Move Forward" className="rounded-lg" onPressChange={(p) => onTouchKey('accel', p)}>
                <ArrowUp className="w-6 h-6" />
              </HoldPad>
              <div />
              <HoldPad label="Move Left" className="rounded-lg" onPressChange={(p) => onTouchKey('left', p)}>
                <ArrowLeft className="w-6 h-6" />
              </HoldPad>
              <div />
              <HoldPad label="Move Right" className="rounded-lg" onPressChange={(p) => onTouchKey('right', p)}>
                <ArrowRight className="w-6 h-6" />
              </HoldPad>
              <div />
              <HoldPad label="Move Back" className="rounded-lg" onPressChange={(p) => onTouchKey('brake', p)}>
                <ArrowDown className="w-6 h-6" />
              </HoldPad>
              <div />
            </div>
          )}
        </div>

        {/* Right Arena Action Cluster */}
        <div className="pointer-events-auto grid grid-cols-3 gap-2">
          <TapPad
            label="Flip"
            onTap={() => onArenaMove('flip')}
            className="w-14 h-14 rounded-xl bg-emerald-500/35 border-emerald-400/70 text-emerald-100 text-[10px] font-bold"
          >
            <RefreshCw className="w-5 h-5" />
            <span>FLIP</span>
          </TapPad>
          <HoldPad
            label="Jump"
            activeClass="bg-slate-200/40 border-white text-white scale-95"
            className="w-14 h-14 rounded-xl text-[10px] font-bold"
            onPressChange={(p) => onTouchKey('drift', p)}
          >
            <ArrowUp className="w-5 h-5" />
            <span>JUMP</span>
          </HoldPad>
          <TapPad
            label="Kick"
            onTap={() => onArenaMove('kick')}
            className="w-14 h-14 rounded-xl bg-orange-500/35 border-orange-400/70 text-orange-100 text-[10px] font-bold"
          >
            <Flame className="w-5 h-5" />
            <span>KICK</span>
          </TapPad>
          <TapPad
            label="Punch"
            onTap={() => onArenaMove('punch')}
            className="w-14 h-14 rounded-xl bg-amber-500/40 border-amber-300/80 text-white text-[10px] font-bold"
          >
            <Swords className="w-5 h-5" />
            <span>PUNCH</span>
          </TapPad>
          <TapPad
            label="Special"
            onTap={() => onArenaMove('special')}
            className="w-14 h-14 rounded-xl bg-sky-500/35 border-sky-400/75 text-sky-100 text-[10px] font-bold"
          >
            <Zap className="w-5 h-5" />
            <span className="truncate max-w-[48px]">SPEC</span>
          </TapPad>
          <TapPad
            label={powerName}
            disabled={!powerReady}
            onTap={() => onArenaMove('ultimate')}
            className="w-14 h-14 rounded-xl bg-sky-400/80 border-sky-200 text-slate-950 text-[10px] font-extrabold"
          >
            <Zap className="w-5 h-5" />
            <span>NOVA</span>
          </TapPad>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-25 flex items-end justify-between px-4 pb-3 safe-controls">
      {/* Left Thumb: Mode Switcher + Combat + Selected Steering Mode */}
      <div className="pointer-events-auto flex flex-col gap-2 items-start">
        <div className="flex flex-wrap items-center gap-1.5">
          {modeSwitcher}
          <HoldPad
            label="Fire Guns"
            activeClass="bg-rose-500/65 border-rose-300 text-white scale-95"
            className="h-9 px-2.5 rounded-lg text-[10px] font-bold flex-row gap-1 bg-rose-950/60 border-rose-400/50 text-rose-100"
            onPressChange={(p) => onTouchKey('fire', p)}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>GUN</span>
          </HoldPad>
          <TapPad
            label="Fire Missile"
            disabled={missiles <= 0}
            onTap={onFireMissile}
            className="h-9 px-2.5 rounded-lg text-[10px] font-bold flex-row gap-1 bg-amber-500/30 border-amber-400/65 text-amber-100"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>{missiles}</span>
          </TapPad>
        </div>

        {controlMode === 'wheel' ? (
          <SteeringWheelPad onSteer={onTouchSteer} />
        ) : controlMode === 'tilt' ? (
          <TiltSteerPad onSteer={onTouchSteer} />
        ) : (
          <div className="flex items-center gap-2.5">
            <HoldPad
              label="Steer Left"
              className="w-[74px] h-[72px] rounded-2xl"
              onPressChange={(p) => onTouchKey('left', p)}
            >
              <ArrowLeft className="w-8 h-8" />
            </HoldPad>
            <HoldPad
              label="Steer Right"
              className="w-[74px] h-[72px] rounded-2xl"
              onPressChange={(p) => onTouchKey('right', p)}
            >
              <ArrowRight className="w-8 h-8" />
            </HoldPad>
          </div>
        )}
      </div>

      {/* Right Thumb: Power + Flight/Drift + Brake + Gas */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <TapPad
            label={powerName}
            disabled={!powerReady && powerCharge < 20}
            onTap={onTriggerPower}
            className={`h-11 px-3 rounded-xl text-[11px] font-bold flex-row gap-1.5 ${
              powerReady
                ? 'bg-sky-400/85 border-sky-200 text-slate-950'
                : 'bg-[#070b14]/65 border-sky-400/40 text-sky-200'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>{powerCharge}%</span>
          </TapPad>

          {isFly ? (
            <>
              <HoldPad
                label="Dive"
                activeClass="bg-indigo-500/60 border-indigo-300 text-white scale-95"
                className="h-11 px-2.5 rounded-xl text-[10px] font-bold"
                onPressChange={(p) => onTouchKey('dive', p)}
              >
                <ArrowDown className="w-4 h-4" />
                <span>DIVE</span>
              </HoldPad>
              <HoldPad
                label="Climb"
                activeClass="bg-sky-500/65 border-sky-200 text-white scale-95"
                className="h-11 px-2.5 rounded-xl text-[10px] font-bold"
                onPressChange={(p) => onTouchKey('climb', p)}
              >
                <ArrowUp className="w-4 h-4" />
                <span>CLIMB</span>
              </HoldPad>
            </>
          ) : (
            <HoldPad
              label="Drift"
              activeClass="bg-amber-500/65 border-amber-200 text-slate-950 scale-95"
              className="h-11 px-3.5 rounded-xl text-[11px] font-bold flex-row gap-1 bg-white/10 border-white/30"
              onPressChange={(p) => onTouchKey('drift', p)}
            >
              <span>DRIFT</span>
            </HoldPad>
          )}
        </div>

        <div className="flex items-end gap-2.5 pb-0.5">
          <MotorsportPedal kind="brake" onPressChange={handleBrakePress} />
          <MotorsportPedal kind="accel" onPressChange={handleAccelPress} />
        </div>
      </div>
    </div>
  );
};
