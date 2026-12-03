export type ViewMode = 'live' | 'xray' | 'tour';

export interface MediumDef {
  id: string;
  name: string;
  shortLabel: string;
  speed: number; // m/s
  railMaxCm: number;
  description: string;
  isMystery?: boolean;
}

export const MYSTERY_CANDIDATES: { name: string; speed: number; hint: string }[] = [
  { name: 'Carbon Dioxide (CO₂, 20 °C)', speed: 267, hint: 'Dense gas — sound travels slower than in air.' },
  { name: 'Argon (20 °C)', speed: 319, hint: 'Heavier noble gas used in double-pane windows.' },
  { name: 'Dry Air (10 °C)', speed: 337, hint: 'Cool autumn air.' },
  { name: 'Humid Summer Air (32 °C)', speed: 351, hint: 'Warm, humid air speeds up sound slightly.' },
  { name: 'Neon (20 °C)', speed: 435, hint: 'Lighter noble gas — noticeably faster than air.' },
  { name: 'Methane (20 °C)', speed: 446, hint: 'Light hydrocarbon gas — faster than air.' },
];

export const MEDIUMS: MediumDef[] = [
  {
    id: 'air-20',
    name: 'Room Air (20 °C)',
    shortLabel: 'Air 20°C',
    speed: 343.0,
    railMaxCm: 160,
    description: 'Standard room temperature air (343.0 m/s)',
  },
  {
    id: 'air-0',
    name: 'Freezing Air (0 °C)',
    shortLabel: 'Cold 0°C',
    speed: 331.3,
    railMaxCm: 160,
    description: 'Freezing air — slower molecular motion (331.3 m/s)',
  },
  {
    id: 'air-35',
    name: 'Warm Air (35 °C)',
    shortLabel: 'Warm 35°C',
    speed: 352.0,
    railMaxCm: 160,
    description: 'Hot day air — faster molecular collisions (352.0 m/s)',
  },
  {
    id: 'helium',
    name: 'Helium (20 °C)',
    shortLabel: 'Helium',
    speed: 1007.0,
    railMaxCm: 260,
    description: 'Ultra-light gas — nearly 3× faster than air (1007 m/s)',
  },
  {
    id: 'mystery',
    name: 'Mystery Gas (?)',
    shortLabel: 'Mystery ?',
    speed: 319.0,
    railMaxCm: 160,
    description: 'Speed hidden — measure λ on the scope to identify the gas!',
    isMystery: true,
  },
];

export interface SweepSample {
  u: number; // 0..1 across CRT screen
  ch1: number; // -1..1
  ch2: number; // -1..1
}

export interface SweepTrace {
  samples: SweepSample[];
  age: number; // wall seconds since completed
  triggered: boolean;
}

export interface SimState {
  mode: ViewMode;
  frequency: number; // Hz (250..1200)
  mediumId: string;
  mysteryIndex: number;
  mysteryRevealed: boolean;

  micCm: number; // microphone position along rail in cm
  pin1Cm: number | null;
  pin2Cm: number | null;

  triggerEnabled: boolean;
  timebaseMsPerDiv: number; // 0.2, 0.5, 1.0, 2.0

  showParticles: boolean;
  showPressureWave: boolean;
  showDeltaT: boolean;
  soundEnabled: boolean;

  // Time & animation clocks
  xrayPaused: boolean;
  xraySpeed: number; // 0.5, 1, 2
  simTime: number; // unified physical time (s) used in X-Ray mode
  visualTime: number; // comfortable visual wave time (s) for Live mode sound field
  freeRunPhaseOffset: number; // radians drift for Live mode free-run

  // X-Ray oscilloscope sweep engine
  sweepPhase: 'armed' | 'sweeping' | 'holdoff';
  sweepStartSimTime: number;
  holdoffWallTimer: number;
  triggerFlash: number; // 0..1 glow decay on rising-edge trigger
  activeSweep: SweepSample[];
  ghostSweeps: SweepTrace[];
  inputHistory: { ch1: number; ch2: number; triggered: boolean }[];
  sweepCount: number;

  // Guided tour step (0..3)
  tourStep: number;
}

export function createInitialState(): SimState {
  return {
    mode: 'live',
    frequency: 440,
    mediumId: 'air-20',
    mysteryIndex: 0,
    mysteryRevealed: false,

    micCm: 39.0, // ~half wavelength initially, invites sliding into alignment!
    pin1Cm: null,
    pin2Cm: null,

    triggerEnabled: true,
    timebaseMsPerDiv: 0.5,

    showParticles: true,
    showPressureWave: true,
    showDeltaT: true,
    soundEnabled: false,

    xrayPaused: false,
    xraySpeed: 1,
    simTime: 0,
    visualTime: 0,
    freeRunPhaseOffset: 0,

    sweepPhase: 'armed',
    sweepStartSimTime: 0,
    holdoffWallTimer: 0,
    triggerFlash: 0,
    activeSweep: [],
    ghostSweeps: [],
    inputHistory: [],
    sweepCount: 0,

    tourStep: 0,
  };
}

