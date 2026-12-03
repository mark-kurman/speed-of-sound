.pragma library

var MYSTERY_CANDIDATES = [
    { name: "Carbon Dioxide (CO₂, 20 °C)", speed: 267.0 },
    { name: "Argon (20 °C)", speed: 319.0 },
    { name: "Dry Air (10 °C)", speed: 337.0 },
    { name: "Humid Air (32 °C)", speed: 351.0 },
    { name: "Neon (20 °C)", speed: 435.0 },
    { name: "Methane (20 °C)", speed: 446.0 }
];

var MEDIUMS = [
    { id: "air-20", shortLabel: "Air 20°C", speed: 343.0, railMaxCm: 160, isMystery: false },
    { id: "air-0",  shortLabel: "Cold 0°C", speed: 331.3, railMaxCm: 160, isMystery: false },
    { id: "air-35", shortLabel: "Warm 35°C", speed: 352.0, railMaxCm: 160, isMystery: false },
    { id: "helium", shortLabel: "Helium", speed: 1007.0, railMaxCm: 260, isMystery: false },
    { id: "mystery", shortLabel: "Mystery ?", speed: 319.0, railMaxCm: 160, isMystery: true }
];

var INTRO_SPEED_MPS = 1.0; // Clean visual reference speed: 1.0 m/s so v = f * λ is crystal clear!
var INTRO_BUF_LEN = 360;   // 4.0 seconds of travel across the stage at 90 fixed steps/sec
var INTRO_STEP_HZ = 90.0;

function createState() {
    var s = {
        mode: "intro", // "intro" | "story" | "xray" | "live"
        frequency: 440,
        storyRateHz: 1.8, // 1.5 .. 440 Hz (feel-the-speed control)
        mediumId: "air-20",
        mysteryIndex: 0,
        mysteryRevealed: false,
        micCm: 39.0, // half wavelength initially -> instant seesaw contrast!
        pin1Cm: null,
        pin2Cm: null,
        triggerEnabled: true,
        timebaseMsPerDiv: 0.5,
        showParticles: true,
        showPressureWave: true,
        showDeltaT: true,

        // Act 1: Wave Intro (0 -> +1 -> 0 -> -1 -> 0 delay-line studio)
        introDrive: "continuous", // "continuous" | "single" | "manual"
        introLens: "cycle",       // "cycle" | "wavelength" | "frequency" | "speed"
        introFreq: 0.45,          // 0.25 .. 1.50 waves/sec (super slow & clear!)
        introPaused: false,
        introPhase: 0.0,
        introSingleActive: false,
        introManualY: 0.0,
        introStepAccum: 0.0,
        introBuffer: [],
        introGateFlash: 0.0,
        introGateCount: 0,
        introGateWasHigh: false,

        xrayPaused: false,
        xraySpeed: 1.0,
        simTime: 0.0,
        visualCycles: 0.0, // continuous cycle count at speaker for Story & Live views
        freeRunPhaseOffset: 0.0,

        // Story rolling paper-tape seismograph
        storyTape: [],

        // X-Ray oscilloscope sweep engine
        sweepPhase: "armed",
        sweepStartSimTime: 0.0,
        holdoffWallTimer: 0.0,
        triggerFlash: 0.0,
        activeSweep: [],
        ghostSweeps: [],
        inputHistory: [],
        sweepCount: 0
    };
    resetIntroWave(s, true);
    resetStoryTape(s);
    resetXraySweeps(s);
    return s;
}

function resetIntroWave(state, prefill) {
    state.introBuffer = [];
    state.introStepAccum = 0.0;
    state.introGateFlash = 0.0;
    state.introGateCount = 0;
    state.introGateWasHigh = false;

    if (prefill && state.introDrive === "continuous") {
        // Pre-seed ~1.8 graceful slow cycles so Wave Intro looks alive immediately on open!
        state.introPhase = 0.0;
        for (var i = 0; i < INTRO_BUF_LEN; i++) {
            var ageSec = i / INTRO_STEP_HZ;
            var cyc = state.introPhase - state.introFreq * ageSec;
            // Fade in smoothly past 1.8 cycles so you see the wave front traveling right!
            state.introBuffer.push(Math.sin(2.0 * Math.PI * cyc));
        }
    } else {
        state.introPhase = 0.0;
        state.introManualY = 0.0;
        for (var j = 0; j < INTRO_BUF_LEN; j++) {
            state.introBuffer.push(0.0);
        }
    }
}

