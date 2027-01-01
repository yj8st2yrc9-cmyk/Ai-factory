/** Detects usable WebGL support without throwing. Used to decide 3D vs. the full 2D fallback (spec §7/§4). */
export function detectWebglSupport(): "webgl2" | "webgl1" | "none" {
  try {
    const canvas = document.createElement("canvas");
    if (canvas.getContext("webgl2")) return "webgl2";
    if (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")) return "webgl1";
    return "none";
  } catch {
    return "none";
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