export function getActiveMedium(state: SimState): MediumDef {
  const found = MEDIUMS.find((m) => m.id === state.mediumId) ?? MEDIUMS[0];
  if (found.isMystery) {
    const pick = MYSTERY_CANDIDATES[state.mysteryIndex % MYSTERY_CANDIDATES.length];
    return {
      ...found,
      speed: pick.speed,
      name: state.mysteryRevealed ? `Mystery: ${pick.name}` : 'Mystery Gas (?)',
      description: state.mysteryRevealed ? pick.hint : 'Measure λ using the oscilloscope and ruler, then reveal!',
    };
  }
  return found;
}

export function getSpeedOfSound(state: SimState): number {
  return getActiveMedium(state).speed;
}

export function getRailMaxCm(state: SimState): number {
  return getActiveMedium(state).railMaxCm;
}

/** True physical wavelength in cm */
export function getWavelengthCm(state: SimState): number {
  return (getSpeedOfSound(state) / state.frequency) * 100;
}

/** Period T in milliseconds */
export function getPeriodMs(state: SimState): number {
  return 1000 / state.frequency;
}

/** Acoustic travel time from speaker to mic in milliseconds */
export function getTravelTimeMs(state: SimState): number {
  const distMeters = state.micCm / 100;
  return (distMeters / getSpeedOfSound(state)) * 1000;
}

/** Unwrapped phase lag in degrees (360° per wavelength) */
export function getUnwrappedPhaseDeg(state: SimState): number {
  const lambdaCm = getWavelengthCm(state);
  return (state.micCm / lambdaCm) * 360;
}

/** Wrapped phase difference in degrees [0, 360) */
export function getWrappedPhaseDeg(state: SimState): number {
  const raw = getUnwrappedPhaseDeg(state) % 360;
  return raw < 0 ? raw + 360 : raw;
}

/** Distance from exact in-phase alignment in degrees [0, 180] */
export function getAlignmentErrorDeg(state: SimState): number {
  const w = getWrappedPhaseDeg(state);
  return Math.min(w, 360 - w);
}

export function isInPhase(state: SimState, toleranceDeg = 5.5): boolean {
  return getAlignmentErrorDeg(state) <= toleranceDeg;
}

/** Realistic subtle microphone amplitude attenuation with distance */
export function getMicAmplitude(micCm: number, railMaxCm: number): number {
  const frac = Math.max(0, Math.min(1, micCm / railMaxCm));
  // Subtle attenuation so trace remains crystal clear across full rail
  return 0.92 - 0.16 * frac;
}

/** CH1 voltage at time t (seconds) */
export function evalCh1(tSec: number, frequency: number): number {
  return Math.sin(2 * Math.PI * frequency * tSec);
}

/** CH2 voltage at time t (seconds) for mic at micCm */
export function evalCh2(
  tSec: number,
  frequency: number,
  micCm: number,
  speedMs: number,
  railMaxCm: number
): number {
  const delaySec = (micCm / 100) / speedMs;
  const amp = getMicAmplitude(micCm, railMaxCm);
  return amp * Math.sin(2 * Math.PI * frequency * (tSec - delaySec));
}

export function resetXraySweeps(state: SimState): void {
  state.sweepPhase = 'armed';
  state.activeSweep = [];
  state.ghostSweeps = [];
  state.holdoffWallTimer = 0;
  state.triggerFlash = 0;
  state.sweepCount = 0;

  // Pre-seed incoming signal ribbon so the left Live Inputs strip is immediately populated
  const windowSec = (state.timebaseMsPerDiv * 10) / 1000;
  const speedMs = getSpeedOfSound(state);
  const railMaxCm = getRailMaxCm(state);
  const count = 120;
  const spanSec = windowSec * 0.65;
  state.inputHistory = [];
  for (let i = 0; i < count; i++) {
    const t = state.simTime - spanSec * (1 - i / (count - 1));
    state.inputHistory.push({
      ch1: evalCh1(t, state.frequency),
      ch2: evalCh2(t, state.frequency, state.micCm, speedMs, railMaxCm),
      triggered: false,
    });
  }
}

/**
 * Advance simulation clocks and the Trigger X-Ray oscilloscope sweep machine.
 */
