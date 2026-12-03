import QtQuick
import "Physics.js" as Physics

Item {
    id: root

    property var simState: null
    property int frameTick: 0

    onFrameTickChanged: canvas.requestPaint()
    onWidthChanged: canvas.requestPaint()
    onHeightChanged: canvas.requestPaint()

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
            if (w < 60 || h < 60) return;

            ctx.reset();
            ctx.fillStyle = "#070b11";
            ctx.fillRect(0, 0, w, h);

            if (state.mode === "story") {
                paintStory(ctx, state, w, h);
            } else if (state.mode === "xray") {
                paintXray(ctx, state, w, h);
            } else {
                paintLive(ctx, state, w, h);
            }
        }

        function drawBanner(ctx, centerX, centerY, text, textColor, bgColor) {
            ctx.save();
            ctx.font = "bold 9px monospace";
            var tw = ctx.measureText(text).width;
            var pw = tw + 14;
            var ph = 17;
            Physics.roundRectPath(ctx, centerX - pw / 2, centerY - ph / 2, pw, ph, 4);
            ctx.fillStyle = bgColor;
            ctx.fill();
            ctx.strokeStyle = textColor;
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = textColor;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(text, centerX, centerY + 0.5);
            ctx.restore();
        }

        function drawPuffPill(ctx, x, y, tag, isCh1) {
            ctx.save();
            ctx.font = "bold 8.5px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            Physics.roundRectPath(ctx, x - 10, y - 7, 20, 14, 6);
            ctx.fillStyle = isCh1 ? "rgba(6, 28, 40, 0.92)" : "rgba(42, 26, 6, 0.92)";
            ctx.fill();
            ctx.strokeStyle = isCh1 ? "#38e8ff" : "#ffb020";
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = isCh1 ? "#8cf2ff" : "#ffd580";
            ctx.fillText(tag, x, y + 0.5);
            ctx.restore();
        }

        function drawPushPullTicks(ctx, x, scrY, scrH) {
            ctx.save();
            ctx.font = "bold 8px monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
            ctx.fillText("PUSH ↑", x, scrY + 12);
            ctx.fillText("0", x, scrY + scrH / 2 - 7);
            ctx.fillText("PULL ↓", x, scrY + scrH - 12);
            ctx.restore();
        }

        // ============================================================
        // ACT 1: STORY MODE — Bouncing Pistons + Rolling Seismograph Tape
        // ============================================================
        function paintStory(ctx, state, w, h) {
            var padX = 10;
            var padTop = 21;
            var padBot = 17;
            var gap = 10;
            var pistonW = 114;
            var tapeX = padX;
            var tapeW = w - padX * 2 - pistonW - gap;
            var tapeY = padTop;
            var tapeH = h - padTop - padBot;
            var centerY = tapeY + tapeH * 0.5;
            var ampY = tapeH * 0.32;

            // Header labels
            ctx.font = "bold 9px monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
            ctx.fillStyle = "#38e8ff";
            ctx.fillText("● SPEAKER PUSH", tapeX + 2, tapeY - 6);
            var spkW = ctx.measureText("● SPEAKER PUSH").width;
            ctx.fillStyle = "#ffb020";
            ctx.fillText("● MIC FEELS IT", tapeX + spkW + 12, tapeY - 6);

            ctx.textAlign = "right";
            ctx.fillStyle = "#94a3b8";
            var rateText = state.storyRateHz < 10
                ? (state.storyRateHz.toFixed(1) + " pushes/sec")
                : (Math.round(state.storyRateHz) + " pushes/sec");
            ctx.fillText(
                state.storyRateHz > 25 ? (rateText + " · visuals slowed for eyes") : (rateText + " · 1:1 slow motion"),
                tapeX + tapeW - 2,
                tapeY - 6
            );

            // Tape background
            Physics.roundRectPath(ctx, tapeX, tapeY, tapeW, tapeH, 7);
            var bg = ctx.createLinearGradient(tapeX, tapeY, tapeX + tapeW, tapeY);
            bg.addColorStop(0, "#04090d");
            bg.addColorStop(1, "#071411");
            ctx.fillStyle = bg;
            ctx.fill();

            ctx.save();
            ctx.clip();

            // Subtle horizontal grid lines
            ctx.strokeStyle = "rgba(52, 211, 153, 0.09)";
            ctx.lineWidth = 1;
            for (var r = 1; r < 6; r++) {
                var gy = tapeY + (r / 6) * tapeH;
                ctx.beginPath();
                ctx.moveTo(tapeX, gy);
                ctx.lineTo(tapeX + tapeW, gy);
                ctx.stroke();
            }
            // Center zero line
            ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
            ctx.beginPath();
            ctx.moveTo(tapeX, centerY);
            ctx.lineTo(tapeX + tapeW, centerY);
            ctx.stroke();

            // Subtle vertical time ticks
            for (var c = 1; c < 8; c++) {
                var gx = tapeX + (c / 8) * tapeW;
                ctx.strokeStyle = "rgba(52, 211, 153, 0.07)";
                ctx.beginPath();
                ctx.moveTo(gx, tapeY);
                ctx.lineTo(gx, tapeY + tapeH);
                ctx.stroke();
            }

            drawPushPullTicks(ctx, tapeX + 6, tapeY, tapeH);

            var tape = state.storyTape;
            if (tape && tape.length > 2) {
                var n = tape.length;
                var nowX = tapeX + tapeW - 8;
                var usableW = tapeW - 14;
                var latestCyc = tape[n - 1].spkCyc;
                var spanCycles = 2.6;

                function cycToX(cyc) {
                    return nowX - ((latestCyc - cyc) / spanCycles) * usableW;
                }

                function drawTapeWave(key, color) {
                    function build() {
                        ctx.beginPath();
                        var started = false;
                        for (var i = 0; i < n; i++) {
                            var px = cycToX(tape[i].spkCyc);
                            if (px < tapeX - 6) continue;
                            var py = centerY - tape[i][key] * ampY;
                            if (!started) {
                                ctx.moveTo(px, py);
                                started = true;
                            } else {
                                ctx.lineTo(px, py);
                            }
                        }
                    }
                    ctx.save();
                    ctx.lineJoin = "round";
                    ctx.lineCap = "round";
                    build();
                    ctx.strokeStyle = color;
                    ctx.globalAlpha = 0.22;
                    ctx.lineWidth = 6.5;
                    ctx.stroke();
                    build();
                    ctx.globalAlpha = 0.96;
                    ctx.lineWidth = 2.2;
                    ctx.stroke();
                    ctx.restore();
                }

                drawTapeWave("ch1", "#38e8ff");
                drawTapeWave("ch2", "#ffb020");

                // Detect & stamp numbered puffs (#1..#4) on both blue (speaker) and yellow (mic) crests!
                var spkPeaks = [];
                var micPeaks = [];
                for (var j = 1; j < n; j++) {
                    var pxJ = cycToX(tape[j].spkCyc);
                    if (pxJ < tapeX + 46 || pxJ > nowX - 12) continue;

                    var c1Prev = Math.floor(tape[j - 1].spkCyc - 0.25);
                    var c1Curr = Math.floor(tape[j].spkCyc - 0.25);
                    if (c1Curr > c1Prev) {
                        var y1P = centerY - ampY - 12;
                        drawPuffPill(ctx, pxJ, y1P, Physics.puffTag(c1Curr), true);
                        spkPeaks.push({ x: pxJ, cyc: c1Curr });
                    }

                    var c2Prev = Math.floor(tape[j - 1].micCyc - 0.25);
                    var c2Curr = Math.floor(tape[j].micCyc - 0.25);
                    if (c2Curr > c2Prev) {
                        var micAmp = Physics.getMicAmplitude(state.micCm, Physics.getRailMaxCm(state));
                        var y2P = centerY - ampY * micAmp + 13;
                        drawPuffPill(ctx, pxJ, y2P, Physics.puffTag(c2Curr), false);
                        micPeaks.push({ x: pxJ, cyc: c2Curr });
                    }
                }

                // Draw glowing connector between the newest matching pair (same puff # on blue & yellow!)
                var matched = null;
                for (var m = micPeaks.length - 1; m >= 0 && !matched; m--) {
                    for (var k = spkPeaks.length - 1; k >= 0; k--) {
                        if (spkPeaks[k].cyc === micPeaks[m].cyc) {
                            matched = { xBlue: spkPeaks[k].x, xYellow: micPeaks[m].x, tag: Physics.puffTag(micPeaks[m].cyc) };
                            break;
                        }
                    }
                }
                if (matched && Math.abs(matched.xYellow - matched.xBlue) > 10) {
                    var brY = tapeY + tapeH - 16;
                    ctx.save();
                    ctx.strokeStyle = "rgba(255, 209, 122, 0.85)";
                    ctx.lineWidth = 1.4;
                    ctx.beginPath();
                    ctx.moveTo(matched.xBlue, brY - 5);
                    ctx.lineTo(matched.xBlue, brY);
                    ctx.lineTo(matched.xYellow, brY);
                    ctx.lineTo(matched.xYellow, brY - 5);
                    ctx.stroke();

                    var mid = (matched.xBlue + matched.xYellow) / 2;
                    var gapLbl = "Puff " + matched.tag + " travel delay";
                    ctx.font = "bold 8.5px monospace";
                    var gw = ctx.measureText(gapLbl).width + 8;
                    if (Math.abs(matched.xYellow - matched.xBlue) > gw * 0.7) {
                        ctx.fillStyle = "#061018";
                        ctx.fillRect(mid - gw / 2, brY - 6, gw, 11);
                        ctx.fillStyle = "#ffd17a";
                        ctx.textAlign = "center";
                        ctx.textBaseline = "middle";
                        ctx.fillText(gapLbl, mid, brY);
                    }
                    ctx.restore();
                }

                // Glowing writing nibs at the right edge ("NOW")
                var latest = tape[n - 1];
                drawBeamDot(ctx, nowX, centerY - latest.ch2 * ampY, "#ffb020");
                drawBeamDot(ctx, nowX, centerY - latest.ch1 * ampY, "#38e8ff");
            }
            ctx.restore();

            Physics.roundRectPath(ctx, tapeX, tapeY, tapeW, tapeH, 7);
            ctx.strokeStyle = Physics.isInPhase(state) ? "rgba(52, 245, 160, 0.55)" : "#1d332c";
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Footer hint under tape
            ctx.font = "8.5px monospace";
            ctx.fillStyle = "#64748b";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText("← older pushes roll left · newest arrives at right →", tapeX + tapeW / 2, tapeY + tapeH + 4);

            // Right side panel: Two Bouncing Push-Pull Pistons (Speaker vs. Mic)
            var pX = tapeX + tapeW + gap;
            ctx.save();
            ctx.font = "bold 9px monospace";
            ctx.fillStyle = "#94a3b8";
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillText("BOUNCE NOW", pX + pistonW / 2, tapeY - 6);

            Physics.roundRectPath(ctx, pX, tapeY, pistonW, tapeH, 7);
            ctx.fillStyle = "#060c14";
            ctx.fill();
            ctx.strokeStyle = Physics.isInPhase(state) ? "rgba(52, 245, 160, 0.5)" : "#1c2a3a";
            ctx.lineWidth = 1.2;
            ctx.stroke();

            var latestSample = (tape && tape.length > 0) ? tape[tape.length - 1] : { ch1: 0, ch2: 0 };
            var col1X = pX + pistonW * 0.30;
            var col2X = pX + pistonW * 0.70;

            // Zero line across pistons
            ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
            if (ctx.setLineDash) ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(pX + 8, centerY);
            ctx.lineTo(pX + pistonW - 8, centerY);
            ctx.stroke();
            if (ctx.setLineDash) ctx.setLineDash([]);

            function drawPiston(cx, val, color, title) {
                var trackTop = centerY - ampY - 8;
                var trackH = (ampY + 8) * 2;
                Physics.roundRectPath(ctx, cx - 10, trackTop, 20, trackH, 10);
                ctx.fillStyle = "#0b1320";
                ctx.fill();
                ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
                ctx.lineWidth = 1;
                ctx.stroke();

                var py = centerY - val * ampY;
                // Filled push/pull bar from center zero to current bounce height
                ctx.fillStyle = color;
                ctx.globalAlpha = 0.35;
                var barY = Math.min(centerY, py);
                var barH = Math.abs(py - centerY);
                ctx.fillRect(cx - 5, barY, 10, barH);
                ctx.globalAlpha = 1.0;

                // Bouncing puck
                drawBeamDot(ctx, cx, py, color);

                ctx.font = "bold 8.5px monospace";
                ctx.fillStyle = color;
                ctx.textAlign = "center";
                ctx.textBaseline = "bottom";
                ctx.fillText(title, cx, tapeY + tapeH - 5);
            }

            drawPiston(col1X, latestSample.ch1, "#38e8ff", "SPK");
            drawPiston(col2X, latestSample.ch2, "#ffb020", "MIC");

            // Status footer under pistons
            ctx.font = "bold 8.5px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            if (Physics.isInPhase(state)) {
                ctx.fillStyle = "#34f5a0";
                ctx.fillText("TOGETHER ✓", pX + pistonW / 2, tapeY + tapeH + 4);
            } else if (Physics.isAntiPhase(state)) {
                ctx.fillStyle = "#ffb020";
                ctx.fillText("SEESAW ↕", pX + pistonW / 2, tapeY + tapeH + 4);
            } else {
                ctx.fillStyle = "#94a3b8";
                ctx.fillText("MIC LAGS", pX + pistonW / 2, tapeY + tapeH + 4);
            }

            ctx.restore();
        }

        function drawCrtFrame(ctx, x, y, w, h, state, isXray) {
            ctx.save();
            ctx.font = "bold 9.5px monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
            ctx.fillStyle = "#38e8ff";
            ctx.fillText("● CH1 SPEAKER", x + 2, y - 6);
            var ch1W = ctx.measureText("● CH1 SPEAKER").width;
            ctx.fillStyle = "#ffb020";
            ctx.fillText("● CH2 MIC", x + ch1W + 12, y - 6);

            ctx.textAlign = "right";
            ctx.fillStyle = state.triggerEnabled ? "#34f5a0" : "#ff6b6b";
            var trigLbl = state.triggerEnabled ? "TRIG: CH1 0V ↗" : "TRIG: FREE-RUN";
            ctx.fillText(trigLbl + " · " + state.timebaseMsPerDiv + " ms/div", x + w - 2, y - 6);

            Physics.roundRectPath(ctx, x, y, w, h, 7);
            var g = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, 8, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.72);
            g.addColorStop(0, "#071612");
            g.addColorStop(1, "#030a08");
            ctx.fillStyle = g;
            ctx.fill();

            ctx.save();
            ctx.clip();
            var cols = 10;
            var rows = 8;
            ctx.strokeStyle = "rgba(52, 211, 153, 0.11)";
            ctx.lineWidth = 1;
            for (var c = 1; c < cols; c++) {
                var gx = x + (c / cols) * w;
                ctx.beginPath();
                ctx.moveTo(gx, y);
                ctx.lineTo(gx, y + h);
                ctx.stroke();
            }
            for (var r = 1; r < rows; r++) {
                var gy = y + (r / rows) * h;
                ctx.beginPath();
                ctx.moveTo(x, gy);
                ctx.lineTo(x + w, gy);
                ctx.stroke();
            }
            var cx = x + w / 2;
            var cy = y + h / 2;
            ctx.strokeStyle = "rgba(52, 211, 153, 0.24)";
            ctx.beginPath();
            ctx.moveTo(x, cy);
            ctx.lineTo(x + w, cy);
            ctx.moveTo(cx, y);
            ctx.lineTo(cx, y + h);
            ctx.stroke();

            if (isXray || state.triggerEnabled) {
                ctx.strokeStyle = "rgba(52, 245, 160, 0.25)";
                ctx.beginPath();
                ctx.moveTo(x + 1, y);
                ctx.lineTo(x + 1, y + h);
                ctx.stroke();
            }

            drawPushPullTicks(ctx, x + 12, y, h);
            ctx.restore();

            Physics.roundRectPath(ctx, x, y, w, h, 7);
            ctx.strokeStyle = (Physics.isInPhase(state) && state.triggerEnabled) ? "rgba(52, 245, 160, 0.55)" : "#1d332c";
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.restore();
        }

        function drawSine(ctx, scrX, scrW, centerY, ampY, fn, windowSec, color, alpha) {
            var steps = 220;
            function path() {
                ctx.beginPath();
                for (var i = 0; i <= steps; i++) {
                    var u = i / steps;
                    var px = scrX + u * scrW;
                    var py = centerY - fn(u * windowSec) * ampY;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
            }
            ctx.save();
            ctx.lineJoin = "round";
            ctx.lineCap = "round";
            if (alpha > 0.5) {
                path();
                ctx.strokeStyle = color;
                ctx.globalAlpha = alpha * 0.22;
                ctx.lineWidth = 7;
                ctx.stroke();
            }
            path();
            ctx.strokeStyle = color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = alpha > 0.5 ? 2.2 : 1.3;
            ctx.stroke();
            if (alpha > 0.7) {
                path();
                ctx.strokeStyle = "#ffffff";
                ctx.globalAlpha = 0.42;
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
            ctx.restore();
        }

        function drawSamples(ctx, scrX, scrW, centerY, ampY, samples, key, color, alpha, isActive) {
            if (!samples || samples.length < 2) return;
            function path() {
                ctx.beginPath();
                for (var i = 0; i < samples.length; i++) {
                    var px = scrX + samples[i].u * scrW;
                    var py = centerY - samples[i][key] * ampY;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
            }
            ctx.save();
            ctx.lineJoin = "round";
            ctx.lineCap = "round";
            if (isActive) {
                path();
                ctx.strokeStyle = color;
                ctx.globalAlpha = 0.24;
                ctx.lineWidth = 7;
                ctx.stroke();
            }
            path();
            ctx.strokeStyle = color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = isActive ? 2.2 : 1.4;
            ctx.stroke();
            if (isActive) {
                path();
                ctx.strokeStyle = "#ffffff";
                ctx.globalAlpha = 0.45;
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
            ctx.restore();
        }

        function drawBeamDot(ctx, x, y, color) {
            ctx.save();
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.3;
            ctx.beginPath();
            ctx.arc(x, y, 8.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1.0;
            ctx.beginPath();
            ctx.arc(x, y, 4.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(x, y, 1.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        function drawFooterAxis(ctx, scrX, bottomY, scrW, state) {
            var windowMs = state.timebaseMsPerDiv * 10.0;
            ctx.save();
            ctx.font = "9px monospace";
            ctx.fillStyle = "#64748b";
            ctx.textBaseline = "top";
            var ticks = [0, 2, 4, 6, 8, 10];
            for (var i = 0; i < ticks.length; i++) {
                var div = ticks[i];
                var tx = scrX + (div / 10.0) * scrW;
                var ms = (div / 10.0) * windowMs;
                ctx.textAlign = (div === 0) ? "left" : ((div === 10) ? "right" : "center");
                ctx.fillText(div === 0 ? "t = 0 ms" : (ms.toFixed(1) + " ms"), tx, bottomY + 4);
            }
            ctx.restore();
        }

        // ============================================================
        // ACT 3: LAB MODE — Real-Time CRT Scope with Numbered Puff Tags
        // ============================================================
        function paintLive(ctx, state, w, h) {
            var padX = 12;
            var padTop = 21;
            var padBot = 17;
            var scrX = padX;
            var scrY = padTop;
            var scrW = w - padX * 2;
            var scrH = h - padTop - padBot;

            drawCrtFrame(ctx, scrX, scrY, scrW, scrH, state, false);

            var centerY = scrY + scrH * 0.55;
            var ampY = scrH * 0.28;
            var windowMs = state.timebaseMsPerDiv * 10.0;
            var windowSec = windowMs / 1000.0;
            var speedMs = Physics.getSpeedOfSound(state);
            var railMaxCm = Physics.getRailMaxCm(state);
            var micAmp = Physics.getMicAmplitude(state.micCm, railMaxCm);
            var delaySec = (state.micCm / 100.0) / speedMs;

            ctx.save();
            Physics.roundRectPath(ctx, scrX + 1, scrY + 1, scrW - 2, scrH - 2, 6);
            ctx.clip();

            if (state.triggerEnabled) {
                drawSine(ctx, scrX, scrW, centerY, ampY, function(t) {
                    return Math.sin(2.0 * Math.PI * state.frequency * t);
                }, windowSec, "#38e8ff", 1.0);

                drawSine(ctx, scrX, scrW, centerY, ampY, function(t) {
                    return micAmp * Math.sin(2.0 * Math.PI * state.frequency * (t - delaySec));
                }, windowSec, "#ffb020", 1.0);

                // Trigger lock marker
                ctx.fillStyle = "#34f5a0";
                ctx.beginPath();
                ctx.moveTo(scrX + 1, centerY);
                ctx.lineTo(scrX + 9, centerY - 4.5);
                ctx.lineTo(scrX + 9, centerY + 4.5);
                ctx.closePath();
                ctx.fill();

                var periodMs = Physics.getPeriodMs(state);
                var travelMs = Physics.getTravelTimeMs(state);

                // Stamp matching numbered puff pills (#1, #2, #3...) on CH1 & CH2 peaks!
                // Watching Yellow #1 slide out from under Blue #1 and land under Blue #2 at 1λ is pure magic!
                var maxK = Math.ceil(windowMs / periodMs) + 1;
                var minK = -Math.ceil(travelMs / periodMs) - 1;
                for (var k = minK; k <= maxK; k++) {
                    var tBlue = (k + 0.25) * periodMs;
                    if (tBlue > 0.05 * windowMs && tBlue < 0.96 * windowMs) {
                        var xb = scrX + (tBlue / windowMs) * scrW;
                        drawPuffPill(ctx, xb, centerY - ampY - 12, Physics.puffTag(k), true);
                    }
                    var tYellow = tBlue + travelMs;
                    if (tYellow > 0.05 * windowMs && tYellow < 0.96 * windowMs) {
                        var xy = scrX + (tYellow / windowMs) * scrW;
                        drawPuffPill(ctx, xy, centerY - ampY * micAmp + 13, Physics.puffTag(k), false);
                    }
                }

                // Peak alignment & Δt callout
                if (state.showDeltaT) {
                    var shiftMs = travelMs % periodMs;
                    var aligned = Physics.isInPhase(state);
                    var peak1Ms = periodMs * 0.25;
                    var peak2Ms = peak1Ms + (aligned ? 0 : shiftMs);
                    var px1 = scrX + (peak1Ms / windowMs) * scrW;
                    var px2 = scrX + (peak2Ms / windowMs) * scrW;
                    var yP1 = centerY - ampY;
                    var yP2 = centerY - ampY * micAmp;

                    if (aligned && px1 < scrX + scrW - 10) {
                        var cyc = Math.round(travelMs / periodMs);
                        var txt = (cyc === 0)
                            ? "PEAKS ALIGNED · #1 meets #1 (0λ)"
                            : ("PEAKS ALIGNED! · Blue #" + Physics.puffNumber(cyc) + " meets Yellow #1 · Δt = " + travelMs.toFixed(2) + " ms (" + cyc + "λ)");
                        drawBanner(ctx, scrX + scrW / 2, scrY + 13, txt, "#34f5a0", "rgba(6, 46, 32, 0.92)");
                    } else if (px2 <= scrX + scrW - 8) {
                        var barY = scrY + 13;
                        if (ctx.setLineDash) ctx.setLineDash([3, 3]);
                        ctx.strokeStyle = "rgba(56, 232, 255, 0.55)";
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.moveTo(px1, barY + 6);
                        ctx.lineTo(px1, yP1);
                        ctx.stroke();

                        ctx.strokeStyle = "rgba(255, 176, 32, 0.65)";
                        ctx.beginPath();
                        ctx.moveTo(px2, barY + 6);
                        ctx.lineTo(px2, yP2);
                        ctx.stroke();
                        if (ctx.setLineDash) ctx.setLineDash([]);

                        var lbl = "Δφ = " + Math.round(Physics.getWrappedPhaseDeg(state)) + "° · shift " + shiftMs.toFixed(2) + " ms (travel Δt = " + travelMs.toFixed(2) + " ms)";
                        drawBanner(ctx, scrX + scrW / 2, barY, lbl, "#ffd17a", "rgba(10, 18, 28, 0.92)");
                    }
                }
            } else {
                var offs = [0, 0.9, 1.85, 2.75, 3.8];
                for (var i = 0; i < offs.length; i++) {
                    var ph = state.freeRunPhaseOffset + offs[i];
                    var al = (i === 0) ? 0.92 : (0.24 / i);
                    drawSine(ctx, scrX, scrW, centerY, ampY, (function(p) {
                        return function(t) { return Math.sin(2.0 * Math.PI * state.frequency * t + p); };
                    })(ph), windowSec, "#38e8ff", al);
                    drawSine(ctx, scrX, scrW, centerY, ampY, (function(p) {
                        return function(t) { return micAmp * Math.sin(2.0 * Math.PI * state.frequency * (t - delaySec) + p); };
                    })(ph), windowSec, "#ffb020", al);
                }
                drawBanner(ctx, scrX + scrW / 2, scrY + 15, "FREE-RUN (NO TRIGGER) · CH1 CANNOT LOCK — FLIP TRIGGER ON!", "#ff6b6b", "rgba(58, 14, 18, 0.90)");
            }

            ctx.restore();
            drawFooterAxis(ctx, scrX, scrY + scrH, scrW, state);
        }

        // ============================================================
        // ACT 2: TRIGGER X-RAY MODE — Slow-Mo Comparator + Sweeping Beam
        // ============================================================
        function paintXray(ctx, state, w, h) {
            var padX = 10;
            var padTop = 21;
            var padBot = 17;
            var gap = 10;
            var inW = Math.max(122, Math.min(155, Math.floor(w * 0.22)));
            var inX = padX;
            var scrX = inX + inW + gap;
            var scrW = w - scrX - padX;
            var scrY = padTop;
            var scrH = h - padTop - padBot;
            var centerY = scrY + scrH / 2;
            var ampY = scrH * 0.34;

            // Left panel: Live Inputs (NOW)
            ctx.save();
            ctx.font = "bold 9px monospace";
            ctx.fillStyle = "#94a3b8";
            ctx.textAlign = "left";
            ctx.fillText("LIVE SIGNALS (NOW)", inX + 2, scrY - 6);

            Physics.roundRectPath(ctx, inX, scrY, inW, scrH, 7);
            ctx.fillStyle = "#050b10";
            ctx.fill();
            ctx.strokeStyle = (state.triggerFlash > 0.15) ? "#34f5a0" : "#1c2a3a";
            ctx.lineWidth = (state.triggerFlash > 0.15) ? 1.6 : 1.1;
            ctx.stroke();

            ctx.save();
            ctx.clip();
            if (ctx.setLineDash) ctx.setLineDash([4, 3]);
            ctx.strokeStyle = state.triggerEnabled
                ? ((state.triggerFlash > 0.1) ? "#34f5a0" : "rgba(52, 245, 160, 0.5)")
                : "rgba(148, 163, 184, 0.22)";
            ctx.lineWidth = (state.triggerFlash > 0.1) ? 1.8 : 1.1;
            ctx.beginPath();
            ctx.moveTo(inX, centerY);
            ctx.lineTo(inX + inW, centerY);
            ctx.stroke();
            if (ctx.setLineDash) ctx.setLineDash([]);

            ctx.font = "bold 8px monospace";
            ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
            ctx.fillText("PUSH ↑", inX + 6, scrY + 12);
            ctx.fillText("PULL ↓", inX + 6, scrY + scrH - 8);

            var nowX = inX + inW - 11;
            ctx.strokeStyle = "rgba(226, 232, 240, 0.2)";
            ctx.beginPath();
            ctx.moveTo(nowX, scrY + 4);
            ctx.lineTo(nowX, scrY + scrH - 4);
            ctx.stroke();

            var hist = state.inputHistory;
            if (hist && hist.length > 1) {
                var ribW = inW - 18;
                function ribbon(key, color) {
                    ctx.beginPath();
                    for (var i = 0; i < hist.length; i++) {
                        var frac = i / Math.max(1, hist.length - 1);
                        var px = nowX - (1.0 - frac) * ribW;
                        var py = centerY - hist[i][key] * ampY;
                        if (i === 0) ctx.moveTo(px, py);
                        else ctx.lineTo(px, py);
                    }
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                }
                ribbon("ch2", "rgba(255, 176, 32, 0.72)");
                ribbon("ch1", "rgba(56, 232, 255, 0.85)");

                var latest = hist[hist.length - 1];
                drawBeamDot(ctx, nowX, centerY - latest.ch2 * ampY, "#ffb020");
                drawBeamDot(ctx, nowX, centerY - latest.ch1 * ampY, "#38e8ff");

                if (state.triggerFlash > 0.05 && state.triggerEnabled) {
                    var rad = 5 + (1.0 - state.triggerFlash) * 20;
                    ctx.strokeStyle = "rgba(52, 245, 160, " + state.triggerFlash.toFixed(3) + ")";
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(nowX, centerY, rad, 0, Math.PI * 2);
                    ctx.stroke();

                    ctx.font = "bold 9px monospace";
                    ctx.fillStyle = "#34f5a0";
                    ctx.textAlign = "center";
                    ctx.fillText("FIRE! ↗", inX + inW / 2, scrY + 15);
                }
            }

            // Crisp translucent pill ON TOP of ribbons so TRIG label is always 100% legible
            var trigTag = state.triggerEnabled ? "TRIG 0V ↗" : "TRIG OFF";
            ctx.font = "bold 8.5px monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            var ttw = ctx.measureText(trigTag).width + 8;
            Physics.roundRectPath(ctx, inX + 4, centerY - 14, ttw, 13, 3);
            ctx.fillStyle = "rgba(5, 11, 16, 0.90)";
            ctx.fill();
            ctx.fillStyle = state.triggerEnabled ? "#34f5a0" : "#ff7b7b";
            ctx.fillText(trigTag, inX + 8, centerY - 7.5);
            ctx.restore();
            ctx.font = "8.5px monospace";
            ctx.fillStyle = "#64748b";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText("← past   now →", inX + inW / 2, scrY + scrH + 4);
            ctx.restore();

            // Right panel: CRT Sweep Screen
            drawCrtFrame(ctx, scrX, scrY, scrW, scrH, state, true);

            ctx.save();
            Physics.roundRectPath(ctx, scrX + 1, scrY + 1, scrW - 2, scrH - 2, 6);
            ctx.clip();

            for (var g = state.ghostSweeps.length - 1; g >= 0; g--) {
                var ghost = state.ghostSweeps[g];
                var alpha = Math.max(0.07, 0.42 - g * 0.085);
                drawSamples(ctx, scrX, scrW, centerY, ampY, ghost.samples, "ch1", "#38e8ff", alpha, false);
                drawSamples(ctx, scrX, scrW, centerY, ampY, ghost.samples, "ch2", "#ffb020", alpha, false);
            }

            if (state.activeSweep && state.activeSweep.length > 0) {
                drawSamples(ctx, scrX, scrW, centerY, ampY, state.activeSweep, "ch1", "#38e8ff", 1.0, true);
                drawSamples(ctx, scrX, scrW, centerY, ampY, state.activeSweep, "ch2", "#ffb020", 1.0, true);

                var tip = state.activeSweep[state.activeSweep.length - 1];
                var tipX = scrX + tip.u * scrW;
                var tipY1 = centerY - tip.ch1 * ampY;
                var tipY2 = centerY - tip.ch2 * ampY;

                var bg = ctx.createLinearGradient(tipX - 20, 0, tipX + 3, 0);
                bg.addColorStop(0, "rgba(52, 245, 160, 0)");
                bg.addColorStop(0.85, "rgba(52, 245, 160, 0.14)");
                bg.addColorStop(1, "rgba(255, 255, 255, 0.35)");
                ctx.fillStyle = bg;
                ctx.fillRect(tipX - 20, scrY, 24, scrH);

                ctx.strokeStyle = "rgba(200, 255, 235, 0.45)";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(tipX, scrY);
                ctx.lineTo(tipX, scrY + scrH);
                ctx.stroke();

                drawBeamDot(ctx, tipX, tipY1, "#38e8ff");
                drawBeamDot(ctx, tipX, tipY2, "#ffb020");
            }

            var stTxt = "";
            var stCol = "#34f5a0";
            var stBg = "rgba(6, 36, 26, 0.88)";
            if (!state.triggerEnabled) {
                stTxt = "FREE-RUN · NO TRIGGER SYNC — EVERY CH1 SWEEP DRIFTS!";
                stCol = "#ff7b7b";
                stBg = "rgba(58, 16, 20, 0.88)";
            } else if (state.sweepPhase === "armed") {
                stTxt = "ARMED · WAITING FOR CH1 0 V ↗ CROSSING...";
                stCol = "#38e8ff";
                stBg = "rgba(8, 28, 42, 0.88)";
            } else if (state.sweepPhase === "sweeping") {
                stTxt = "SWEEP #" + state.sweepCount + " · CH1 RETRACES IDENTICALLY · CH2 SHIFTED Δt = " + Physics.getTravelTimeMs(state).toFixed(2) + " ms";
            } else {
                stTxt = "RETRACE · RESETTING BEAM TO t = 0";
                stCol = "#94a3b8";
                stBg = "rgba(15, 23, 36, 0.88)";
            }
            drawBanner(ctx, scrX + scrW / 2, scrY + 15, stTxt, stCol, stBg);

            ctx.restore();

            if (hist && hist.length > 0) {
                var lat = hist[hist.length - 1];
                var nX = inX + inW - 11;
                var nY1 = centerY - lat.ch1 * ampY;
                var nY2 = centerY - lat.ch2 * ampY;
                ctx.save();
                if (state.activeSweep && state.activeSweep.length > 0) {
                    var tp = state.activeSweep[state.activeSweep.length - 1];
                    var tX = scrX + tp.u * scrW;
                    var tY1 = centerY - tp.ch1 * ampY;
                    var tY2 = centerY - tp.ch2 * ampY;
                    if (ctx.setLineDash) ctx.setLineDash([3, 3]);
                    ctx.lineWidth = 1.1;
                    ctx.strokeStyle = "rgba(56, 232, 255, 0.36)";
                    ctx.beginPath();
                    ctx.moveTo(nX, nY1);
                    ctx.lineTo(tX, tY1);
                    ctx.stroke();

                    ctx.strokeStyle = "rgba(255, 176, 32, 0.36)";
                    ctx.beginPath();
                    ctx.moveTo(nX, nY2);
                    ctx.lineTo(tX, tY2);
                    ctx.stroke();
                    if (ctx.setLineDash) ctx.setLineDash([]);
                }
                if (state.triggerFlash > 0.05 && state.triggerEnabled) {
                    ctx.strokeStyle = "rgba(52, 245, 160, " + state.triggerFlash.toFixed(3) + ")";
                    ctx.lineWidth = 2.2;
                    ctx.beginPath();
                    ctx.moveTo(nX, centerY);
                    ctx.lineTo(scrX + 3, centerY);
                    ctx.stroke();
                }
                ctx.restore();
            }

            drawFooterAxis(ctx, scrX, scrY + scrH, scrW, state);
        }
    }
}
