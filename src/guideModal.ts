export function buildGuideModalHtml(): string {
  return `
  <div class="modal-backdrop" id="guide-modal" aria-hidden="true">
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <div class="modal-header">
        <div>
          <div class="modal-kicker">PHYSICS &amp; ELECTRONICS LAB GUIDE · CLIFF STOLL METHOD</div>
          <h2 id="guide-title">Build This Speed-of-Sound Setup in Real Life</h2>
        </div>
        <button class="icon-btn" id="guide-close-btn" aria-label="Close guide">✕</button>
      </div>

      <div class="modal-body">
        <section class="guide-section">
          <h3>1. Equipment &amp; Parts List</h3>
          <div class="guide-grid">
            <div class="guide-card">
              <h4>Standard Bench Setup</h4>
              <ul>
                <li><strong>Function / Signal Generator:</strong> Capable of a clean 200 Hz – 2 kHz sine wave (e.g., Rigol DG1022, FeelElec, or classic bench unit).</li>
                <li><strong>Small Audio Amplifier + Speaker:</strong> 1–5 W mono amp (LM386 / PAM8403 module) driving a small 2–3&quot; single-cone speaker. <em>Avoid multi-way speakers with crossovers.</em></li>
                <li><strong>Microphone + Preamp:</strong> Electret condenser capsule (e.g., MAX4466 or MAX9814 breakout with AGC disabled) or dynamic mic + small preamp.</li>
                <li><strong>Dual-Channel Oscilloscope:</strong> Analog CRT (like Cliff Stoll’s Tektronix) or any 2-channel digital storage scope (DSO).</li>
                <li><strong>Cables &amp; Splitters:</strong> 1× BNC T-adapter, 2× BNC-to-BNC (or BNC-to-alligator/3.5 mm) cables, 1× 10×/1× probe for the mic output.</li>
                <li><strong>Ruler / Tape Measure:</strong> 1-meter stick or metric tape laid straight along the bench.</li>
              </ul>
            </div>
            <div class="guide-card">
              <h4>Budget / Home Alternatives</h4>
              <ul>
                <li><strong>Tone Generator:</strong> Any smartphone or laptop running an online sine generator (set to <code>440 Hz</code> or <code>1000 Hz</code>).</li>
                <li><strong>Amp &amp; Speaker:</strong> A small powered desktop speaker or Bluetooth speaker with an <strong>AUX-in</strong> jack (never Bluetooth—wireless latency ruins stability).</li>
                <li><strong>Splitter:</strong> A $2 passive 3.5 mm Y-splitter sends one branch to the speaker and the other directly to Scope CH1 via a 3.5 mm-to-BNC/alligator lead.</li>
                <li><strong>Oscilloscope:</strong> A ~$40 USB dual-channel scope (Hantek 6022BE), Analog Discovery, or a stereo sound card + free software scope (e.g., Soundcard Oscilloscope / Visual Analyser) using Left = Reference, Right = Mic.</li>
              </ul>
            </div>
          </div>
        </section>

        <section class="guide-section">
          <h3>2. Wiring &amp; Signal Routing Diagram</h3>
          <p>Split the pure sine wave electrically <em>before</em> it reaches the speaker so <strong>CH1</strong> sees the exact instantaneous reference signal, while <strong>CH2</strong> captures only the delayed acoustic wave traveling through air.</p>
          <div class="schematic-box">
            <svg viewBox="0 0 760 220" width="100%" role="img" aria-label="Wiring and signal routing schematic">
              <defs>
                <marker id="arr-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#38e8ff"/>
                </marker>
                <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffb020"/>
                </marker>
              </defs>

              <!-- Signal Gen -->
              <rect x="16" y="74" width="128" height="62" rx="8" fill="#101826" stroke="#38e8ff" stroke-width="1.6"/>
              <text x="80" y="99" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="700">Sine Generator</text>
              <text x="80" y="117" text-anchor="middle" fill="#38e8ff" font-size="10.5" font-family="monospace">440 Hz – 1 kHz</text>

              <!-- BNC T-Splitter Node -->
              <line x1="144" y1="105" x2="195" y2="105" stroke="#38e8ff" stroke-width="2"/>
              <circle cx="195" cy="105" r="6" fill="#38e8ff"/>
              <text x="195" y="130" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">BNC T-Splitter</text>

              <!-- Top Branch -> Scope CH1 -->
              <path d="M 195 99 L 195 34 L 560 34 L 560 56" fill="none" stroke="#38e8ff" stroke-width="2" marker-end="url(#arr-cyan)"/>
              <text x="380" y="25" text-anchor="middle" fill="#38e8ff" font-size="10.5" font-family="monospace">Direct Electrical Reference → CH1 (Trigger Source)</text>

              <!-- Middle Branch -> Amp -> Speaker -->
              <line x1="201" y1="105" x2="246" y2="105" stroke="#38e8ff" stroke-width="2" marker-end="url(#arr-cyan)"/>
              <rect x="250" y="80" width="76" height="50" rx="7" fill="#101826" stroke="#475569" stroke-width="1.4"/>
              <text x="288" y="102" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">Amp +</text>
              <text x="288" y="117" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">Speaker</text>

              <!-- Sound Wave Air Gap -->
              <path d="M 336 86 Q 348 105 336 124 M 352 80 Q 368 105 352 130 M 370 76 Q 388 105 370 134" fill="none" stroke="#38e8ff" stroke-opacity="0.65" stroke-width="1.8"/>
              <line x1="334" y1="158" x2="438" y2="158" stroke="#34f5a0" stroke-width="1.6" stroke-dasharray="4 3"/>
              <text x="386" y="176" text-anchor="middle" fill="#34f5a0" font-size="10.5" font-family="monospace">Air Path (x along ruler)</text>

              <!-- Movable Mic + Preamp -->
              <rect x="438" y="80" width="88" height="50" rx="7" fill="#101826" stroke="#ffb020" stroke-width="1.6"/>
              <text x="482" y="102" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">Movable Mic</text>
              <text x="482" y="117" text-anchor="middle" fill="#ffb020" font-size="10" font-family="monospace">+ Preamp</text>

              <!-- Mic -> Scope CH2 -->
              <path d="M 526 105 L 560 105 L 560 132" fill="none" stroke="#ffb020" stroke-width="2" marker-end="url(#arr-amber)"/>

              <!-- Oscilloscope -->
              <rect x="540" y="60" width="204" height="122" rx="10" fill="#061410" stroke="#34f5a0" stroke-width="1.6"/>
              <text x="642" y="82" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="700">Dual-Channel Scope</text>
              <text x="556" y="108" fill="#38e8ff" font-size="11" font-family="monospace">CH1: Locked Reference</text>
              <text x="556" y="130" fill="#ffb020" font-size="11" font-family="monospace">CH2: Delayed Mic Wave</text>
              <text x="556" y="156" fill="#34f5a0" font-size="10" font-family="monospace">TRIG: CH1 · Rising ↗</text>
            </svg>
          </div>
          <p class="guide-note"><strong>Ground safety:</strong> Keep all BNC outer shields tied to a common ground. If using a bridged (BTL) amplifier where neither speaker terminal is grounded, tap CH1 <em>before</em> the amplifier input—never clip a scope ground lead onto a bridged speaker output.</p>
        </section>

        <section class="guide-section">
          <h3>3. Oscilloscope Configuration (Starting Settings for 440 Hz)</h3>
          <div class="settings-table-wrap">
            <table class="guide-table">
              <thead>
                <tr>
                  <th>Control</th>
                  <th>Recommended Setting</th>
                  <th>Why It Matters</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Trigger Source</strong></td>
                  <td><code>CH1</code></td>
                  <td>Locks the sweep to the speaker’s reference signal so CH1 stays frozen while CH2 glides freely.</td>
                </tr>
                <tr>
                  <td><strong>Trigger Slope &amp; Level</strong></td>
                  <td><code>Rising Edge (↗)</code> at <code>0 V</code></td>
                  <td>Every trace starts at the exact same upward zero-crossing of CH1.</td>
                </tr>
                <tr>
                  <td><strong>Trigger Mode</strong></td>
                  <td><code>Normal</code> (or <code>Auto</code>)</td>
                  <td>Ensures sweeps only fire on valid CH1 crossings.</td>
                </tr>
                <tr>
                  <td><strong>Timebase (Sec/Div)</strong></td>
                  <td><code>0.5 ms/div</code> (440 Hz)<br><code>0.2 ms/div</code> (1000 Hz)</td>
                  <td>At 440 Hz, <em>T</em> = 2.27 ms, giving ~2.2 clean cycles across a 10-division screen.</td>
                </tr>
                <tr>
                  <td><strong>CH1 Vertical Scale</strong></td>
                  <td><code>0.5 – 1.0 V/div</code>, AC coupled</td>
                  <td>Typical line-level or function generator amplitude fills ~4 divisions cleanly.</td>
                </tr>
                <tr>
                  <td><strong>CH2 Vertical Scale</strong></td>
                  <td><code>50 – 200 mV/div</code>, AC coupled</td>
                  <td>Preamped electret mic output is smaller than line level; AC coupling removes DC bias.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="guide-section">
          <h3>4. Step-by-Step Measurement Procedure</h3>
          <ol class="guide-steps">
            <li><strong>Set frequency:</strong> Tune the generator to <code>440 Hz</code> (concert A, <em>λ</em> ≈ 78 cm) or <code>1000 Hz</code> (often easier on a short desk, <em>λ</em> ≈ 34.3 cm). Keep speaker volume moderate so neither the speaker nor mic clips.</li>
            <li><strong>Place the mic &amp; lock CH1:</strong> Point the speaker straight down the ruler and place the mic ~15–20 cm in front of it (avoiding the speaker’s chaotic near-field right at 0 cm). Verify CH1 is rock-solid on screen.</li>
            <li><strong>Align the initial peaks (<em>x</em><sub>1</sub>):</strong> Slide the mic a few centimeters until CH2’s peaks line up directly on top of CH1’s peaks (0° phase difference). Record the mic’s exact position on the ruler as <strong><em>x</em><sub>1</sub></strong>.</li>
            <li><strong>Shift by one full wavelength (360°):</strong> Slowly pull the mic straight back along the ruler. Watch CH2 glide steadily to the <strong>right</strong> (later in time). Pass through the 180° anti-phase trough and keep going until the next CH2 peak locks cleanly onto CH1’s peak again. Record this position as <strong><em>x</em><sub>2</sub></strong>.</li>
            <li><strong>Calculate the speed of sound:</strong>
              <div class="formula-callout">
                <em>λ</em> = <em>x</em><sub>2</sub> − <em>x</em><sub>1</sub> &nbsp;&nbsp;⟹&nbsp;&nbsp; <em>v</em> = <em>f</em> × <em>λ</em>
              </div>
              Example at 440 Hz: if <em>x</em><sub>1</sub> = 20.0 cm and <em>x</em><sub>2</sub> = 98.0 cm, then <em>λ</em> = 0.780 m and <em>v</em> = 440 × 0.780 = <strong>343.2 m/s</strong> (true speed at 20 °C is 343.0 m/s).
            </li>
          </ol>
        </section>

        <section class="guide-section">
          <h3>5. Troubleshooting &amp; Indoor Caveats</h3>
          <ul>
            <li><strong>CH2 trace is tiny or buried in noise:</strong> Bare electret/dynamic mics output only a few millivolts. Add a simple op-amp preamp (20–40 dB gain, e.g., MAX4466 breakout) and switch CH2 to <strong>AC coupling</strong> + enable the scope’s <strong>20 MHz bandwidth limit</strong> to strip high-frequency hash.</li>
            <li><strong>Standing waves &amp; wall reflections (the #1 indoor error!):</strong> Sound bouncing off walls, desks, and ceilings interferes with the direct wave, causing CH2’s amplitude to wobble and phase to shift unevenly. Fix by: (1) elevating the speaker and mic off the desk surface, (2) aiming into an open room or toward soft curtains/pillows/a jacket, and (3) trying a higher frequency like <code>800–1200 Hz</code> so the mic stays closer to the speaker where direct sound dominates reflections.</li>
            <li><strong>CH2 waveform looks clipped (flat tops):</strong> Turn down speaker volume or mic preamp gain—clipping makes peak centers hard to pinpoint.</li>
            <li><strong>Ambient room noise (fans, AC, voices):</strong> Use your scope’s <strong>Average acquisition mode</strong> (4–16 averages) if on a digital scope—random room noise averages toward zero while the periodic 440 Hz tone stays razor sharp!</li>
          </ul>
        </section>
      </div>
    </div>
  </div>`;
}