function triggerSingleIntroCycle(state) {
    state.introDrive = "single";
    state.introPaused = false;
    state.introPhase = 0.0;
    state.introSingleActive = true;
}

function getIntroLensCard(state) {
    var f = state.introFreq;
    var lambdaM = INTRO_SPEED_MPS / Math.max(0.1, f);
    if (state.introLens === "wavelength") {
        return {
            title: "Wavelength (λ = " + lambdaM.toFixed(2) + " m) — The length of 1 full wave",
            body: "Measure from one crest (+1) to the next crest (+1). Try sliding Frequency higher: you pack more waves into the same space, so λ shrinks!"
        };
    }
    if (state.introLens === "frequency") {
        return {
            title: "Frequency (f = " + f.toFixed(2) + " waves/sec) — How many waves pass per second",
            body: "Watch the green counting gate! Every time a crest crosses, it counts +1. Faster wiggling = higher frequency (in Hertz, Hz)."
        };
    }
    if (state.introLens === "speed") {
        return {
            title: "Speed (v = f × λ = " + INTRO_SPEED_MPS.toFixed(1) + " m/s) — How fast a crest travels",
            body: "Notice the green arrow stays the SAME speed even when you change frequency! Double f → λ cuts in half, because v = f × λ stays constant in air (343 m/s)."
        };
    }
    return {
        title: "1 Full Cycle: 0 → +1 (crest) → 0 → −1 (trough) → 0",
        body: "Watch the handle on the left (or grab & wiggle it yourself!). Each bead only moves up & down (↕), yet the S-shape travels rightward through space!"
    };
}

function puffNumber(n) {
    var idx = ((Math.floor(n) % 4) + 4) % 4;
    return idx + 1;
}

function puffTag(n) {
    return "#" + puffNumber(n);
}

/** Piecewise perceptual mapping 0..1 <-> 1.5..440 Hz:
 *  0.00..0.28 = 1.5..20 Hz (slow countable thumps & flutter)
 *  0.28..1.00 = 20..440 Hz (spacious 72% musical pitch zone, gentle power curve)
 */
function storySliderToHz(t) {
    var clamped = Math.max(0, Math.min(1, t));
    var split = 0.28;
    var hz;
    if (clamped <= split) {
        var u1 = clamped / split;
        hz = 1.5 * Math.pow(20.0 / 1.5, u1);
    } else {
        var u2 = (clamped - split) / (1.0 - split);
        hz = 20.0 + 420.0 * Math.pow(u2, 1.45);
    }
    return hz < 10 ? Math.round(hz * 10) / 10 : Math.round(hz);
}

function storyHzToSlider(hz) {
    var clamped = Math.max(1.5, Math.min(440.0, hz));
    var split = 0.28;
    if (clamped <= 20.0) {
        return split * (Math.log(clamped / 1.5) / Math.log(20.0 / 1.5));
    }
    var u2 = Math.pow((clamped - 20.0) / 420.0, 1.0 / 1.45);
    return split + (1.0 - split) * u2;
}

function getActiveMedium(state) {
    var found = MEDIUMS[0];
    for (var i = 0; i < MEDIUMS.length; i++) {
        if (MEDIUMS[i].id === state.mediumId) {
            found = MEDIUMS[i];
            break;
        }
    }
    if (found.isMystery) {
        var pick = MYSTERY_CANDIDATES[state.mysteryIndex % MYSTERY_CANDIDATES.length];
        return {
            id: found.id,
            shortLabel: state.mysteryRevealed ? pick.name : "Mystery ?",
            speed: pick.speed,
            railMaxCm: found.railMaxCm,
            isMystery: true
        };
    }
    return found;
}

function getSpeedOfSound(state) {
    return getActiveMedium(state).speed;
}

function getRailMaxCm(state) {
    return getActiveMedium(state).railMaxCm;
}

function getWavelengthCm(state) {
    return (getSpeedOfSound(state) / state.frequency) * 100.0;
}

