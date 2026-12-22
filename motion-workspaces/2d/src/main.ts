import { animate } from "animejs";
import Konva from "konva";
import { encodeCanvasGif } from "./gif-export";
import "./style.css";

const WIDTH = 640;
const HEIGHT = 360;
const stageHost = document.querySelector<HTMLDivElement>("#motion-stage");
const status = document.querySelector<HTMLSpanElement>("#status");
const playButton = document.querySelector<HTMLButtonElement>("#play");
const exportButton = document.querySelector<HTMLButtonElement>("#export");

if (!stageHost || !status || !playButton || !exportButton) {
  throw new Error("MOTION_STUDIO_DOM_NOT_READY");
}

const stage = new Konva.Stage({ container: stageHost, width: WIDTH, height: HEIGHT });
const layer = new Konva.Layer();
stage.add(layer);

const background = new Konva.Rect({
  x: 0, y: 0, width: WIDTH, height: HEIGHT,
  fill: "#100d0d"
});
const glow = new Konva.Circle({
  x: 510, y: 70, radius: 150,
  fill: "#3b1010", opacity: 0.6
});
const title = new Konva.Text({
  x: 48, y: 105, text: "EFFECTORY",
  fontFamily: "Arial", fontSize: 64, fontStyle: "bold",
  letterSpacing: 7, fill: "#ffffff"
});
const subtitle = new Konva.Text({
  x: 54, y: 190, text: "MOTION / DESIGN / SYSTEMS",
  fontFamily: "Arial", fontSize: 16, letterSpacing: 4,
  fill: "#c5b5b5"
});
const accent = new Konva.Rect({
  x: 54, y: 245, width: 0, height: 5,
  fill: "#ff3b3b", cornerRadius: 3
});
const orb = new Konva.Circle({
  x: 490, y: 245, radius: 22,
  fill: "#ff3b3b", shadowColor: "#ff2525", shadowBlur: 22
});
layer.add(background, glow, title, subtitle, accent, orb);
layer.draw();

let activeAnimation: ReturnType<typeof animate> | undefined;
function playPreview(): void {
  activeAnimation?.pause();
  orb.position({ x: 490, y: 245 });
  accent.width(0);
  activeAnimation = animate(orb, {
    x: [490, 570, 490],
    y: [245, 180, 245],
    duration: 1800,
    ease: "inOutSine",
    loop: true,
    onUpdate: () => layer.batchDraw()
  });
  animate(accent, {
    width: 500,
    duration: 1100,
    ease: "outExpo",
    alternate: true,
    loop: true
  });
  layer.draw();
}
playPreview();

playButton.addEventListener("click", playPreview);

function drawGifFrame(frame: number, context: CanvasRenderingContext2D): void {
  const progress = frame / 23;
  const x = 490 + Math.sin(progress * Math.PI * 2) * 80;
  const y = 245 - Math.sin(progress * Math.PI * 2) * 65;
  context.fillStyle = "#100d0d";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const gradient = context.createRadialGradient(510, 70, 5, 510, 70, 150);
  gradient.addColorStop(0, "#3b1010");
  gradient.addColorStop(1, "#100d0d");
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "#ffffff";
  context.font = "bold 64px Arial";
  context.fillText("EFFECTORY", 48, 155);
  context.fillStyle = "#c5b5b5";
  context.font = "16px Arial";
  context.fillText("MOTION / DESIGN / SYSTEMS", 54, 210);
  context.fillStyle = "#ff3b3b";
  context.fillRect(54, 245, Math.round(500 * Math.min(1, progress * 2 + 0.15)), 5);
  context.beginPath();
  context.arc(x, y, 22, 0, Math.PI * 2);
  context.fill();
}

exportButton.addEventListener("click", async () => {
  exportButton.disabled = true;
  playButton.disabled = true;
  status.textContent = "Encoding GIF locally…";
  try {
    const bytes = await encodeCanvasGif(
      { width: WIDTH, height: HEIGHT, drawFrame: drawGifFrame },
      { frameCount: 24, frameDelayMs: 75, maxColors: 128, maxBytes: 8 * 1024 * 1024 }
    );
    const blob = new Blob([bytes], { type: "image/gif" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "effectory-motion.gif";
    link.click();
    URL.revokeObjectURL(url);
    status.textContent = `GIF exported locally · ${(bytes.byteLength / 1024).toFixed(1)} KB`;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "GIF_EXPORT_FAILED";
  } finally {
    exportButton.disabled = false;
    playButton.disabled = false;
  }
});
