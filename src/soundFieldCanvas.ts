import {
  SimState,
  getRailMaxCm,
  getWavelengthCm,
  isInPhase,
  getMicAmplitude,
  getWrappedPhaseDeg,
} from './physics.ts';

interface ParticleSeed {
  u: number; // 0..1 across chamber
  v: number; // 0..1 vertically in chamber
  r: number; // base radius
}

export class SoundFieldCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: ParticleSeed[] = [];
  private isDragging = false;
  private isHoveringMic = false;
  private onMicChange: (cm: number) => void;

  // Layout metrics updated on every render for accurate hit-testing
  private leftPad = 88;
  private rightPad = 28;
  private railWidth = 600;
  private micScreenX = 200;

  constructor(canvas: HTMLCanvasElement, onMicChange: (cm: number) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.onMicChange = onMicChange;

    this.initParticles();
    this.bindPointerEvents();
  }

  private initParticles(): void {
    // Stratified jittered distribution: looks organic yet shows compression bands unmistakably
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const cols = 64;
    const rows = 12;
    this.particles = [];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const u = (c + 0.15 + rand() * 0.7) / cols;
        const v = (r + 0.15 + rand() * 0.7) / rows;
        this.particles.push({
          u,
          v,
          r: 1.25 + rand() * 0.65,
        });
      }
    }
  }

  private bindPointerEvents(): void {
    const cmFromClientX = (clientX: number, railMaxCm: number): number => {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const frac = Math.max(0, Math.min(1, (x - this.leftPad) / Math.max(1, this.railWidth)));
      return Math.round(frac * railMaxCm * 10) / 10;
    };

    let currentRailMax = 160;
    this.canvas.addEventListener('pointerdown', (e) => {
      currentRailMax = Number(this.canvas.dataset.railMax || 160);
      this.isDragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = 'grabbing';
      this.onMicChange(cmFromClientX(e.clientX, currentRailMax));
    });

    this.canvas.addEventListener('pointermove', (e) => {
      currentRailMax = Number(this.canvas.dataset.railMax || 160);
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (this.isDragging) {
        this.onMicChange(cmFromClientX(e.clientX, currentRailMax));
      } else {
        this.isHoveringMic = Math.abs(x - this.micScreenX) < 34;
        this.canvas.style.cursor = this.isHoveringMic ? 'grab' : 'ew-resize';
      }
    });

    const endDrag = () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.canvas.style.cursor = this.isHoveringMic ? 'grab' : 'ew-resize';
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const maxCm = Number(this.canvas.dataset.railMax || 160);
        const curCm = Number(this.canvas.dataset.micCm || 0);
        const step = e.shiftKey ? 2.0 : 0.2;
        const delta = e.deltaY > 0 ? step : -step;
        const next = Math.max(0, Math.min(maxCm, Math.round((curCm + delta) * 10) / 10));
        this.onMicChange(next);
      },
      { passive: false }
    );
  }

  public render(state: SimState): void {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(180, Math.floor(rect.height));

    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    const railMaxCm = getRailMaxCm(state);
    this.canvas.dataset.railMax = String(railMaxCm);
    this.canvas.dataset.micCm = String(state.micCm);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Layout geometry
    this.leftPad = Math.max(72, Math.min(92, w * 0.085));
    this.rightPad = 26;
    this.railWidth = Math.max(120, w - this.leftPad - this.rightPad);

    const rulerH = 54;
    const chamberTop = 14;
    const chamberBottom = h - rulerH - 6;
    const chamberH = Math.max(80, chamberBottom - chamberTop);
    const centerY = chamberTop + chamberH * 0.5;

    const cmToX = (cm: number) => this.leftPad + (cm / railMaxCm) * this.railWidth;
    this.micScreenX = cmToX(state.micCm);

    // Phase parameter: omega*t in radians
    // In X-Ray mode, synchronized 1:1 with the oscilloscope simTime!
    // In Live mode, smoothly animated visual wave propagation.
    const omegaT =
      state.mode === 'xray'
        ? 2 * Math.PI * state.frequency * state.simTime
        : 2 * Math.PI * state.visualTime;

    const lambdaCm = getWavelengthCm(state);
    const kCm = (2 * Math.PI) / lambdaCm; // rad / cm
    const lambdaPx = (lambdaCm / railMaxCm) * this.railWidth;

    const ch1Now = Math.sin(omegaT);
    const micAmp = getMicAmplitude(state.micCm, railMaxCm);
    const ch2Now = micAmp * Math.sin(omegaT - kCm * state.micCm);
    const aligned = isInPhase(state);

    // 1. Background chamber
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#070b12');
    bgGrad.addColorStop(0.75, '#090e17');
    bgGrad.addColorStop(1, '#0b1019');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Acoustic chamber frame
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(this.leftPad - 4, chamberTop, this.railWidth + 8, chamberH, 8);
    ctx.fillStyle = '#060a10';
    ctx.fill();
    ctx.strokeStyle = '#182231';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();

    // 2. Soft compression-band luminance field
    const bandSteps = 90;
    const bandW = this.railWidth / bandSteps;
    for (let i = 0; i < bandSteps; i++) {
      const cm = ((i + 0.5) / bandSteps) * railMaxCm;
      const p = Math.sin(omegaT - kCm * cm); // -1..1
      if (p > 0.05) {
        const alpha = p * p * 0.085;
        ctx.fillStyle = `rgba(56, 232, 255, ${alpha.toFixed(4)})`;
        ctx.fillRect(this.leftPad + i * bandW, chamberTop, bandW + 1, chamberH);
      }
    }

    // Center axis hairline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(this.leftPad, centerY);
    ctx.lineTo(this.leftPad + this.railWidth, centerY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Longitudinal air particles
    if (state.showParticles) {
      // Displacement amplitude capped cleanly to prevent foldback
      const maxDispPx = Math.min(13, Math.max(4, (lambdaPx / (2 * Math.PI)) * 0.42));
      for (const pt of this.particles) {
        const baseCm = pt.u * railMaxCm;
        const phase = omegaT - kCm * baseCm;
        // Displacement xi = -A cos(wt - kx) -> compression (-dxi/dx) peaks where sin(wt - kx) = +1!
        const dispPx = -maxDispPx * Math.cos(phase);
        const px = this.leftPad + pt.u * this.railWidth + dispPx;
        const py = chamberTop + 10 + pt.v * (chamberH - 20);

        const pressure = Math.sin(phase); // -1..1
        const normP = (pressure + 1) * 0.5; // 0..1
        const alpha = 0.14 + normP * 0.56;
        const radius = pt.r * (0.85 + normP * 0.45);

        ctx.fillStyle =
          pressure > 0.25
            ? `rgba(125, 232, 255, ${alpha.toFixed(3)})`
            : `rgba(148, 175, 205, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Tagged Trigger Wavefront (in X-Ray mode):
    // A crisp vertical emerald pulse rides the exact wavefront launched when CH1 triggered!
    if (state.mode === 'xray' && state.triggerEnabled && state.sweepCount > 0) {
      const elapsedSinceTrigger = state.simTime - state.sweepStartSimTime;
      const wavefrontCm = elapsedSinceTrigger * (lambdaCm * state.frequency);
      if (wavefrontCm >= 0 && wavefrontCm <= railMaxCm) {
        const wfX = cmToX(wavefrontCm);
        const wfGrad = ctx.createLinearGradient(wfX - 18, 0, wfX + 18, 0);
        wfGrad.addColorStop(0, 'rgba(52, 245, 160, 0)');
        wfGrad.addColorStop(0.5, 'rgba(52, 245, 160, 0.28)');
        wfGrad.addColorStop(1, 'rgba(52, 245, 160, 0)');
        ctx.fillStyle = wfGrad;
        ctx.fillRect(wfX - 18, chamberTop, 36, chamberH);

        ctx.strokeStyle = 'rgba(52, 245, 160, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wfX, chamberTop + 4);
        ctx.lineTo(wfX, chamberBottom - 4);
        ctx.stroke();

        // Emerald diamond on centerline riding the 0V rising wavefront
        ctx.fillStyle = '#34f5a0';
        ctx.beginPath();
        ctx.moveTo(wfX, centerY - 5);
        ctx.lineTo(wfX + 5, centerY);
        ctx.lineTo(wfX, centerY + 5);
        ctx.lineTo(wfX - 5, centerY);
        ctx.closePath();
        ctx.fill();

        const hitMic = Math.abs(wavefrontCm - state.micCm) < 3.5;
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#34f5a0';
        ctx.textAlign = 'center';
        ctx.fillText(hitMic ? 'WAVEFRONT REACHED MIC!' : 'TRIGGER WAVEFRONT', wfX, chamberTop + 14);
      }
    }

    // 5. Pressure wave overlay curve p(x, t)
    if (state.showPressureWave) {
      const waveAmpY = chamberH * 0.36;
      const samples = 220;

      // Subtle outer glow
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const cm = (i / samples) * railMaxCm;
        const x = cmToX(cm);
        const y = centerY - waveAmpY * Math.sin(omegaT - kCm * cm);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.22)';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Core wave stroke
      ctx.strokeStyle = 'rgba(115, 235, 255, 0.82)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Wavelength reference arcs if both pins are set (subtle shaded band inside chamber)
    if (state.pin1Cm !== null) {
      const x1 = cmToX(state.pin1Cm);
      const x2 = cmToX(state.pin2Cm !== null ? state.pin2Cm : state.micCm);
      const minX = Math.min(x1, x2);
      const spanW = Math.abs(x2 - x1);
      if (spanW > 2) {
        ctx.fillStyle = state.pin2Cm !== null ? 'rgba(52, 245, 160, 0.07)' : 'rgba(255, 176, 32, 0.06)';
        ctx.fillRect(minX, chamberTop, spanW, chamberH);
      }
      // Vertical pin guide lines inside chamber
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(52, 245, 160, 0.55)';
      ctx.beginPath();
      ctx.moveTo(x1, chamberTop);
      ctx.lineTo(x1, chamberBottom);
      ctx.stroke();
      if (state.pin2Cm !== null) {
        ctx.beginPath();
        ctx.moveTo(x2, chamberTop);
        ctx.lineTo(x2, chamberBottom);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore(); // end chamber clip

    // 7. Speaker Assembly (Left Edge, x = 0 cm)
    this.drawSpeaker(ctx, this.leftPad, centerY, chamberH, ch1Now, state.triggerFlash);

    // 8. Live CH1 dot on wave at x = 0
    if (state.showPressureWave) {
      const waveAmpY = chamberH * 0.36;
      const y1 = centerY - waveAmpY * ch1Now;
      this.drawProbeDot(ctx, this.leftPad, y1, '#38e8ff', 5.5);
    }

    // 9. Movable Microphone Capsule & CH2 Probe
    const micX = this.micScreenX;
    this.drawMicrophone(
      ctx,
      micX,
      chamberTop,
      chamberBottom,
      centerY,
      ch2Now,
      aligned,
      state.showPressureWave,
      state.micCm,
      getWrappedPhaseDeg(state)
    );

    // 10. Precision Millimeter/Centimeter Ruler & Caliper
    this.drawRulerAndCaliper(ctx, state, railMaxCm, chamberBottom + 6, h, cmToX);

    // 11. Subtle mode badge top-right inside chamber
    ctx.save();
    ctx.font = '500 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    const badgeText =
      state.mode === 'xray'
        ? state.xrayPaused
          ? 'PAUSED · LOCKED TO SCOPE CLOCK'
          : 'SLOW-MO X-RAY · 1:1 LOCKED WITH SCOPE BEAM'
        : 'LIVE SOUND FIELD · DRAG MIC ALONG RAIL (OR USE ← →)';
    ctx.fillStyle = state.mode === 'xray' ? 'rgba(52, 245, 160, 0.85)' : 'rgba(148, 163, 184, 0.72)';
    ctx.fillText(badgeText, this.leftPad + this.railWidth - 8, chamberTop + 15);
    ctx.restore();

    ctx.restore();
  }

  private drawSpeaker(
    ctx: CanvasRenderingContext2D,
    originX: number,
    centerY: number,
    chamberH: number,
    ch1Now: number,
    triggerFlash: number
  ): void {
    const coneH = Math.min(82, chamberH * 0.56);
    const coneHalf = coneH / 2;
    const coneShift = ch1Now * 4.5;

    ctx.save();
    // Speaker cabinet
    const cabW = 36;
    const cabX = originX - cabW - 14;
    ctx.fillStyle = '#121a26';
    ctx.strokeStyle = '#2a384d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cabX, centerY - coneHalf - 10, cabW, coneH + 20, 6);
    ctx.fill();
    ctx.stroke();

    // Magnet detail
    ctx.fillStyle = '#1c2738';
    ctx.fillRect(cabX + 6, centerY - 14, 14, 28);

    // Vibrating cone diaphragm
    ctx.beginPath();
    ctx.moveTo(originX - 14, centerY - 14);
    ctx.lineTo(originX - 2 + coneShift, centerY - coneHalf);
    ctx.lineTo(originX - 2 + coneShift, centerY + coneHalf);
    ctx.lineTo(originX - 14, centerY + 14);
    ctx.closePath();
    const coneGrad = ctx.createLinearGradient(originX - 14, centerY, originX + 2, centerY);
    coneGrad.addColorStop(0, '#1e2c40');
    coneGrad.addColorStop(1, '#334a68');
    ctx.fillStyle = coneGrad;
    ctx.fill();
    ctx.strokeStyle = triggerFlash > 0.1 ? '#34f5a0' : '#38e8ff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Dust cap
    ctx.beginPath();
    ctx.arc(originX - 5 + coneShift * 0.85, centerY, 8, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = '#0e1724';
    ctx.fill();
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // CH1 badge
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#38e8ff';
    ctx.textAlign = 'center';
    ctx.fillText('CH1', cabX + cabW / 2, centerY - coneHalf - 16);
    ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('SPEAKER', cabX + cabW / 2, centerY + coneHalf + 22);
    ctx.restore();
  }

  private drawMicrophone(
    ctx: CanvasRenderingContext2D,
    micX: number,
    chamberTop: number,
    chamberBottom: number,
    centerY: number,
    ch2Now: number,
    aligned: boolean,
    showPressureWave: boolean,
    micCm: number,
    wrappedDeg: number
  ): void {
    ctx.save();
    const chamberH = chamberBottom - chamberTop;
    const accent = aligned ? '#34f5a0' : '#ffb020';

    // Vertical probe laser line connecting wave & rail
    ctx.strokeStyle = aligned ? 'rgba(52, 245, 160, 0.65)' : 'rgba(255, 176, 32, 0.45)';
    ctx.lineWidth = aligned ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(micX, chamberTop + 6);
    ctx.lineTo(micX, chamberBottom + 8);
    ctx.stroke();

    // Live CH2 dot on wave curve
    if (showPressureWave) {
      const waveAmpY = chamberH * 0.36;
      const y2 = centerY - waveAmpY * ch2Now;
      this.drawProbeDot(ctx, micX, y2, '#ffb020', 6);
    }

    // Sleek studio condenser mic silhouette centered near bottom-half of chamber
    const micY = chamberBottom - 30;
    // Glow halo on alignment
    if (aligned) {
      const halo = ctx.createRadialGradient(micX, micY, 2, micX, micY, 26);
      halo.addColorStop(0, 'rgba(52, 245, 160, 0.32)');
      halo.addColorStop(1, 'rgba(52, 245, 160, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(micX, micY, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mic stand stem down to rail carriage
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(micX, micY + 9);
    ctx.lineTo(micX, chamberBottom + 6);
    ctx.stroke();

    // Mic body (horizontal capsule pointing left toward speaker!)
    ctx.fillStyle = '#1c2533';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(micX - 2, micY - 7, 22, 14, 5);
    ctx.fill();
    ctx.stroke();

    // Diaphragm mesh facing left (exact measurement point = micX)
    ctx.beginPath();
    ctx.arc(micX - 1, micY, 7.5, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fillStyle = '#2d3b4e';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Instantaneous CH2 pulse LED on mic capsule
    const pulse = 0.45 + 0.55 * ((ch2Now + 1) * 0.5);
    ctx.fillStyle = `rgba(255, 176, 32, ${pulse.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(micX + 9, micY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Floating position / phase readout badge near top of chamber
    const label = aligned
      ? `CH2 MIC · ${micCm.toFixed(1)} cm · IN PHASE ✓`
      : `CH2 MIC · ${micCm.toFixed(1)} cm · ${Math.round(wrappedDeg)}°`;
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 16;
    const pillH = 21;
    let pillX = micX - pillW / 2;
    const minPillX = this.leftPad + 4;
    const maxPillX = this.leftPad + this.railWidth - pillW - 4;
    pillX = Math.max(minPillX, Math.min(maxPillX, pillX));
    const pillY = chamberTop + 22;

    ctx.fillStyle = aligned ? 'rgba(6, 46, 32, 0.92)' : 'rgba(13, 20, 31, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = aligned ? '#34f5a0' : '#ffd17a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

    ctx.restore();
  }

  private drawProbeDot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    radius: number
  ): void {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawRulerAndCaliper(
    ctx: CanvasRenderingContext2D,
    state: SimState,
    railMaxCm: number,
    topY: number,
    canvasH: number,
    cmToX: (cm: number) => number
  ): void {
    ctx.save();
    const rulerBarY = topY + 2;

    // Rail track bar
    ctx.fillStyle = '#0f1622';
    ctx.strokeStyle = '#1f2b3d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(this.leftPad - 4, rulerBarY, this.railWidth + 8, canvasH - rulerBarY - 6, 6);
    ctx.fill();
    ctx.stroke();

    // Tick marks
    const majorStep = railMaxCm > 200 ? 20 : 10;
    const medStep = majorStep / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';

    for (let cm = 0; cm <= railMaxCm; cm += 1) {
      const x = cmToX(cm);
      const isMajor = cm % majorStep === 0;
      const isMed = cm % medStep === 0;
      if (!isMajor && !isMed && railMaxCm > 200 && cm % 2 !== 0) continue;

      const tickH = isMajor ? 11 : isMed ? 7 : 4;
      ctx.strokeStyle = isMajor ? '#64748b' : isMed ? '#3b4a61' : '#232f40';
      ctx.lineWidth = isMajor ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, rulerBarY);
      ctx.lineTo(x, rulerBarY + tickH);
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = '#8fa3be';
        ctx.fillText(cm === 0 ? '0 cm' : String(cm), x, rulerBarY + 13);
      }
    }

    // Mic sliding carriage thumb on rail
    const micX = cmToX(state.micCm);
    ctx.fillStyle = isInPhase(state) ? '#34f5a0' : '#ffb020';
    ctx.beginPath();
    ctx.moveTo(micX, rulerBarY);
    ctx.lineTo(micX - 6, rulerBarY + 9);
    ctx.lineTo(micX + 6, rulerBarY + 9);
    ctx.closePath();
    ctx.fill();

    // Caliper bracket for pinned wavelength measurement
    if (state.pin1Cm !== null) {
      const x1 = cmToX(state.pin1Cm);
      const endCm = state.pin2Cm !== null ? state.pin2Cm : state.micCm;
      const x2 = cmToX(endCm);
      const bracketY = rulerBarY + 32;
      const deltaCm = Math.abs(endCm - state.pin1Cm);
      const lambdaCm = getWavelengthCm(state);
      const cycles = deltaCm / lambdaCm;
      const isOneLambda = Math.abs(cycles - 1) < 0.04;
      const color = state.pin2Cm !== null ? (isOneLambda ? '#34f5a0' : '#38e8ff') : '#ffb020';

      // Draw caliper bar
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, rulerBarY + 24);
      ctx.lineTo(x1, bracketY);
      ctx.lineTo(x2, bracketY);
      ctx.lineTo(x2, rulerBarY + 24);
      ctx.stroke();

      // Pin markers x1 and x2
      this.drawPinTag(ctx, x1, rulerBarY + 24, 'x₁', '#34f5a0');
      if (state.pin2Cm !== null) {
        this.drawPinTag(ctx, x2, rulerBarY + 24, 'x₂', color);
      }

      // Label in middle of caliper
      if (Math.abs(x2 - x1) > 48) {
        const midX = (x1 + x2) / 2;
        const text =
          state.pin2Cm !== null
            ? `λ = Δx = ${deltaCm.toFixed(1)} cm`
            : `Δx = ${deltaCm.toFixed(1)} cm (${Math.round(cycles * 360)}°)`;
        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw = ctx.measureText(text).width + 12;
        ctx.fillStyle = '#09101a';
        ctx.fillRect(midX - tw / 2, bracketY - 7, tw, 14);
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, midX, bracketY);
      }
    }

    ctx.restore();
  }

  private drawPinTag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    label: string,
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, x, y - 4);
    ctx.restore();
  }
}
