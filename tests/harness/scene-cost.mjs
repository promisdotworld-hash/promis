/* What a scene asks of the graphics card, counted without one: draws, materials, shader programs, triangles and shadow casters, and the
   things that cost the most, grouped by what they are in the world (a building, a family of trees, the land). */
const progKey = (m) => [m.type, m.vertexShader ? m.vertexShader.length + ":" + m.fragmentShader.length : "", m.onBeforeCompile ? String(m.onBeforeCompile).length : 0, m.customProgramCacheKey ? m.customProgramCacheKey() : "", !!m.map, !!m.normalMap, !!m.emissiveMap, !!m.vertexColors, !!m.transparent, m.alphaTest > 0, m.side, !!m.flatShading, JSON.stringify(m.defines || {})].join("|");
export function sceneCost(scene, o = {}) {
  const r = { draws: 0, meshes: 0, instanced: 0, instances: 0, points: 0, lines: 0, sprites: 0, materials: 0, programs: 0, triangles: 0, casters: 0, casterTriangles: 0, geometries: 0, by: {} };
  const mats = new Set(), progs = new Set(), geos = new Set();
  const tag = (q) => { for (let p = q; p; p = p.parent) { const u = p.userData || {}; if (u.bp) return (u.kind || "thing") + (u.made ? " (made)" : ""); if (o.objects) for (const [id, m] of o.objects) if (m === p) return String(id).replace(/:\d+$/, "").replace(/^veg:.*/, "plants"); if (p.parent === scene) return (p.name || p.type) + (u.cells ? " cells" : ""); } return "?"; };
  scene.updateMatrixWorld(true);
  scene.traverseVisible((q) => { if (!(q.isMesh || q.isPoints || q.isLine || q.isSprite)) return; const g = q.geometry; if (!g) return; const n = q.isInstancedMesh ? q.count : 1; if (n <= 0) return;
    const ms = [].concat(q.material).filter(Boolean), groups = Array.isArray(q.material) && g.groups.length ? g.groups.length : 1;
    r.draws += groups; geos.add(g); for (const m of ms) { mats.add(m); progs.add(progKey(m)); }
    const tris = q.isMesh ? ((g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3) * n : 0; r.triangles += tris;
    if (q.isInstancedMesh) { r.instanced++; r.instances += n; } else if (q.isMesh) r.meshes++; else if (q.isPoints) r.points++; else if (q.isLine) r.lines++; else if (q.isSprite) r.sprites++;
    if (q.castShadow && q.isMesh) { r.casters += groups; r.casterTriangles += tris; }
    const t = tag(q), b = (r.by[t] ||= { draws: 0, triangles: 0, casters: 0 }); b.draws += groups; b.triangles += tris; if (q.castShadow && q.isMesh) b.casters += groups; });
  r.materials = mats.size; r.programs = progs.size; r.geometries = geos.size; r.triangles = Math.round(r.triangles); r.casterTriangles = Math.round(r.casterTriangles);
  r.top = Object.entries(r.by).map(([k, v]) => ({ k, ...v, triangles: Math.round(v.triangles) })).sort((a, b) => b.triangles + b.draws * 2000 - (a.triangles + a.draws * 2000)).slice(0, o.top || 8); delete r.by; return r;
}
