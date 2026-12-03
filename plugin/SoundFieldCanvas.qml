import QtQuick
import "Physics.js" as Physics

Item {
    id: root

    property var simState: null
    property int frameTick: 0
    signal micMoved(real cm)

    readonly property real leftPad: 86
    readonly property real rightPad: 22
    readonly property real railWidth: Math.max(120, width - leftPad - rightPad)

    property var particles: Physics.initParticleSeeds()

    onFrameTickChanged: canvas.requestPaint()
    onWidthChanged: canvas.requestPaint()
    onHeightChanged: canvas.requestPaint()

    function cmFromMouseX(mx) {
        if (!simState) return 0;
        var railMax = Physics.getRailMaxCm(simState);
        var frac = Math.max(0, Math.min(1, (mx - leftPad) / Math.max(1, railWidth)));
        return Math.round(frac * railMax * 10) / 10;
    }

    Canvas {
        id: canvas
        anchors.fill: parent
        antialiasing: true

        onPaint: {
            var state = root.simState;
            if (!state) return;
            var ctx = getContext("2d");
            var w = width;
            var h = height;
            if (w < 40 || h < 40) return;

            ctx.reset();

            var leftPad = root.leftPad;
            var railW = root.railWidth;
            var railMaxCm = Physics.getRailMaxCm(state);
            var hasCaliper = (state.mode === "live" && state.pin1Cm !== null);
            var rulerH = hasCaliper ? 42 : 28;
            var chamberTop = 7;
            var chamberBottom = h - rulerH - 5;
            var chamberH = Math.max(50, chamberBottom - chamberTop);
            var centerY = chamberTop + chamberH * 0.5;

            function cmToX(cm) {
                return leftPad + (cm / railMaxCm) * railW;
            }

            var spkCycles = Physics.getSpeakerCycles(state);
            var omegaT = 2.0 * Math.PI * spkCycles;
            var lambdaCm = Physics.getWavelengthCm(state);
            var kCm = (2.0 * Math.PI) / lambdaCm;
            var lambdaPx = (lambdaCm / railMaxCm) * railW;
            // Physically accurate acoustic coupling:
            // Speaker cone displacement xi(0,t) = -cos(wt); forward velocity & air pressure p(0,t) = +sin(wt)
            var coneDisp = -Math.cos(omegaT);
            var ch1Now = Math.sin(omegaT);
            var micAmp = Physics.getMicAmplitude(state.micCm, railMaxCm);
            var ch2Now = micAmp * Math.sin(omegaT - kCm * state.micCm);
            var aligned = Physics.isInPhase(state);
            var micX = cmToX(state.micCm);

            // Outer panel fill
            ctx.fillStyle = "#070b12";
            ctx.fillRect(0, 0, w, h);

            // Acoustic chamber box
            ctx.save();
            Physics.roundRectPath(ctx, leftPad - 3, chamberTop, railW + 6, chamberH, 7);
            ctx.fillStyle = "#05090f";
            ctx.fill();
            ctx.strokeStyle = "#192434";
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.clip();

            // 1. High-contrast crowded-air vs spread-out-air vertical pressure mist
            var bandSteps = 72;
            var bandW = railW / bandSteps;
            for (var b = 0; b < bandSteps; b++) {
                var cmB = ((b + 0.5) / bandSteps) * railMaxCm;
                var pB = Math.sin(omegaT - kCm * cmB);
                if (pB > 0.04) {
                    ctx.fillStyle = "rgba(56, 232, 255, " + (pB * pB * 0.14).toFixed(4) + ")";
                    ctx.fillRect(leftPad + b * bandW, chamberTop, bandW + 1, chamberH);
                } else if (pB < -0.1) {
                    ctx.fillStyle = "rgba(2, 5, 10, " + (pB * pB * 0.45).toFixed(4) + ")";
                    ctx.fillRect(leftPad + b * bandW, chamberTop, bandW + 1, chamberH);
                }
            }

            // Center normal-pressure axis
            ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
            if (ctx.setLineDash) ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(leftPad, centerY);
            ctx.lineTo(leftPad + railW, centerY);
            ctx.stroke();
            if (ctx.setLineDash) ctx.setLineDash([]);

            // Subtle chamber density cues on left inside edge
            ctx.font = "bold 7.5px monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillStyle = "rgba(125, 232, 255, 0.48)";
            ctx.fillText("SQUEEZED ↑", leftPad + 6, chamberTop + 4);
            ctx.textBaseline = "bottom";
            ctx.fillStyle = "rgba(148, 163, 184, 0.38)";
            ctx.fillText("SPREAD ↓", leftPad + 6, chamberBottom - 4);

            // 2. Longitudinal air molecules (with 1 subtle tracer column so you see molecules jiggle in place!)
            if (state.showParticles) {
                var maxDispPx = Math.min(12, Math.max(4.5, (lambdaPx / (2 * Math.PI)) * 0.46));
                var pts = root.particles;
                for (var i = 0; i < pts.length; i++) {
                    var pt = pts[i];
                    var baseCm = pt.u * railMaxCm;
                    var phase = omegaT - kCm * baseCm;
                    var dispPx = -maxDispPx * Math.cos(phase);
                    var px = leftPad + pt.u * railW + dispPx;
                    var py = chamberTop + 9 + pt.v * (chamberH - 18);
                    var pVal = Math.sin(phase);
                    var normP = (pVal + 1.0) * 0.5;

                    // Highlight one single vertical slice (around u ≈ 0.36) as crisp white-gold tracer molecules
                    var isTracer = (state.mode === "story" && pt.u > 0.345 && pt.u < 0.372);
                    if (isTracer) {
                        ctx.fillStyle = "rgba(255, 236, 179, 0.92)";
                        ctx.beginPath();
                        ctx.arc(px, py, pt.r * 1.45, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        var alpha = 0.13 + normP * 0.62;
                        var rad = pt.r * (0.85 + normP * 0.46);
                        ctx.fillStyle = (pVal > 0.25)
                            ? ("rgba(125, 232, 255, " + alpha.toFixed(3) + ")")
                            : ("rgba(148, 175, 205, " + alpha.toFixed(3) + ")");
                        ctx.beginPath();
                        ctx.arc(px, py, rad, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }

            // Trigger Wavefront tracker (in X-Ray mode)
            if (state.mode === "xray" && state.triggerEnabled && state.sweepCount > 0) {
                var elapsedTrig = state.simTime - state.sweepStartSimTime;
                var wfCm = elapsedTrig * lambdaCm * state.frequency;
                if (wfCm >= 0 && wfCm <= railMaxCm) {
                    var wfX = cmToX(wfCm);
                    var grad = ctx.createLinearGradient(wfX - 14, 0, wfX + 14, 0);
                    grad.addColorStop(0, "rgba(52, 245, 160, 0)");
                    grad.addColorStop(0.5, "rgba(52, 245, 160, 0.28)");
                    grad.addColorStop(1, "rgba(52, 245, 160, 0)");
                    ctx.fillStyle = grad;
                    ctx.fillRect(wfX - 14, chamberTop, 28, chamberH);

                    ctx.strokeStyle = "rgba(52, 245, 160, 0.85)";
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(wfX, chamberTop + 3);
                    ctx.lineTo(wfX, chamberBottom - 3);
                    ctx.stroke();

                    ctx.fillStyle = "#34f5a0";
                    ctx.beginPath();
                    ctx.moveTo(wfX, centerY - 4.5);
                    ctx.lineTo(wfX + 4.5, centerY);
                    ctx.lineTo(wfX, centerY + 4.5);
                    ctx.lineTo(wfX - 4.5, centerY);
                    ctx.closePath();
                    ctx.fill();

                    var hitMic = Math.abs(wfCm - state.micCm) < 3.5;
                    ctx.font = "bold 9px monospace";
                    ctx.fillStyle = "#34f5a0";
                    ctx.textAlign = "center";
                    ctx.textBaseline = "alphabetic";
                    ctx.fillText(hitMic ? "ARRIVED AT MIC!" : "TRIGGER WAVEFRONT", wfX, chamberTop + 12);
                }
            }

            // 3. Pressure / Crowding Graph Curve p(x, t) with subtle high-pressure fill
            var waveAmpY = chamberH * 0.33;
            if (state.showPressureWave) {
                var steps = 160;
                // Soft fill under positive (squeezed) hills linking graph height -> crowded air bands!
                ctx.beginPath();
                ctx.moveTo(leftPad, centerY);
                for (var f = 0; f <= steps; f++) {
                    var cmF = (f / steps) * railMaxCm;
                    var pF = Math.max(0, Math.sin(omegaT - kCm * cmF));
                    ctx.lineTo(cmToX(cmF), centerY - waveAmpY * pF);
                }
                ctx.lineTo(leftPad + railW, centerY);
                ctx.closePath();
                ctx.fillStyle = "rgba(56, 232, 255, 0.08)";
                ctx.fill();

                ctx.beginPath();
                for (var s = 0; s <= steps; s++) {
                    var cmS = (s / steps) * railMaxCm;
                    var sx = cmToX(cmS);
                    var sy = centerY - waveAmpY * Math.sin(omegaT - kCm * cmS);
                    if (s === 0) ctx.moveTo(sx, sy);
                    else ctx.lineTo(sx, sy);
                }
                ctx.strokeStyle = "rgba(56, 232, 255, 0.22)";
                ctx.lineWidth = 5;
                ctx.stroke();

                ctx.strokeStyle = "rgba(115, 235, 255, 0.82)";
                ctx.lineWidth = 1.7;
                ctx.stroke();
            }

            // 4. Numbered Air Puff Badges (#1, #2, #3, #4) riding every traveling compression crest!
            var nMax = Math.floor(spkCycles - 0.25);
            var nMin = Math.ceil(spkCycles - 0.25 - railMaxCm / lambdaCm);
            ctx.font = "bold 9px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            for (var n = nMin; n <= nMax; n++) {
                var peakCm = lambdaCm * (spkCycles - n - 0.25);
                if (peakCm < 1.5 || peakCm > railMaxCm - 1.5) continue;
                var pxP = cmToX(peakCm);
                var pyP = centerY - waveAmpY - 11;
                if (pyP < chamberTop + 11) pyP = chamberTop + 11;
                var touchingMic = Math.abs(peakCm - state.micCm) < 4.5;
                var tag = Physics.puffTag(n);

                Physics.roundRectPath(ctx, pxP - 11, pyP - 8, 22, 15, 7);
                ctx.fillStyle = touchingMic ? "rgba(255, 176, 32, 0.95)" : "rgba(8, 26, 38, 0.90)";
                ctx.fill();
                ctx.strokeStyle = touchingMic ? "#fff4d6" : "rgba(56, 232, 255, 0.85)";
                ctx.lineWidth = touchingMic ? 1.5 : 1.1;
                ctx.stroke();

                ctx.fillStyle = touchingMic ? "#0b0f17" : "#7eeeff";
                ctx.fillText(tag, pxP, pyP + 0.5);
            }

            // Shaded pin span inside chamber (Lab mode)
            if (state.mode === "live" && state.pin1Cm !== null) {
                var px1 = cmToX(state.pin1Cm);
                var px2 = cmToX(state.pin2Cm !== null ? state.pin2Cm : state.micCm);
                var minX = Math.min(px1, px2);
                var spanW = Math.abs(px2 - px1);
                if (spanW > 2) {
                    ctx.fillStyle = (state.pin2Cm !== null)
                        ? "rgba(52, 245, 160, 0.08)"
                        : "rgba(255, 176, 32, 0.07)";
                    ctx.fillRect(minX, chamberTop, spanW, chamberH);
                }
                if (ctx.setLineDash) ctx.setLineDash([3, 3]);
                ctx.strokeStyle = "rgba(52, 245, 160, 0.55)";
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(px1, chamberTop);
                ctx.lineTo(px1, chamberBottom);
                if (state.pin2Cm !== null) {
                    ctx.moveTo(px2, chamberTop);
                    ctx.lineTo(px2, chamberBottom);
                }
                ctx.stroke();
                if (ctx.setLineDash) ctx.setLineDash([]);
            }

            ctx.restore(); // end chamber clip

            // 5. Realistic Cutaway Speaker Assembly (magnet + moving voice-coil + basket + flexing diaphragm)
            var coneH = Math.min(76, chamberH * 0.62);
            var coneHalf = coneH / 2;
            var strokePx = coneDisp * 6.5; // real physical back-and-forth piston motion!
            var basketX = leftPad - 10; // fixed speaker rim anchored cleanly left of the chamber wall
            var cabW = 30;
            var cabX = basketX - cabW - 22;

            // Acoustic compression burst glow right off the diaphragm when pushing forward (ch1Now > 0)
            if (ch1Now > 0.1) {
                var burstGrad = ctx.createRadialGradient(leftPad + 2, centerY, 2, leftPad + 8, centerY, 28);
                burstGrad.addColorStop(0, "rgba(56, 232, 255, " + (ch1Now * 0.34).toFixed(3) + ")");
                burstGrad.addColorStop(1, "rgba(56, 232, 255, 0)");
                ctx.fillStyle = burstGrad;
                ctx.beginPath();
                ctx.arc(leftPad + 2, centerY, 28, -Math.PI * 0.5, Math.PI * 0.5);
                ctx.fill();
            }

            // Speaker magnet housing
            Physics.roundRectPath(ctx, cabX, centerY - 22, cabW, 44, 5);
            ctx.fillStyle = "#101723";
            ctx.fill();
            ctx.strokeStyle = "#2b3b52";
            ctx.lineWidth = 1.2;
            ctx.stroke();

            // Outer speaker basket frame connecting magnet to rim
            ctx.strokeStyle = "#2b3b52";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cabX + cabW, centerY - 14);
            ctx.lineTo(basketX, centerY - coneHalf);
            ctx.moveTo(cabX + cabW, centerY + 14);
            ctx.lineTo(basketX, centerY + coneHalf);
            ctx.stroke();

            // Moving copper voice-coil piston connected directly to cone apex!
            var coilRightX = cabX + cabW + 7 + strokePx;
            ctx.fillStyle = "#1f2e42";
            ctx.fillRect(cabX + 6, centerY - 11, 18, 22);
            ctx.fillStyle = "#c8893c";
            ctx.fillRect(coilRightX - 16, centerY - 8, 16, 16);
            ctx.strokeStyle = "#e6ae65";
            ctx.lineWidth = 0.8;
            ctx.strokeRect(coilRightX - 16, centerY - 8, 16, 16);

            // Moving cone diaphragm anchored smoothly to rim via flexible rubber surround!
            var rimFlexX = basketX + strokePx * 0.72;
            ctx.beginPath();
            ctx.moveTo(coilRightX, centerY - 8);
            ctx.lineTo(rimFlexX, centerY - coneHalf + 3);
            ctx.quadraticCurveTo(basketX + 3, centerY - coneHalf + 1, basketX, centerY - coneHalf);
            ctx.lineTo(rimFlexX, centerY - coneHalf + 3);
            ctx.lineTo(rimFlexX, centerY + coneHalf - 3);
            ctx.lineTo(coilRightX, centerY + 8);
            ctx.closePath();
            ctx.fillStyle = ch1Now > 0.15 ? "#294b6b" : "#1a2738";
            ctx.fill();
            ctx.strokeStyle = (state.triggerFlash > 0.1) ? "#34f5a0" : "#38e8ff";
            ctx.lineWidth = 1.6;
            ctx.stroke();

            // Rubber surround flex arcs at top and bottom of basket
            ctx.strokeStyle = "#4b627d";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(basketX, centerY - coneHalf);
            ctx.lineTo(rimFlexX, centerY - coneHalf + 3);
            ctx.moveTo(basketX, centerY + coneHalf);
            ctx.lineTo(rimFlexX, centerY + coneHalf - 3);
            ctx.stroke();

            // Center dust cap
            ctx.beginPath();
            ctx.arc(coilRightX + 2, centerY, 6, -Math.PI * 0.5, Math.PI * 0.5);
            ctx.fillStyle = "#0e1724";
            ctx.fill();
            ctx.strokeStyle = "#38e8ff";
            ctx.lineWidth = 1.1;
            ctx.stroke();

            // Dynamic PUSH -> / <- PULL mechanical label centered cleanly in speaker column
            var spkCenterX = (cabX + basketX) / 2;
            ctx.font = "bold 8.5px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillStyle = "#38e8ff";
            ctx.fillText(state.mode === "story" ? "SPEAKER" : "CH1", spkCenterX, chamberTop + 11);

            var pushing = ch1Now >= 0;
            ctx.fillStyle = pushing ? "#38e8ff" : "#64748b";
            ctx.fillText(pushing ? "PUSH →" : "← PULL", spkCenterX, chamberBottom - 2);

            // Live CH1 dot on wave at x = 0
            if (state.showPressureWave) {
                var y1 = centerY - waveAmpY * ch1Now;
                ctx.fillStyle = "rgba(56, 232, 255, 0.34)";
                ctx.beginPath();
                ctx.arc(leftPad, y1, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#38e8ff";
                ctx.beginPath();
                ctx.arc(leftPad, y1, 4.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#ffffff";
                ctx.beginPath();
                ctx.arc(leftPad, y1, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }

            // 6. Microphone assembly & CH2 probe
            var accent = aligned ? "#34f5a0" : "#ffb020";
            ctx.strokeStyle = aligned ? "rgba(52, 245, 160, 0.72)" : "rgba(255, 176, 32, 0.48)";
            ctx.lineWidth = aligned ? 1.8 : 1.3;
            ctx.beginPath();
            ctx.moveTo(micX, chamberTop + 4);
            ctx.lineTo(micX, chamberBottom + 6);
            ctx.stroke();

            if (state.showPressureWave) {
                var y2 = centerY - waveAmpY * ch2Now;
                ctx.fillStyle = "rgba(255, 176, 32, 0.34)";
                ctx.beginPath();
                ctx.arc(micX, y2, 8.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#ffb020";
                ctx.beginPath();
                ctx.arc(micX, y2, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#ffffff";
                ctx.beginPath();
                ctx.arc(micX, y2, 1.9, 0, Math.PI * 2);
                ctx.fill();
            }

            var micY = chamberBottom - 20;
            if (aligned) {
                ctx.fillStyle = "rgba(52, 245, 160, 0.22)";
                ctx.beginPath();
                ctx.arc(micX, micY, 17, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.strokeStyle = "#64748b";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(micX, micY + 7);
            ctx.lineTo(micX, chamberBottom + 5);
            ctx.stroke();

            Physics.roundRectPath(ctx, micX - 1, micY - 6, 18, 12, 4);
            ctx.fillStyle = "#1c2533";
            ctx.fill();
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.4;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(micX - 1, micY, 6, Math.PI * 0.5, Math.PI * 1.5);
            ctx.fillStyle = "#2d3b4e";
            ctx.fill();
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            // Mic floating badge
            var wrappedDeg = Math.round(Physics.getWrappedPhaseDeg(state));
            var badge = "";
            if (state.mode === "story") {
                var cycNow = Math.round(state.micCm / lambdaCm);
                badge = aligned
                    ? ("MIC " + state.micCm.toFixed(0) + " cm · SYNCED (" + cycNow + "λ)")
                    : (Physics.isAntiPhase(state)
                        ? ("MIC " + state.micCm.toFixed(0) + " cm · SEESAW (½λ)")
                        : ("MIC " + state.micCm.toFixed(1) + " cm · DRAG ↔"));
            } else {
                badge = aligned
                    ? ("MIC " + state.micCm.toFixed(1) + " cm · IN PHASE ✓")
                    : ("MIC " + state.micCm.toFixed(1) + " cm · " + wrappedDeg + "°");
            }
            ctx.font = "bold 9px monospace";
            var bw = ctx.measureText(badge).width + 12;
            var bh = 16;
            var bx = Math.max(leftPad + 3, Math.min(leftPad + railW - bw - 3, micX - bw / 2));
            var by = chamberBottom - 17;

            if (micX + 24 + bw < leftPad + railW) {
                bx = micX + 22;
            } else if (micX - 14 - bw > leftPad) {
                bx = micX - 14 - bw;
            }

            Physics.roundRectPath(ctx, bx, by, bw, bh, 5);
            ctx.fillStyle = aligned ? "rgba(6, 46, 32, 0.94)" : "rgba(11, 18, 28, 0.94)";
            ctx.fill();
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.1;
            ctx.stroke();

            ctx.fillStyle = aligned ? "#34f5a0" : "#ffd17a";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(badge, bx + bw / 2, by + bh / 2 + 0.5);

            // 7. Precision Ruler & Caliper
            var rulerTop = chamberBottom + 5;
            var rulerBoxH = h - rulerTop - 4;
            Physics.roundRectPath(ctx, leftPad - 3, rulerTop, railW + 6, rulerBoxH, 5);
            ctx.fillStyle = "#0e1521";
            ctx.fill();
            ctx.strokeStyle = "#1e2b3d";
            ctx.lineWidth = 1;
            ctx.stroke();

            var majorStep = railMaxCm > 200 ? 20 : 10;
            var medStep = majorStep / 2;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.font = "9px monospace";

            for (var cm = 0; cm <= railMaxCm; cm += 1) {
                var tx = cmToX(cm);
                var isMajor = (cm % majorStep === 0);
                var isMed = (cm % medStep === 0);
                if (!isMajor && !isMed && railMaxCm > 200 && cm % 2 !== 0) continue;
                var tickH = isMajor ? 9 : (isMed ? 6 : 3);
                ctx.strokeStyle = isMajor ? "#64748b" : (isMed ? "#3b4a61" : "#222e3f");
                ctx.lineWidth = isMajor ? 1.1 : 0.8;
                ctx.beginPath();
                ctx.moveTo(tx, rulerTop);
                ctx.lineTo(tx, rulerTop + tickH);
                ctx.stroke();

                if (isMajor) {
                    ctx.fillStyle = "#8fa3be";
                    ctx.fillText(cm === 0 ? "0cm" : String(cm), tx, rulerTop + 10);
                }
            }

            // Mic thumb triangle on ruler
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.moveTo(micX, rulerTop);
            ctx.lineTo(micX - 5, rulerTop + 8);
            ctx.lineTo(micX + 5, rulerTop + 8);
            ctx.closePath();
            ctx.fill();

            // Wavelength caliper bracket (Lab mode)
            if (state.mode === "live" && state.pin1Cm !== null) {
                var cx1 = cmToX(state.pin1Cm);
                var endCm = (state.pin2Cm !== null) ? state.pin2Cm : state.micCm;
                var cx2 = cmToX(endCm);
                var brY = rulerTop + 26;
                var deltaCm = Math.abs(endCm - state.pin1Cm);
                var cyc = deltaCm / lambdaCm;
                var isOneL = Math.abs(cyc - 1.0) < 0.04;
                var cColor = (state.pin2Cm !== null) ? (isOneL ? "#34f5a0" : "#38e8ff") : "#ffb020";

                ctx.strokeStyle = cColor;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(cx1, rulerTop + 20);
                ctx.lineTo(cx1, brY);
                ctx.lineTo(cx2, brY);
                ctx.lineTo(cx2, rulerTop + 20);
                ctx.stroke();

                ctx.fillStyle = "#34f5a0";
                ctx.beginPath();
                ctx.arc(cx1, rulerTop + 20, 2.8, 0, Math.PI * 2);
                ctx.fill();
                if (state.pin2Cm !== null) {
                    ctx.fillStyle = cColor;
                    ctx.beginPath();
                    ctx.arc(cx2, rulerTop + 20, 2.8, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (Math.abs(cx2 - cx1) > 46) {
                    var midX = (cx1 + cx2) / 2;
                    var cText = (state.pin2Cm !== null)
                        ? ("λ = " + deltaCm.toFixed(1) + " cm")
                        : ("Δx = " + deltaCm.toFixed(1) + " cm (" + Math.round(cyc * 360) + "°)");
                    ctx.font = "bold 9px monospace";
                    var ctw = ctx.measureText(cText).width + 10;
                    ctx.fillStyle = "#09101a";
                    ctx.fillRect(midX - ctw / 2, brY - 6, ctw, 12);
                    ctx.fillStyle = cColor;
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.fillText(cText, midX, brY);
                }
            }
        }
    }

    MouseArea {
        anchors.fill: parent
        cursorShape: pressed ? Qt.ClosedHandCursor : Qt.SizeHorCursor
        onPressed: function(mouse) { root.micMoved(root.cmFromMouseX(mouse.x)); }
        onPositionChanged: function(mouse) { if (pressed) root.micMoved(root.cmFromMouseX(mouse.x)); }
        onWheel: function(wheel) {
            if (!root.simState) return;
            var railMax = Physics.getRailMaxCm(root.simState);
            var step = (wheel.modifiers & Qt.ShiftModifier) ? 2.0 : 0.2;
            var delta = wheel.angleDelta.y > 0 ? -step : step;
            var next = Math.max(0, Math.min(railMax, Math.round((root.simState.micCm + delta) * 10) / 10));
            root.micMoved(next);
        }
    }
}
