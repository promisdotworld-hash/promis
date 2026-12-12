/* Front LOOK2: a game kit's own made models in the running world.
   A kit asks the asset pipeline for its cast (src/lib/kits/cast.ts: bp.kitCast, bp.kitCastLater). Until a model is made, the kit's own
   stand-in plays (pksDressGeo's block figures, or a group a kit tags with userData.kitCast). When a model is there, the stand-in wears it in
   place: the same object, so its id, position, rule and game state never change; the stand-in's own drawing is only hidden. A crowd drawn
   as one instanced mesh takes the model's shape for every member when the model is one mesh and the whole crowd stays inside a triangle
   budget; otherwise the crowd keeps its stand-in and says so. Made models are never recoloured. */
const PK_KIT_TRI_BUDGET = 400000;
const pkKitRef = (c) => (c.asset && c.asset.ref) || ("assets/3d/w-kit-" + c.id + ".glb");
function pkKitModels(o) {
  const bp = o.bp || {}, cast = [...(bp.kitCast || []), ...(bp.kitCastLater || [])];
  if (!cast.length || !o.kit || typeof o.kit.model !== "function" || !o.scene) return null;
  const byDress = new Map(); for (const c of cast) for (const d of c.dress || []) if (!byDress.has(d)) byDress.set(d, c);
  const ready = new Map(), worn = new WeakSet(), log = [], drivers = []; let disposed = false;
  const load = async (c) => { if (ready.has(c.id)) return ready.get(c.id); let got = null;
    try { const m = await o.kit.model(pkKitRef(c), { height: c.height }); let n = 0; if (m) m.traverse((q) => { if (q.isMesh) n++; }); if (n) got = m; } catch (e) { got = null; }
    if (got) ready.set(c.id, got); return got; };
  /* POLISH-C: a crowd wears the model's far copy (<id>-lod.glb, made when the model was packed: a few thousand triangles, one still mesh)
     when it is there, else the model itself */
  const readyLod = new Map(), loadLod = async (c) => { if (readyLod.has(c.id)) return readyLod.get(c.id); let got = null;
    try { const m = await o.kit.model(pkKitRef(c).replace(/\.glb(\?.*)?$/, "-lod.glb$1"), { height: c.height }); let n = 0; if (m) m.traverse((q) => { if (q.isMesh) n++; }); if (n) got = m; } catch (e) { got = null; }
    readyLod.set(c.id, got); return got; };
  const keyOf = (q) => (q.userData && q.userData.kitCast) || (q.geometry && q.geometry.userData && q.geometry.userData.dressed) || null;
  /* the model maker's made figures face +x (front LOOK2's real six heroes and the views check both did): one spread wider along z than along x is turned to face
     +z, as the stand-in does. A cast entry may say its own forward ("+z", "-x", "-z") when it knows better. */
  const turnOf = (m, c) => { if (c.forward === "len-z") { const b = new THREE.Box3().setFromObject(m); return b.max.x - b.min.x > (b.max.z - b.min.z) * 1.12 ? -Math.PI / 2 : 0; } /* OWN-FIRST: a made car lies along z, its front (+x as made) to +z */ if (c.forward === "+z") return 0; if (c.forward === "-x") return Math.PI / 2; if (c.forward === "-z") return Math.PI; const b = new THREE.Box3().setFromObject(m); return b.max.z - b.min.z > (b.max.x - b.min.x) * 1.12 ? -Math.PI / 2 : 0; };
  const heightOf = (q) => { try { const b = new THREE.Box3().setFromObject(q); const h = b.max.y - b.min.y; return h > 0.05 ? h : null; } catch (e) { return null; } };
  /* one actor (a mesh or a tagged group): the model goes inside it, sized to the stand-in, feet on the stand-in's feet */
  const wearOne = (q, c, tpl) => { const h = heightOf(q) || c.height, m = tpl.userData && tpl.userData.skClone ? tpl.userData.skClone(tpl) : tpl.clone(true); /* FEEL-A: a rigged model gets its own bones */ m.rotation.y += turnOf(m, c); const b = new THREE.Box3().setFromObject(m), mh = Math.max(1e-3, b.max.y - b.min.y), s = h / mh / Math.max(1e-6, q.scale ? q.scale.y : 1);
    m.scale.multiplyScalar(s); const b2 = new THREE.Box3().setFromObject(m);
    let foot = 0; if (q.isMesh && q.geometry) { q.geometry.computeBoundingBox && q.geometry.computeBoundingBox(); foot = q.geometry.boundingBox ? q.geometry.boundingBox.min.y : 0; }
    m.position.y += foot - b2.min.y; m.userData.made = true; m.traverse((x) => { if (x.isMesh) { x.castShadow = true; if (x.material) (Array.isArray(x.material) ? x.material : [x.material]).forEach((mm) => { if (mm && mm.userData) mm.userData.made = true; }); } });
    if (q.isMesh) { q.material = Array.isArray(q.material) ? q.material.map((mm) => { const k = mm.clone(); k.visible = false; return k; }) : Object.assign(q.material.clone(), { visible: false }); }
    else for (const ch of q.children) ch.visible = false;
    q.add(m); worn.add(q); q.userData.kitWorn = c.id;
    /* FEEL-A: a figure or a creature moves: its made model plays the motion layer (its clips if rigged, a body that steps and leans if not) */
    if ((c.kind3d === "character" || c.kind3d === "creature" || c.rig) && typeof pkActorMotion === "function") { try { const D = pkActorMotion(q, m, { kit: o.bp && o.bp.kit, h: h / Math.max(1e-6, q.scale ? q.scale.y : 1), clips: tpl.userData && tpl.userData.clips }); if (D) { Object.defineProperty(q.userData, "actorMotion", { value: D, enumerable: false, configurable: true }); drivers.push(D); } /* hidden: userData is copied as JSON by clone() */ } catch (e) {} }
    return true; };
  /* a crowd: every member takes the model's one mesh, if the crowd stays inside the budget */
  const wearCrowd = (im, c, tpl) => { const meshes = []; tpl.traverse((x) => { if (x.isMesh && !x.isSkinnedMesh) meshes.push(x); }); if (meshes.length !== 1) { log.push(c.id + ": crowd kept (model is " + meshes.length + " meshes)"); worn.add(im); return false; }
    const src = meshes[0], g = src.geometry.clone(); src.updateWorldMatrix(true, false); g.applyMatrix4(src.matrixWorld); { g.computeBoundingBox(); const bb = g.boundingBox, t = c.forward === "+z" ? 0 : c.forward === "-x" ? Math.PI / 2 : c.forward === "-z" ? Math.PI : bb.max.z - bb.min.z > (bb.max.x - bb.min.x) * 1.12 ? -Math.PI / 2 : 0; if (t) g.rotateY(t); } const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const most = Math.max(im.count || 0, im.instanceMatrix ? im.instanceMatrix.count : 0); /* the crowd at its fullest, not as it stands now */
    if (tris * most > PK_KIT_TRI_BUDGET) { log.push(c.id + ": crowd kept (" + Math.round(tris * most) + " triangles over budget)"); worn.add(im); return false; }
    g.computeBoundingBox(); const old = im.geometry; old.computeBoundingBox(); const hNew = g.boundingBox.max.y - g.boundingBox.min.y, hOld = old.boundingBox.max.y - old.boundingBox.min.y, s = hOld / Math.max(1e-3, hNew);
    g.scale(s, s, s); g.computeBoundingBox(); const cy = (old.boundingBox.min.y) - g.boundingBox.min.y; g.translate(0, cy, 0); g.computeBoundingSphere(); g.userData.dressed = old.userData.dressed; g.userData.made = true;
    im.geometry = g; im.material = src.material; if (im.material && im.material.userData) im.material.userData.made = true; worn.add(im); im.userData.kitWorn = c.id; return true; };
  const pass = async (only) => { let n = 0; if (disposed) return 0; const list = []; o.scene.traverse((q) => { if (worn.has(q)) return; const k = keyOf(q); if (!k || !byDress.has(k)) return; if (q.isInstancedMesh || q.isMesh || (q.userData && q.userData.kitCast)) list.push(q); });
    for (const q of list) { const c = byDress.get(keyOf(q)); if (only && !only.some((r) => String(r).endsWith("w-kit-" + c.id + ".glb") || pkKitRef(c).endsWith(String(r).split("/").pop()))) continue; const tpl = (q.isInstancedMesh && (await loadLod(c))) || (await load(c)); if (!tpl || disposed) continue;
      if (q.isInstancedMesh ? wearCrowd(q, c, tpl) : wearOne(q, c, tpl)) n++; }
    return n; };
  const onMsg = (e) => { const d = e && e.data; if (d && d.type === "promis-models-ready") { const refs = Array.isArray(d.refs) ? d.refs.map(String) : null; if (refs) for (const r of refs) for (const c of cast) if (pkKitRef(c).endsWith(r.split("/").pop())) { ready.delete(c.id); readyLod.delete(c.id); } pass(null).catch(() => {}); } };
  if (typeof addEventListener === "function") addEventListener("message", onMsg);
  const first = pass(null).catch(() => 0);
  return { cast, first, pass, log, drivers, /** FEEL-A: every worn figure steps its motion */ tick(dt) { if (disposed) return; for (const D of drivers) if (D.q.visible !== false && D.q.parent) { try { D.tick(dt); } catch (e) {} } }, wornOf: (q) => (q && q.userData && q.userData.kitWorn) || null, dispose() { disposed = true; if (typeof removeEventListener === "function") removeEventListener("message", onMsg); } };
}
try { Object.assign((globalThis.__pkTest ||= {}), { kitModels: (o) => pkKitModels(o), kitRef: (c) => pkKitRef(c) }); } catch (e) {}
