import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui

Panel {
    id: root
    moduleName: "local.speed-of-sound"
    ipcTarget: "local.speed-of-sound"
    implicitWidth: button.implicitWidth
    implicitHeight: button.implicitHeight

    readonly property string pluginDir: decodeURIComponent(String(Qt.resolvedUrl(".")).replace(/^(qs|file):\/\//, "")).replace(/\/+$/, "")
    readonly property string toneScript: pluginDir + "/tone.py"
    property bool toneEnabled: false
    property string currentAudioMode: "story"
    property real currentAudioHz: 1.8

    Commons.Translations {
        id: catalog
        directory: root.pluginDir + "/i18n"
    }

    function setTone(enabled) {
        toneEnabled = enabled;
        if (enabled) {
            toneProcess.command = ["python3", root.toneScript, root.currentAudioMode, String(root.currentAudioHz)];
            if (!toneProcess.running) {
                toneProcess.running = true;
            }
        } else if (toneProcess.running) {
            toneProcess.write("quit\n");
            toneProcess.running = false;
        }
    }

    function updateTone(audioMode, hz) {
        currentAudioMode = audioMode;
        currentAudioHz = hz;
        if (toneEnabled && toneProcess.running) {
            toneProcess.write(audioMode + " " + String(hz) + "\n");
        }
    }

    // Automatically silence audio whenever the panel closes so it never plays invisibly
    onOpenedChanged: {
        if (!opened && toneEnabled) {
            setTone(false);
        }
    }

    Process {
        id: toneProcess
        command: ["python3", root.toneScript, "story", "1.8"]
        stdinEnabled: true
        onExited: {
            if (root.toneEnabled) {
                root.toneEnabled = false;
            }
        }
    }

    BarIconButton {
        id: button
        anchors.fill: parent
        bar: root.bar
        tooltipText: catalog.t("tooltip")
        iconComponent: WaveIcon {
            color: button.active && button.useActiveColor ? button.activeColor : button.foreground
        }
        active: root.opened || root.toneEnabled
        activeColor: Commons.Color.accent
        onPressed: root.toggle()
    }

    KeyboardPanel {
        id: panel
        anchorItem: button
        owner: root
        bar: root.bar
        open: root.opened
        focusTarget: panel.loadedContent
        padding: 0
        contentWidth: fittedContentWidth(Style.space(920))
        contentHeight: fittedContentHeight(panel.loadedContentHeight)

        content: Workspace {
            LayoutMirroring.enabled: Commons.I18n.rightToLeft
            LayoutMirroring.childrenInherit: true
            bar: root.bar
            panelOpen: root.opened
            toneEnabled: root.toneEnabled
            i18n: catalog
            onToneToggled: function(enabled) { root.setTone(enabled); }
            onToneUpdateRequested: function(audioMode, hz) { root.updateTone(audioMode, hz); }
            onCloseRequested: root.close()
        }
    }

    ShellIpc {
        target: "local.speed-of-sound.mode"
        function set(m: string): void {
            var item = panel.ensureContent();
            if (item && item.setMode) item.setMode(m);
            if (!root.opened) root.open();
        }
    }
}
