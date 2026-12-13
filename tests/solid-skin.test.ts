// @ts-nocheck
/* 12 Dec 2026: a made figure whose materials are blended at full opacity looked see-through; it is drawn solid now, real glass stays glass. */
import { it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
it("a blended, fully opaque material becomes solid; glass stays see-through", async () => {
  await loadEngine(); const T = await import("three"), g = new T.Group();
  const skin = new T.MeshStandardMaterial({ transparent: true, opacity: 1, depthWrite: false }); skin.map = new T.Texture(); const glass = new T.MeshStandardMaterial({ transparent: true, opacity: 0.4 });
  g.add(new T.Mesh(new T.BoxGeometry(), skin), new T.Mesh(new T.BoxGeometry(), glass));
  expect(globalThis.__pkTest.solidSkin(g)).toBe(1);
  expect(skin.transparent).toBe(false); expect(skin.depthWrite).toBe(true); expect(skin.alphaTest).toBe(0.5); expect(glass.transparent).toBe(true);
});