export function stepSimulation(state: SimState, wallDt: number): void {
  const clampedDt = Math.min(wallDt, 0.05);

  // Live mode visual clock: comfortable ~1.15 visual cycles/sec at 440Hz, scaling gently with f
  const liveVisualFreq = 1.15 * (state.frequency / 440);
  state.visualTime += clampedDt * liveVisualFreq;

  // Live mode free-run drift (intentionally incommensurate with 60Hz so trace visibly rolls/smears)
  if (!state.triggerEnabled) {
    state.freeRunPhaseOffset = (state.freeRunPhaseOffset + clampedDt * 13.7) % (Math.PI * 2);
  }

  // Decay trigger flash
  state.triggerFlash = Math.max(0, state.triggerFlash - clampedDt * 2.6);

  // Age ghost sweeps
  for (const ghost of state.ghostSweeps) {
    ghost.age += clampedDt;
  }

  if (state.mode !== 'xray' || state.xrayPaused) {
    return;
  }

  // Unified slow-motion clock for X-Ray mode:
  // ~280x slower than real time at 0.5 ms/div (scaled smoothly with timebase so sweep stays ~1.5s)
  const windowSec = (state.timebaseMsPerDiv * 10) / 1000;
  // Target ~1.65s wall time to sweep across the entire screen at 1x speed
  const simRate = (windowSec / 1.65) * state.xraySpeed;

  const speedMs = getSpeedOfSound(state);
  const railMaxCm = getRailMaxCm(state);
  const substeps = 12;
  const subWallDt = clampedDt / substeps;
  const subSimDt = simRate * subWallDt;

  for (let i = 0; i < substeps; i++) {
    const prevTime = state.simTime;
    const prevCh1 = evalCh1(prevTime, state.frequency);
    state.simTime += subSimDt;
    const currCh1 = evalCh1(state.simTime, state.frequency);
    const currCh2 = evalCh2(state.simTime, state.frequency, state.micCm, speedMs, railMaxCm);

    let firedNow = false;

    if (state.sweepPhase === 'holdoff') {
      state.holdoffWallTimer -= subWallDt;
      if (state.holdoffWallTimer <= 0) {
        state.sweepPhase = 'armed';
      }
    }

    if (state.sweepPhase === 'armed') {
      if (state.triggerEnabled) {
        // Detect rising-edge zero-crossing on CH1 (0 V going UP)
        if (prevCh1 <= 0 && currCh1 > 0) {
          const frac = -prevCh1 / (currCh1 - prevCh1 || 1e-9);
          const exactTriggerTime = prevTime + frac * subSimDt;
          state.sweepStartSimTime = exactTriggerTime;
          state.sweepPhase = 'sweeping';
          state.activeSweep = [
            {
              u: 0,
              ch1: 0,
              ch2: evalCh2(exactTriggerTime, state.frequency, state.micCm, speedMs, railMaxCm),
            },
          ];
          state.triggerFlash = 1.0;
          state.sweepCount += 1;
          firedNow = true;
        }
      } else {
        // Free-run: start immediately without waiting for CH1 rising edge!
        state.sweepStartSimTime = state.simTime;
        state.sweepPhase = 'sweeping';
        state.activeSweep = [
          {
            u: 0,
            ch1: currCh1,
            ch2: currCh2,
          },
        ];
        state.sweepCount += 1;
      }
    }

    if (state.sweepPhase === 'sweeping') {
      const elapsed = state.simTime - state.sweepStartSimTime;
      const u = elapsed / windowSec;
      if (u >= 1) {
        const endT = state.sweepStartSimTime + windowSec;
        state.activeSweep.push({
          u: 1,
          ch1: evalCh1(endT, state.frequency),
          ch2: evalCh2(endT, state.frequency, state.micCm, speedMs, railMaxCm),
        });
        state.ghostSweeps.unshift({
          samples: state.activeSweep,
          age: 0,
          triggered: state.triggerEnabled,
        });
        if (state.ghostSweeps.length > 5) {
          state.ghostSweeps.pop();
        }
        state.activeSweep = [];
        state.sweepPhase = 'holdoff';
        // Brief retrace pause; in Free-Run add slight natural jitter so non-synced sweeps separate clearly
        state.holdoffWallTimer = state.triggerEnabled
          ? 0.22 / state.xraySpeed
          : (0.14 + 0.09 * Math.abs(Math.sin(state.sweepCount * 2.17))) / state.xraySpeed;
      } else if (u >= 0) {
        const last = state.activeSweep[state.activeSweep.length - 1];
        if (!last || u - last.u >= 0.004) {
          state.activeSweep.push({ u, ch1: currCh1, ch2: currCh2 });
        }
      }
    }

    // Record incoming ribbon history every few substeps
    if (i % 3 === 0 || firedNow) {
      state.inputHistory.push({
        ch1: currCh1,
        ch2: currCh2,
        triggered: firedNow,
      });
      if (state.inputHistory.length > 140) {
        state.inputHistory.shift();
      }
    }
  }
}

