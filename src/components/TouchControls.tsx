import { useRef } from 'react';
import type { TouchState } from '../engine/InputManager';

interface TouchControlsProps {
  touch: TouchState;
  inVehicle: boolean;
  hasPrompt: boolean;
}

export function TouchControls({ touch, inVehicle, hasPrompt }: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);

  const handleStick = (e: React.TouchEvent<HTMLDivElement>) => {
    const pad = padRef.current;
    if (!pad || e.touches.length === 0) return;
    const rect = pad.getBoundingClientRect();
    const t = e.touches[0];
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    const dx = Math.max(-1, Math.min(1, (t.clientX - cx) / maxR));
    const dy = Math.max(-1, Math.min(1, -(t.clientY - cy) / maxR));
    touch.moveX = dx;
    touch.moveY = dy;
  };

  const resetStick = () => {
    touch.moveX = 0;
    touch.moveY = 0;
  };

  return (
    <div className="fixed inset-x-0 bottom-5 px-5 flex items-end justify-between pointer-events-none z-30">
      {/* Left Virtual Stick */}
      <div
        ref={padRef}
        onTouchStart={handleStick}
        onTouchMove={handleStick}
        onTouchEnd={resetStick}
        onTouchCancel={resetStick}
        className="pointer-events-auto w-28 h-28 rounded-full bg-slate-900/75 border border-slate-500/50 flex items-center justify-center touch-none"
      >
        <div className="w-11 h-11 rounded-full bg-slate-200/35 border border-white/40" />
      </div>

      {/* Right Action Cluster (>= 44px ergonomic buttons) */}
      <div className="pointer-events-auto grid grid-cols-2 gap-2.5">
        {hasPrompt && (
          <button
            onTouchStart={() => {
              touch.action = true;
            }}
            className="min-w-[52px] min-h-[48px] px-3 rounded-xl bg-cyan-500 text-slate-950 font-display font-bold text-xs tracking-wide"
          >
            USE
          </button>
        )}
        <button
          onTouchStart={() => {
            touch.sprint = true;
          }}
          onTouchEnd={() => {
            touch.sprint = false;
          }}
          className="min-w-[52px] min-h-[48px] px-3 rounded-xl bg-slate-900/85 border border-slate-500/60 text-slate-100 font-display font-semibold text-xs"
        >
          {inVehicle ? 'NITRO' : 'SPRINT'}
        </button>
        {!inVehicle && (
          <>
            <button
              onTouchStart={() => {
                touch.web = true;
              }}
              onTouchEnd={() => {
                touch.web = false;
              }}
              className="min-w-[52px] min-h-[48px] px-3 rounded-xl bg-slate-900/85 border border-cyan-400/60 text-cyan-300 font-display font-semibold text-xs"
            >
              WEB
            </button>
            <button
              onTouchStart={() => {
                touch.fire = true;
              }}
              onTouchEnd={() => {
                touch.fire = false;
              }}
              className="min-w-[52px] min-h-[48px] px-3 rounded-xl bg-slate-900/85 border border-amber-400/60 text-amber-300 font-display font-semibold text-xs"
            >
              FIRE
            </button>
          </>
        )}
        <button
          onTouchStart={() => {
            touch.jump = true;
          }}
          onTouchEnd={() => {
            touch.jump = false;
          }}
          className="col-span-2 min-h-[48px] px-4 rounded-xl bg-slate-900/85 border border-slate-500/60 text-slate-100 font-display font-semibold text-xs"
        >
          {inVehicle ? 'BRAKE / LIFT' : 'JUMP'}
        </button>
      </div>
    </div>
  );
}
