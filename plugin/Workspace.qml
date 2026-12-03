import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Physics.js" as Physics

FocusScope {
    id: root

    property QtObject bar: null
    property bool panelOpen: false
    property bool toneEnabled: false
    property var i18n: null

    signal toneToggled(bool enabled)
    signal toneUpdateRequested(string audioMode, real hz)
    signal closeRequested()

    property var sim: Physics.createState()
    property int frameTick: 0
    property int uiVersion: 0
    property double lastWallMs: 0

    // Reactive mirror properties updated on every state mutation (prevents stale QML bindings!)
    readonly property string mode: { uiVersion; return sim.mode; }
    readonly property int frequency: { uiVersion; return sim.frequency; }
    readonly property real storyRateHz: { uiVersion; return sim.storyRateHz; }
    readonly property string mediumId: { uiVersion; return sim.mediumId; }
    readonly property bool mysteryRevealed: { uiVersion; return sim.mysteryRevealed; }
    readonly property real micCm: { uiVersion; return sim.micCm; }
    readonly property var pin1Cm: { uiVersion; return sim.pin1Cm; }
    readonly property var pin2Cm: { uiVersion; return sim.pin2Cm; }
    readonly property bool triggerEnabled: { uiVersion; return sim.triggerEnabled; }
    readonly property real timebase: { uiVersion; return sim.timebaseMsPerDiv; }
    readonly property bool xrayPaused: { uiVersion; return sim.xrayPaused; }
    readonly property real xraySpeed: { uiVersion; return sim.xraySpeed; }
    readonly property var analysis: { uiVersion; return Physics.analyzeMeasurement(sim); }
    readonly property var storyNote: { uiVersion; return Physics.getStoryNarration(sim); }
    readonly property bool inPhase: { uiVersion; return Physics.isInPhase(sim); }
    readonly property bool atZero: { uiVersion; return sim.micCm < 2.0; }
    readonly property bool atHalfWave: { uiVersion; return Physics.isAntiPhase(sim) && sim.micCm >= 2.0; }
    readonly property bool atOneWave: { uiVersion; return Physics.isInPhase(sim) && sim.micCm >= 10.0; }
    readonly property real travelTimeMs: { uiVersion; return Physics.getTravelTimeMs(sim); }
    readonly property real periodMs: { uiVersion; return Physics.getPeriodMs(sim); }
    readonly property real wrappedPhaseDeg: { uiVersion; return Physics.getWrappedPhaseDeg(sim); }
    readonly property string introDrive: { uiVersion; return sim.introDrive; }
    readonly property string introLens: { uiVersion; return sim.introLens; }
    readonly property real introFreq: { uiVersion; return sim.introFreq; }
    readonly property bool introPaused: { uiVersion; return sim.introPaused; }
    readonly property var introCard: { uiVersion; return Physics.getIntroLensCard(sim); }

    readonly property color ch1Color: "#38e8ff"
    readonly property color ch2Color: "#ffb020"
    readonly property color mintColor: "#34f5a0"
    readonly property color dangerColor: "#ff6b6b"
    readonly property color cardBg: Qt.rgba(0.05, 0.08, 0.12, 0.92)
    readonly property color cardBorder: Qt.rgba(Commons.Color.foreground.r, Commons.Color.foreground.g, Commons.Color.foreground.b, 0.14)
    readonly property color mutedText: Qt.rgba(Commons.Color.foreground.r, Commons.Color.foreground.g, Commons.Color.foreground.b, 0.65)

    implicitWidth: Style.space(920)
    implicitHeight: mainCol.implicitHeight + Style.space(22)

    function tr(key) {
        return i18n ? i18n.t(key) : key;
    }

    function fmtNum(val, decimals) {
        return Commons.I18n.formatNumber(val, decimals);
    }

    function pushAudioParams() {
        if (sim.mode === "story") {
            root.toneUpdateRequested("story", sim.storyRateHz);
        } else {
            root.toneUpdateRequested("sine", sim.frequency);
        }
    }

    function bumpUi() {
        uiVersion += 1;
        if (phaseDial.visible) phaseDial.requestPaint();
        frameTick += 1;
    }

    function setMicCm(cm) {
        var maxCm = Physics.getRailMaxCm(sim);
        sim.micCm = Math.max(0, Math.min(maxCm, Math.round(cm * 10) / 10));
        bumpUi();
    }

    function setFrequency(hz) {
        var clamped = Math.max(250, Math.min(1200, Math.round(hz)));
        if (sim.frequency === clamped) return;
        sim.frequency = clamped;
        if (sim.mode === "xray") Physics.resetXraySweeps(sim);
        pushAudioParams();
        bumpUi();
    }

    function setStoryRate(hz) {
        var clamped = Math.max(1.5, Math.min(440.0, hz));
        clamped = clamped < 10 ? Math.round(clamped * 10) / 10 : Math.round(clamped);
        if (sim.storyRateHz === clamped) return;
        sim.storyRateHz = clamped;
        pushAudioParams();
        bumpUi();
    }

    function setMode(m) {
        if (sim.mode === m) return;
        sim.mode = m;
        if (m === "intro") {
            sim.introPaused = false;
            if (!sim.introBuffer || sim.introBuffer.length === 0) Physics.resetIntroWave(sim, true);
        } else if (m === "story") {
            Physics.resetStoryTape(sim);
        } else if (m === "xray") {
            sim.xrayPaused = false;
            Physics.resetXraySweeps(sim);
        }
        pushAudioParams();
        bumpUi();
    }

    function setIntroDrive(d) {
        sim.introDrive = d;
        sim.introPaused = false;
        if (d === "single") {
            Physics.resetIntroWave(sim, false);
            Physics.triggerSingleIntroCycle(sim);
        } else if (d === "manual") {
            Physics.resetIntroWave(sim, false);
        } else {
            Physics.resetIntroWave(sim, true);
        }
        bumpUi();
    }

    function setIntroLens(l) {
        sim.introLens = l;
        if (l === "frequency") sim.introGateCount = 0;
        if (l !== "cycle" && sim.introDrive === "single" && !sim.introSingleActive) {
            sim.introDrive = "continuous";
            Physics.resetIntroWave(sim, true);
        }
        bumpUi();
    }

    function setIntroFreq(hz) {
        sim.introFreq = Math.max(0.25, Math.min(1.50, Math.round(hz * 20) / 20));
        bumpUi();
    }

    function setTrigger(enabled) {
        sim.triggerEnabled = enabled;
        if (sim.mode === "xray") Physics.resetXraySweeps(sim);
        bumpUi();
    }

    function setMedium(id) {
        sim.mediumId = id;
        sim.pin1Cm = null;
        sim.pin2Cm = null;
        if (id === "mystery") {
            sim.mysteryRevealed = false;
            sim.mysteryIndex = (sim.mysteryIndex + 1) % Physics.MYSTERY_CANDIDATES.length;
        }
        var maxCm = Physics.getRailMaxCm(sim);
        if (sim.micCm > maxCm) sim.micCm = Math.round(maxCm * 5) / 10;
        if (sim.mode === "xray") Physics.resetXraySweeps(sim);
        bumpUi();
    }

    function formatFeedback(a) {
        var s = tr(a.key);
        for (var i = 0; i < a.args.length; i++) {
            s = s.arg(a.args[i]);
        }
        return s;
    }

    Component.onCompleted: pushAudioParams()

    // 60fps simulation ticker — ONLY runs while popup is open (0% idle CPU!)
    Timer {
        id: animTimer
        interval: 16
        repeat: true
        running: root.panelOpen
        onRunningChanged: {
            if (running) {
                root.lastWallMs = Date.now();
                root.frameTick += 1;
                if (phaseDial.visible) phaseDial.requestPaint();
            }
        }
        onTriggered: {
            var now = Date.now();
            var dt = Math.min(0.05, Math.max(0.001, (now - root.lastWallMs) / 1000.0));
            root.lastWallMs = now;
            Physics.stepSimulation(root.sim, dt);
            root.frameTick += 1;
        }
    }

    Keys.onEscapePressed: root.closeRequested()
    Keys.onPressed: function(event) {
        var key = Util.readingKey(event);
        if (key === Qt.Key_Left) {
            var stepL = (event.modifiers & Qt.ShiftModifier) ? 1.0 : 0.1;
            setMicCm(sim.micCm - stepL);
            event.accepted = true;
        } else if (key === Qt.Key_Right) {
            var stepR = (event.modifiers & Qt.ShiftModifier) ? 1.0 : 0.1;
            setMicCm(sim.micCm + stepR);
            event.accepted = true;
        } else if (event.key === Qt.Key_Space && (sim.mode === "xray" || sim.mode === "intro")) {
            if (sim.mode === "xray") sim.xrayPaused = !sim.xrayPaused;
            else sim.introPaused = !sim.introPaused;
            bumpUi();
            event.accepted = true;
        }
    }

    // Reusable compact pill button
    component PillChip: Rectangle {
        id: chip
        property string label: ""
        property bool active: false
        property color activeColor: root.ch1Color
        property bool disabled: false
        signal clicked()

        implicitHeight: Style.space(24)
        implicitWidth: chipText.implicitWidth + Style.space(14)
        radius: Style.space(6)
        opacity: disabled ? 0.38 : 1.0
        color: active
            ? Qt.rgba(activeColor.r, activeColor.g, activeColor.b, 0.18)
            : (chipMa.containsMouse && !disabled ? Qt.rgba(1, 1, 1, 0.08) : Qt.rgba(0.08, 0.12, 0.18, 0.9))
        border.width: 1
        border.color: active
            ? Qt.rgba(activeColor.r, activeColor.g, activeColor.b, 0.75)
            : (chipMa.containsMouse && !disabled ? Qt.rgba(1, 1, 1, 0.25) : root.cardBorder)

        Behavior on color { ColorAnimation { duration: Style.duration(110) } }

        PlainText {
            id: chipText
            anchors.centerIn: parent
            text: chip.label
            font.family: Style.font.family
            font.pixelSize: Style.space(11)
            font.weight: chip.active ? Font.DemiBold : Font.Medium
            color: chip.active ? chip.activeColor : Commons.Color.foreground
        }

        MouseArea {
            id: chipMa
            anchors.fill: parent
            hoverEnabled: true
            enabled: !chip.disabled
            cursorShape: Qt.PointingHandCursor
            onClicked: chip.clicked()
        }
    }

    ColumnLayout {
        id: mainCol
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        anchors.margins: Style.space(10)
        spacing: Style.space(8)

        // 1. Header Row: Title · 3-Act Story Switcher · Low-Latency Audio Button
        RowLayout {
            Layout.fillWidth: true
            spacing: Style.space(8)

            ColumnLayout {
                spacing: 0
                PlainText {
                    text: root.tr("title")
                    font.family: Style.font.family
                    font.pixelSize: Style.space(13)
                    font.weight: Font.Bold
                    color: Commons.Color.foreground
                }
                PlainText {
                    text: root.tr("subtitle")
                    font.family: Style.font.family
                    font.pixelSize: Style.space(10)
                    color: root.mutedText
                }
            }

            Item { Layout.fillWidth: true }

            // 4-Act Progressive Story Pill
            Rectangle {
                implicitHeight: Style.space(28)
                implicitWidth: modeRow.implicitWidth + Style.space(6)
                radius: Style.space(7)
                color: Qt.rgba(0.03, 0.05, 0.08, 0.95)
                border.width: 1
                border.color: root.cardBorder

                RowLayout {
                    id: modeRow
                    anchors.centerIn: parent
                    spacing: Style.space(3)

                    PillChip {
                        label: root.tr("mode.intro")
                        active: root.mode === "intro"
                        activeColor: root.ch1Color
                        implicitHeight: Style.space(22)
                        onClicked: root.setMode("intro")
                    }
                    PillChip {
                        label: root.tr("mode.story")
                        active: root.mode === "story"
                        activeColor: root.ch2Color
                        implicitHeight: Style.space(22)
                        onClicked: root.setMode("story")
                    }
                    PillChip {
                        label: root.tr("mode.xray")
                        active: root.mode === "xray"
                        activeColor: root.mintColor
                        implicitHeight: Style.space(22)
                        onClicked: root.setMode("xray")
                    }
                    PillChip {
                        label: root.tr("mode.live")
                        active: root.mode === "live"
                        activeColor: root.ch1Color
                        implicitHeight: Style.space(22)
                        onClicked: root.setMode("live")
                    }
                }
            }

            // Real-time PipeWire Audio Toggle (acts 2-4)
            PillChip {
                visible: root.mode !== "intro"
                label: {
                    if (!root.toneEnabled) return "🔇 " + root.tr("tone.off");
                    if (root.mode === "story") {
                        return root.storyRateHz < 20
                            ? ("🔊 " + root.tr("tone.on_thumps").arg(root.fmtNum(root.storyRateHz, root.storyRateHz < 10 ? 1 : 0)))
                            : ("🔊 " + root.tr("tone.on_hz").arg(Math.round(root.storyRateHz)));
                    }
                    return "🔊 " + root.tr("tone.on_hz").arg(root.frequency);
                }
                active: root.toneEnabled
                activeColor: root.ch1Color
                implicitHeight: Style.space(28)
                onClicked: root.toneToggled(!root.toneEnabled)
            }

            // Trigger Toggle (shown in X-Ray & Lab acts)
            PillChip {
                visible: root.mode === "xray" || root.mode === "live"
                label: root.triggerEnabled ? root.tr("trigger.locked") : root.tr("trigger.freerun")
                active: true
                activeColor: root.triggerEnabled ? root.mintColor : root.dangerColor
                implicitHeight: Style.space(28)
                onClicked: root.setTrigger(!root.triggerEnabled)
            }
        }

        // ============================================================
        // ACT 1: WAVE INTRO — DEDICATED SPACIOUS WAVE CREATION STUDIO
        // ============================================================
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode === "intro"
            implicitHeight: visible ? Style.space(396) : 0
            radius: Style.space(9)
            color: "#060a10"
            border.width: 1
            border.color: root.cardBorder
            clip: true

            ColumnLayout {
                anchors.fill: parent
                spacing: 0

                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: Style.space(24)
                    color: Qt.rgba(0.06, 0.09, 0.14, 0.95)

                    RowLayout {
                        anchors.fill: parent
                        anchors.leftMargin: Style.space(12)
                        anchors.rightMargin: Style.space(12)
                        spacing: Style.space(8)

                        PlainText {
                            text: root.tr("intro.header")
                            font.family: Style.font.family
                            font.pixelSize: Style.space(9.5)
                            font.weight: Font.Bold
                            color: root.mutedText
                        }
                        Item { Layout.fillWidth: true }
                        PlainText {
                            text: "f = " + root.fmtNum(root.introFreq, 2) + " /s  ·  λ = " + root.fmtNum(Physics.INTRO_SPEED_MPS / Math.max(0.1, root.introFreq), 2) + " m  ·  v = " + root.fmtNum(Physics.INTRO_SPEED_MPS, 1) + " m/s"
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10)
                            font.weight: Font.DemiBold
                            color: root.mintColor
                        }
                    }
                }

                WaveIntroCanvas {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    simState: root.sim
                    frameTick: root.frameTick
                    onManualDragStarted: {
                        root.sim.introDrive = "manual";
                        root.sim.introPaused = false;
                        root.bumpUi();
                    }
                    onManualHandleDragged: function(ny) {
                        root.sim.introManualY = ny;
                    }
                }
            }
        }

        // ACT 1 BOTTOM DECK: Wave Maker + Concept Lenses (Cycle, λ, f, v)
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode === "intro"
            implicitHeight: visible ? introCol.implicitHeight + Style.space(16) : 0
            radius: Style.space(9)
            color: root.cardBg
            border.width: 1
            border.color: root.cardBorder

            ColumnLayout {
                id: introCol
                anchors.fill: parent
                anchors.margins: Style.space(9)
                spacing: Style.space(8)

                // Row 1: Wave Maker Mode + Frequency Slider
                RowLayout {
                    Layout.fillWidth: true
                    spacing: Style.space(6)

                    PillChip {
                        label: root.tr("intro.drive_cont")
                        active: root.introDrive === "continuous"
                        activeColor: root.ch1Color
                        onClicked: root.setIntroDrive("continuous")
                    }
                    PillChip {
                        label: root.tr("intro.drive_single")
                        active: root.introDrive === "single"
                        activeColor: root.mintColor
                        onClicked: root.setIntroDrive("single")
                    }
                    PillChip {
                        label: root.tr("intro.drive_manual")
                        active: root.introDrive === "manual"
                        activeColor: root.ch2Color
                        onClicked: root.setIntroDrive("manual")
                    }
                    PillChip {
                        label: root.introPaused ? ("▶ " + root.tr("xray.resume")) : ("⏸ " + root.tr("xray.pause"))
                        active: root.introPaused
                        activeColor: root.ch2Color
                        onClicked: { root.sim.introPaused = !root.sim.introPaused; root.bumpUi(); }
                    }

                    Item { Layout.preferredWidth: Style.space(10) }

                    PlainText {
                        text: root.tr("intro.freq_label") + ":"
                        font.family: Style.font.family
                        font.pixelSize: Style.space(10.5)
                        font.weight: Font.DemiBold
                        color: root.mutedText
                    }

                    PanelSlider {
                        Layout.fillWidth: true
                        bar: root.bar
                        minimum: 0.25
                        maximum: 1.50
                        step: 0.05
                        integer: false
                        value: root.introFreq
                        fillColor: root.ch1Color
                        knobColor: root.ch1Color
                        onMoved: function(v) { root.setIntroFreq(v); }
                    }

                    PlainText {
                        text: root.fmtNum(root.introFreq, 2) + " /s"
                        font.family: Style.font.family
                        font.pixelSize: Style.space(11)
                        font.weight: Font.Bold
                        color: root.ch1Color
                        Layout.preferredWidth: Style.space(52)
                    }
                }

                // Row 2: 4 Visual Concept Lenses + Live Plain-English Definition
                RowLayout {
                    Layout.fillWidth: true
                    spacing: Style.space(10)

                    RowLayout {
                        spacing: Style.space(4)
                        PillChip {
                            label: root.tr("intro.lens_cycle")
                            active: root.introLens === "cycle"
                            activeColor: root.mintColor
                            onClicked: root.setIntroLens("cycle")
                        }
                        PillChip {
                            label: root.tr("intro.lens_wavelength")
                            active: root.introLens === "wavelength"
                            activeColor: root.mintColor
                            onClicked: root.setIntroLens("wavelength")
                        }
                        PillChip {
                            label: root.tr("intro.lens_frequency")
                            active: root.introLens === "frequency"
                            activeColor: root.mintColor
                            onClicked: root.setIntroLens("frequency")
                        }
                        PillChip {
                            label: root.tr("intro.lens_speed")
                            active: root.introLens === "speed"
                            activeColor: root.mintColor
                            onClicked: root.setIntroLens("speed")
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        implicitHeight: defCol.implicitHeight + Style.space(10)
                        radius: Style.space(7)
                        color: "#05090f"
                        border.width: 1
                        border.color: Qt.rgba(0.20, 0.96, 0.63, 0.30)

                        ColumnLayout {
                            id: defCol
                            anchors.fill: parent
                            anchors.margins: Style.space(6)
                            spacing: Style.space(2)
                            PlainText {
                                Layout.fillWidth: true
                                text: root.introCard.title
                                font.family: Style.font.family
                                font.pixelSize: Style.space(11)
                                font.weight: Font.Bold
                                color: root.mintColor
                            }
                            PlainText {
                                Layout.fillWidth: true
                                text: root.introCard.body
                                wrapMode: Text.WordWrap
                                font.family: Style.font.family
                                font.pixelSize: Style.space(10)
                                color: Commons.Color.foreground
                            }
                        }
                    }
                }
            }
        }

        // 2. Space View — Speaker Cone, Crowded Air Molecules & Numbered Puffs (Acts 2-4)
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode !== "intro"
            implicitHeight: visible ? Style.space(204) : 0
            radius: Style.space(9)
            color: "#070b12"
            border.width: 1
            border.color: root.cardBorder
            clip: true

            ColumnLayout {
                anchors.fill: parent
                spacing: 0

                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: Style.space(24)
                    color: Qt.rgba(0.06, 0.09, 0.14, 0.95)

                    RowLayout {
                        anchors.fill: parent
                        anchors.leftMargin: Style.space(12)
                        anchors.rightMargin: Style.space(12)
                        spacing: Style.space(8)

                        PlainText {
                            text: root.mode === "story" ? root.tr("space.header_story") : root.tr("space.header_lab")
                            font.family: Style.font.family
                            font.pixelSize: Style.space(9.5)
                            font.weight: Font.Bold
                            color: root.mutedText
                        }
                        Item { Layout.fillWidth: true }
                        PlainText {
                            text: "Mic: " + root.fmtNum(root.micCm, 1) + " cm"
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10)
                            font.weight: Font.DemiBold
                            color: root.ch2Color
                        }
                        PlainText {
                            visible: root.mode !== "story"
                            text: "·"
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10)
                            color: root.mutedText
                        }
                        PlainText {
                            visible: root.mode !== "story"
                            text: "Δt = " + root.fmtNum(root.travelTimeMs, 2) + " ms"
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10)
                            font.weight: Font.DemiBold
                            color: root.mintColor
                        }
                    }
                }

                SoundFieldCanvas {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    simState: root.sim
                    frameTick: root.frameTick
                    onMicMoved: function(cm) { root.setMicCm(cm); }
                }
            }
        }

        // 3. Time View — Adapts cleanly across Story (Seismograph), X-Ray (Beam), and Lab (CRT Scope) (Acts 2-4)
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode !== "intro"
            implicitHeight: visible ? Style.space(242) : 0
            radius: Style.space(9)
            color: "#070b11"
            border.width: 1
            border.color: root.cardBorder
            clip: true

            ColumnLayout {
                anchors.fill: parent
                spacing: 0

                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: Style.space(24)
                    color: Qt.rgba(0.06, 0.09, 0.14, 0.95)

                    RowLayout {
                        anchors.fill: parent
                        anchors.leftMargin: Style.space(12)
                        anchors.rightMargin: Style.space(12)

                        PlainText {
                            text: root.mode === "story"
                                ? root.tr("time.header_story")
                                : (root.mode === "xray" ? root.tr("time.header_xray") : root.tr("time.header_lab"))
                            font.family: Style.font.family
                            font.pixelSize: Style.space(9.5)
                            font.weight: Font.Bold
                            color: root.mutedText
                        }
                        Item { Layout.fillWidth: true }
                        PlainText {
                            visible: root.mode === "live"
                            text: {
                                root.uiVersion;
                                var hidden = (root.mediumId === "mystery" && !root.mysteryRevealed);
                                var med = Physics.getActiveMedium(root.sim);
                                return hidden
                                    ? "Mystery Gas · λ = ?"
                                    : (med.shortLabel + " (" + root.fmtNum(med.speed, 1) + " m/s) · λ = " + root.fmtNum(Physics.getWavelengthCm(root.sim), 1) + " cm");
                            }
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10)
                            color: root.mutedText
                        }
                    }
                }

                ScopeCanvas {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    simState: root.sim
                    frameTick: root.frameTick
                }
            }
        }

        // ============================================================
        // ACT 1: STORY CONTROLS (CLEAN, WIDE SPEED BAR, ZERO JARGON)
        // ============================================================
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode === "story"
            implicitHeight: visible ? storyCol.implicitHeight + Style.space(16) : 0
            radius: Style.space(9)
            color: root.cardBg
            border.width: 1
            border.color: root.storyNote.tone === "mint"
                ? Qt.rgba(0.20, 0.96, 0.63, 0.5)
                : (root.storyNote.tone === "amber" ? Qt.rgba(1.0, 0.69, 0.13, 0.45) : root.cardBorder)

            ColumnLayout {
                id: storyCol
                anchors.fill: parent
                anchors.margins: Style.space(9)
                spacing: Style.space(8)

                // Plain-English live story narration + clean mutually-exclusive jump buttons
                RowLayout {
                    Layout.fillWidth: true
                    spacing: Style.space(10)

                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: Style.space(2)
                        PlainText {
                            Layout.fillWidth: true
                            text: root.storyNote.headline
                            font.family: Style.font.family
                            font.pixelSize: Style.space(12)
                            font.weight: Font.Bold
                            color: root.storyNote.tone === "mint"
                                ? root.mintColor
                                : (root.storyNote.tone === "amber" ? root.ch2Color : root.ch1Color)
                        }
                        PlainText {
                            Layout.fillWidth: true
                            text: root.storyNote.detail
                            wrapMode: Text.WordWrap
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10.5)
                            color: Commons.Color.foreground
                        }
                    }

                    RowLayout {
                        spacing: Style.space(4)
                        PillChip {
                            label: root.tr("story.jump_zero")
                            active: root.atZero
                            activeColor: root.mintColor
                            onClicked: root.setMicCm(0.0)
                        }
                        PillChip {
                            label: root.tr("story.jump_half")
                            active: root.atHalfWave
                            activeColor: root.mintColor
                            onClicked: root.setMicCm(Physics.getWavelengthCm(root.sim) * 0.5)
                        }
                        PillChip {
                            label: root.tr("story.jump_one")
                            active: root.atOneWave
                            activeColor: root.mintColor
                            onClicked: root.setMicCm(Physics.getWavelengthCm(root.sim))
                        }
                    }
                }

                // Full-width "Thumps -> Musical Pitch" speed bar (spacious 20–440 Hz musical zone!)
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: Style.space(3)

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: Style.space(8)

                        PlainText {
                            text: root.tr("story.speed_label") + ":"
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10.5)
                            font.weight: Font.DemiBold
                            color: root.mutedText
                        }

                        PlainText {
                            text: root.storyRateHz < 20
                                ? (root.fmtNum(root.storyRateHz, root.storyRateHz < 10 ? 1 : 0) + " pushes/sec")
                                : (Math.round(root.storyRateHz) + " Hz  (real tone)")
                            font.family: Style.font.family
                            font.pixelSize: Style.space(11.5)
                            font.weight: Font.Bold
                            color: root.storyRateHz >= 20 ? root.ch1Color : root.ch2Color
                        }

                        Item { Layout.fillWidth: true }

                        PillChip {
                            label: root.tr("story.preset_slow")
                            active: root.storyRateHz <= 2.5
                            activeColor: root.ch2Color
                            onClicked: root.setStoryRate(2.0)
                        }
                        PillChip {
                            label: root.tr("story.preset_flutter")
                            active: root.storyRateHz >= 10 && root.storyRateHz <= 16
                            activeColor: root.ch2Color
                            onClicked: root.setStoryRate(12.0)
                        }
                        PillChip {
                            label: root.tr("story.preset_note")
                            active: root.storyRateHz >= 420
                            activeColor: root.ch1Color
                            onClicked: root.setStoryRate(440.0)
                        }
                    }

                    PanelSlider {
                        Layout.fillWidth: true
                        bar: root.bar
                        minimum: 0.0
                        maximum: 1.0
                        step: 0.005
                        integer: false
                        value: Physics.storyHzToSlider(root.storyRateHz)
                        fillColor: root.storyRateHz >= 20 ? root.ch1Color : root.ch2Color
                        knobColor: root.storyRateHz >= 20 ? root.ch1Color : root.ch2Color
                        onMoved: function(v) { root.setStoryRate(Physics.storySliderToHz(v)); }
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        PlainText { text: "1.5/s (thumps)"; font.pixelSize: Style.space(9); color: root.mutedText }
                        Item { Layout.fillWidth: true }
                        PlainText { text: "20 Hz (pitch begins)"; font.pixelSize: Style.space(9); color: root.mutedText }
                        Item { Layout.fillWidth: true }
                        PlainText { text: "100 Hz"; font.pixelSize: Style.space(9); color: root.mutedText }
                        Item { Layout.fillWidth: true }
                        PlainText { text: "250 Hz"; font.pixelSize: Style.space(9); color: root.mutedText }
                        Item { Layout.fillWidth: true }
                        PlainText { text: "440 Hz (A4)"; font.pixelSize: Style.space(9); color: root.ch1Color }
                    }
                }
            }
        }

        // ============================================================
        // ACT 2: TRIGGER X-RAY CONTROLS
        // ============================================================
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode === "xray"
            implicitHeight: visible ? xrayRow.implicitHeight + Style.space(14) : 0
            radius: Style.space(9)
            color: Qt.rgba(0.03, 0.14, 0.10, 0.88)
            border.width: 1
            border.color: Qt.rgba(0.20, 0.96, 0.63, 0.35)

            RowLayout {
                id: xrayRow
                anchors.fill: parent
                anchors.margins: Style.space(8)
                spacing: Style.space(6)

                PlainText {
                    Layout.fillWidth: true
                    text: root.tr("xray.hint")
                    wrapMode: Text.WordWrap
                    font.family: Style.font.family
                    font.pixelSize: Style.space(10.5)
                    color: "#d1fae5"
                }

                PillChip {
                    label: root.xrayPaused ? ("▶ " + root.tr("xray.resume")) : ("⏸ " + root.tr("xray.pause"))
                    active: root.xrayPaused
                    activeColor: root.mintColor
                    onClicked: { root.sim.xrayPaused = !root.sim.xrayPaused; root.bumpUi(); }
                }
                PillChip {
                    label: "0.5×"
                    active: root.xraySpeed === 0.5
                    activeColor: root.mintColor
                    onClicked: { root.sim.xraySpeed = 0.5; root.bumpUi(); }
                }
                PillChip {
                    label: "1×"
                    active: root.xraySpeed === 1.0
                    activeColor: root.mintColor
                    onClicked: { root.sim.xraySpeed = 1.0; root.bumpUi(); }
                }
                PillChip {
                    label: "2×"
                    active: root.xraySpeed === 2.0
                    activeColor: root.mintColor
                    onClicked: { root.sim.xraySpeed = 2.0; root.bumpUi(); }
                }
                PillChip {
                    label: root.tr("xray.clear")
                    active: false
                    onClicked: { Physics.resetXraySweeps(root.sim); root.bumpUi(); }
                }
            }
        }

        // ============================================================
        // ACT 3: FULL MEASURE LAB
        // ============================================================
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode === "live"
            implicitHeight: visible ? ctrlCol.implicitHeight + Style.space(14) : 0
            radius: Style.space(9)
            color: root.cardBg
            border.width: 1
            border.color: root.cardBorder

            ColumnLayout {
                id: ctrlCol
                anchors.fill: parent
                anchors.margins: Style.space(8)
                spacing: Style.space(6)

                RowLayout {
                    Layout.fillWidth: true
                    spacing: Style.space(8)

                    PlainText {
                        text: root.frequency + " Hz"
                        font.family: Style.font.family
                        font.pixelSize: Style.space(13.5)
                        font.weight: Font.Bold
                        color: root.ch1Color
                        Layout.preferredWidth: Style.space(62)
                    }

                    PanelSlider {
                        Layout.fillWidth: true
                        bar: root.bar
                        minimum: 250
                        maximum: 1200
                        step: 5
                        integer: true
                        value: root.frequency
                        fillColor: root.ch1Color
                        knobColor: root.ch1Color
                        onMoved: function(v) { root.setFrequency(v); }
                    }

                    PlainText {
                        text: "T = " + root.fmtNum(root.periodMs, 2) + " ms"
                        font.family: Style.font.family
                        font.pixelSize: Style.space(10.5)
                        color: root.mutedText
                    }

                    Repeater {
                        model: [440, 660, 880, 1000]
                        PillChip {
                            required property int modelData
                            label: modelData + " Hz"
                            active: root.frequency === modelData
                            activeColor: root.ch1Color
                            onClicked: root.setFrequency(modelData)
                        }
                    }
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: Style.space(6)

                    PlainText {
                        text: root.tr("medium.label")
                        font.family: Style.font.family
                        font.pixelSize: Style.space(10)
                        font.weight: Font.DemiBold
                        color: root.mutedText
                    }

                    Repeater {
                        model: Physics.MEDIUMS
                        PillChip {
                            required property var modelData
                            label: modelData.shortLabel
                            active: root.mediumId === modelData.id
                            activeColor: root.ch1Color
                            onClicked: root.setMedium(modelData.id)
                        }
                    }

                    Item { Layout.fillWidth: true }

                    PlainText {
                        text: root.tr("timebase.label")
                        font.family: Style.font.family
                        font.pixelSize: Style.space(10)
                        font.weight: Font.DemiBold
                        color: root.mutedText
                    }

                    Repeater {
                        model: [0.2, 0.5, 1.0, 2.0]
                        PillChip {
                            required property real modelData
                            label: modelData + " ms"
                            active: root.timebase === modelData
                            activeColor: root.ch2Color
                            onClicked: {
                                root.sim.timebaseMsPerDiv = modelData;
                                root.bumpUi();
                            }
                        }
                    }
                }
            }
        }

        // Wavelength Measurement & v = fλ Lab Card (Act 3)
        Rectangle {
            Layout.fillWidth: true
            visible: root.mode === "live"
            implicitHeight: visible ? measRow.implicitHeight + Style.space(14) : 0
            radius: Style.space(9)
            color: root.cardBg
            border.width: 1
            border.color: root.inPhase ? Qt.rgba(0.20, 0.96, 0.63, 0.5) : root.cardBorder

            RowLayout {
                id: measRow
                anchors.fill: parent
                anchors.margins: Style.space(8)
                spacing: Style.space(10)

                Canvas {
                    id: phaseDial
                    implicitWidth: Style.space(52)
                    implicitHeight: Style.space(52)
                    antialiasing: true

                    onPaint: {
                        var ctx = getContext("2d");
                        var w = width;
                        var h = height;
                        ctx.reset();
                        var cx = w / 2;
                        var cy = h / 2;
                        var r = Math.min(w, h) / 2 - 4;
                        var deg = root.wrappedPhaseDeg;
                        var aligned = root.inPhase;
                        var handCol = aligned ? "#34f5a0" : "#ffb020";

                        ctx.fillStyle = "#060c14";
                        ctx.strokeStyle = "#1f2e42";
                        ctx.lineWidth = 1.6;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();

                        var startAng = -Math.PI / 2;
                        var endAng = startAng + (deg * Math.PI) / 180.0;
                        if (deg > 2 && deg < 358) {
                            ctx.strokeStyle = handCol;
                            ctx.lineWidth = 3;
                            ctx.beginPath();
                            ctx.arc(cx, cy, r, startAng, endAng, false);
                            ctx.stroke();
                        }

                        ctx.strokeStyle = "#38e8ff";
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(cx, cy);
                        ctx.lineTo(cx, cy - r + 4);
                        ctx.stroke();

                        var hx = cx + (r - 4) * Math.cos(endAng);
                        var hy = cy + (r - 4) * Math.sin(endAng);
                        ctx.strokeStyle = handCol;
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(cx, cy);
                        ctx.lineTo(hx, hy);
                        ctx.stroke();

                        ctx.fillStyle = handCol;
                        ctx.beginPath();
                        ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                ColumnLayout {
                    spacing: Style.space(5)

                    RowLayout {
                        spacing: Style.space(5)
                        PillChip {
                            label: root.pin1Cm !== null ? root.tr("pin.start_val").arg(root.fmtNum(root.pin1Cm, 1)) : root.tr("pin.start")
                            active: root.pin1Cm !== null
                            activeColor: root.mintColor
                            onClicked: {
                                root.sim.pin1Cm = root.sim.micCm;
                                root.sim.pin2Cm = null;
                                root.bumpUi();
                            }
                        }
                        PillChip {
                            label: root.pin2Cm !== null ? root.tr("pin.end_val").arg(root.fmtNum(root.pin2Cm, 1)) : root.tr("pin.end")
                            active: root.pin2Cm !== null
                            activeColor: root.mintColor
                            disabled: root.pin1Cm === null
                            onClicked: {
                                if (root.sim.pin1Cm === null) return;
                                root.sim.pin2Cm = root.sim.micCm;
                                root.bumpUi();
                            }
                        }
                        PillChip {
                            label: "↺"
                            active: false
                            onClicked: {
                                root.sim.pin1Cm = null;
                                root.sim.pin2Cm = null;
                                root.bumpUi();
                            }
                        }
                    }

                    RowLayout {
                        spacing: Style.space(5)
                        visible: root.mediumId === "mystery"
                        PillChip {
                            label: root.mysteryRevealed ? root.tr("mystery.revealed") : root.tr("mystery.reveal")
                            active: !root.mysteryRevealed && root.pin2Cm !== null
                            activeColor: root.ch2Color
                            disabled: root.mysteryRevealed || root.pin2Cm === null
                            onClicked: {
                                root.sim.mysteryRevealed = true;
                                root.bumpUi();
                            }
                        }
                        PillChip {
                            label: root.tr("mystery.new")
                            active: false
                            onClicked: {
                                root.sim.mysteryIndex = (root.sim.mysteryIndex + 1) % Physics.MYSTERY_CANDIDATES.length;
                                root.sim.mysteryRevealed = false;
                                root.sim.pin1Cm = null;
                                root.sim.pin2Cm = null;
                                root.bumpUi();
                            }
                        }
                    }
                }

                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: eqCol.implicitHeight + Style.space(12)
                    radius: Style.space(7)
                    color: "#05090f"
                    border.width: 1
                    border.color: root.cardBorder

                    ColumnLayout {
                        id: eqCol
                        anchors.fill: parent
                        anchors.margins: Style.space(6)
                        spacing: Style.space(2)

                        RowLayout {
                            Layout.fillWidth: true
                            PlainText {
                                text: root.analysis.hasPin1
                                    ? ("λ = " + root.fmtNum(root.analysis.deltaXCm, 1) + " cm (" + root.fmtNum(root.analysis.deltaXCm / 100.0, 3) + " m)  →  v = " + root.frequency + " × " + root.fmtNum(root.analysis.deltaXCm / 100.0, 3))
                                    : ("v = f × λ = " + root.frequency + " Hz × — cm")
                                font.family: Style.font.family
                                font.pixelSize: Style.space(11)
                                font.weight: Font.DemiBold
                                color: Commons.Color.foreground
                            }
                            Item { Layout.fillWidth: true }
                            PlainText {
                                text: root.analysis.hasPin1
                                    ? (root.fmtNum(root.analysis.measuredSpeed, 1) + " m/s")
                                    : (root.inPhase ? "IN PHASE ✓" : ("Δφ = " + Math.round(root.wrappedPhaseDeg) + "°"))
                                font.family: Style.font.family
                                font.pixelSize: Style.space(13.5)
                                font.weight: Font.Bold
                                color: root.analysis.hasPin1 ? root.mintColor : (root.inPhase ? root.mintColor : root.ch2Color)
                            }
                        }

                        PlainText {
                            Layout.fillWidth: true
                            text: root.formatFeedback(root.analysis)
                            wrapMode: Text.WordWrap
                            font.family: Style.font.family
                            font.pixelSize: Style.space(10)
                            color: root.analysis.status === "exact"
                                ? root.mintColor
                                : (root.analysis.status === "warn" ? root.ch2Color : root.mutedText)
                        }
                    }
                }
            }
        }
    }
}
