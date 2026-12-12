"use client";
import { useEffect } from "react";

/**
 * Keeps the app the exact size of what the phone really shows. On a touch device the visible height and its offset are written
 * to --vvh and --vvt, so full screen surfaces end above the on-screen keyboard instead of under it, and html[data-kb] says the keyboard is up.
 * Nothing is set on a desktop, where pinch zoom would otherwise shrink the layout.
 */
export function Viewport() {
  useEffect(() => {
    const vv = window.visualViewport, root = document.documentElement;
    if (!vv || !matchMedia("(pointer: coarse)").matches) return;
    let base = vv.height, width = vv.width;
    const on = () => {
      if (Math.abs(vv.scale - 1) > 0.01) return; // the visitor zoomed in: leave the layout alone
      if (Math.abs(vv.width - width) > 1) { width = vv.width; base = vv.height; } // rotated
      base = Math.max(base, vv.height);
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`); root.style.setProperty("--vvt", `${Math.max(0, Math.round(vv.offsetTop))}px`);
      if (base - vv.height > 140) root.dataset.kb = "1"; else delete root.dataset.kb;
    };
    on(); vv.addEventListener("resize", on); vv.addEventListener("scroll", on);
    return () => { vv.removeEventListener("resize", on); vv.removeEventListener("scroll", on); root.style.removeProperty("--vvh"); root.style.removeProperty("--vvt"); delete root.dataset.kb; };
  }, []);
  return null;
}