function getPeriodMs(state) {
    return 1000.0 / state.frequency;
}

function getTravelTimeMs(state) {
    return ((state.micCm / 100.0) / getSpeedOfSound(state)) * 1000.0;
}

function getUnwrappedPhaseDeg(state) {
    return (state.micCm / getWavelengthCm(state)) * 360.0;
}

function getWrappedPhaseDeg(state) {
    var raw = getUnwrappedPhaseDeg(state) % 360.0;
    return raw < 0 ? raw + 360.0 : raw;
}

function getAlignmentErrorDeg(state) {
    var w = getWrappedPhaseDeg(state);
    return Math.min(w, 360.0 - w);
}

function isInPhase(state) {
    return getAlignmentErrorDeg(state) <= 6.0;
}

function isAntiPhase(state) {
    var w = getWrappedPhaseDeg(state);
    return Math.abs(w - 180.0) <= 12.0;
}

function getMicAmplitude(micCm, railMaxCm) {
    var frac = Math.max(0, Math.min(1, micCm / Math.max(1, railMaxCm)));
    return 0.92 - 0.16 * frac;
}

function evalCh1(tSec, freq) {
    return Math.sin(2.0 * Math.PI * freq * tSec);
}

function evalCh2(tSec, freq, micCm, speedMs, railMaxCm) {
    var delaySec = (micCm / 100.0) / speedMs;
    var amp = getMicAmplitude(micCm, railMaxCm);
    return amp * Math.sin(2.0 * Math.PI * freq * (tSec - delaySec));
}

function getSpeakerCycles(state) {
    if (state.mode === "xray") {
        return state.simTime * state.frequency;
    }
    return state.visualCycles;
}

function resetStoryTape(state) {
    state.storyTape = [];
    var lambdaCm = getWavelengthCm(state);
    var railMaxCm = getRailMaxCm(state);
    var micAmp = getMicAmplitude(state.micCm, railMaxCm);
    var delayCycles = state.micCm / lambdaCm;
    var count = 200;
    var spanCycles = 2.6;
    for (var i = 0; i < count; i++) {
        var spkCyc = state.visualCycles - spanCycles * (1.0 - i / (count - 1));
        var micCyc = spkCyc - delayCycles;
        state.storyTape.push({
            ch1: Math.sin(2.0 * Math.PI * spkCyc),
            ch2: micAmp * Math.sin(2.0 * Math.PI * micCyc),
            spkCyc: spkCyc,
            micCyc: micCyc
        });
    }
}

function resetXraySweeps(state) {
    state.sweepPhase = "armed";
    state.activeSweep = [];
    state.ghostSweeps = [];
    state.holdoffWallTimer = 0.0;
    state.triggerFlash = 0.0;
    state.sweepCount = 0;

    var windowSec = (state.timebaseMsPerDiv * 10.0) / 1000.0;
    var speedMs = getSpeedOfSound(state);
    var railMaxCm = getRailMaxCm(state);
    var count = 100;
    var spanSec = windowSec * 0.65;
    state.inputHistory = [];
    for (var i = 0; i < count; i++) {
        var t = state.simTime - spanSec * (1.0 - i / (count - 1));
        state.inputHistory.push({
            ch1: evalCh1(t, state.frequency),
            ch2: evalCh2(t, state.frequency, state.micCm, speedMs, railMaxCm)
        });
    }
}

