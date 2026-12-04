// Page scrolling and viewer gestures on touch screens. The scene's own input code is untouched; this only decides, per touch, whether the
// browser may scroll the page:
//   two fingers            -> viewer (zoom / turn)
//   hand, forearm, cuff    -> viewer (moves the arm)
//   hoodie                 -> a quick vertical swipe scrolls the page; hold a moment or move sideways first and the fabric is pulled
//   beside the model       -> sideways turns the model, vertical scrolls the page
import type { LiveScene } from "./live/scene.js";
const HOLD = 160, SLOP = 6;   // ms / px before a touch on the hoodie is decided
export function scrollFriendlyTouch(scene: LiveScene) {
  const el = scene.canvas, picker = (scene.app as unknown as { picker?: { pick(x: number, y: number): { kind?: string } | null } }).picker;
  let kind = "", t0 = 0, x0 = 0, y0 = 0, taken = false;
  el.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1) { taken = true; if (e.cancelable) e.preventDefault(); return; }
    const t = e.touches[0]; kind = picker?.pick(t.clientX, t.clientY)?.kind || "camera"; t0 = e.timeStamp; x0 = t.clientX; y0 = t.clientY; taken = kind === "arm";
    if (taken && e.cancelable) e.preventDefault();
  }, { passive: false });
  el.addEventListener("touchmove", (e) => {
    if (!taken && e.touches.length === 1 && e.cancelable) {
      const t = e.touches[0], dx = Math.abs(t.clientX - x0), dy = Math.abs(t.clientY - y0);
      if (kind === "cloth") { if (e.timeStamp - t0 > HOLD || dx > dy + SLOP) taken = true; }
      else if (dx > dy) taken = true;
    }
    if ((taken || e.touches.length > 1) && e.cancelable) e.preventDefault();
  }, { passive: false });
}
