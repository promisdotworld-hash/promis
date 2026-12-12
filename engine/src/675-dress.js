
  /* ----- dressing the world: real models, and the look of a kind of world -----
     With the model library reachable, the trees and city buildings the world was drawn with are swapped for real models
     (instanced, so a whole forest is a few draw calls), and open land gets grass, flowers, bushes and stones. Until the
     models arrive, and if they never do, the world keeps what it was drawn with. A look gives the sky its character:
     an aurora over the snow, a sea of clouds with islands drifting in it, a neon night, cherry blossom, deep space. */
  const dressed = (() => {
    const D = world.dress, look = c.world.look, out = { update: null }, fx = [], chunks = []; let shadowOnly = null;
    /* whatever stands between the camera and the hero opens a hole along that line, so a house, a tree or a wall never hides the player and the camera never has to move closer */
    const SEG = { cam: { value: new THREE.Vector3() }, hero: { value: new THREE.Vector3() }, on: { value: 0 } };
    fx.push(() => { SEG.cam.value.copy(camera.position); SEG.hero.value.set(P.x, P.y + 1.1, P.z); SEG.on.value = SEG.cam.value.distanceTo(SEG.hero.value) > 1.8 ? 1 : 0; });
    const v3a = new THREE.Vector3(), qa = new THREE.Quaternion(), ea = new THREE.Euler(), sa = new THREE.Vector3(), M4 = new THREE.Matrix4(), PRE = new THREE.Matrix4();
    const lib = (r) => libUrl("lib:" + r), drand = rngOf((c.seed ^ 0x51ed27) >>> 0), hashOf = (x, z) => ((Math.imul((x * 73) | 0, 73856093) ^ Math.imul((z * 37) | 0, 19349663)) >>> 0);
    /** Every mesh of a model as one InstancedMesh with an instance per spot. fit(size) gives the scale; centred models sit on their middle. */
    const instance = (entry, spots, fit, o = {}) => {
      if (!spots.length || !entry || !entry.gltf) return; const root = entry.gltf.scene; root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), meshes = []; root.traverse((m) => { if (m.isMesh) meshes.push(m); });
      // foliage that would cover the camera dissolves in front of it, so a forest never blinds the player
      const seeThrough = (mat) => { if (o.fade === false || mat.userData.fade) return mat; const x = mat.clone(); x.userData.fade = true; const prev = mat.onBeforeCompile; /* a clone loses its shader changes: they are carried over from the source */ x.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.pgCam = SEG.cam; sh.uniforms.pgHero = SEG.hero; sh.uniforms.pgOn = SEG.on;
          sh.vertexShader = "varying vec3 vPgW;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n#ifdef USE_INSTANCING\nvPgW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvPgW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif");
          sh.fragmentShader = "varying vec3 vPgW; uniform vec3 pgCam; uniform vec3 pgHero; uniform float pgOn;\n" + sh.fragmentShader.replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (pgOn > 0.5) { vec3 pgS = pgHero - pgCam; float pgL = dot(pgS, pgS); float pgT = clamp(dot(vPgW - pgCam, pgS) / max(pgL, 0.001), 0.0, 1.0); float pgR = length(vPgW - pgCam - pgS * pgT); float pgK = smoothstep(0.78, 0.95, pgT); float pgW = mix(1.7, 0.0, pgK); if (pgR < pgW) { vec2 pgA = floor(gl_FragCoord.xy); vec2 pgH = floor(pgA * 0.5); float pgB = fract(pgH.x * 0.5 + pgH.y * pgH.y * 0.75) * 0.25 + fract(pgA.x * 0.5 + pgA.y * pgA.y * 0.75); if (pgR < pgW * 0.8 || pgB > smoothstep(pgW * 0.8, pgW, pgR)) discard; } }"); };
        x.customProgramCacheKey = () => (mat.customProgramCacheKey ? mat.customProgramCacheKey() : "") + "pgseg"; return x; };
      const fadeCache = new Map(), faded = (mat) => { if (o.fade === false) return mat; if (!fadeCache.has(mat)) fadeCache.set(mat, seeThrough(mat)); return fadeCache.get(mat); };
      const CLM = c.world.climate || {}, HOUSE = CLM.house, ROLE = (n) => /roof|tiles|slate/i.test(n) ? 0 : /plaster|interiorwall|concrete/i.test(n) ? 1 : /wood|trim|plank|balcony/i.test(n) ? 2 : /brick|rock|stone/i.test(n) ? 3 : -1;
      /* a building kit worn in the climate's own colours: snow on the roofs, sandstone in the desert, black stone by the volcano. The
         texture keeps its detail (tiles, planks, bricks); only its colour is taken from the climate. */
      const recolor = (mat, target) => { const x = mat.clone(), u = { value: target.clone() }; x.color.set(0xffffff); const prev = mat.onBeforeCompile; x.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.pgRe = u; sh.fragmentShader = "uniform vec3 pgRe;\n" + sh.fragmentShader.replace("#include <map_fragment>", "#ifdef USE_MAP\n vec4 pgS = texture2D(map, vMapUv); float pgL = dot(pgS.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb *= pgRe * (0.5 + pgL * 1.15); diffuseColor.a *= pgS.a;\n#else\n diffuseColor.rgb *= pgRe;\n#endif"); }; x.customProgramCacheKey = () => (mat.customProgramCacheKey ? mat.customProgramCacheKey() : "") + "pgre"; return x; };
      const tintOf00 = (mat) => { if (HOUSE && !o.leafColor && !o.cover && mat.color) { const rl = ROLE(mat.name || ""); if (rl >= 0 && !/glass|window|interior_?floor|fake/i.test(mat.name || "")) return recolor(mat, HOUSE[rl]); } return tintOf01(mat); };
      const tintOf01 = (mat) => { if (o.cover && mat.color && (CLM.cover || CLM.rock)) { const rocky = /rock|pebble|stone/i.test(mat.name || ""), t = rocky ? CLM.rock : CLM.cover; if (!t) return mat; const x = mat.clone(); x.color.lerp(t[0], t[1]); return x; } /* the climate colours the ground cover: dry grass in a desert, frost in the snow, ash on a volcano */
        if (o.leafColor && mat.color) { if (!/leaf|leav|foliage|blossom|flower|needle|pine|crown/i.test(mat.name || "")) return mat; const x = mat.clone(); x.color.lerp(o.leafColor.clone().multiplyScalar(1.15), 0.62); if (CLM.leaf) x.color.lerp(CLM.leaf[0], CLM.leaf[1]); return x; } if (!o.tint || !mat.color) return mat; if (o.leaves && !/leaf|leav|foliage|blossom|flower/i.test(mat.name || "")) return mat; const x = mat.clone(); x.color.multiply(o.tint); return x; }; const tintOf = (mat) => faded(tintOf00(mat));
      const lodRoot = o.lod && o.lod.gltf ? o.lod.gltf.scene : null, lodMeshes = []; if (lodRoot) { lodRoot.updateMatrixWorld(true); lodRoot.traverse((m) => { if (m.isMesh) lodMeshes.push(m); }); }
      const SHADOW_ONLY = shadowOnly || (shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), matOf = (me) => (Array.isArray(me.material) ? me.material.map(tintOf) : tintOf(me.material)), CH = 40, cells = new Map(); // chunks, so what is out of view or far away is not drawn at all
      for (const s of spots) { const key = Math.floor(s.x / CH) + "," + Math.floor(s.z / CH); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
      const build = (list, part, shadow, only) => { const g = new THREE.Group(); list.forEach((me) => { const im = new THREE.InstancedMesh(me.geometry, only || matOf(me), part.length);
          part.forEach((s, i) => { const k = fit(size, s), kv = Array.isArray(k) ? k : [k, k, k]; if (o.raw) PRE.identity(); else PRE.makeTranslation(o.center ? -mid.x : 0, -box.min.y, o.center ? -mid.z : 0); M4.compose(v3a.set(s.x, s.y, s.z), qa.setFromEuler(ea.set(0, s.ry || 0, 0)), sa.set(kv[0], kv[1], kv[2])).multiply(PRE).multiply(me.matrixWorld); im.setMatrixAt(i, M4); });
          im.castShadow = shadow; im.receiveShadow = true; if (only) im.layers.set(1); /* seen by the sun's shadow camera only */ im.computeBoundingSphere(); g.add(im); }); scene.add(g); return g; };
      for (const part of cells.values()) { let cx = 0, cz = 0; for (const s of part) { cx += s.x; cz += s.z; }
        chunks.push({ c: new THREE.Vector2(cx / part.length, cz / part.length), far: o.far || 175, near: o.near || 26, sh: o.shadow !== false && !lodMeshes.length, shOn: o.shadow !== false && !lodMeshes.length, hi: build(meshes, part, o.shadow !== false && !lodMeshes.length), lo: lodMeshes.length ? build(lodMeshes, part, o.shadow !== false) : null,
          /* close up the full model is drawn but its shadow comes from the light version: the same shape on the ground at a tenth of the cost */
          proxy: lodMeshes.length && o.shadow !== false ? build(lodMeshes, part, true, SHADOW_ONLY) : null }); }
    };
    // ---------- trees, buildings and ground cover ----------
    if (D) {
      const TREES = { oak: ["CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_4", "CommonTree_5"], pine: ["Pine_1", "Pine_2", "Pine_3", "Pine_4", "Pine_5"], dead: ["DeadTree_1", "DeadTree_2", "DeadTree_3", "DeadTree_4", "DeadTree_5"], twisted: ["TwistedTree_1", "TwistedTree_2", "TwistedTree_3", "TwistedTree_4", "TwistedTree_5"] };
      TREES.sakura = TREES.twisted; const TALL = { oak: 6.2, pine: 7.5, dead: 5.2, twisted: 6, sakura: 6 };
      const BUILDINGS = ["Building_Small_1", "Building_Medium_2_001", "Building_Large_2"];
      const COVER = { lush: ["Grass_Common_Short", "Grass_Common_Tall", "Grass_Wispy_Short", "Flower_3_Group", "Flower_4_Group", "Bush_Common", "Bush_Common_Flowers", "Clover_1", "Fern_1", "Plant_1", "Mushroom_Common", "Rock_Medium_1", "Pebble_Round_2"], bare: ["Grass_Wispy_Short", "Rock_Medium_2", "Rock_Medium_3", "Pebble_Square_3", "Pebble_Round_4", "Plant_7"] };
      const groups = new Map(), want = new Set(), put = (key, spot) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(spot); want.add(key); };
      for (const s of D.trees) { const v = TREES[s.t]; if (v) put("nature/" + v[hashOf(s.x, s.z) % v.length] + "|" + s.t + "|" + (s.leaf != null ? s.leaf.toString(16) : ""), s); } /* trees of one kind in different biomes wear their biome's own leaves */
      for (const l of D.lots) { const cx = l.x + l.w / 2, cz = l.z + l.d / 2, dx = cx - l.bx, dz = cz - l.bz, ry = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dz > 0 ? 0 : Math.PI; put("city/" + BUILDINGS[l.h > 20 ? 2 : l.h > 12 ? 1 : 0] + "|lot", { x: cx, y: l.y, z: cz, ry, w: l.w, d: l.d }); }
      const sci = c.world.look === "neon" || c.world.look === "space", CRATES = sci ? ["scifi/Prop_Crate", "scifi/Prop_Crate_Large", "scifi/Prop_Barrel1", "scifi/Prop_Crate_Tarp"] : ["props/Crate_Wooden", "props/Barrel", "props/FarmCrate_Empty", "props/Crate_Metal"];
      for (const s of D.props || []) put(CRATES[(s.h < 1.5 ? 2 : 0) + (hashOf(s.x, s.z) % 2)] + "|prop", { ...s, ry: (hashOf(s.z, s.x) % 4) * Math.PI / 2 });
      for (const w of sci ? [] : D.walls || []) { const L = Math.hypot(w.bx - w.ax, w.bz - w.az), k = w.h / 3.12, n = Math.max(1, Math.round(L / (2 * k))), step = L / n, ux = (w.bx - w.ax) / L, uz = (w.bz - w.az) / L, ry = Math.atan2(-uz, ux), off = w.t / 2 - 0.1 * k;
        for (let i = 0; i < n; i++) { const x = w.ax + ux * step * (i + 0.5), z = w.az + uz * step * (i + 0.5), ref = "village/" + (w.rim && i % 5 === 2 ? "Wall_UnevenBrick_Window_Wide_Round" : "Wall_UnevenBrick_Straight");
          for (const sgn of [1, -1]) put(ref + "|wall", { x: x - uz * off * sgn, y: w.y, z: z + ux * off * sgn, ry: ry + (sgn < 0 ? Math.PI : 0), k: step / 2, kh: k }); } }
      // houses: built from the Medieval Village kit, plaster or brick walls with windows, a door, timber corners and a tiled roof with gables
      for (const H of sci ? [] : D.houses || []) { const hv = hashOf(H.x, H.z), brick = hv % 3 === 0, wallH = H.h + 0.6, sy = wallH / 3.12, y0 = H.y - 0.6;
        const sides = [[H.x, H.z, H.x + H.w, H.z, 3], [H.x + H.w, H.z + H.d, H.x, H.z + H.d, 2], [H.x, H.z + H.d, H.x, H.z, 1], [H.x + H.w, H.z, H.x + H.w, H.z + H.d, 0]];
        for (const [ax, az, bx, bz, side] of sides) { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.2)), step = L / n, ux = (bx - ax) / L, uz = (bz - az) / L, ry = Math.atan2(-uz, ux);
          for (let i = 0; i < n; i++) { const x = ax + ux * step * (i + 0.5), z = az + uz * step * (i + 0.5), door = side === H.face && i === n >> 1, kind = brick ? "UnevenBrick" : "Plaster";
            const ref = "village/Wall_" + kind + (door ? "_Door_Round" : i % 2 === (hv & 1) ? (brick ? "_Window_Wide_Round" : "_Window_Wide_Round") : brick ? "_Straight" : hv % 2 ? "_WoodGrid" : "_Straight");
            for (const sgn of [1, -1]) put(ref + "|hwall", { x: x - uz * 0.12 * sgn, y: y0, z: z + ux * 0.12 * sgn, ry: ry + (sgn < 0 ? Math.PI : 0), sx: step / 2, sy });
            if (door) put("village/Door_1_Round|hwall", { x, y: y0 + 0.02, z, ry, sx: step / 2, sy }); } }
        for (const [cx, cz] of [[H.x, H.z], [H.x + H.w, H.z], [H.x, H.z + H.d], [H.x + H.w, H.z + H.d]]) put("village/Corner_Exterior_Wood|hwall", { x: cx, y: y0, z: cz, ry: 0, sx: 1.4, sy: wallH / 3 });
        const rx = (H.w + 0.9) / 8.24, rz = (H.d + 0.9) / 8.03, ry2 = Math.min(rx, rz) * 0.9; put("village/Roof_RoundTiles_6x6|hwall", { x: H.x + H.w / 2, y: H.y + H.h - 0.25, z: H.z + H.d / 2, ry: 0, sx: rx, sy: ry2, sz: rz });
        for (const [gz, gr] of [[H.z + 0.05, Math.PI], [H.z + H.d - 0.05, 0]]) put("village/Roof_Front_Brick6|hwall", { x: H.x + H.w / 2, y: H.y + H.h - 0.25 + 0.78 * ry2, z: gz, ry: gr, sx: H.w / 6.7, sy: (4.7 * ry2) / 4.38, sz: 1 }); }
      // stone: ruins, towers and pillars are faced with real stonework, in courses about three metres high
      for (const b of sci ? [] : D.clad || []) { const rows = Math.max(1, Math.round(b.h / 3)), rh = b.h / rows;
        for (const [ax, az, bx, bz] of [[b.x, b.z, b.x + b.w, b.z], [b.x + b.w, b.z + b.d, b.x, b.z + b.d], [b.x, b.z + b.d, b.x, b.z], [b.x + b.w, b.z, b.x + b.w, b.z + b.d]]) { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.2)), step = L / n, ux = (bx - ax) / L, uz = (bz - az) / L, ry = Math.atan2(-uz, ux);
          for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) for (const sgn of [1, -1]) put("village/Wall_UnevenBrick_Straight|hwall", { x: ax + ux * step * (i + 0.5) - uz * 0.11 * sgn, y: b.y + r * rh, z: az + uz * step * (i + 0.5) + ux * 0.11 * sgn, ry: ry + (sgn < 0 ? Math.PI : 0), sx: step / 2, sy: rh / 3.12 }); } }
      for (const t of sci ? [] : D.tops || []) put("village/Roof_Tower_RoundTiles|top", t);
      for (const it of D.items || []) put(it.ref + "|item", it);
      for (const it of D.mods || []) put(it.ref + "|mod", it);
      if (world.layout === "island" && !world.blocks) { const n = Math.round(N * N * (LOW_QUALITY ? 0.004 : 0.011)); for (let t = 0; t < n * 3 && t < 60000; t++) { const x = 3 + drand() * (N - 6), z = 3 + drand() * (N - 6), y = world.H(x, z); if (y < world.seaY + 0.6 || world.blockedAt(x, z) || world.inLandmark(x, z, 1) || Math.abs(world.H(x + 0.8, z) - y) > 0.7) continue; const b = world.biomeAt(x, z), bare = b.trees === "dead" || b.trees === "cactus" || b.trees === "crystal", list = COVER[bare ? "bare" : "lush"]; put("nature/" + list[(drand() * list.length) | 0] + "|cover", { x, y: y - 0.02, z, ry: drand() * TAU, s: 0.7 + drand() * 0.6 }); if (groups.size > 40 && t > n * 2) break; } }
      const lodOf = (ref) => (/^nature\/(CommonTree|Pine|DeadTree|TwistedTree)_\d$|^city\/Building_/.test(ref) ? ref + "_LOD" : null);
      const urls = [...new Set([...want].flatMap((k) => { const r = k.split("|")[0], l = lodOf(r); return l ? [lib(r), lib(l)] : [lib(r)]; }))];
      if (urls.length) Promise.all(urls.map(loadModel)).then((entries) => {
        if (entries.some((e) => !e.gltf)) return; // keep what the world was drawn with
        const sakura = col("#ffb3cf");
        for (const [key, spots] of groups) { const [ref, kind] = key.split("|"), entry = MODELS.get(lib(ref)), lod = lodOf(ref) ? MODELS.get(lib(lodOf(ref))) : null;
          if (kind === "lot" && c.world.look === "neon") { const sz = new THREE.Box3().setFromObject(entry.gltf.scene).getSize(new THREE.Vector3()), NEON = ["#ff2bd6", "#19e3ff", "#ffe23d", "#8cff4f", "#ff5a36", "#9d6bff"], n = spots.length;
            const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), n * 3), pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), n), kc = new THREE.Color(); let bi = 0;
            spots.forEach((s, i) => { const yawed = Math.abs(Math.sin(s.ry)) > 0.5, k = Math.min((yawed ? s.d : s.w) / sz.x, (yawed ? s.w : s.d) / sz.z) * 0.97, hgt = sz.y * k, fx = Math.sin(s.ry), fz = Math.cos(s.ry), half = (sz.z * k) / 2, wide = (sz.x * k) / 2, hv = hashOf(s.x, s.z), side = ((hv % 5) - 2) / 2.6 * wide * 0.8;
              const one = (px, py, pz, sx, sy, szz, ci) => { M4.compose(v3a.set(px, py, pz), qa.setFromEuler(ea.set(0, s.ry, 0)), sa.set(sx, sy, szz)); blades.setMatrixAt(bi, M4); blades.setColorAt(bi++, kc.set(NEON[ci % NEON.length]).multiplyScalar(1.7)); };
              one(s.x + fx * (half + 0.55) + fz * side, s.y + hgt * 0.5, s.z + fz * (half + 0.55) - fx * side, 0.22, Math.min(hgt * 0.42, 9), 1.0, hv); // a blade sign standing out from the front
              one(s.x + fx * (half + 0.08), s.y + 3.4, s.z + fz * (half + 0.08), wide * 1.1, 0.55, 0.12, hv >> 3); // a band above the ground floor
              one(s.x, s.y + hgt + 0.06, s.z, wide * 1.9, 0.1, half * 1.9, hv >> 6); // the roof line
              M4.compose(v3a.set(s.x + fx * (half + 2.2), s.y + 0.07, s.z + fz * (half + 2.2)), qa.identity(), sa.set(4.2, 1, 4.2)); pools.setMatrixAt(i, M4); pools.setColorAt(i, kc.set(NEON[hv % NEON.length])); });
            blades.count = bi; for (const im of [blades, pools]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; scene.add(im); } pools.renderOrder = 1; }
          if (kind === "lot") { const byYaw = (s) => (Math.abs(Math.sin(s.ry)) > 0.5); instance(entry, spots, (size, s) => Math.min((byYaw(s) ? s.d : s.w) / size.x, (byYaw(s) ? s.w : s.d) / size.z) * 0.97, { center: true, lod, near: 75, far: 260 }); }
          else if (kind === "mod") instance(entry, spots, () => 1, { raw: true, far: 200 }); // kit modules keep their own origin, which is what makes them snap together
          else if (kind === "item") instance(entry, spots, () => 1, { center: true, far: 110 }); // library props are modelled in metres, so they stand at their own size
          else if (kind === "top") instance(entry, spots, (size, s) => s.w / Math.max(size.x, size.z), { center: true, far: 260 });
          else if (kind === "hwall") instance(entry, spots, (size, s) => [s.sx, s.sy, s.sz || 1], { center: true, far: 200 });
          else if (kind === "wall") instance(entry, spots, (size, s) => s.kh, { center: true, far: 200 });
          else if (kind === "prop") instance(entry, spots, (size, s) => Math.min(s.w / Math.max(size.x, size.z), s.h / size.y) * 0.98, { center: true, far: 120 });
          else if (kind === "cover") instance(entry, spots, (size, s) => s.s, { shadow: false, far: 70, fade: false, cover: true });
          else { const leafHex = key.split("|")[2], leafCol = leafHex ? new THREE.Color(parseInt(leafHex, 16)) : null; instance(entry, spots, (size, s) => (TALL[kind] * s.s) / Math.max(0.1, size.y), kind === "sakura" ? { tint: sakura, leaves: true, lod, near: 16, fade: true } : leafCol ? { leafColor: leafCol, leaves: true, lod, near: 16, fade: true } : { lod, near: 16, fade: true }); }
        }
        for (const m of world.dressMeshes) m.visible = false; emit("dressed", groups.size);
      });
    }
    // ---------- looks ----------
    const shell = (r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), mat); m.renderOrder = -1; m.frustumCulled = false; scene.add(m); return m; };
    const noiseGL = "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*n2(p);p*=2.03;a*=0.5;}return v;}";
    if (look === "isles") { // the sea becomes clouds, and smaller islands drift in the sky around this one
      if (world.water) world.water.visible = false; if (scene.fog) { scene.fog.near = 90; scene.fog.far = 430; }
      const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, top: { value: c.world.skyBottom.clone().lerp(new THREE.Color(1, 1, 1), 0.75) }, low: { value: c.world.skyTop.clone().lerp(new THREE.Color(1, 0.85, 0.95), 0.5) } }, transparent: true, depthWrite: true, fog: false,
        vertexShader: "varying vec2 vP; varying float vD; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vP = w.xz; vD = length(w.xz - cameraPosition.xz); gl_Position = projectionMatrix*viewMatrix*w; }",
        fragmentShader: noiseGL + " uniform float t; uniform vec3 top; uniform vec3 low; varying vec2 vP; varying float vD; void main(){ float c = fbm(vP*0.018+vec2(t*0.01,t*0.006)); float d = fbm(vP*0.05-vec2(t*0.02,0.0)); vec3 col = mix(low, top, smoothstep(0.25,0.75,c*0.7+d*0.4)); gl_FragColor = vec4(col, 1.0 - smoothstep(420.0, 700.0, vD));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 1, 1), mat); sea.rotation.x = -Math.PI / 2; sea.position.set(N / 2, world.seaY + 0.15, N / 2); sea.renderOrder = 0; scene.add(sea); fx.push((dt, now) => { mat.uniforms.t.value = now / 1000; });
      const rock = new THREE.MeshStandardMaterial({ color: "#7a6f66", roughness: 1, flatShading: true }), turf = new THREE.MeshStandardMaterial({ color: c.world.biomes[0] ? c.world.biomes[0].ground : "#6fae4f", roughness: 1, flatShading: true }), isles = [];
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + drand() * 0.5, d = N * (0.75 + drand() * 0.55), r = 5 + drand() * 9, g = new THREE.Group(), under = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.4, 9, 3), rock), top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 0.95, 1.2, 10), turf);
        under.rotation.x = Math.PI; under.position.y = -r * 1.2 - 0.6; g.add(under, top); g.position.set(N / 2 + Math.cos(a) * d, world.seaY + 10 + drand() * 34, N / 2 + Math.sin(a) * d); g.userData.b = drand() * TAU; for (const m of [under, top]) { m.castShadow = true; m.receiveShadow = true; } scene.add(g); isles.push(g);
        placeModel("lib:nature/CommonTree_" + (1 + (i % 5)), g.position.x, g.position.z, { y: g.position.y + 0.6, solid: false, scale: 0.9 + drand() * 0.5, yaw: drand() * TAU }); }
      fx.push((dt, now) => { for (const g of isles) g.position.y += Math.sin(now / 2200 + g.userData.b) * dt * 0.15; });
    }
    if (look === "aurora") { // curtains of light across the night sky
      const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: noiseGL + " uniform float t; varying vec2 vU; void main(){ float x = vU.x*14.0; float band = fbm(vec2(x + t*0.05, t*0.03)); float curtain = smoothstep(0.35, 0.8, band) * pow(1.0 - vU.y, 1.6) * smoothstep(0.0, 0.25, vU.y); float rays = 0.6 + 0.4*n2(vec2(x*9.0, t*0.4)); vec3 col = mix(vec3(0.15,1.0,0.55), vec3(0.65,0.3,1.0), smoothstep(0.35, 0.95, vU.y + band*0.3)); gl_FragColor = vec4(col * curtain * rays * 1.6, curtain);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
      const curtain = new THREE.Mesh(new THREE.CylinderGeometry(330, 330, 150, 96, 1, true), mat); curtain.frustumCulled = false; curtain.renderOrder = -1; scene.add(curtain); fx.push((dt, now) => { mat.uniforms.t.value = now / 1000; curtain.position.set(camera.position.x, camera.position.y + 120, camera.position.z); });
    }
    if (look === "space") { // a planet with an atmosphere and a nebula behind the stars
      const neb = new THREE.ShaderMaterial({ uniforms: {}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false, vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: noiseGL + " varying vec3 vD; void main(){ vec2 p = vD.xz/(abs(vD.y)+0.6)*2.0 + vD.y; float f = fbm(p*1.3); float g = fbm(p*2.7+3.0); vec3 col = mix(vec3(0.45,0.12,0.75), vec3(0.1,0.45,0.95), g) * smoothstep(0.45, 0.85, f) * 0.55; gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
      const nebula = shell(470, neb), planet = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(90, 64, 32), new THREE.ShaderMaterial({ fog: false, uniforms: { light: { value: new THREE.Vector3(-0.6, 0.3, 0.7).normalize() } }, vertexShader: "varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: noiseGL + " uniform vec3 light; varying vec3 vN; varying vec3 vP; void main(){ float b = fbm(vec2(vP.y*0.06, vP.x*0.004)) ; vec3 col = mix(vec3(0.85,0.45,0.25), vec3(0.95,0.85,0.7), smoothstep(0.3,0.7,b)); col = mix(col, vec3(0.5,0.25,0.35), smoothstep(0.55,0.8,fbm(vP.xz*0.03))); float l = clamp(dot(vN, light), 0.0, 1.0); gl_FragColor = vec4(col*(0.06 + l*1.1), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
      const air = new THREE.Mesh(new THREE.SphereGeometry(97, 64, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.BackSide, vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
        fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float r = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(0.45,0.7,1.0)*r*1.8, r);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
      planet.add(body, air); planet.rotation.z = 0.35; scene.add(planet);
      fx.push((dt, now) => { nebula.position.copy(camera.position); planet.position.set(camera.position.x + 260, camera.position.y + 150, camera.position.z - 330); body.rotation.y = now / 90000; });
    }
    let cullT = 0; fx.push((dt) => { if ((cullT -= dt) > 0) return; cullT = 0.25; const px = camera.position.x, pz = camera.position.z; for (const k of chunks) { const d = Math.hypot(k.c.x - px, k.c.y - pz) - 28; k.hi.visible = d < (k.lo ? k.near : k.far); const sh = k.sh && d < 44; if (k.hi.visible && sh !== k.shOn) { k.shOn = sh; for (const im of k.hi.children) im.castShadow = sh; } /* only what is near throws a shadow: the far forest costs nothing in the shadow pass */ if (k.lo) k.lo.visible = d >= k.near && d < k.far; if (k.proxy) k.proxy.visible = k.hi.visible; } });
    out.chunks = chunks; out.update = (dt, now) => { for (const f of fx) f(dt, now); };
    return out;
  })();
