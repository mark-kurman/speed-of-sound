<img src="assets/icon.svg" width="64" height="64" alt="">

# Speed of Sound — Interactive Wave & Oscilloscope Lab

An interactive visual physics lab inspired by Cliff Stoll’s dual-channel oscilloscope speed-of-sound demonstration—shipped as **both** a native **Omarchy Shell (Quickshell) bar plugin** and a **browser web app**.

## 4-Act Interactive Experience (Omarchy Bar Plugin)

1. **Wave Intro (`0 → +1 → 0 → −1 → 0`):** Create waves slowly with a rotating harmonic crank, launch a single isolated cycle, or grab and wiggle the handle by hand. Switch between four visual lenses (**1 Cycle**, **Wavelength `λ`**, **Frequency `f`** counting gate, and **Speed `v = fλ`**) while tracer beads show that particles only bob up and down (`↕`) as the wave travels right.
2. **Two Waves (Story Mode):** A cutaway speaker cone squeezes air molecules into numbered traveling puffs (`#1–#4`) while a rolling paper-tape seismograph and bouncing Speaker/Mic pistons show why a delayed puff creates a phase shift—and why the waves sync again at `1λ`. Sweep **Push Speed** from `1.5/s` acoustic thumps all the way into a real `440 Hz` musical tone over low-latency PipeWire audio.
3. **Scope X-Ray (~280× Slow-Mo):** Demystifies how an oscilloscope freezes a 440 Hz wave—watch CH1 cross `0 V ↗` on the left comparator strip to fire the sweeping CRT beam so every CH1 trace paints directly over the last one, then flip **Trigger OFF (Free-Run)** to watch it fall apart.
4. **Measure Lab (`v = f × λ`):** Real-time dual-channel CRT oscilloscope paired with a `cm` ruler and two-pin caliper (`x₁`, `x₂`). Test multiple frequencies (`250–1200 Hz`), mediums (`Air 20°C`, `Cold 0°C`, `Warm 35°C`, `Helium`), and a hidden **Mystery Gas** challenge.

## Install the Omarchy Bar Plugin

Requires Omarchy Shell (Quickshell), Python 3, and `pw-play` (PipeWire) for optional audio synthesis.

```bash
ln -sfn "$PWD/plugin" ~/.config/omarchy/plugins/local.speed-of-sound
omarchy-shell shell rescanPlugins
omarchy bar put local.speed-of-sound --section right
```

Validate or toggle anytime:

```bash
omarchy plugin validate ./plugin
omarchy-shell local.speed-of-sound toggle
```

## Run the Standalone Web App

Includes the dual-channel oscilloscope simulation, Web Audio API tone generator, guided tour, and a built-in 5-section **Cliff Stoll DIY Lab Guide** with wiring schematic.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Project Structure

- `plugin/` — Native Omarchy Shell (Qt Quick / QML + Canvas + PipeWire synth) bar widget
- `src/` — Standalone TypeScript + HTML5 Canvas + Web Audio web app

## License

MIT
