import QtQuick
import QtQuick.Shapes

Shape {
    id: root
    property color color: "#e6edf7"
    implicitWidth: 100
    implicitHeight: 100
    fillMode: Shape.PreserveAspectFit
    preferredRendererType: Shape.CurveRenderer

    // Oscilloscope rounded bezel
    ShapePath {
        fillColor: "transparent"
        strokeColor: root.color
        strokeWidth: 7.5
        joinStyle: ShapePath.RoundJoin
        capStyle: ShapePath.RoundCap
        PathSvg {
            path: "M 18 16 H 82 Q 90 16 90 24 V 76 Q 90 84 82 84 H 18 Q 10 84 10 76 V 24 Q 10 16 18 16 Z"
        }
    }

    // CH1 primary reference sine wave
    ShapePath {
        fillColor: "transparent"
        strokeColor: root.color
        strokeWidth: 7.5
        capStyle: ShapePath.RoundCap
        PathSvg {
            path: "M 18 50 C 28 24, 38 24, 48 50 C 58 76, 68 76, 78 50"
        }
    }

    // CH2 phase-shifted secondary wave (subtle echo)
    ShapePath {
        fillColor: "transparent"
        strokeColor: Qt.rgba(root.color.r, root.color.g, root.color.b, 0.45)
        strokeWidth: 5.5
        capStyle: ShapePath.RoundCap
        PathSvg {
            path: "M 26 50 C 36 28, 46 28, 56 50 C 66 72, 74 72, 82 54"
        }
    }
}
