import './style.css';
import {
  SimState,
  MEDIUMS,
  MYSTERY_CANDIDATES,
  createInitialState,
  getActiveMedium,
  getPeriodMs,
  getRailMaxCm,
  getTravelTimeMs,
  getWavelengthCm,
  getWrappedPhaseDeg,
  isInPhase,
  resetXraySweeps,
  stepSimulation,
  analyzeMeasurement,
} from './physics.ts';
import { ToneGenerator } from './audio.ts';
import { SoundFieldCanvas } from './soundFieldCanvas.ts';
import { ScopeCanvas } from './scopeCanvas.ts';
import { buildGuideModalHtml } from './guideModal.ts';

interface TourStepDef {
  title: string;
  body: string;
  actionLabel: string;
  enter: () => void;
  action: () => void;
}

const state: SimState = createInitialState();
const tone = new ToneGenerator();
let tourActive = false;

const app = document.getElementById('app')!;
app.innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M2 12 C 5 4, 8 4, 11 12 C 14 20, 17 20, 20 12" stroke="#38e8ff" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M4 12 C 7 5, 10 5, 13 12 C 16 19, 19 19, 22 12" stroke="#ffb020" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>
          </svg>
        </div>
        <div>
          <div class="brand-title">Speed of Sound</div>
          <div class="brand-sub">Dual-Channel Oscilloscope &amp; Wave Lab</div>
        </div>
      </div>

      <nav class="mode-tabs" aria-label="Simulation mode">
        <button class="mode-tab active" data-mode="live">Live Scope</button>
        <button class="mode-tab" data-mode="xray"><span class="pulse-dot"></span>Trigger X-Ray</button>
        <button class="mode-tab" data-mode="tour">Guided Tour</button>
      </nav>

      <div class="topbar-actions">
        <button class="pill-btn" id="audio-btn" title="Listen to the live sine wave">
          <span id="audio-icon">🔇</span>
          <span id="audio-label">Tone Off</span>
        </button>
        <button class="pill-btn" id="guide-open-btn" title="Step-by-step DIY electronics guide">
          📘 Build It IRL
        </button>
      </div>
    </header>

    <section class="tour-banner" id="tour-banner" aria-live="polite">
      <div class="tour-content">
        <span class="tour-step-badge" id="tour-badge">STEP 1 / 4</span>
        <div class="tour-text">
          <h3 id="tour-title"></h3>
          <p id="tour-body"></p>
        </div>
      </div>
      <div class="tour-controls">
        <button class="tour-action-btn" id="tour-action-btn"></button>
        <button class="pill-btn" id="tour-prev-btn">← Prev</button>
        <button class="pill-btn" id="tour-next-btn">Next →</button>
      </div>
    </section>

    <section class="xray-strip" id="xray-strip">
      <div class="xray-explainer" id="xray-explainer">
        <strong>Trigger X-Ray (~280× Slow-Mo):</strong> Watch the cyan <strong>CH1</strong> dot cross <strong>0 V going up (↗)</strong> on the left. That crossing fires the beam sweep so every CH1 trace paints directly over the last one — making it appear frozen!
      </div>
      <div class="xray-controls">
        <button class="chip" id="xray-pause-btn">⏸ Pause</button>
        <button class="chip" data-xray-speed="0.5">0.5×</button>
        <button class="chip active-mint" data-xray-speed="1">1×</button>
        <button class="chip" data-xray-speed="2">2×</button>
        <button class="chip" id="xray-clear-btn">Clear Ghosts</button>
      </div>
    </section>

    <section class="stage-card">
      <div class="stage-header">
        <span>Space View · Acoustic Wave &amp; Measurement Rail</span>
        <div class="stage-header-right">
          <span class="stage-tag-cyan">Speaker: x = 0 cm</span>
          <span class="stage-tag-amber" id="hdr-mic-readout">Mic: x = 39.0 cm</span>
          <span class="stage-tag-mint" id="hdr-delay-readout">Δt = 1.14 ms</span>
        </div>
      </div>
      <canvas id="sound-field-canvas"></canvas>
    </section>

    <section class="stage-card">
      <div class="stage-header">
        <span>Time View · Dual-Channel Phosphor Oscilloscope</span>
        <div class="stage-header-right">
          <span id="hdr-scope-mode" class="stage-tag-cyan">Real-Time Sweep</span>
          <span id="hdr-lambda-hint" style="color: var(--muted)"></span>
        </div>
      </div>
      <canvas id="scope-canvas"></canvas>
    </section>

    <section class="deck-grid">
      <!-- Card 1: Wave & Medium -->
      <div class="deck-card">
        <div class="deck-title">
          <span>1. Sound Wave &amp; Medium</span>
          <span class="mono-readout" id="period-readout">T = 2.27 ms</span>
        </div>

        <div>
          <div class="freq-row">
            <span class="freq-big" id="freq-readout">440 Hz</span>
            <span class="freq-sub" id="true-speed-chip">Air · 343.0 m/s</span>
          </div>
          <input type="range" id="freq-slider" min="250" max="1200" step="5" value="440" aria-label="Frequency in Hertz" />
        </div>

        <div class="chip-row" id="freq-presets">
          <button class="chip active" data-freq="440">440 Hz (A4)</button>
          <button class="chip" data-freq="660">660 Hz</button>
          <button class="chip" data-freq="880">880 Hz</button>
          <button class="chip" data-freq="1000">1000 Hz</button>
        </div>

        <div class="control-group">
          <span class="control-label">Medium</span>
          <div class="chip-row" id="medium-chips">
            ${MEDIUMS.map(
              (m) =>
                `<button class="chip ${m.id === state.mediumId ? 'active' : ''}" data-medium="${m.id}">${m.shortLabel}</button>`
            ).join('')}
          </div>
          <div class="medium-desc" id="medium-desc"></div>
        </div>
      </div>

      <!-- Card 2: Oscilloscope Controls -->
      <div class="deck-card">
        <div class="deck-title">
          <span>2. Oscilloscope Trigger &amp; Display</span>
          <span class="mono-readout" id="scope-timebase-lbl">0.5 ms/div</span>
        </div>

        <button class="trigger-switch" id="trigger-switch" aria-pressed="true">
          <div class="trigger-led-group">
            <span class="trigger-led"></span>
            <div>
              <div class="trigger-main-label" id="trigger-main-label">Trigger: CH1 Rising Edge (↗)</div>
              <div class="trigger-sub-label" id="trigger-sub-label">CH1 is frozen in place · CH2 shifts with mic</div>
            </div>
          </div>
          <span class="trigger-pill-state" id="trigger-pill-state">LOCKED</span>
        </button>

        <div class="control-group">
          <span class="control-label">Horizontal Timebase</span>
          <div class="chip-row" id="timebase-chips">
            <button class="chip" data-tb="0.2">0.2 ms/div</button>
            <button class="chip active" data-tb="0.5">0.5 ms/div</button>
            <button class="chip" data-tb="1">1.0 ms/div</button>
            <button class="chip" data-tb="2">2.0 ms/div</button>
          </div>
        </div>

        <div class="control-group">
          <span class="control-label">Visual Overlays</span>
          <div class="toggle-checks">
            <label class="check-pill"><input type="checkbox" id="chk-particles" checked /> Air Particles</label>
            <label class="check-pill"><input type="checkbox" id="chk-wave" checked /> Pressure Curve</label>
            <label class="check-pill"><input type="checkbox" id="chk-deltat" checked /> Δt Peak Markers</label>
          </div>
        </div>
      </div>

      <!-- Card 3: Wavelength Measurement & v = fλ -->
      <div class="deck-card">
        <div class="deck-title">
          <span>3. Measure <span style="text-transform:none">λ</span> &amp; Speed (<span style="text-transform:none">v = fλ</span>)</span>
          <span class="mono-readout" id="phase-status-text">Δφ = 180°</span>
        </div>

        <div class="measure-top">
          <div class="phase-dial-wrap" title="Phase difference between CH1 (cyan) and CH2 (amber)">
            <svg class="phase-dial-svg" viewBox="0 0 66 66">
              <circle cx="33" cy="33" r="28" fill="#060c14" stroke="#1f2e42" stroke-width="2" />
              <!-- Arc representing phase angle -->
              <path id="phase-arc" d="" fill="none" stroke="#ffb020" stroke-width="3.5" stroke-linecap="round" />
              <!-- Fixed CH1 reference hand at 12 o'clock -->
              <line x1="33" y1="33" x2="33" y2="9" stroke="#38e8ff" stroke-width="2.2" stroke-linecap="round" />
              <circle cx="33" cy="9" r="2.6" fill="#38e8ff" />
              <!-- Rotating CH2 hand -->
              <line id="phase-hand" x1="33" y1="33" x2="33" y2="57" stroke="#ffb020" stroke-width="2.2" stroke-linecap="round" />
              <circle id="phase-dot" cx="33" cy="57" r="3" fill="#ffb020" />
              <circle cx="33" cy="33" r="2.5" fill="#cbd5e1" />
            </svg>
          </div>

          <div class="measure-actions">
            <div class="pin-btn-row">
              <button class="pin-btn" id="pin1-btn">1. Pin Start (x₁)</button>
              <button class="pin-btn" id="pin2-btn" disabled>2. Pin End (x₂)</button>
              <button class="pin-btn reset-btn" id="pins-reset-btn" title="Clear pins">↺</button>
            </div>
            <div class="pin-btn-row" id="mystery-row" style="display: none;">
              <button class="pin-btn reveal-btn" id="reveal-btn">Reveal Mystery Gas</button>
              <button class="pin-btn" id="new-mystery-btn">New Gas 🎲</button>
            </div>
          </div>
        </div>

        <div class="formula-box">
          <div class="formula-eq">
            <span>
              <span class="formula-lhs">v = f × λ =</span>
              <span class="formula-val-f" id="eq-f">440 Hz</span>
              <span>×</span>
              <span class="formula-val-l" id="eq-l">— m</span>
            </span>
            <span class="formula-val-v" id="eq-v">— m/s</span>
          </div>
          <div class="formula-feedback" id="formula-feedback">
            Align CH1 &amp; CH2 peaks, then pin Start (x₁).
          </div>
        </div>
      </div>
    </section>
  </div>
  ${buildGuideModalHtml()}