function stepSimulation(state, wallDt) {
    var dt = Math.min(wallDt, 0.05);

    // Act 1: Wave Intro fixed-timestep delay-line propagator (constant physical speed!)
    if (state.mode === "intro") {
        state.introGateFlash = Math.max(0.0, state.introGateFlash - dt * 2.8);
        if (!state.introPaused) {
            var stepDt = 1.0 / INTRO_STEP_HZ;
            state.introStepAccum += dt;
            var gateIdx = Math.floor(INTRO_BUF_LEN * 0.52);
            var guard = 0;
            while (state.introStepAccum >= stepDt && guard < 12) {
                state.introStepAccum -= stepDt;
                guard += 1;

                // Shift wave cleanly rightward at constant physical speed!
                var buf = state.introBuffer;
                for (var bi = INTRO_BUF_LEN - 1; bi > 0; bi--) {
                    buf[bi] = buf[bi - 1];
                }

                // Drive handle at x = 0
                if (state.introDrive === "continuous") {
                    state.introPhase += state.introFreq * stepDt;
                    if (state.introPhase >= 1.0) state.introPhase -= Math.floor(state.introPhase);
                    buf[0] = Math.sin(2.0 * Math.PI * state.introPhase);
                } else if (state.introDrive === "single") {
                    if (state.introSingleActive) {
                        state.introPhase += state.introFreq * stepDt;
                        if (state.introPhase >= 1.0) {
                            state.introPhase = 0.0;
                            state.introSingleActive = false;
                            buf[0] = 0.0;
                        } else {
                            buf[0] = Math.sin(2.0 * Math.PI * state.introPhase);
                        }
                    } else {
                        buf[0] = 0.0;
                    }
                } else {
                    // Manual hand-drag mode: smooth follow so hand-drawn waves look silky
                    buf[0] = buf[0] + (state.introManualY - buf[0]) * 0.35;
                }

                // Counting gate crest detector (for Frequency lens)
                var gateVal = buf[gateIdx];
                if (!state.introGateWasHigh && gateVal > 0.72) {
                    state.introGateWasHigh = true;
                    state.introGateCount += 1;
                    state.introGateFlash = 1.0;
                } else if (state.introGateWasHigh && gateVal < 0.25) {
                    state.introGateWasHigh = false;
                }
            }
        }
        return;
    }

    // Visual cycle rate:
    // - Story mode: exact 1:1 up to 2.8 Hz, then smoothly compressed up to 3.4 cyc/s so eyes stay crisp
    // - Live mode: smooth ~1.15 cyc/s scaled gently by frequency
    var visualRate = 1.15 * (state.frequency / 440.0);
    if (state.mode === "story") {
        if (state.storyRateHz <= 2.8) {
            visualRate = state.storyRateHz;
        } else {
            var frac = Math.log(state.storyRateHz / 2.8) / Math.log(440.0 / 2.8);
            visualRate = 2.8 + 0.9 * frac;
        }
    }
    state.visualCycles += dt * visualRate;

    // Record Story rolling paper-tape seismograph (prune by cycle span for uniform horizontal scale!)
    if (state.mode === "story") {
        var lambdaCm = getWavelengthCm(state);
        var railMaxCm = getRailMaxCm(state);
        var micAmp = getMicAmplitude(state.micCm, railMaxCm);
        var delayCycles = state.micCm / lambdaCm;
        var spkCyc = state.visualCycles;
        var micCyc = spkCyc - delayCycles;
        state.storyTape.push({
            ch1: Math.sin(2.0 * Math.PI * spkCyc),
            ch2: micAmp * Math.sin(2.0 * Math.PI * micCyc),
            spkCyc: spkCyc,
            micCyc: micCyc
        });
        var minKeepCyc = spkCyc - 2.8;
        while (state.storyTape.length > 2 && state.storyTape[0].spkCyc < minKeepCyc) {
            state.storyTape.shift();
        }
    }

    if (!state.triggerEnabled) {
        state.freeRunPhaseOffset = (state.freeRunPhaseOffset + dt * 13.7) % (Math.PI * 2.0);
    }

    state.triggerFlash = Math.max(0.0, state.triggerFlash - dt * 2.6);

    for (var g = 0; g < state.ghostSweeps.length; g++) {
        state.ghostSweeps[g].age += dt;
    }

    if (state.mode !== "xray" || state.xrayPaused) {
        return;
    }

    var windowSec = (state.timebaseMsPerDiv * 10.0) / 1000.0;
    var simRate = (windowSec / 1.65) * state.xraySpeed;
    var speedMs = getSpeedOfSound(state);
    var railMax = getRailMaxCm(state);
    var substeps = 10;
    var subWallDt = dt / substeps;
    var subSimDt = simRate * subWallDt;

    for (var i = 0; i < substeps; i++) {
        var prevTime = state.simTime;
        var prevCh1 = evalCh1(prevTime, state.frequency);
        state.simTime += subSimDt;
        var currCh1 = evalCh1(state.simTime, state.frequency);
        var currCh2 = evalCh2(state.simTime, state.frequency, state.micCm, speedMs, railMax);

        if (state.sweepPhase === "holdoff") {
            state.holdoffWallTimer -= subWallDt;
            if (state.holdoffWallTimer <= 0) {
                state.sweepPhase = "armed";
            }
        }

        if (state.sweepPhase === "armed") {
            if (state.triggerEnabled) {
                if (prevCh1 <= 0 && currCh1 > 0) {
                    // Exact analytical rising zero-crossing: sin(2*pi*f*t) = 0 with cos > 0 -> f*t is an integer!
                    var exactTrig = Math.floor(state.simTime * state.frequency) / state.frequency;
                    if (exactTrig < prevTime) exactTrig = Math.ceil(prevTime * state.frequency) / state.frequency;
                    state.sweepStartSimTime = exactTrig;
                    state.sweepPhase = "sweeping";
                    state.activeSweep = [{
                        u: 0,
                        ch1: 0,
                        ch2: evalCh2(exactTrig, state.frequency, state.micCm, speedMs, railMax)
                    }];
                    state.triggerFlash = 1.0;
                    state.sweepCount += 1;
                }
            } else {
                state.sweepStartSimTime = state.simTime;
                state.sweepPhase = "sweeping";
                state.activeSweep = [{ u: 0, ch1: currCh1, ch2: currCh2 }];
                state.sweepCount += 1;
            }
        }

        if (state.sweepPhase === "sweeping") {
            var elapsed = state.simTime - state.sweepStartSimTime;
            var u = elapsed / windowSec;
            if (u >= 1.0) {
                var endT = state.sweepStartSimTime + windowSec;
                state.activeSweep.push({
                    u: 1.0,
                    ch1: evalCh1(endT, state.frequency),
                    ch2: evalCh2(endT, state.frequency, state.micCm, speedMs, railMax)
                });
                state.ghostSweeps.unshift({
                    samples: state.activeSweep,
                    age: 0,
                    triggered: state.triggerEnabled
                });
                if (state.ghostSweeps.length > 5) {
                    state.ghostSweeps.pop();
                }
                state.activeSweep = [];
                state.sweepPhase = "holdoff";
                state.holdoffWallTimer = state.triggerEnabled
                    ? (0.22 / state.xraySpeed)
                    : ((0.14 + 0.09 * Math.abs(Math.sin(state.sweepCount * 2.17))) / state.xraySpeed);
            } else if (u >= 0) {
                var last = state.activeSweep[state.activeSweep.length - 1];
                if (!last || (u - last.u) >= 0.006) {
                    state.activeSweep.push({ u: u, ch1: currCh1, ch2: currCh2 });
                }
            }
        }

        if (i % 3 === 0) {
            state.inputHistory.push({ ch1: currCh1, ch2: currCh2 });
            if (state.inputHistory.length > 110) {
                state.inputHistory.shift();
            }
        }
    }
}

