import QtQuick
import "Physics.js" as Physics

Item {
    id: root

    property var simState: null
    property int frameTick: 0
    signal manualHandleDragged(real normY)
    signal manualDragStarted()
    signal manualDragEnded()

    readonly property real leftZoneW: 164
    readonly property real padY: 20

    onFrameTickChanged: canvas.requestPaint()
    onWidthChanged: canvas.requestPaint()
    onHeightChanged: canvas.requestPaint()

    function normYFromMouse(my) {
        var stageTop = padY + 14;
        var stageBottom = height - padY - 12;
        var centerY = (stageTop + stageBottom) * 0.5;
        var ampY = Math.max(40, (stageBottom - stageTop) * 0.34);
        var val = (centerY - my) / ampY;
        return Math.max(-1.0, Math.min(1.0, val));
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
            if (w < 100 || h < 100) return;

            ctx.reset();
            ctx.fillStyle = "#060a10";
            ctx.fillRect(0, 0, w, h);

            var leftW = root.leftZoneW;
            var stageX = leftW + 10;
            var stageW = Math.max(120, w - stageX - 16);
            var stageTop = root.padY + 14;
            var stageBottom = h - root.padY - 12;
            var stageH = Math.max(120, stageBottom - stageTop);
            var centerY = stageTop + stageH * 0.5;
            var ampY = stageH * 0.33;

            var buf = state.introBuffer;
            var n = buf ? buf.length : 0;
            var y0 = (n > 0) ? buf[0] : 0;
            var lens = state.introLens; // "cycle" | "wavelength" | "frequency" | "speed"
            var driveMode = state.introDrive; // "continuous" | "single" | "manual"

            // 1. LEFT ZONE: Wave Maker (Rotating Unit-Circle Crank + Vertical +1 / 0 / -1 Track)
            Physics.roundRectPath(ctx, 10, stageTop - 6, leftW - 14, stageH + 12, 9);
            ctx.fillStyle = "#080e17";
            ctx.fill();
            ctx.strokeStyle = "#1b283a";
            ctx.lineWidth = 1.1;
            ctx.stroke();

            ctx.font = "bold 9px monospace";
            ctx.fillStyle = "#94a3b8";
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillText(driveMode === "manual" ? "DRAG HANDLE ↕" : "WAVE MAKER", 10 + (leftW - 14) / 2, stageTop + 7);

            // Unit-circle harmonic crank (visualizes WHY smooth up-0-down-0 makes a sine curve!)
            var circleCx = 56;
            var circleCy = centerY;
            var circleR = Math.min(34, ampY * 0.42);
            var trackX = leftW - 32;

            // Subtle crank circle (faded in manual mode, crisp in auto/single mode)
            ctx.save();
            ctx.globalAlpha = (driveMode === "manual") ? 0.22 : 0.9;
            ctx.strokeStyle = "rgba(56, 232, 255, 0.25)";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(circleCx, circleCy, circleR, 0, Math.PI * 2);
            ctx.stroke();

            // Quarter-cycle dots on circle (0, +1, 0, -1)
            var qAngles = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
            for (var q = 0; q < 4; q++) {
                ctx.fillStyle = (q === 1) ? "#38e8ff" : ((q === 3) ? "#a78bfa" : "#475569");
                ctx.beginPath();
                ctx.arc(circleCx + circleR * Math.cos(qAngles[q]), circleCy + circleR * Math.sin(qAngles[q]), 2.5, 0, Math.PI * 2);
                ctx.fill();
            }

            // Rotating crank arm synced to introPhase
            var ang = -2.0 * Math.PI * state.introPhase;
            var pinX = circleCx + circleR * Math.cos(ang);
            var pinY = circleCy + circleR * Math.sin(ang);
            ctx.strokeStyle = "rgba(56, 232, 255, 0.7)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(circleCx, circleCy);
            ctx.lineTo(pinX, pinY);
            ctx.stroke();

            // Projection arm from crank pin to vertical handle
            var handleY = centerY - y0 * ampY;
            if (driveMode !== "manual") {
                if (ctx.setLineDash) ctx.setLineDash([3, 3]);
                ctx.strokeStyle = "rgba(56, 232, 255, 0.42)";
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(pinX, pinY);
                ctx.lineTo(trackX, handleY);
                ctx.stroke();
                if (ctx.setLineDash) ctx.setLineDash([]);
            }

            ctx.fillStyle = "#38e8ff";
            ctx.beginPath();
            ctx.arc(pinX, pinY, 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Vertical handle rail (+1, 0, -1)
            var railTop = centerY - ampY;
            var railBot = centerY + ampY;
            Physics.roundRectPath(ctx, trackX - 5, railTop - 6, 10, ampY * 2 + 12, 5);
            ctx.fillStyle = "#0e1726";
            ctx.fill();
            ctx.strokeStyle = "#24354c";
            ctx.lineWidth = 1;
            ctx.stroke();

            // +1, 0, -1 crisp labels beside track
            ctx.font = "bold 9.5px monospace";
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#38e8ff";
            ctx.fillText("+1", trackX - 10, railTop);
            ctx.fillStyle = "#64748b";
            ctx.fillText(" 0", trackX - 10, centerY);
            ctx.fillStyle = "#a78bfa";
            ctx.fillText("−1", trackX - 10, railBot);

            // Live filled displacement bar from 0 to handleY
            ctx.fillStyle = y0 >= 0 ? "rgba(56, 232, 255, 0.35)" : "rgba(167, 139, 250, 0.35)";
            ctx.fillRect(trackX - 3, Math.min(centerY, handleY), 6, Math.abs(handleY - centerY));

            // Glowing interactive handle puck
            var puckCol = y0 >= -0.05 ? "#38e8ff" : "#a78bfa";
            ctx.fillStyle = puckCol;
            ctx.globalAlpha = 0.28;
            ctx.beginPath();
            ctx.arc(trackX, handleY, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1.0;
            ctx.beginPath();
            ctx.arc(trackX, handleY, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.6;
            ctx.stroke();

            // Live numerical value under crank
            ctx.font = "bold 9.5px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillStyle = puckCol;
            var signVal = (y0 >= 0 ? "+" : "") + y0.toFixed(2);
            ctx.fillText("height = " + signVal, 10 + (leftW - 14) / 2, stageBottom + 1);

            // 2. RIGHT STAGE: Wave Propagating Through Space
            Physics.roundRectPath(ctx, stageX, stageTop - 6, stageW, stageH + 12, 9);
            var bgGrad = ctx.createLinearGradient(stageX, stageTop, stageX, stageBottom);
            bgGrad.addColorStop(0, "#050b13");
            bgGrad.addColorStop(0.5, "#060d16");
            bgGrad.addColorStop(1, "#050912");
            ctx.fillStyle = bgGrad;
            ctx.fill();
            ctx.strokeStyle = "#1b283a";
            ctx.lineWidth = 1.1;
            ctx.stroke();

            ctx.save();
            ctx.clip();

            // Reference horizontal lines (+1, 0, -1)
            if (ctx.setLineDash) ctx.setLineDash([4, 5]);
            ctx.strokeStyle = "rgba(56, 232, 255, 0.14)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(stageX, railTop);
            ctx.lineTo(stageX + stageW, railTop);
            ctx.stroke();

            ctx.strokeStyle = "rgba(167, 139, 250, 0.14)";
            ctx.beginPath();
            ctx.moveTo(stageX, railBot);
            ctx.lineTo(stageX + stageW, railBot);
            ctx.stroke();
            if (ctx.setLineDash) ctx.setLineDash([]);

            // Zero equilibrium baseline
            ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(stageX, centerY);
            ctx.lineTo(stageX + stageW, centerY);
            ctx.stroke();

            // Subtle space grid verticals
            ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
            for (var gv = 1; gv < 8; gv++) {
                var gx = stageX + (gv / 8) * stageW;
                ctx.beginPath();
                ctx.moveTo(gx, stageTop);
                ctx.lineTo(gx, stageBottom);
                ctx.stroke();
            }

            if (n > 2) {
                function idxToX(i) {
                    return stageX + 8 + (i / (n - 1)) * (stageW - 16);
                }

                // Soft positive (+1 cyan) & negative (-1 violet) shaded area fills
                ctx.beginPath();
                ctx.moveTo(idxToX(0), centerY);
                for (var p = 0; p < n; p++) {
                    var pv = Math.max(0, buf[p]);
                    ctx.lineTo(idxToX(p), centerY - pv * ampY);
                }
                ctx.lineTo(idxToX(n - 1), centerY);
                ctx.closePath();
                ctx.fillStyle = "rgba(56, 232, 255, 0.09)";
                ctx.fill();

                ctx.beginPath();
                ctx.moveTo(idxToX(0), centerY);
                for (var m = 0; m < n; m++) {
                    var mv = Math.min(0, buf[m]);
                    ctx.lineTo(idxToX(m), centerY - mv * ampY);
                }
                ctx.lineTo(idxToX(n - 1), centerY);
                ctx.closePath();
                ctx.fillStyle = "rgba(167, 139, 250, 0.09)";
                ctx.fill();

                // Main luminous wave curve
                function traceWave() {
                    ctx.beginPath();
                    for (var i = 0; i < n; i++) {
                        var wx = idxToX(i);
                        var wy = centerY - buf[i] * ampY;
                        if (i === 0) ctx.moveTo(wx, wy);
                        else ctx.lineTo(wx, wy);
                    }
                }
                ctx.lineJoin = "round";
                ctx.lineCap = "round";
                traceWave();
                ctx.strokeStyle = "rgba(56, 232, 255, 0.22)";
                ctx.lineWidth = 7;
                ctx.stroke();

                traceWave();
                ctx.strokeStyle = "#38e8ff";
                ctx.lineWidth = 2.4;
                ctx.stroke();

                // Individual beads showing particles only move UP & DOWN while the wave moves RIGHT!
                var beadCount = 52;
                for (var b = 0; b <= beadCount; b++) {
                    var bi = Math.round((b / beadCount) * (n - 1));
                    var bx = idxToX(bi);
                    var by = centerY - buf[bi] * ampY;
                    var isTracer = (b === 14 || b === 34);

                    if (isTracer) {
                        // Vertical rail proving this bead ONLY moves up and down in place!
                        if (ctx.setLineDash) ctx.setLineDash([2, 3]);
                        ctx.strokeStyle = "rgba(255, 196, 80, 0.45)";
                        ctx.lineWidth = 1.1;
                        ctx.beginPath();
                        ctx.moveTo(bx, railTop - 4);
                        ctx.lineTo(bx, railBot + 4);
                        ctx.stroke();
                        if (ctx.setLineDash) ctx.setLineDash([]);

                        ctx.fillStyle = "rgba(255, 176, 32, 0.3)";
                        ctx.beginPath();
                        ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = "#ffb020";
                        ctx.beginPath();
                        ctx.arc(bx, by, 4.4, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = "#ffffff";
                        ctx.beginPath();
                        ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        ctx.fillStyle = buf[bi] >= 0 ? "rgba(140, 240, 255, 0.78)" : "rgba(196, 181, 253, 0.75)";
                        ctx.beginPath();
                        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // Subtle annotation above first tracer bead
                var t1Idx = Math.round((14 / beadCount) * (n - 1));
                ctx.font = "bold 8.5px monospace";
                ctx.fillStyle = "rgba(255, 209, 122, 0.85)";
                ctx.textAlign = "center";
                ctx.textBaseline = "bottom";
                ctx.fillText("moves ↕ only", idxToX(t1Idx), railBot + 20);

                // Find local crests (+1 peaks) & troughs (-1 valleys) in buffer for lens overlays!
                var crests = [];
                for (var ci = 2; ci < n - 2; ci++) {
                    if (buf[ci] > 0.65 && buf[ci] >= buf[ci - 1] && buf[ci] > buf[ci + 1]) {
                        crests.push(ci);
                    }
                }

                // ======================================================
                // LENS 1: 1 CYCLE (0 -> +1 -> 0 -> -1 -> 0)
                // ======================================================
                if (lens === "cycle") {
                    // Find temporal rising zero-crossings (spatial downward crossings as wave moves right!)
                    // Leading edge (right) rose 0 -> +1 first, trailing edge (left) finished -1 -> 0!
                    var cycleBounds = [];
                    for (var zi = 1; zi < n; zi++) {
                        var crossedDown = ((buf[zi - 1] >= 0 && buf[zi] < 0) || (buf[zi - 1] > 0 && buf[zi] === 0))
                            && (buf[zi - 1] - buf[zi]) > 0.001;
                        if (crossedDown && (cycleBounds.length === 0 || (zi - cycleBounds[cycleBounds.length - 1]) > 14)) {
                            cycleBounds.push(zi);
                        }
                    }
                    if (cycleBounds.length >= 2) {
                        var iStart = cycleBounds[0];
                        var iEnd = cycleBounds[1];
                        var span = iEnd - iStart;
                        if (span > 16) {
                            var xL = idxToX(iStart);
                            var xR = idxToX(iEnd);
                            // Shaded highlight band for 1 complete cycle
                            ctx.fillStyle = "rgba(52, 245, 160, 0.06)";
                            ctx.fillRect(xL, stageTop + 14, xR - xL, stageH - 28);

                            // Bracket at top showing 1 FULL CYCLE
                            var cyY = stageTop + 14;
                            ctx.strokeStyle = "#34f5a0";
                            ctx.lineWidth = 1.6;
                            ctx.beginPath();
                            ctx.moveTo(xL, cyY + 8);
                            ctx.lineTo(xL, cyY);
                            ctx.lineTo(xR, cyY);
                            ctx.lineTo(xR, cyY + 8);
                            ctx.stroke();

                            var cyLbl = "1 COMPLETE CYCLE (0 → +1 → 0 → −1 → 0)";
                            ctx.font = "bold 9px monospace";
                            var cyTw = ctx.measureText(cyLbl).width + 12;
                            var cyMid = Math.max(stageX + cyTw / 2 + 8, Math.min(stageX + stageW - cyTw / 2 - 8, (xL + xR) / 2));
                            Physics.roundRectPath(ctx, cyMid - cyTw / 2, cyY - 8, cyTw, 16, 4);
                            ctx.fillStyle = "rgba(6, 36, 26, 0.94)";
                            ctx.fill();
                            ctx.strokeStyle = "#34f5a0";
                            ctx.lineWidth = 1;
                            ctx.stroke();
                            ctx.fillStyle = "#34f5a0";
                            ctx.textAlign = "center";
                            ctx.textBaseline = "middle";
                            ctx.fillText(cyLbl, cyMid, cyY);

                            // Stamp the 5 key points along the cycle: 0, -1, 0, +1, 0 (note spatial orientation!)
                            // Because older wave is on the RIGHT, the leading edge (right side) rose +1 first!
                            var qPts = [
                                { idx: iEnd, lbl: "0", dy: -13, col: "#94a3b8" },
                                { idx: Math.round(iEnd - span * 0.25), lbl: "+1", dy: -14, col: "#38e8ff" },
                                { idx: Math.round(iEnd - span * 0.50), lbl: "0", dy: -13, col: "#94a3b8" },
                                { idx: Math.round(iEnd - span * 0.75), lbl: "−1", dy: 15, col: "#a78bfa" },
                                { idx: iStart, lbl: "0", dy: -13, col: "#94a3b8" }
                            ];
                            for (var qp = 0; qp < qPts.length; qp++) {
                                var qx = idxToX(qPts[qp].idx);
                                var qy = centerY - buf[qPts[qp].idx] * ampY;
                                ctx.fillStyle = qPts[qp].col;
                                ctx.beginPath();
                                ctx.arc(qx, qy, 4, 0, Math.PI * 2);
                                ctx.fill();
                                ctx.font = "bold 9px monospace";
                                ctx.textAlign = "center";
                                ctx.textBaseline = "middle";
                                ctx.fillText(qPts[qp].lbl, qx, qy + qPts[qp].dy);
                            }
                        }
                    } else if (driveMode === "single" || driveMode === "manual") {
                        var promptTxt = driveMode === "manual"
                            ? "GRAB THE HANDLE ON THE LEFT AND WIGGLE IT UP (+1) & DOWN (−1)!"
                            : "WATCH ONE SINGLE CYCLE (0 → +1 → 0 → −1 → 0) TRAVEL ACROSS SPACE!";
                        drawStagePill(ctx, stageX + stageW / 2, stageTop + 14, promptTxt, "#34f5a0", "rgba(6, 36, 26, 0.92)");
                    }
                }

                // ======================================================
                // LENS 2: WAVELENGTH (λ) — Crest-to-Crest Caliper!
                // ======================================================
                if (lens === "wavelength") {
                    if (crests.length >= 2) {
                        var c1 = crests[0];
                        var c2 = crests[1];
                        var x1 = idxToX(c1);
                        var x2 = idxToX(c2);
                        var yTop = railTop - 16;

                        ctx.fillStyle = "rgba(52, 245, 160, 0.08)";
                        ctx.fillRect(x1, railTop, x2 - x1, ampY * 2);

                        // Vertical crest drop lines
                        if (ctx.setLineDash) ctx.setLineDash([3, 3]);
                        ctx.strokeStyle = "#34f5a0";
                        ctx.lineWidth = 1.3;
                        ctx.beginPath();
                        ctx.moveTo(x1, yTop);
                        ctx.lineTo(x1, railTop);
                        ctx.moveTo(x2, yTop);
                        ctx.lineTo(x2, railTop);
                        ctx.stroke();
                        if (ctx.setLineDash) ctx.setLineDash([]);

                        // Horizontal double-headed caliper arrow
                        ctx.strokeStyle = "#34f5a0";
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(x1, yTop);
                        ctx.lineTo(x2, yTop);
                        ctx.stroke();

                        // Arrowheads
                        ctx.fillStyle = "#34f5a0";
                        ctx.beginPath();
                        ctx.moveTo(x1, yTop); ctx.lineTo(x1 + 7, yTop - 4); ctx.lineTo(x1 + 7, yTop + 4); ctx.closePath();
                        ctx.moveTo(x2, yTop); ctx.lineTo(x2 - 7, yTop - 4); ctx.lineTo(x2 - 7, yTop + 4); ctx.closePath();
                        ctx.fill();

                        // Crest dots
                        ctx.beginPath();
                        ctx.arc(x1, railTop, 5, 0, Math.PI * 2);
                        ctx.arc(x2, railTop, 5, 0, Math.PI * 2);
                        ctx.fill();

                        var lambdaM = (Physics.INTRO_SPEED_MPS / Math.max(0.1, state.introFreq));
                        var lTxt = "WAVELENGTH  λ = " + lambdaM.toFixed(2) + " m  (crest to crest)";
                        drawStagePill(ctx, Math.max(stageX + 135, Math.min(stageX + stageW - 135, (x1 + x2) / 2)), yTop, lTxt, "#34f5a0", "rgba(6, 38, 28, 0.94)");
                    } else {
                        drawStagePill(ctx, stageX + stageW / 2, stageTop + 14, "WAIT FOR TWO CRESTS TO MEASURE WAVELENGTH (λ)...", "#34f5a0", "rgba(6, 38, 28, 0.92)");
                    }
                }

                // ======================================================
                // LENS 3: FREQUENCY (f) — Counting Gate!
                // ======================================================
                if (lens === "frequency") {
                    var gateIdx = Math.floor(n * 0.52);
                    var gateX = idxToX(gateIdx);
                    var flash = state.introGateFlash;

                    // Glowing counting finish-line gate
                    if (flash > 0.05) {
                        var gGrad = ctx.createLinearGradient(gateX - 18, 0, gateX + 18, 0);
                        gGrad.addColorStop(0, "rgba(52, 245, 160, 0)");
                        gGrad.addColorStop(0.5, "rgba(52, 245, 160, " + (flash * 0.35).toFixed(3) + ")");
                        gGrad.addColorStop(1, "rgba(52, 245, 160, 0)");
                        ctx.fillStyle = gGrad;
                        ctx.fillRect(gateX - 18, stageTop, 36, stageH);
                    }

                    if (ctx.setLineDash) ctx.setLineDash([5, 4]);
                    ctx.strokeStyle = flash > 0.15 ? "#34f5a0" : "rgba(52, 245, 160, 0.65)";
                    ctx.lineWidth = flash > 0.15 ? 2.4 : 1.5;
                    ctx.beginPath();
                    ctx.moveTo(gateX, stageTop + 24);
                    ctx.lineTo(gateX, stageBottom - 6);
                    ctx.stroke();
                    if (ctx.setLineDash) ctx.setLineDash([]);

                    var gateY = centerY - buf[gateIdx] * ampY;
                    ctx.fillStyle = flash > 0.15 ? "#34f5a0" : "#38e8ff";
                    ctx.beginPath();
                    ctx.arc(gateX, gateY, flash > 0.15 ? 7 : 5, 0, Math.PI * 2);
                    ctx.fill();

                    var fTxt = "COUNTING GATE · f = " + state.introFreq.toFixed(2) + " waves/sec  (counted: " + state.introGateCount + ")";
                    drawStagePill(ctx, gateX, stageTop + 14, fTxt, "#34f5a0", "rgba(6, 38, 28, 0.94)");
                }

                // ======================================================
                // LENS 4: SPEED (v = f × λ) — Surfing One Crest!
                // ======================================================
                if (lens === "speed") {
                    if (crests.length >= 1) {
                        // Pick a crest in the left/middle half so the speed arrow points cleanly right
                        var sc = crests[0];
                        for (var si = 0; si < crests.length; si++) {
                            if (crests[si] > n * 0.15 && crests[si] < n * 0.72) {
                                sc = crests[si];
                                break;
                            }
                        }
                        var sx = idxToX(sc);
                        var sy = railTop;

                        // Glowing crest surfer dot
                        ctx.fillStyle = "rgba(52, 245, 160, 0.32)";
                        ctx.beginPath();
                        ctx.arc(sx, sy, 12, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = "#34f5a0";
                        ctx.beginPath();
                        ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
                        ctx.fill();

                        // Constant-length velocity arrow v ->
                        var arrowLen = 82;
                        ctx.strokeStyle = "#34f5a0";
                        ctx.lineWidth = 2.6;
                        ctx.beginPath();
                        ctx.moveTo(sx + 6, sy);
                        ctx.lineTo(sx + arrowLen, sy);
                        ctx.stroke();

                        ctx.fillStyle = "#34f5a0";
                        ctx.beginPath();
                        ctx.moveTo(sx + arrowLen + 7, sy);
                        ctx.lineTo(sx + arrowLen - 3, sy - 5);
                        ctx.lineTo(sx + arrowLen - 3, sy + 5);
                        ctx.closePath();
                        ctx.fill();

                        ctx.font = "bold 9.5px monospace";
                        ctx.textAlign = "left";
                        ctx.textBaseline = "bottom";
                        ctx.fillText("v = " + Physics.INTRO_SPEED_MPS.toFixed(1) + " m/s →", sx + 12, sy - 6);
                    }
                    var lambdaVal = Physics.INTRO_SPEED_MPS / Math.max(0.1, state.introFreq);
                    var spTxt = "CONSTANT SPEED  v = f × λ = " + state.introFreq.toFixed(2) + " /s × " + lambdaVal.toFixed(2) + " m = " + Physics.INTRO_SPEED_MPS.toFixed(1) + " m/s";
                    drawStagePill(ctx, stageX + stageW / 2, stageTop + 14, spTxt, "#34f5a0", "rgba(6, 38, 28, 0.94)");
                }
            }

            // Direction of travel footer inside chamber
            ctx.font = "bold 8.5px monospace";
            ctx.fillStyle = "rgba(148, 163, 184, 0.65)";
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            ctx.fillText("wave travels right →  (beads only bob up & down ↕)", stageX + stageW - 10, stageBottom + 2);

            ctx.restore(); // end stage clip

            // Connector line from handle puck right into x = 0 of the wave!
            ctx.strokeStyle = "rgba(56, 232, 255, 0.6)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(trackX + 7, handleY);
            ctx.lineTo(stageX + 8, handleY);
            ctx.stroke();
        }

        function drawStagePill(ctx, cx, cy, text, color, bg) {
            ctx.save();
            ctx.font = "bold 9.5px monospace";
            var tw = ctx.measureText(text).width + 14;
            var th = 18;
            Physics.roundRectPath(ctx, cx - tw / 2, cy - th / 2, tw, th, 5);
            ctx.fillStyle = bg;
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = color;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(text, cx, cy + 0.5);
            ctx.restore();
        }
    }

    // Grab & drag the wave maker handle on the left directly!
    MouseArea {
        x: 0
        y: 0
        width: root.leftZoneW + 24
        height: root.height
        cursorShape: pressed ? Qt.ClosedHandCursor : Qt.OpenHandCursor
        onPressed: function(mouse) {
            root.manualDragStarted();
            root.manualHandleDragged(root.normYFromMouse(mouse.y));
        }
        onPositionChanged: function(mouse) {
            if (pressed) root.manualHandleDragged(root.normYFromMouse(mouse.y));
        }
        onReleased: root.manualDragEnded()
    }
}
