import { useEffect, useRef, useState } from 'react';
import {
  Map as MapIcon,
  Pause,
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
  Gamepad2,
} from 'lucide-react';
import { GameEngine, type HudSnapshot, type QualityTier } from './game/GameEngine';
import { CHARACTER_PRESETS, type CharacterPreset } from './game/worldData';
import type { WeatherMode } from './engine/Environment';
import { CityMapModal } from './components/CityMapModal';
import { TouchControls } from './components/TouchControls';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  health: 100,
  maxHealth: 100,
  stamina: 100,
  cash: 2500,
  score: 0,
  wantedStars: 0,
  timeHours: 10.5,
  weather: 'clear',
  district: 'Flamingo · Harbour District',
  speedKmh: 0,
  inVehicle: false,
  isHeli: false,
  vehicleName: '',
  nitro: 100,
  promptText: '',
  toastText: '',
  contract: null,
  minimap: { playerX: 144, playerZ: -18, playerYaw: Math.PI, targetX: null, targetZ: null },
  fps: 60,
  isTouch: false,
  muted: false,
};

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedPreset, setSelectedPreset] = useState<CharacterPreset['key']>('weaver');
  const [quality, setQuality] = useState<QualityTier>('auto');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [mapOpen, setMapOpen] = useState(false);
  const [forceTouch, setForceTouch] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let engine: GameEngine | null = null;
    try {
      engine = new GameEngine(mount, setHud);
      engineRef.current = engine;
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL renderer.');
    }
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapRef.current);
  }, [hud.mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hud.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.startGame();
      } else if (hud.mode === 'playing' && e.code === 'KeyM') {
        e.preventDefault();
        setMapOpen((prev) => {
          const next = !prev;
          engineRef.current?.input.setGameplayActive(!next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.mode]);

  const handlePresetChange = (key: CharacterPreset['key']) => {
    setSelectedPreset(key);
    engineRef.current?.setPreset(key);
  };

  const handleQualityChange = (q: QualityTier) => {
    setQuality(q);
    engineRef.current?.setQuality(q);
  };

  const handleWeatherChange = (w: WeatherMode) => {
    setWeather(w);
    engineRef.current?.setWeather(w);
  };

  const toggleMap = () => {
    setMapOpen((prev) => {
      const next = !prev;
      engineRef.current?.input.setGameplayActive(!next);
      return next;
    });
  };

  const healthPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {initError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div className="max-w-md bg-slate-900 border border-red-500/40 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-red-400">3D Graphics Unavailable</h2>
            <p className="text-sm text-slate-300">{initError}</p>
          </div>
        </div>
      )}

      {/* TITLE SCREEN */}
      {hud.mode === 'title' && !initError && (
        <div className="absolute inset-0 z-20 flex items-center bg-gradient-to-r from-slate-950/92 via-slate-950/65 to-transparent p-6 md:p-14">
          <div className="max-w-lg w-full space-y-6">
            {/* Bespoke SVG Title Lockup */}
            <div className="space-y-2">
              <svg
                viewBox="0 0 380 68"
                className="w-72 md:w-88 h-auto"
                aria-label="OpenCity Harbor District"
              >
                <path
                  d="M4 12 L16 4 H376 V52 L364 64 H4 Z"
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
                <text
                  x="18"
                  y="40"
                  fill="#f8fafc"
                  fontFamily="'Chakra Petch', sans-serif"
                  fontWeight="700"
                  fontSize="34"
                  letterSpacing="6"
                >
                  OPEN CITY
                </text>
                <text
                  x="20"
                  y="56"
                  fill="#38bdf8"
                  fontFamily="'JetBrains Mono', monospace"
                  fontWeight="500"
                  fontSize="11"
                  letterSpacing="3"
                >
                  HARBOUR DISTRICT · REBUILT ENGINE
                </text>
              </svg>
              <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                Explore a full GTA-scale metropolis with Downtown Skyscrapers, Sea Side Beach &amp; Pier, Luxury Villas, Civic Stations, Nightlife, and tactical street contracts.
              </p>
            </div>

            {/* Loadout / Character Selector */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400">Select Operative Loadout</div>
              <div className="grid grid-cols-3 gap-2.5">
                {CHARACTER_PRESETS.map((p) => {
                  const active = selectedPreset === p.key;
                  return (
                    <button
                      key={p.key}
                      onClick={() => handlePresetChange(p.key)}
                      className={`text-left p-3 rounded-lg border transition-colors ${
                        active
                          ? 'bg-slate-900 border-cyan-400 text-white'
                          : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-display text-sm font-bold">{p.name}</div>
                      <div className="text-[11px] text-cyan-400 mt-0.5">{p.role}</div>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-400">
                {CHARACTER_PRESETS.find((p) => p.key === selectedPreset)?.tagline}
              </p>
            </div>

            {/* Graphics Quality Selector */}
            <div className="flex items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-lg px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-300">Performance Profile</span>
              <div className="flex items-center gap-1">
                {(['auto', 'high', 'balanced', 'performance'] as QualityTier[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => handleQualityChange(q)}
                    className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors ${
                      quality === q
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary CTA */}
            <div className="space-y-3">
              <button
                onClick={() => engineRef.current?.startGame()}
                className="w-full py-3.5 px-6 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-base tracking-wider uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Enter City
              </button>
              <div className="text-xs text-slate-400 font-mono-num">
                WASD Move · Mouse Look · Right-Click Web-Swing · Left-Click Fire · E Vehicle/Contact · M Map · Esc Pause
              </div>
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME HUD (Low-occlusion, pointer-events-none wrapper, no backdrop-blur) */}
      {hud.mode === 'playing' && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* Top-Left Vitals & Wanted */}
          <div className="absolute top-4 left-4 bg-slate-950/82 border border-slate-700/70 rounded-lg px-4 py-3 min-w-[210px]">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
              <span className="font-medium truncate max-w-[155px]">{hud.district}</span>
              <span className="font-mono-num text-slate-400">{hud.fps} FPS</span>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 w-full bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${healthPct}%`,
                    backgroundColor: healthPct > 35 ? '#10b981' : '#ef4444',
                  }}
                />
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-100"
                  style={{ width: `${hud.stamina}%` }}
                />
              </div>
            </div>

            {hud.wantedStars > 0 && (
              <div className="mt-2 flex items-center gap-1 text-sm tracking-widest">
                {[1, 2, 3, 4, 5].map((s) => (
                  <span
                    key={s}
                    className={s <= hud.wantedStars ? 'text-amber-400' : 'text-slate-700'}
                  >
                    ★
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Top-Right Economy, Time, Quick Controls & Contract */}
          <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
            <div className="bg-slate-950/82 border border-slate-700/70 rounded-lg px-4 py-2.5 flex items-center gap-4 pointer-events-auto">
              <div className="text-right">
                <div className="font-mono-num text-xl font-bold text-emerald-400">
                  ${hud.cash.toLocaleString()}
                </div>
                <div className="text-xs text-slate-400 font-mono-num">
                  {formatClock(hud.timeHours)} · Score {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-1.5 border-l border-slate-800 pl-3">
                <button
                  onClick={toggleMap}
                  className="p-2 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
                  title="City Map (M)"
                >
                  <MapIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={() => engineRef.current?.toggleMute()}
                  className="p-2 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
                  title="Toggle Audio"
                >
                  {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => engineRef.current?.pauseGame()}
                  className="p-2 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
                  title="Pause (Esc)"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {hud.contract && (
              <div className="bg-slate-950/88 border border-cyan-500/50 rounded-lg px-4 py-2.5 max-w-xs text-right">
                <div className="font-display text-sm font-bold text-cyan-300">
                  {hud.contract.title}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">{hud.contract.desc}</div>
                <div className="mt-1.5 flex items-center justify-end gap-3 text-xs font-mono-num text-amber-300">
                  <span>{hud.contract.progress}</span>
                  <span>·</span>
                  <span>{hud.contract.timeLeft}s</span>
                </div>
              </div>
            )}
          </div>

          {/* Center Reticle (On Foot) */}
          {!hud.inVehicle && (
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5">
              <span className="absolute left-1/2 top-0 -translate-x-1/2 w-0.5 h-1 bg-white/80" />
              <span className="absolute left-1/2 bottom-0 -translate-x-1/2 w-0.5 h-1 bg-white/80" />
              <span className="absolute top-1/2 left-0 -translate-y-1/2 h-0.5 w-1 bg-white/80" />
              <span className="absolute top-1/2 right-0 -translate-y-1/2 h-0.5 w-1 bg-white/80" />
            </div>
          )}

          {/* Bottom-Left Live Minimap (hidden when touch stick active) */}
          {!hud.isTouch && !forceTouch && (
            <div className="absolute left-4 bottom-4 bg-slate-950/85 border border-slate-700/70 rounded-lg p-1.5">
              <canvas ref={minimapRef} width={148} height={148} className="rounded block" />
            </div>
          )}

          {/* Bottom-Right Vehicle / Traversal Telemetry */}
          {!hud.isTouch && !forceTouch && (
            <div className="absolute right-4 bottom-4 bg-slate-950/82 border border-slate-700/70 rounded-lg px-4 py-2.5 text-right min-w-[148px]">
              {hud.inVehicle ? (
                <>
                  <div className="text-xs text-cyan-400 font-medium">{hud.vehicleName}</div>
                  <div className="font-mono-num text-3xl font-bold text-white leading-none mt-1">
                    {hud.speedKmh}{' '}
                    <span className="text-xs font-normal text-slate-400">KM/H</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-100"
                      style={{ width: `${hud.nitro}%` }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs text-slate-400">On Foot · Web Gear</div>
                  <div className="font-mono-num text-lg font-bold text-amber-300 mt-0.5">
                    Pulse Sidearm
                  </div>
                </>
              )}
            </div>
          )}

          {/* Contextual Prompt & Toast */}
          {hud.toastText && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-cyan-500/40 rounded-lg px-4 py-2 text-xs font-medium text-slate-100">
              {hud.toastText}
            </div>
          )}

          {hud.promptText && (
            <div className="absolute bottom-20 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-cyan-400/60 rounded-lg px-4 py-2 text-sm font-semibold text-cyan-200">
              {hud.promptText}
            </div>
          )}
        </div>
      )}

      {/* TOUCH CONTROLS */}
      {hud.mode === 'playing' && (hud.isTouch || forceTouch) && engineRef.current && (
        <TouchControls
          touch={engineRef.current.input.touch}
          inVehicle={hud.inVehicle}
          hasPrompt={Boolean(hud.promptText)}
        />
      )}

      {/* FULL CITY MAP MODAL */}
      <CityMapModal
        open={mapOpen}
        playerX={hud.minimap.playerX}
        playerZ={hud.minimap.playerZ}
        targetX={hud.minimap.targetX}
        targetZ={hud.minimap.targetZ}
        onClose={toggleMap}
        onSetWaypoint={(x, z) => {
          engineRef.current?.setWaypoint(x, z);
          toggleMap();
        }}
        onFastTravel={(x, z, label) => {
          engineRef.current?.teleportTo(x, z, label);
          toggleMap();
        }}
      />

      {/* PAUSE & SETTINGS MODAL */}
      {hud.mode === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Game Paused</h2>
              <span className="text-xs font-mono-num text-slate-400">{hud.district}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="text-slate-400 mb-1.5">Weather & Atmosphere</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['clear', 'sunset', 'night', 'rain'] as WeatherMode[]).map((w) => (
                    <button
                      key={w}
                      onClick={() => handleWeatherChange(w)}
                      className={`py-2 rounded border capitalize font-medium ${
                        weather === w
                          ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-semibold'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-slate-400 mb-1.5">Performance Profile</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['auto', 'high', 'balanced', 'performance'] as QualityTier[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => handleQualityChange(q)}
                      className={`py-2 rounded border capitalize font-medium ${
                        quality === q
                          ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-semibold'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-300 flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-cyan-400" />
                  On-Screen Touch Controls
                </span>
                <button
                  onClick={() => setForceTouch((v) => !v)}
                  className={`px-3 py-1.5 rounded border font-medium ${
                    forceTouch
                      ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                      : 'bg-slate-950 border-slate-700 text-slate-300'
                  }`}
                >
                  {forceTouch ? 'Enabled' : 'Auto'}
                </button>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-400 space-y-1">
              <div><strong className="text-slate-200">On Foot:</strong> WASD Move · Space Jump · Shift Sprint · Right-Click/Q Web-Swing · Left-Click/F Fire</div>
              <div><strong className="text-slate-200">Vehicles:</strong> E Enter/Exit · WASD Drive · Shift Nitro · Space Handbrake/Heli Up · [ Doors · L Lights</div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => engineRef.current?.respawnPlayer()}
                className="flex-1 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Respawn
              </button>
              <button
                onClick={() => engineRef.current?.resumeGame()}
                className="flex-1 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm"
              >
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.mode === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-red-500/40 rounded-xl p-6 text-center space-y-4">
            <h2 className="font-display text-2xl font-bold text-red-400">Wasted</h2>
            <p className="text-sm text-slate-300">
              Med-evac is standing by to redeploy you at Flamingo Plaza.
            </p>
            <div className="font-mono-num text-sm text-slate-400">
              Score: {hud.score.toLocaleString()} · Cash: ${hud.cash.toLocaleString()}
            </div>
            <button
              onClick={() => engineRef.current?.respawnPlayer()}
              className="w-full py-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm uppercase tracking-wide"
            >
              Redeploy in City
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