export interface MeasurementAnalysis {
  hasBothPins: boolean;
  deltaXCm: number;
  cyclesSpanned: number;
  measuredSpeed: number;
  trueSpeed: number;
  errorPct: number;
  status: 'none' | 'partial' | 'exact' | 'close' | 'half-cycle' | 'multi-cycle' | 'off';
  feedback: string;
}

export function analyzeMeasurement(state: SimState): MeasurementAnalysis {
  const trueSpeed = getSpeedOfSound(state);
  const lambdaCm = getWavelengthCm(state);

  if (state.pin1Cm === null) {
    return {
      hasBothPins: false,
      deltaXCm: 0,
      cyclesSpanned: 0,
      measuredSpeed: 0,
      trueSpeed,
      errorPct: 0,
      status: 'none',
      feedback: 'Align CH1 & CH2 peaks, then pin Start (x₁).',
    };
  }

  const endCm = state.pin2Cm !== null ? state.pin2Cm : state.micCm;
  const deltaXCm = Math.abs(endCm - state.pin1Cm);
  const cyclesSpanned = deltaXCm / lambdaCm;
  const measuredSpeed = state.frequency * (deltaXCm / 100);
  const errorPct = Math.abs(measuredSpeed - trueSpeed) / trueSpeed * 100;

  if (state.pin2Cm === null) {
    const deg = Math.round(cyclesSpanned * 360);
    return {
      hasBothPins: false,
      deltaXCm,
      cyclesSpanned,
      measuredSpeed,
      trueSpeed,
      errorPct,
      status: 'partial',
      feedback: `Slide the mic one full cycle (+360°). Currently Δφ ≈ ${deg}°.`,
    };
  }

  if (deltaXCm < 1.5) {
    return {
      hasBothPins: true,
      deltaXCm,
      cyclesSpanned,
      measuredSpeed,
      trueSpeed,
      errorPct: 100,
      status: 'off',
      feedback: 'Pins are at the same spot — slide one full wavelength before pinning x₂.',
    };
  }

  if (Math.abs(cyclesSpanned - 0.5) < 0.14) {
    return {
      hasBothPins: true,
      deltaXCm,
      cyclesSpanned,
      measuredSpeed,
      trueSpeed,
      errorPct,
      status: 'half-cycle',
      feedback: 'That’s half a wavelength (180° — peaks vs. troughs). Keep moving until peaks align again at 360°!',
    };
  }

  if (cyclesSpanned > 1.75) {
    const n = Math.round(cyclesSpanned);
    const dividedSpeed = measuredSpeed / Math.max(1, n);
    return {
      hasBothPins: true,
      deltaXCm,
      cyclesSpanned,
      measuredSpeed,
      trueSpeed,
      errorPct,
      status: 'multi-cycle',
      feedback: `You spanned ${n} full wavelengths! Divide Δx by ${n} → λ = ${(deltaXCm / n).toFixed(1)} cm, v = ${dividedSpeed.toFixed(1)} m/s.`,
    };
  }

  if (errorPct <= 1.5) {
    return {
      hasBothPins: true,
      deltaXCm,
      cyclesSpanned,
      measuredSpeed,
      trueSpeed,
      errorPct,
      status: 'exact',
      feedback: state.mediumId === 'mystery' && !state.mysteryRevealed
        ? 'Crisp 1λ measurement locked! Click Reveal to check your result.'
        : `Nailed it! Within ${errorPct.toFixed(1)}% of true speed (${trueSpeed.toFixed(1)} m/s).`,
    };
  }

  if (errorPct <= 5.0) {
    return {
      hasBothPins: true,
      deltaXCm,
      cyclesSpanned,
      measuredSpeed,
      trueSpeed,
      errorPct,
      status: 'close',
      feedback: state.mediumId === 'mystery' && !state.mysteryRevealed
        ? 'Measurement locked! Fine-tune alignment or click Reveal.'
        : `Very close! Within ${errorPct.toFixed(1)}% of ${trueSpeed.toFixed(1)} m/s.`,
    };
  }

  return {
    hasBothPins: true,
    deltaXCm,
    cyclesSpanned,
    measuredSpeed,
    trueSpeed,
    errorPct,
    status: 'off',
    feedback: 'Peaks weren’t fully aligned at both pins — watch the phase ring hit 0° / 360°.',
  };
}
