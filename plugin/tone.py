#!/usr/bin/env python3
"""Ultra-low-latency PipeWire sine & push-pulse synthesizer (~18ms response)."""
import errno
import math
import os
import signal
import struct
import subprocess
import sys
import time

SAMPLE_RATE = 48000
CHUNK_FRAMES = 240  # 5.0 ms per chunk
CHUNK_SEC = CHUNK_FRAMES / SAMPLE_RATE
MAX_SINE_AMP = 3400.0
MAX_TAP_AMP = 7200.0


def parse_command(line: str, mode: str, target_freq: float):
    text = line.strip()
    if not text:
        return mode, target_freq, False
    if text == "quit":
        return mode, target_freq, True
    parts = text.split()
    if len(parts) == 2 and parts[0] in ("sine", "story"):
        try:
            val = float(parts[1])
            if 0.5 <= val <= 4000.0:
                return parts[0], val, False
        except ValueError:
            pass
    else:
        try:
            val = float(text)
            if 0.5 <= val <= 4000.0:
                return mode, val, False
        except ValueError:
            pass
    return mode, target_freq, False


def main() -> int:
    mode = "sine"
    target_freq = 440.0

    if len(sys.argv) >= 3 and sys.argv[1] in ("sine", "story"):
        mode = sys.argv[1]
        try:
            target_freq = max(0.5, min(4000.0, float(sys.argv[2])))
        except ValueError:
            target_freq = 440.0
    elif len(sys.argv) >= 2:
        try:
            target_freq = max(0.5, min(4000.0, float(sys.argv[1])))
        except ValueError:
            target_freq = 440.0

    freq = target_freq
    running = True

    def stop(_signum, _frame):
        nonlocal running
        running = False

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)

    stdin_fd = sys.stdin.fileno()
    try:
        os.set_blocking(stdin_fd, False)
    except OSError:
        pass

    proc = subprocess.Popen(
        [
            "pw-play",
            "--raw",
            "--format=s16",
            f"--rate={SAMPLE_RATE}",
            "--channels=1",
            "--latency=15ms",
            "--media-role=Music",
            "-",
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    two_pi = 2.0 * math.pi
    inv_sr = 1.0 / SAMPLE_RATE
    # ~12ms smooth frequency glide (zero zipper noise, instant feel)
    freq_smooth = 1.0 - math.exp(-inv_sr / 0.012)
    amp_smooth = 1.0 - math.exp(-inv_sr / 0.015)
    tap_decay = math.exp(-inv_sr / 0.016)

    phase = 0.0  # 0..1 cycle
    tap_phase = 0.0
    tap_env = 0.0
    master_amp = 0.0
    buf = b""

    # Pace writes tightly to real-time so the 64KB kernel pipe NEVER builds latency
    lead_sec = 0.015
    start_wall = time.monotonic()
    frames_written = 0

    try:
        assert proc.stdin is not None
        while running and proc.poll() is None:
            # Drain ALL pending stdin commands immediately (keep only latest)
            while True:
                try:
                    data = os.read(stdin_fd, 4096)
                    if not data:
                        running = False
                        break
                    buf += data
                except OSError as e:
                    if e.errno in (errno.EAGAIN, errno.EWOULDBLOCK):
                        break
                    running = False
                    break

            while b"\n" in buf:
                raw_line, buf = buf.split(b"\n", 1)
                mode, target_freq, should_quit = parse_command(
                    raw_line.decode("utf-8", errors="ignore"), mode, target_freq
                )
                if should_quit:
                    running = False
                    break

            if not running:
                break

            out = [0] * CHUNK_FRAMES
            is_story = (mode == "story")

            for i in range(CHUNK_FRAMES):
                freq += (target_freq - freq) * freq_smooth
                master_amp += (1.0 - master_amp) * amp_smooth

                prev_phase = phase
                phase += freq * inv_sr
                wrapped = False
                if phase >= 1.0:
                    phase -= int(phase)
                    wrapped = True

                sine_val = math.sin(two_pi * phase)

                if not is_story:
                    sample = master_amp * MAX_SINE_AMP * sine_val
                else:
                    # Story mode: individual warm drum-like air puffs at slow rates
                    # smoothly fusing into a continuous musical sine tone as rate rises!
                    # Fire warm tap once per cycle at peak push (phase = 0.25)
                    if (prev_phase < 0.25 <= phase) or (wrapped and phase >= 0.25):
                        tap_env = 1.0
                        tap_phase = 0.0

                    tap_env *= tap_decay
                    # Warm puff body (165Hz fundamental + gentle 330Hz overtone)
                    tap_phase += 165.0 * inv_sr
                    if tap_phase >= 1.0:
                        tap_phase -= 1.0
                    tap_wave = (
                        0.78 * math.sin(two_pi * tap_phase)
                        + 0.22 * math.sin(two_pi * 2.0 * tap_phase)
                    )
                    tap_sig = MAX_TAP_AMP * tap_env * tap_wave

                    # Smooth crossfade: <=18Hz distinct acoustic puffs -> 18..65Hz fuse into real bass -> >=65Hz pure real sine wave
                    if freq <= 18.0:
                        blend = 0.0
                    elif freq >= 65.0:
                        blend = 1.0
                    else:
                        blend = (freq - 18.0) / 47.0
                        blend = blend * blend * (3.0 - 2.0 * blend)  # smoothstep

                    sine_sig = MAX_SINE_AMP * sine_val
                    sample = master_amp * ((1.0 - blend) * tap_sig + blend * sine_sig)

                val_int = int(sample)
                if val_int > 32767:
                    val_int = 32767
                elif val_int < -32768:
                    val_int = -32768
                out[i] = val_int

            proc.stdin.write(struct.pack(f"<{CHUNK_FRAMES}h", *out))
            proc.stdin.flush()
            frames_written += CHUNK_FRAMES

            # Pace to real time (keep only ~15ms buffered ahead)
            audio_time = frames_written * inv_sr
            elapsed_wall = time.monotonic() - start_wall
            ahead = audio_time - elapsed_wall
            if ahead > lead_sec:
                time.sleep(ahead - lead_sec)
            elif ahead < -0.05:
                # Resync after any system pause
                start_wall = time.monotonic() - audio_time

    except (BrokenPipeError, OSError):
        pass
    finally:
        try:
            if proc.stdin:
                proc.stdin.close()
        except OSError:
            pass
        try:
            proc.terminate()
            proc.wait(timeout=0.4)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
