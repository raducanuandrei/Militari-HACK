"""Original demo loop. External track rendering uses MEDIA_URL."""
import math
import subprocess
import tempfile
import textwrap
import uuid
import wave
from array import array
from pathlib import Path

from imageio_ffmpeg import get_ffmpeg_exe
from PIL import Image, ImageDraw, ImageFont

MEDIA = Path(__file__).parent / "media"


def render(req, duration):
    MEDIA.mkdir(exist_ok=True)
    name = uuid.uuid4().hex + ".mp4"
    start = req.segmentStartMs / 1000
    notes = [110, 165, 220, 196, 146.83, 165, 130.81, 196]
    if req.trackId.endswith("2"):
        notes.reverse()
    with tempfile.TemporaryDirectory() as tmp:
        audio = Path(tmp) / "loop.wav"
        with wave.open(str(audio), "wb") as stream:
            stream.setparams((1, 2, 22050, 0, "NONE", "NONE"))
            samples = array("h")
            for i in range(round(22.05 * duration)):
                t = start + i / 22050
                u = t % .5
                f = notes[int(t * 2) % 8]
                synth = math.sin(math.tau * f * u) + .35 * math.sin(math.tau * f * 3 * u)
                kick = math.sin(math.tau * (50 * u + 2 * (1 - math.exp(-40 * u))))
                samples.append(int(9000 * (synth * math.exp(-8*u) + kick * math.exp(-15*u))))
            stream.writeframes(samples.tobytes())
        command = [get_ffmpeg_exe(), "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                   "-s", "360x640", "-r", "24", "-i", "-", "-i", str(audio), "-shortest",
                   "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                   "-c:a", "aac", "-movflags", "+faststart", str(MEDIA / name)]
        base = Image.new("RGB", (360, 640), "#040308")
        pen = ImageDraw.Draw(base)
        for y, label, size in [(45, "Publicitate", 18), (130, req.brandName[:42], 27),
                               (445, req.hookText[:100], 21), (590, "[DATE DEMO FICTIVE]", 14)]:
            try:
                font = ImageFont.truetype("arialbd.ttf", size)
            except OSError:
                font = ImageFont.load_default(size)
            lines = textwrap.wrap(label, max(14, int(430/size)))[:5]
            pen.multiline_text((180, y), "\n".join(lines), font=font, anchor="mm", align="center", fill="#F4F1FF")
        with subprocess.Popen(command, stdin=subprocess.PIPE) as proc:
            for frame in range(round(duration * .024)):
                image = base.copy()
                draw = ImageDraw.Draw(image)
                t = start + frame / 24
                for j in range(45):
                    h = 6 + (50 + 34 * math.cos(4*math.pi*t)) * math.sin(j*.16 + t*4)**2
                    draw.rounded_rectangle((7+j*7.8, 290-h, 11+j*7.8, 290+h), radius=2,
                                           fill="#8C0DFC" if j % 3 else "#7303EF")
                proc.stdin.write(image.tobytes())
        if proc.returncode:
            raise RuntimeError("Randare eșuată")
    return name
