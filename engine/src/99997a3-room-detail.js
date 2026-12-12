
/* ---------- LOOK-E: rooms that read as places ----------
   The rooms of a station, a lab or a bunker were bare panels under lamps: nothing said where you were, nothing glowed but the lamps. This adds,
   for the built, lit kinds of place (station, lab, bunker, industrial, data hall, hospital, ship), what such places have:
   - guide lights: short glowing bars along the foot of every wall (one instanced draw for the whole level);
   - a sign on a wall of every named room with its name and a code (one shared picture of all the signs, so the signs fold into one draw);
   - the room's code stencilled on its floor.
   Original content only. Never throws. Returns what it added. */
const BPW_ROOM_LIT = ["bunker", "industrial", "station", "lab", "datahall", "hospital", "ship", "spaceship", "base"];
function bpwRoomDetail(g, I, h, bp) { const out = { strips: 0, signs: 0, codes: 0 };
  try { if (!g || !I || !Array.isArray(I.rooms) || typeof THREE === "undefined" || !BPW_ROOM_LIT.includes(String(I.kind || ""))) return out;
    const cold = I.kind !== "hospital", glow = cold ? "#5fe3ff" : "#9ff0c8", rooms = I.rooms.filter((r) => !r.deck && r.w > 2 && r.d > 2);
    /* guide lights along the foot of the walls */
    const per = []; for (const r of rooms) { for (const zs of [-1, 1]) for (let sx = r.x - r.w / 2 + 1.2; sx < r.x + r.w / 2 - 1; sx += 2.4) per.push([sx, r.z + zs * (r.d / 2 - 0.14), 0]); for (const xs of [-1, 1]) for (let sz = r.z - r.d / 2 + 1.2; sz < r.z + r.d / 2 - 1; sz += 2.4) per.push([r.x + xs * (r.w / 2 - 0.14), sz, 1]); }
    if (per.length) { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.05, 0.06), new THREE.MeshBasicMaterial({ color: glow, toneMapped: false }), per.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
      per.forEach(([x, z, turn], i) => { Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn ? Math.PI / 2 : 0); M4.compose(V.set(x, 0.12, z), Q, S); m.setMatrixAt(i, M4); }); m.count = per.length; m.name = "glow-guide"; m.userData.noSolid = true; m.userData.craft = "none"; g.add(m); out.strips = per.length; }
    /* signs: one picture with every room's name, each sign a strip of it */
    const named = rooms.filter((r) => r.name || r.role).slice(0, 24); if (!named.length || typeof document === "undefined") return out;
    const rows = named.length, cv = document.createElement("canvas"); cv.width = 512; cv.height = 64 * rows; const x = cv.getContext("2d"); if (!x) return out;
    const code = (i) => `${String.fromCharCode(65 + (i % 6))}-${String(10 + i).padStart(2, "0")}`;
    named.forEach((r, i) => { const y = i * 64; x.fillStyle = cold ? "#10202a" : "#f4f7f6"; x.fillRect(0, y, 512, 64); x.fillStyle = glow; x.fillRect(0, y, 10, 64); x.fillStyle = cold ? "#d8f6ff" : "#1d3b33"; x.font = "bold 30px system-ui, sans-serif"; x.textBaseline = "middle"; x.fillText(String(r.name || r.role).toUpperCase().slice(0, 22), 28, y + 33); x.font = "bold 22px monospace"; x.fillStyle = glow; x.textAlign = "right"; x.fillText(code(i), 496, y + 33); x.textAlign = "left"; });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const sm = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), dm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    named.forEach((r, i) => { const v0 = 1 - (i + 1) / rows, v1 = 1 - i / rows, geo = (w, hh) => { const p = new THREE.PlaneGeometry(w, hh), uv = p.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) > 0.5 ? v1 : v0); return p; };
      const s = new THREE.Mesh(geo(2.2, 0.28), sm); s.position.set(r.x - r.w * 0.22, Math.min(h - 0.6, 2.5), r.z - r.d / 2 + 0.13); s.userData.noSolid = true; s.name = "glow-sign"; g.add(s); out.signs++;
      if (r.w > 5 && r.d > 5) { const d = new THREE.Mesh(geo(3.2, 0.4), dm); d.rotation.x = -Math.PI / 2; d.position.set(r.x + r.w * 0.2, 0.015, r.z + r.d * 0.25); d.userData.noSolid = true; d.name = "glow-floor-code"; g.add(d); out.codes++; } });
  } catch (e) { /* the rooms stand as they are */ }
  g.userData.detail = out; return out; }
try { Object.assign(globalThis, { bpwRoomDetail }); } catch (e) {}