`;

// DOM references
const soundCanvasEl = document.getElementById('sound-field-canvas') as HTMLCanvasElement;
const scopeCanvasEl = document.getElementById('scope-canvas') as HTMLCanvasElement;

const modeTabEls = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-tab'));
const audioBtn = document.getElementById('audio-btn') as HTMLButtonElement;
const audioIcon = document.getElementById('audio-icon')!;
const audioLabel = document.getElementById('audio-label')!;

const tourBanner = document.getElementById('tour-banner')!;
const tourBadge = document.getElementById('tour-badge')!;
const tourTitle = document.getElementById('tour-title')!;
const tourBody = document.getElementById('tour-body')!;
const tourActionBtn = document.getElementById('tour-action-btn') as HTMLButtonElement;
const tourPrevBtn = document.getElementById('tour-prev-btn') as HTMLButtonElement;
const tourNextBtn = document.getElementById('tour-next-btn') as HTMLButtonElement;

const xrayStrip = document.getElementById('xray-strip')!;
const xrayPauseBtn = document.getElementById('xray-pause-btn') as HTMLButtonElement;
const xraySpeedBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-xray-speed]'));
const xrayClearBtn = document.getElementById('xray-clear-btn') as HTMLButtonElement;

const hdrMicReadout = document.getElementById('hdr-mic-readout')!;
const hdrDelayReadout = document.getElementById('hdr-delay-readout')!;
const hdrScopeMode = document.getElementById('hdr-scope-mode')!;
const hdrLambdaHint = document.getElementById('hdr-lambda-hint')!;

const freqSlider = document.getElementById('freq-slider') as HTMLInputElement;
const freqReadout = document.getElementById('freq-readout')!;
const periodReadout = document.getElementById('period-readout')!;
const trueSpeedChip = document.getElementById('true-speed-chip')!;
const freqPresetBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-freq]'));
const mediumBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-medium]'));
const mediumDesc = document.getElementById('medium-desc')!;

const triggerSwitch = document.getElementById('trigger-switch') as HTMLButtonElement;
const triggerMainLabel = document.getElementById('trigger-main-label')!;
const triggerSubLabel = document.getElementById('trigger-sub-label')!;
const triggerPillState = document.getElementById('trigger-pill-state')!;
const scopeTimebaseLbl = document.getElementById('scope-timebase-lbl')!;
const timebaseBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tb]'));

const chkParticles = document.getElementById('chk-particles') as HTMLInputElement;
const chkWave = document.getElementById('chk-wave') as HTMLInputElement;
const chkDeltaT = document.getElementById('chk-deltat') as HTMLInputElement;

const phaseStatusText = document.getElementById('phase-status-text')!;
const phaseArc = document.getElementById('phase-arc') as unknown as SVGPathElement;
const phaseHand = document.getElementById('phase-hand') as unknown as SVGLineElement;
const phaseDot = document.getElementById('phase-dot') as unknown as SVGCircleElement;

const pin1Btn = document.getElementById('pin1-btn') as HTMLButtonElement;
const pin2Btn = document.getElementById('pin2-btn') as HTMLButtonElement;
const pinsResetBtn = document.getElementById('pins-reset-btn') as HTMLButtonElement;
const mysteryRow = document.getElementById('mystery-row')!;
const revealBtn = document.getElementById('reveal-btn') as HTMLButtonElement;
const newMysteryBtn = document.getElementById('new-mystery-btn') as HTMLButtonElement;

const eqF = document.getElementById('eq-f')!;
const eqL = document.getElementById('eq-l')!;
const eqV = document.getElementById('eq-v')!;
const formulaFeedback = document.getElementById('formula-feedback')!;

const guideModal = document.getElementById('guide-modal')!;
const guideOpenBtn = document.getElementById('guide-open-btn')!;
const guideCloseBtn = document.getElementById('guide-close-btn')!;

// Helper functions
function setMicCm(cm: number): void {
  const maxCm = getRailMaxCm(state);
  state.micCm = Math.max(0, Math.min(maxCm, Math.round(cm * 10) / 10));
  syncUI();
}

function setFrequency(hz: number): void {
  state.frequency = Math.max(250, Math.min(1200, Math.round(hz)));
  freqSlider.value = String(state.frequency);
  tone.setFrequency(state.frequency);
  if (state.mode === 'xray') resetXraySweeps(state);
  syncUI();
}

function setMode(target: 'live' | 'xray' | 'tour'): void {
  if (target === 'tour') {
    tourActive = true;
    enterTourStep(state.tourStep);
    return;
  }
  tourActive = false;
  state.mode = target;
  if (target === 'xray') {
    state.xrayPaused = false;
    resetXraySweeps(state);
  }
  syncUI();
}

function setTrigger(enabled: boolean): void {
  state.triggerEnabled = enabled;
  if (state.mode === 'xray') {
    resetXraySweeps(state);
  }
  syncUI();
}

function snapMicToNearestPeak(offsetCycles = 0): void {
  const lambda = getWavelengthCm(state);
  const maxCm = getRailMaxCm(state);
  const currentCycles = Math.round(state.micCm / lambda);
  const target = Math.max(0, Math.min(maxCm, (currentCycles + offsetCycles) * lambda));
  setMicCm(target);
}

// Guided Tour Steps
const TOUR_STEPS: TourStepDef[] = [
  {
    title: '1. Sound Takes Time to Travel Through Air',
    body: 'The cyan dot on the speaker vibrates right now at 440 Hz. Those air compressions travel rightward at 343 m/s, hitting the microphone slightly later — so the amber dot pulses out of sync with the cyan dot!',
    actionLabel: 'Slide Mic to 1/2 λ',
    enter: () => {
      state.mode = 'live';
      state.triggerEnabled = true;
      state.mediumId = 'air-20';
      setFrequency(440);
      setMicCm(39.0);
    },
    action: () => {
      setMicCm(Math.round((getWavelengthCm(state) * 0.5) * 10) / 10);
    },
  },
  {
    title: '2. Why Is CH1 Frozen in Time? (The Secret of Triggering)',
    body: 'We slowed time by ~280×! Watch the cyan CH1 dot on the left cross 0 V going UP (↗). Each crossing fires the beam sweep, so every new CH1 trace lands directly on top of the last one. Try flipping Trigger OFF to prove it!',
    actionLabel: 'Toggle Trigger OFF / ON',
    enter: () => {
      state.mode = 'xray';
      state.xrayPaused = false;
      state.xraySpeed = 1;
      state.triggerEnabled = true;
      resetXraySweeps(state);
      syncUI();
    },
    action: () => {
      setTrigger(!state.triggerEnabled);
    },
  },
  {
    title: '3. Why Does CH2 Move When You Drag the Microphone?',
    body: 'CH2 is drawn on the exact same sweep clock that CH1 triggered! Watch the green TRIGGER WAVEFRONT travel across the air. Moving the mic farther away increases travel time Δt = x/v, shifting CH2 smoothly to the right.',
    actionLabel: 'Move Mic Farther (+25 cm)',
    enter: () => {
      state.mode = 'xray';
      state.xrayPaused = false;
      state.triggerEnabled = true;
      setMicCm(24.0);
      resetXraySweeps(state);
      syncUI();
    },
    action: () => {
      const next = state.micCm + 25 > 130 ? 20 : state.micCm + 25;
      setMicCm(next);
    },
  },
  {
    title: '4. Measure Wavelength (λ) and Compute v = f × λ',
    body: 'Switch back to real time! Align the CH1 and CH2 peaks, click "Pin Start (x₁)", drag the mic right until CH2 shifts one full cycle (360°) and aligns again, then click "Pin End (x₂)". Multiply f × λ to discover the speed of sound!',
    actionLabel: 'Auto-Align x₁ & Pin It',
    enter: () => {
      state.mode = 'live';
      state.triggerEnabled = true;
      state.pin1Cm = null;
      state.pin2Cm = null;
      setMicCm(15.0);
      syncUI();
    },
    action: () => {
      snapMicToNearestPeak(0);
      state.pin1Cm = state.micCm;
      state.pin2Cm = null;
      syncUI();
    },
  },
];

function enterTourStep(idx: number): void {
  state.tourStep = Math.max(0, Math.min(TOUR_STEPS.length - 1, idx));
  TOUR_STEPS[state.tourStep].enter();
  syncUI();
}

function updatePhaseDial(): void {
  const deg = getWrappedPhaseDeg(state);
  const aligned = isInPhase(state);
  const rad = ((deg - 90) * Math.PI) / 180;
  const r = 24;
  const cx = 33;
  const cy = 33;
  const x2 = cx + r * Math.cos(rad);
  const y2 = cy + r * Math.sin(rad);

  const color = aligned ? '#34f5a0' : '#ffb020';
  phaseHand.setAttribute('x2', x2.toFixed(1));
  phaseHand.setAttribute('y2', y2.toFixed(1));
  phaseHand.setAttribute('stroke', color);
  phaseDot.setAttribute('cx', x2.toFixed(1));
  phaseDot.setAttribute('cy', y2.toFixed(1));
  phaseDot.setAttribute('fill', color);

  // Arc from 12 o'clock clockwise to deg
  if (deg < 2 || deg > 358) {
    phaseArc.setAttribute('d', '');
  } else {
    const arcR = 28;
    const ax = cx + arcR * Math.cos(rad);
    const ay = cy + arcR * Math.sin(rad);
    const largeArc = deg > 180 ? 1 : 0;
    phaseArc.setAttribute('d', `M ${cx} ${cy - arcR} A ${arcR} ${arcR} 0 ${largeArc} 1 ${ax.toFixed(1)} ${ay.toFixed(1)}`);
    phaseArc.setAttribute('stroke', aligned ? '#34f5a0' : '#ffb020');
  }

  phaseStatusText.textContent = aligned ? 'IN PHASE ✓ (0°)' : `Δφ = ${Math.round(deg)}°`;
  phaseStatusText.style.color = aligned ? 'var(--mint)' : 'var(--ch2)';
}

function syncUI(): void {
  const medium = getActiveMedium(state);
  const lambdaCm = getWavelengthCm(state);
  const periodMs = getPeriodMs(state);
  const travelMs = getTravelTimeMs(state);

  // Mode tabs
  modeTabEls.forEach((btn) => {
    const m = btn.dataset.mode;
    const isActive = tourActive ? m === 'tour' : m === state.mode;
    btn.classList.toggle('active', isActive);
  });

  // Guided Tour banner
  tourBanner.classList.toggle('visible', tourActive);
  if (tourActive) {
    const step = TOUR_STEPS[state.tourStep];
    tourBadge.textContent = `STEP ${state.tourStep + 1} / ${TOUR_STEPS.length}`;
    tourTitle.textContent = step.title;
    tourBody.textContent = step.body;
    tourActionBtn.textContent = step.actionLabel;
    tourPrevBtn.disabled = state.tourStep === 0;
    tourNextBtn.textContent = state.tourStep === TOUR_STEPS.length - 1 ? 'Finish Tour ✓' : 'Next →';
  }

  // X-Ray strip
  xrayStrip.classList.toggle('visible', state.mode === 'xray');
  xrayPauseBtn.textContent = state.xrayPaused ? '▶ Resume' : '⏸ Pause';
  xrayPauseBtn.classList.toggle('active-mint', state.xrayPaused);
  xraySpeedBtns.forEach((btn) => {
    btn.classList.toggle('active-mint', Number(btn.dataset.xraySpeed) === state.xraySpeed);
  });

  // Stage headers
  hdrMicReadout.textContent = `Mic: x = ${state.micCm.toFixed(1)} cm`;
  hdrDelayReadout.textContent = `Δt = ${travelMs.toFixed(2)} ms`;
  hdrScopeMode.textContent =
    state.mode === 'xray' ? 'Slow-Mo Electron Beam X-Ray' : 'Real-Time Dual-Channel CRT';
  hdrScopeMode.className = state.mode === 'xray' ? 'stage-tag-mint' : 'stage-tag-cyan';

  const isHiddenMystery = state.mediumId === 'mystery' && !state.mysteryRevealed;
  hdrLambdaHint.textContent = isHiddenMystery ? 'λ = ? (Measure with pins!)' : `True λ = ${lambdaCm.toFixed(1)} cm`;

  // Card 1: Wave & Medium
  freqReadout.textContent = `${state.frequency} Hz`;
  periodReadout.textContent = `T = ${periodMs.toFixed(2)} ms`;
  trueSpeedChip.textContent = isHiddenMystery
    ? 'Mystery · ? m/s'
    : `${medium.shortLabel} · ${medium.speed.toFixed(1)} m/s`;
  mediumDesc.textContent =
    state.mediumId === 'helium' && state.frequency < 500
      ? `${medium.description} Tip: try 880 Hz to fit multiple cycles on the rail!`
      : medium.description;

  freqPresetBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.freq) === state.frequency);
  });
  mediumBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.medium === state.mediumId);
  });

  // Card 2: Scope Controls
  triggerSwitch.classList.toggle('off', !state.triggerEnabled);
  triggerSwitch.setAttribute('aria-pressed', String(state.triggerEnabled));
  triggerMainLabel.textContent = state.triggerEnabled
    ? 'Trigger: CH1 Rising Edge (↗)'
    : 'Trigger: OFF (Free-Run Sweep)';
  triggerSubLabel.textContent = state.triggerEnabled
    ? 'Every sweep locks on CH1 = 0 V ↗ · CH1 freezes!'
    : 'Sweeps start at random phases · CH1 rolls & smears!';
  triggerPillState.textContent = state.triggerEnabled ? 'LOCKED' : 'FREE-RUN';

  scopeTimebaseLbl.textContent = `${state.timebaseMsPerDiv} ms/div`;
  timebaseBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.tb) === state.timebaseMsPerDiv);
  });

  // Audio button
  audioBtn.classList.toggle('audio-on', state.soundEnabled);
  audioIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
  audioLabel.textContent = state.soundEnabled ? `${state.frequency} Hz` : 'Tone Off';

  // Card 3: Measurement & Formula
  updatePhaseDial();
  pin1Btn.textContent =
    state.pin1Cm !== null ? `x₁ = ${state.pin1Cm.toFixed(1)} cm` : '1. Pin Start (x₁)';
  pin1Btn.classList.toggle('pinned', state.pin1Cm !== null);

  pin2Btn.disabled = state.pin1Cm === null;
  pin2Btn.textContent =
    state.pin2Cm !== null ? `x₂ = ${state.pin2Cm.toFixed(1)} cm` : '2. Pin End (x₂)';
  pin2Btn.classList.toggle('pinned', state.pin2Cm !== null);

  mysteryRow.style.display = state.mediumId === 'mystery' ? 'flex' : 'none';
  revealBtn.disabled = state.mysteryRevealed || state.pin2Cm === null;
  revealBtn.textContent = state.mysteryRevealed ? 'Revealed ✓' : 'Reveal Mystery Gas';

  const analysis = analyzeMeasurement(state);
  eqF.textContent = `${state.frequency} Hz`;
  if (state.pin1Cm !== null) {
    const lambdaMeters = analysis.deltaXCm / 100;
    eqL.textContent = `${lambdaMeters.toFixed(3)} m`;
    eqV.textContent = `${analysis.measuredSpeed.toFixed(1)} m/s`;
  } else {
    eqL.textContent = '— m';
    eqV.textContent = '— m/s';
  }

  formulaFeedback.textContent = analysis.feedback;
  formulaFeedback.className = 'formula-feedback';
  if (analysis.status === 'exact') formulaFeedback.classList.add('exact');
  else if (analysis.status === 'close') formulaFeedback.classList.add('close');
  else if (analysis.status === 'half-cycle' || analysis.status === 'multi-cycle' || analysis.status === 'off') {
    formulaFeedback.classList.add('warn');
  }
}

// Wire events
modeTabEls.forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.mode as 'live' | 'xray' | 'tour';
    setMode(m);
  });
});

audioBtn.addEventListener('click', () => {
  state.soundEnabled = !state.soundEnabled;
  tone.setFrequency(state.frequency);
  tone.setEnabled(state.soundEnabled);
  syncUI();
});

tourPrevBtn.addEventListener('click', () => {
  if (state.tourStep > 0) enterTourStep(state.tourStep - 1);
});

tourNextBtn.addEventListener('click', () => {
  if (state.tourStep < TOUR_STEPS.length - 1) {
    enterTourStep(state.tourStep + 1);
  } else {
    tourActive = false;
    syncUI();
  }
});

tourActionBtn.addEventListener('click', () => {
  TOUR_STEPS[state.tourStep].action();
});

xrayPauseBtn.addEventListener('click', () => {
  state.xrayPaused = !state.xrayPaused;
  syncUI();
});

xraySpeedBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.xraySpeed = Number(btn.dataset.xraySpeed);
    syncUI();
  });
});

xrayClearBtn.addEventListener('click', () => {
  resetXraySweeps(state);
});

freqSlider.addEventListener('input', () => {
  setFrequency(Number(freqSlider.value));
});

freqPresetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    setFrequency(Number(btn.dataset.freq));
  });
});

mediumBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.medium!;
    state.mediumId = id;
    state.pin1Cm = null;
    state.pin2Cm = null;
    if (id === 'mystery') {
      state.mysteryRevealed = false;
      state.mysteryIndex = (state.mysteryIndex + 1) % MYSTERY_CANDIDATES.length;
    }
    const maxCm = getRailMaxCm(state);
    if (state.micCm > maxCm) state.micCm = maxCm * 0.5;
    if (state.mode === 'xray') resetXraySweeps(state);
    syncUI();
  });
});

triggerSwitch.addEventListener('click', () => {
  setTrigger(!state.triggerEnabled);
});

timebaseBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.timebaseMsPerDiv = Number(btn.dataset.tb);
    if (state.mode === 'xray') resetXraySweeps(state);
    syncUI();
  });
});

chkParticles.addEventListener('change', () => {
  state.showParticles = chkParticles.checked;
});
chkWave.addEventListener('change', () => {
  state.showPressureWave = chkWave.checked;
});
chkDeltaT.addEventListener('change', () => {
  state.showDeltaT = chkDeltaT.checked;
});

pin1Btn.addEventListener('click', () => {
  state.pin1Cm = state.micCm;
  state.pin2Cm = null;
  syncUI();
});

pin2Btn.addEventListener('click', () => {
  if (state.pin1Cm === null) return;
  state.pin2Cm = state.micCm;
  syncUI();
});

pinsResetBtn.addEventListener('click', () => {
  state.pin1Cm = null;
  state.pin2Cm = null;
  syncUI();
});

revealBtn.addEventListener('click', () => {
  state.mysteryRevealed = true;
  syncUI();
});

newMysteryBtn.addEventListener('click', () => {
  state.mysteryIndex = (state.mysteryIndex + 1) % MYSTERY_CANDIDATES.length;
  state.mysteryRevealed = false;
  state.pin1Cm = null;
  state.pin2Cm = null;
  if (state.mode === 'xray') resetXraySweeps(state);
  syncUI();
});

// Guide modal
function setGuideOpen(open: boolean): void {
  guideModal.classList.toggle('open', open);
  guideModal.setAttribute('aria-hidden', String(!open));
}
guideOpenBtn.addEventListener('click', () => setGuideOpen(true));
guideCloseBtn.addEventListener('click', () => setGuideOpen(false));
guideModal.addEventListener('click', (e) => {
  if (e.target === guideModal) setGuideOpen(false);
});

// Keyboard ergonomics: fine-tune mic with Left/Right arrows, Space to pause X-Ray, Escape to close modal
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && guideModal.classList.contains('open')) {
    setGuideOpen(false);
    return;
  }
  if (document.activeElement?.tagName === 'INPUT') return;

  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    setMicCm(state.micCm - (e.shiftKey ? 1.0 : 0.1));
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    setMicCm(state.micCm + (e.shiftKey ? 1.0 : 0.1));
  } else if (e.key === ' ' && state.mode === 'xray') {
    e.preventDefault();
    state.xrayPaused = !state.xrayPaused;
    syncUI();
  }
});

// Initialize canvases and animation loop
const soundField = new SoundFieldCanvas(soundCanvasEl, (cm) => setMicCm(cm));
const scope = new ScopeCanvas(scopeCanvasEl);

syncUI();

let lastTs = performance.now();
function frame(now: number): void {
  const dt = (now - lastTs) / 1000;
  lastTs = now;

  stepSimulation(state, dt);
  soundField.render(state);
  scope.render(state);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