function getStoryNarration(state) {
    var lambdaCm = getWavelengthCm(state);
    var cycles = state.micCm / lambdaCm;
    var wholeCycles = Math.round(cycles);

    if (state.micCm < 3.0) {
        return {
            headline: "Right next to the speaker — zero delay!",
            detail: "Every puff hits the mic the instant it leaves. Both pistons push UP together.",
            tone: "mint"
        };
    }
    if (isInPhase(state) && wholeCycles >= 1) {
        var nextNum = puffNumber(wholeCycles);
        var prevNum = puffNumber(0);
        return {
            headline: "Synced again — exactly " + wholeCycles + (wholeCycles === 1 ? " full wavelength!" : " full wavelengths!"),
            detail: "Puff #" + prevNum + " reaches the mic at the exact instant the speaker sends Puff #" + nextNum + "! That spacing (" + lambdaCm.toFixed(1) + " cm) is 1 wavelength.",
            tone: "mint"
        };
    }
    if (isAntiPhase(state)) {
        return {
            headline: "Opposite Seesaw! (Half a wavelength off)",
            detail: "While the speaker pushes air OUT (↑), the mic is being pulled IN (↓). Keep sliding right until they bounce together again!",
            tone: "amber"
        };
    }
    return {
        headline: "Yellow is late because the puff has to travel!",
        detail: "Watch any numbered puff (#1, #2, #3) leave the speaker first, cross the air, and bump the mic later — that wait is the shift between the two lines.",
        tone: "cyan"
    };
}

