import {
  SimState,
  getSpeedOfSound,
  getRailMaxCm,
  getMicAmplitude,
  getPeriodMs,
  getTravelTimeMs,
  getWrappedPhaseDeg,
  isInPhase,
} from './physics.ts';

export class ScopeCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
  }

  public render(state: SimState): void {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));

    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Outer instrument housing
    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, w, h);

    if (state.mode === 'xray') {
      this.renderXrayMode(ctx, state, w, h);
    } else {
      this.renderLiveMode(ctx, state, w, h);
    }

    ctx.restore();
  }

  private renderLiveMode(ctx: CanvasRenderingContext2D, state: SimState, w: number, h: number): void {
    const padX = 16;
    const padTop = 30;
    const padBot = 26;
    const scrX = padX;
    const scrY = padTop;
    const scrW = w - padX * 2;
    const scrH = h - padTop - padBot;

    this.drawCrtScreenFrame(ctx, scrX, scrY, scrW, scrH, state, false);

    const centerY = scrY + scrH / 2;
    const ampY = scrH * 0.34;
    const windowMs = state.timebaseMsPerDiv * 10;
    const windowSec = windowMs / 1000;
    const speedMs = getSpeedOfSound(state);
    const railMaxCm = getRailMaxCm(state);
    const micAmp = getMicAmplitude(state.micCm, railMaxCm);
    const delaySec = (state.micCm / 100) / speedMs;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(scrX + 1, scrY + 1, scrW - 2, scrH - 2, 7);
    ctx.clip();

    if (state.triggerEnabled) {
      // Triggered: CH1 starts cleanly at 0V rising at t = 0 (u = 0)
      this.drawSineTrace(
        ctx,
        scrX,
        scrW,
        centerY,
        ampY,
        (t) => Math.sin(2 * Math.PI * state.frequency * t),
        windowSec,
        '#38e8ff',
        1.0
      );

      this.drawSineTrace(
        ctx,
        scrX,
        scrW,
        centerY,
        ampY,
        (t) => micAmp * Math.sin(2 * Math.PI * state.frequency * (t - delaySec)),
        windowSec,
        '#ffb020',
        1.0
      );

      // Rising-edge trigger lock dot at t = 0, V = 0
      this.drawTriggerLockMarker(ctx, scrX, centerY, 0.35);

      // Peak-alignment & Δt delay overlay
      if (state.showDeltaT) {
        this.drawDeltaTOverlay(ctx, state, scrX, scrY, scrW, scrH, centerY, ampY, windowMs, micAmp);
      }
    } else {
      // Free-run: multiple unsynchronized phosphor trails rolling across the screen!
      const ghostOffsets = [0, 0.9, 1.85, 2.75, 3.8];
      ghostOffsets.forEach((off, idx) => {
        const phase = state.freeRunPhaseOffset + off;
        const alpha = idx === 0 ? 0.92 : 0.24 / idx;
        this.drawSineTrace(
          ctx,
          scrX,
          scrW,
          centerY,
          ampY,
          (t) => Math.sin(2 * Math.PI * state.frequency * t + phase),
          windowSec,
          '#38e8ff',
          alpha
        );
        this.drawSineTrace(
          ctx,
          scrX,
          scrW,
          centerY,
          ampY,
          (t) => micAmp * Math.sin(2 * Math.PI * state.frequency * (t - delaySec) + phase),
          windowSec,
          '#ffb020',
          alpha
        );
      });

      // Warning pill explaining why it's smearing
      this.drawCrtBanner(
        ctx,
        scrX + scrW / 2,
        scrY + 22,
        'FREE-RUN (NO TRIGGER) · SWEEPS START AT RANDOM PHASES — CH1 CANNOT LOCK!',
        '#ff6b6b',
        'rgba(60, 14, 18, 0.88)'
      );
    }

    ctx.restore();
    this.drawScopeFooterAxis(ctx, scrX, scrY + scrH, scrW, state);
  }

  private renderXrayMode(ctx: CanvasRenderingContext2D, state: SimState, w: number, h: number): void {
    const padX = 14;
    const padTop = 30;
    const padBot = 26;
    const gap = 14;

    const inputW = Math.max(150, Math.min(210, Math.floor(w * 0.21)));
    const inX = padX;
    const scrX = inX + inputW + gap;
    const scrW = w - scrX - padX;
    const scrY = padTop;
    const scrH = h - padTop - padBot;
    const centerY = scrY + scrH / 2;
    const ampY = scrH * 0.34;

    // 1. Left Panel: Live Incoming Signals & Trigger Comparator
    this.drawLiveInputsPanel(ctx, state, inX, scrY, inputW, scrH, centerY, ampY);

    // 2. Right Panel: CRT Sweep Screen
    this.drawCrtScreenFrame(ctx, scrX, scrY, scrW, scrH, state, true);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(scrX + 1, scrY + 1, scrW - 2, scrH - 2, 7);
    ctx.clip();

    // Draw fading phosphor ghosts from previous sweeps
    for (let i = state.ghostSweeps.length - 1; i >= 0; i--) {
      const ghost = state.ghostSweeps[i];
      const alpha = Math.max(0.06, 0.42 - i * 0.085);
      this.drawSampledTrace(ctx, scrX, scrW, centerY, ampY, ghost.samples, 'ch1', '#38e8ff', alpha, false);
      this.drawSampledTrace(ctx, scrX, scrW, centerY, ampY, ghost.samples, 'ch2', '#ffb020', alpha, false);
    }

    // Draw active sweeping beam trace
    if (state.activeSweep.length > 0) {
      this.drawSampledTrace(ctx, scrX, scrW, centerY, ampY, state.activeSweep, 'ch1', '#38e8ff', 1.0, true);
      this.drawSampledTrace(ctx, scrX, scrW, centerY, ampY, state.activeSweep, 'ch2', '#ffb020', 1.0, true);

      // Glowing vertical electron-beam sweep cursor
      const tip = state.activeSweep[state.activeSweep.length - 1];
      const tipX = scrX + tip.u * scrW;
      const tipY1 = centerY - tip.ch1 * ampY;
      const tipY2 = centerY - tip.ch2 * ampY;

      const beamGrad = ctx.createLinearGradient(tipX - 24, 0, tipX + 4, 0);
      beamGrad.addColorStop(0, 'rgba(52, 245, 160, 0)');
      beamGrad.addColorStop(0.85, 'rgba(52, 245, 160, 0.14)');
      beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(tipX - 24, scrY, 28, scrH);

      ctx.strokeStyle = 'rgba(200, 255, 235, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tipX, scrY);
      ctx.lineTo(tipX, scrY + scrH);
      ctx.stroke();

      // White-hot phosphor writing dots at beam tip
      this.drawBeamDot(ctx, tipX, tipY1, '#38e8ff');
      this.drawBeamDot(ctx, tipX, tipY2, '#ffb020');
    }

    // Trigger lock indicator at left edge (t=0, V=0)
    if (state.triggerEnabled) {
      this.drawTriggerLockMarker(ctx, scrX, centerY, 0.35 + state.triggerFlash * 0.65);
    }

    // Status narrator banner inside CRT
    let statusText = '';
    let statusColor = '#34f5a0';
    let statusBg = 'rgba(6, 36, 26, 0.88)';
    if (!state.triggerEnabled) {
      statusText = 'FREE-RUN · NO TRIGGER SYNC — EVERY NEW CH1 SWEEP LANDS AT A DIFFERENT PHASE!';
      statusColor = '#ff7b7b';
      statusBg = 'rgba(58, 16, 20, 0.88)';
    } else if (state.sweepPhase === 'armed') {
      statusText = 'ARMED · WAITING FOR CH1 TO CROSS 0 V GOING UP (↗)...';
      statusColor = '#38e8ff';
      statusBg = 'rgba(8, 28, 42, 0.88)';
    } else if (state.sweepPhase === 'sweeping') {
      statusText = `SWEEPING BEAM (#${state.sweepCount}) · CH1 RETRACES IDENTICALLY · CH2 SHIFTED BY Δt = ${getTravelTimeMs(state).toFixed(2)} ms`;
      statusColor = '#34f5a0';
      statusBg = 'rgba(6, 36, 26, 0.88)';
    } else {
      statusText = 'RETRACE · RESETTING BEAM TO t = 0 FOR NEXT CH1 RISING EDGE';
      statusColor = '#94a3b8';
      statusBg = 'rgba(15, 23, 36, 0.88)';
    }
    this.drawCrtBanner(ctx, scrX + scrW / 2, scrY + 20, statusText, statusColor, statusBg);

    ctx.restore();

    // 3. Visual bridge connecting Live Input "NOW" dots to CRT beam!
    if (state.inputHistory.length > 0) {
      const latest = state.inputHistory[state.inputHistory.length - 1];
      const nowX = inX + inputW - 14;
      const nowY1 = centerY - latest.ch1 * ampY;
      const nowY2 = centerY - latest.ch2 * ampY;

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;

      if (state.activeSweep.length > 0) {
        const tip = state.activeSweep[state.activeSweep.length - 1];
        const tipX = scrX + tip.u * scrW;
        const tipY1 = centerY - tip.ch1 * ampY;
        const tipY2 = centerY - tip.ch2 * ampY;
        // Connect CH1 NOW -> beam tip
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.36)';
        ctx.beginPath();
        ctx.moveTo(nowX, nowY1);
        ctx.lineTo(tipX, tipY1);
        ctx.stroke();

        // Connect CH2 NOW -> beam tip
        ctx.strokeStyle = 'rgba(255, 176, 32, 0.36)';
        ctx.beginPath();
        ctx.moveTo(nowX, nowY2);
        ctx.lineTo(tipX, tipY2);
        ctx.stroke();
      }

      // Trigger flash bridge bolt across gap when trigger fires
      if (state.triggerFlash > 0.05 && state.triggerEnabled) {
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(52, 245, 160, ${state.triggerFlash.toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(nowX, centerY);
        ctx.lineTo(scrX + 4, centerY);
        ctx.stroke();
      }
      ctx.restore();
    }

    this.drawScopeFooterAxis(ctx, scrX, scrY + scrH, scrW, state);
  }

  private drawLiveInputsPanel(
    ctx: CanvasRenderingContext2D,
    state: SimState,
    x: number,
    y: number,
    w: number,
    h: number,
    centerY: number,
    ampY: number
  ): void {
    ctx.save();

    // Header label above panel
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText('LIVE SIGNALS (NOW)', x + 2, y - 10);

    // Panel body
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fillStyle = '#050b10';
    ctx.fill();
    ctx.strokeStyle = state.triggerFlash > 0.15 ? '#34f5a0' : '#1c2a3a';
    ctx.lineWidth = state.triggerFlash > 0.15 ? 1.8 : 1.2;
    ctx.stroke();

    ctx.save();
    ctx.clip();

    // Horizontal 0V trigger tripwire line
    ctx.strokeStyle = state.triggerEnabled
      ? state.triggerFlash > 0.1
        ? '#34f5a0'
        : 'rgba(52, 245, 160, 0.5)'
      : 'rgba(148, 163, 184, 0.22)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = state.triggerFlash > 0.1 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, centerY);
    ctx.lineTo(x + w, centerY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tripwire label
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = state.triggerEnabled ? '#34f5a0' : '#64748b';
    ctx.textAlign = 'left';
    ctx.fillText(state.triggerEnabled ? 'TRIG 0V ↗' : 'TRIG OFF', x + 7, centerY - 6);

    // "NOW" vertical sampler line on right edge of strip
    const nowX = x + w - 14;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(nowX, y + 6);
    ctx.lineTo(nowX, y + h - 6);
    ctx.stroke();

    // Rolling incoming wave ribbons (newest at nowX, older scrolling left)
    const hist = state.inputHistory;
    if (hist.length > 1) {
      const ribbonW = w - 22;
      const drawRibbon = (key: 'ch1' | 'ch2', color: string) => {
        ctx.beginPath();
        for (let i = 0; i < hist.length; i++) {
          const frac = i / Math.max(1, hist.length - 1);
          const px = nowX - (1 - frac) * ribbonW;
          const py = centerY - hist[i][key] * ampY;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      };
      drawRibbon('ch2', 'rgba(255, 176, 32, 0.72)');
      drawRibbon('ch1', 'rgba(56, 232, 255, 0.85)');

      // Live bouncing voltage dots at NOW
      const latest = hist[hist.length - 1];
      this.drawBeamDot(ctx, nowX, centerY - latest.ch2 * ampY, '#ffb020');
      this.drawBeamDot(ctx, nowX, centerY - latest.ch1 * ampY, '#38e8ff');

      // Trigger flash ring right at (nowX, centerY)
      if (state.triggerFlash > 0.05 && state.triggerEnabled) {
        const r = 6 + (1 - state.triggerFlash) * 24;
        ctx.strokeStyle = `rgba(52, 245, 160, ${state.triggerFlash.toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(nowX, centerY, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = `rgba(52, 245, 160, ${Math.min(1, state.triggerFlash * 1.4).toFixed(3)})`;
        ctx.textAlign = 'center';
        ctx.fillText('FIRE! ↗', x + w / 2, y + 20);
      }
    }

    ctx.restore(); // end clip

    // Footer hint under left strip
    ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.fillText('← past   now →', x + w / 2, y + h + 15);

    ctx.restore();
  }

  private drawCrtScreenFrame(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    state: SimState,
    isXray: boolean
  ): void {
    ctx.save();

    // Top instrument status strip above CRT bezel
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#38e8ff';
    ctx.fillText('● CH1 SPEAKER (REF)', x + 2, y - 10);

    const ch1W = ctx.measureText('● CH1 SPEAKER (REF)').width;
    ctx.fillStyle = '#ffb020';
    ctx.fillText('● CH2 MIC (DELAYED)', x + ch1W + 18, y - 10);

    ctx.textAlign = 'right';
    const trigLabel = state.triggerEnabled ? 'TRIG: CH1 0V ↗' : 'TRIG: FREE-RUN';
    ctx.fillStyle = state.triggerEnabled ? '#34f5a0' : '#ff6b6b';
    ctx.fillText(
      `${trigLabel}  ·  ${state.timebaseMsPerDiv} ms/div  ·  T = ${getPeriodMs(state).toFixed(2)} ms`,
      x + w - 2,
      y - 10
    );

    // CRT glass background with subtle phosphor radial glow
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    const crtGrad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.5,
      10,
      x + w * 0.5,
      y + h * 0.5,
      Math.max(w, h) * 0.72
    );
    crtGrad.addColorStop(0, '#071612');
    crtGrad.addColorStop(1, '#030a08');
    ctx.fillStyle = crtGrad;
    ctx.fill();

    // Calibrated 10 x 8 graticule grid
    ctx.save();
    ctx.clip();

    const cols = 10;
    const rows = 8;
    const colW = w / cols;
    const rowH = h / rows;

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.11)';
    ctx.lineWidth = 1;
    for (let c = 1; c < cols; c++) {
      const gx = x + c * colW;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const gy = y + r * rowH;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }

    // Center crosshairs with fine sub-ticks (authentic Tektronix feel)
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.24)';
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(x + w, cy);
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + h);
    ctx.stroke();

    // Minor subdivision ticks along horizontal center axis
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
    for (let i = 1; i < cols * 5; i++) {
      const tx = x + (i / (cols * 5)) * w;
      const tick = i % 5 === 0 ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(tx, cy - tick);
      ctx.lineTo(tx, cy + tick);
      ctx.stroke();
    }

    // Faint "t = 0 (TRIGGER)" vertical guide at left edge
    if (isXray || state.triggerEnabled) {
      ctx.strokeStyle = 'rgba(52, 245, 160, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x + 1, y);
      ctx.lineTo(x + 1, y + h);
      ctx.stroke();
    }

    ctx.restore(); // end clip

    // CRT outer bezel rim
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.strokeStyle = isInPhase(state) && state.triggerEnabled ? 'rgba(52, 245, 160, 0.55)' : '#1d332c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  private drawSineTrace(
    ctx: CanvasRenderingContext2D,
    scrX: number,
    scrW: number,
    centerY: number,
    ampY: number,
    fn: (tSec: number) => number,
    windowSec: number,
    color: string,
    alpha: number
  ): void {
    const steps = 360;
    const buildPath = () => {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = scrX + u * scrW;
        const py = centerY - fn(u * windowSec) * ampY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer phosphor bloom
    if (alpha > 0.5) {
      buildPath();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.22;
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    // Main phosphor trace
    buildPath();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = alpha > 0.5 ? 2.4 : 1.5;
    ctx.stroke();

    // Hot white core
    if (alpha > 0.7) {
      buildPath();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawSampledTrace(
    ctx: CanvasRenderingContext2D,
    scrX: number,
    scrW: number,
    centerY: number,
    ampY: number,
    samples: { u: number; ch1: number; ch2: number }[],
    key: 'ch1' | 'ch2',
    color: string,
    alpha: number,
    isActive: boolean
  ): void {
    if (samples.length < 2) return;
    const buildPath = () => {
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const px = scrX + samples[i].u * scrW;
        const py = centerY - samples[i][key] * ampY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (isActive) {
      buildPath();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    buildPath();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = isActive ? 2.4 : 1.5;
    ctx.stroke();

    if (isActive) {
      buildPath();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBeamDot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTriggerLockMarker(ctx: CanvasRenderingContext2D, x: number, y: number, intensity: number): void {
    ctx.save();
    ctx.fillStyle = `rgba(52, 245, 160, ${Math.min(1, intensity + 0.35).toFixed(3)})`;
    ctx.shadowColor = '#34f5a0';
    ctx.shadowBlur = 10 * intensity;
    ctx.beginPath();
    ctx.moveTo(x + 1, y);
    ctx.lineTo(x + 10, y - 5);
    ctx.lineTo(x + 10, y + 5);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#34f5a0';
    ctx.textAlign = 'left';
    ctx.fillText('T ↗', x + 13, y - 5);
    ctx.restore();
  }

  private drawDeltaTOverlay(
    ctx: CanvasRenderingContext2D,
    state: SimState,
    scrX: number,
    scrY: number,
    scrW: number,
    _scrH: number,
    centerY: number,
    ampY: number,
    windowMs: number,
    micAmp: number
  ): void {
    const periodMs = getPeriodMs(state);
    const travelMs = getTravelTimeMs(state);
    const wrappedShiftMs = travelMs % periodMs;
    const aligned = isInPhase(state);

    // First peak of CH1 occurs at t = T/4
    const peak1Ms = periodMs * 0.25;
    const peak2Ms = peak1Ms + (aligned ? 0 : wrappedShiftMs);

    const x1 = scrX + (peak1Ms / windowMs) * scrW;
    const x2 = scrX + (peak2Ms / windowMs) * scrW;
    const yPeak1 = centerY - ampY;
    const yPeak2 = centerY - ampY * micAmp;

    if (x1 > scrX + scrW - 12) return;

    ctx.save();
    if (aligned) {
      // Highlight aligned crests!
      ctx.strokeStyle = 'rgba(52, 245, 160, 0.8)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x1, scrY + 34);
      ctx.lineTo(x1, yPeak1 + 24);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#34f5a0';
      ctx.beginPath();
      ctx.arc(x1, yPeak1, 4.5, 0, Math.PI * 2);
      ctx.arc(x1, yPeak2, 4.5, 0, Math.PI * 2);
      ctx.fill();

      const cycles = Math.round(travelMs / periodMs);
      const badge =
        cycles === 0
          ? 'PEAKS ALIGNED · x = 0 cm (0λ)'
          : `PEAKS ALIGNED! · Δt = ${travelMs.toFixed(2)} ms = ${cycles}T (${cycles}λ)`;
      this.drawCrtBanner(ctx, Math.max(scrX + 160, Math.min(scrX + scrW - 160, x1)), scrY + 20, badge, '#34f5a0', 'rgba(6, 46, 32, 0.92)');
    } else if (x2 <= scrX + scrW - 8) {
      const barY = scrY + 22;
      // Vertical drop lines from peaks to top measurement bar
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.65)';
      ctx.beginPath();
      ctx.moveTo(x1, barY);
      ctx.lineTo(x1, yPeak1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 176, 32, 0.72)';
      ctx.beginPath();
      ctx.moveTo(x2, barY);
      ctx.lineTo(x2, yPeak2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Peak markers
      ctx.fillStyle = '#38e8ff';
      ctx.beginPath();
      ctx.arc(x1, yPeak1, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      ctx.arc(x2, yPeak2, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Horizontal phase shift arrow
      ctx.strokeStyle = '#ffd17a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, barY);
      ctx.lineTo(x2, barY);
      ctx.stroke();

      // Arrowheads
      ctx.fillStyle = '#ffd17a';
      ctx.beginPath();
      ctx.moveTo(x2, barY);
      ctx.lineTo(x2 - 6, barY - 3.5);
      ctx.lineTo(x2 - 6, barY + 3.5);
      ctx.closePath();
      ctx.fill();

      const label = `Δφ = ${Math.round(getWrappedPhaseDeg(state))}° · shift ${wrappedShiftMs.toFixed(2)} ms (travel Δt = ${travelMs.toFixed(2)} ms)`;
      const midX = (x1 + x2) / 2;
      this.drawCrtBanner(
        ctx,
        Math.max(scrX + 185, Math.min(scrX + scrW - 185, midX)),
        barY,
        label,
        '#ffd17a',
        'rgba(10, 18, 28, 0.92)'
      );
    }
    ctx.restore();
  }

  private drawCrtBanner(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    text: string,
    textColor: string,
    bgColor: string
  ): void {
    ctx.save();
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(text).width;
    const pw = tw + 16;
    const ph = 20;
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(centerX - pw / 2, centerY - ph / 2, pw, ph, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, centerX, centerY + 0.5);
    ctx.restore();
  }

  private drawScopeFooterAxis(
    ctx: CanvasRenderingContext2D,
    scrX: number,
    scrBottomY: number,
    scrW: number,
    state: SimState
  ): void {
    ctx.save();
    const windowMs = state.timebaseMsPerDiv * 10;
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textBaseline = 'top';

    const ticks = [0, 2, 4, 6, 8, 10];
    for (const div of ticks) {
      const tx = scrX + (div / 10) * scrW;
      const ms = (div / 10) * windowMs;
      ctx.textAlign = div === 0 ? 'left' : div === 10 ? 'right' : 'center';
      ctx.fillText(div === 0 ? 't = 0 ms' : `${ms.toFixed(1)} ms`, tx, scrBottomY + 6);
    }
    ctx.restore();
  }
}