function analyzeMeasurement(state) {
    var trueSpeed = getSpeedOfSound(state);
    var lambdaCm = getWavelengthCm(state);
    var isHiddenMystery = (state.mediumId === "mystery" && !state.mysteryRevealed);

    if (state.pin1Cm === null) {
        return {
            hasPin1: false, hasBothPins: false, deltaXCm: 0, cyclesSpanned: 0,
            measuredSpeed: 0, trueSpeed: trueSpeed, errorPct: 0, status: "none",
            key: "feedback.none", args: []
        };
    }

    var endCm = state.pin2Cm !== null ? state.pin2Cm : state.micCm;
    var deltaXCm = Math.abs(endCm - state.pin1Cm);
    var cyclesSpanned = deltaXCm / lambdaCm;
    var measuredSpeed = state.frequency * (deltaXCm / 100.0);
    var errorPct = (Math.abs(measuredSpeed - trueSpeed) / trueSpeed) * 100.0;

    if (state.pin2Cm === null) {
        return {
            hasPin1: true, hasBothPins: false, deltaXCm: deltaXCm,
            cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
            trueSpeed: trueSpeed, errorPct: errorPct, status: "partial",
            key: "feedback.partial", args: [Math.round(cyclesSpanned * 360)]
        };
    }

    if (deltaXCm < 1.5) {
        return {
            hasPin1: true, hasBothPins: true, deltaXCm: deltaXCm,
            cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
            trueSpeed: trueSpeed, errorPct: 100, status: "warn",
            key: "feedback.same", args: []
        };
    }

    if (Math.abs(cyclesSpanned - 0.5) < 0.14) {
        return {
            hasPin1: true, hasBothPins: true, deltaXCm: deltaXCm,
            cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
            trueSpeed: trueSpeed, errorPct: errorPct, status: "warn",
            key: "feedback.half", args: []
        };
    }

    if (cyclesSpanned > 1.75) {
        var n = Math.max(2, Math.round(cyclesSpanned));
        return {
            hasPin1: true, hasBothPins: true, deltaXCm: deltaXCm,
            cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
            trueSpeed: trueSpeed, errorPct: errorPct, status: "warn",
            key: "feedback.multi",
            args: [n, (deltaXCm / n).toFixed(1), (measuredSpeed / n).toFixed(1)]
        };
    }

    if (errorPct <= 1.5) {
        return {
            hasPin1: true, hasBothPins: true, deltaXCm: deltaXCm,
            cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
            trueSpeed: trueSpeed, errorPct: errorPct, status: "exact",
            key: isHiddenMystery ? "feedback.exact_mystery" : "feedback.exact",
            args: isHiddenMystery ? [] : [errorPct.toFixed(1), trueSpeed.toFixed(1)]
        };
    }

    if (errorPct <= 5.0) {
        return {
            hasPin1: true, hasBothPins: true, deltaXCm: deltaXCm,
            cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
            trueSpeed: trueSpeed, errorPct: errorPct, status: "close",
            key: isHiddenMystery ? "feedback.close_mystery" : "feedback.close",
            args: isHiddenMystery ? [] : [errorPct.toFixed(1), trueSpeed.toFixed(1)]
        };
    }

    return {
        hasPin1: true, hasBothPins: true, deltaXCm: deltaXCm,
        cyclesSpanned: cyclesSpanned, measuredSpeed: measuredSpeed,
        trueSpeed: trueSpeed, errorPct: errorPct, status: "warn",
        key: "feedback.off", args: []
    };
}

function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
}

function initParticleSeeds() {
    var seed = 1337;
    function rand() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    }
    var cols = 48;
    var rows = 10;
    var list = [];
    for (var c = 0; c < cols; c++) {
        for (var r = 0; r < rows; r++) {
            list.push({
                u: (c + 0.15 + rand() * 0.7) / cols,
                v: (r + 0.15 + rand() * 0.7) / rows,
                r: 1.15 + rand() * 0.55
            });
        }
    }
    return list;
}
