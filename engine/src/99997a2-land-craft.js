
/* ---------- LOOK-E: the land is crafted too ----------
   LOOK-B gave every engine-built mesh a crafted material, but the land has its own shader (soil grain, turf weave, cloud shadows), so the
   crafted kinds never reached it: the clock tower's ground floor read as sand, an arena as a plain sand plate, a planet as a smooth tint.
   pkCraftLand chains the crafted pattern (99997a-craft.js PKC_GLSL) onto the land's own shader, by the surface the place is made of:
   - a stage that names its floor (the tower: brass plates, planks, flagstones; never sand inside a tower), an arena (packed earth with
     stones), a planet (dunes, regolith, ice, rock by its ground), and otherwise the art bible's ground or the world's surface ground;
   - hard floors (metal, planks, stone, panels) quieten the soil grain and its bumps under them, so a floor reads as made, not as dirt;
   - natural ground (grass, soil, sand) keeps its grain and gets the pattern at about half strength on top;
   - cel and anime worlds get the pattern in four flat steps, no bump.
   It patches the land's one material in place (the land's chunks share it). It costs one program, no texture. Never throws. */
const PKLC_GROUND = { brass: "brass", copper: "brass", bronze: "brass", gold: "brass", deck: "planks", planks: "planks", wood: "planks", boards: "planks", cobble: "stone", flagstone: "stone", stone: "stone", marble: "stone", plaza: "stone", tiles: "stone", brick: "brick", concrete: "concrete", asphalt: "asphalt", road: "asphalt", metal: "metal", iron: "metal", steel: "metal", panel: "panel", grate: "metal", grass: "grass", meadow: "grass", moss: "grass", turf: "grass", dirt: "soil", soil: "soil", mud: "soil", farm: "soil", earth: "soil", regolith: "soil", craters: "rock", sand: "sand", beach: "sand", dust: "sand", dunes: "sand", desert: "sand", redrock: "rock", rock: "rock", crystal: "soil", snow: "plaster", ice: "ice", lava: "rock", basalt: "rock", candy: "candy", sugar: "candy", frosting: "candy" };
const PKLC_HARD = new Set(["brass", "metal", "planks", "stone", "brick", "concrete", "asphalt", "panel", "candy", "plaster", "wood"]);
/** The kind of crafted surface the land of a world is made of (a PKC_KIND name), or null to leave it as it is. */
function pkLandKind(bp) {
  if (!bp) return null; const st = bp.stage && bp.stage.kind, sf = (bp.terrain && bp.terrain.surface) || {}, g = String(sf.ground || "").toLowerCase(), byG = PKLC_GROUND[g] || null;
  const art = typeof pkcArtKind === "function" ? pkcArtKind(bp, "ground") : null;
  if (st === "tower") { const k = byG || art; return k && PKLC_HARD.has(k) ? k : "brass"; } /* a floor inside a tower is built: never sand, soil or grass */
  if (st === "arena") return art && art !== "grass" ? (art === "sand" ? "soil" : art) : byG === "sand" || !byG ? "soil" : byG; /* a fight floor is packed earth with stones in it */
  if (st === "planet") { const pg = String((bp.stage && bp.stage.ground) || g); return PKLC_GROUND[pg] || (pg === "dunes" ? "sand" : "soil"); }
  if (bp.cloudIsles) return null; /* NO-CANDY: cloud islands keep a soft cloud top, never a floor pattern (live render: a tile grid on a cloud) */
  if (st === "track") return null; /* the circuit's road and verges keep their own shader (LOOK-D) */
  return art || byG || (bp.effects && bp.effects.grass ? "grass" : null);
}
function pkLandToon(bp) { const s = String((bp && bp.render && bp.render.style) || (bp && bp.style && bp.style.art) || ""); return /cel|toon|anime|cartoon/.test(s); }
/** Chains the crafted pattern of the land's kind onto its own shader. Returns { kind, hard }. */
function pkCraftLand(land, bp, o = {}) {
  const out = { kind: null, hard: false };
  try {
    if (!land || typeof THREE === "undefined" || typeof PKC_GLSL === "undefined") return out;
    if (globalThis.__pkQ === "light" && !o.force) return out; /* the light setting keeps the plain land */
    const mat = land.material; if (!mat || Array.isArray(mat) || !(mat.isMeshStandardMaterial || mat.isMeshToonMaterial) || mat.userData.pkLandCraft) return out;
    const kind = o.kind || pkLandKind(bp), K = kind != null ? PKC_KIND[kind] : null; if (K == null) return out;
    const st = bp && bp.stage && bp.stage.kind, hard = PKLC_HARD.has(kind), toon = !!mat.isMeshToonMaterial || pkLandToon(bp), L = PKC_LOOK[kind] || [0.01, 1], D = typeof pkcDetail === "function" ? pkcDetail(bp) : 1;
    const U = { crScale: { value: L[1] }, crStr: { value: (hard ? 1 : st === "arena" || st === "planet" ? 0.9 : 0.55) * D * (toon ? 0.6 : 1) }, crBumpS: { value: L[0] * 60 * D }, crShade: { value: new THREE.Color(typeof pkcShade === "function" ? pkcShade(bp) : "#3a3430") } };
    const prev = mat.onBeforeCompile && Object.prototype.hasOwnProperty.call(mat, "onBeforeCompile") ? mat.onBeforeCompile : null;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r); Object.assign(sh.uniforms, U); sh.defines = Object.assign(sh.defines || {}, { CR_KIND: K });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCrW; varying vec3 vCrN;").replace("#include <project_vertex>", "#include <project_vertex>\nvCrW = (modelMatrix * vec4(transformed, 1.0)).xyz; vCrN = normalize(mat3(modelMatrix) * objectNormal);");
      let fs = sh.fragmentShader;
      if (hard) fs = fs.replace("diffuseColor.rgb *= 0.72 + a * 0.42;", "diffuseColor.rgb *= 0.95 + a * 0.08;").replace("diffuseColor.rgb *= 1.0 + (fine - 0.5) * 0.55 * smoothstep(70.0, 6.0, nd);", "").replace("float k = 0.55 * smoothstep(320.0, 40.0, length(vViewPosition));", "float k = 0.06 * smoothstep(320.0, 40.0, length(vViewPosition));"); /* a made floor: the soil's grain, turf and hollows stay out of it */
      fs = fs.replace("#include <clipping_planes_pars_fragment>", "#include <clipping_planes_pars_fragment>\n" + PKC_GLSL)
        .replace("#include <color_fragment>", "#include <color_fragment>\n{ vec3 cn = normalize(vCrN), an = abs(cn); vec3 wp = vCrW * crScale; vec2 cuv = an.y > max(an.x, an.z) ? wp.xz : (an.x > an.z ? wp.zy : wp.xy); crAA = length(fwidth(cuv)); " + (toon ? "diffuseColor.rgb *= floor(crPattern(cuv, wp, cn) * 4.0 + 0.5) / 4.0;" : "diffuseColor.rgb *= crPattern(cuv, wp, cn);") + " diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * crShade * 1.7, (1.0 - crHgt) * 0.32 * crStr); }");
      if (!toon) fs = fs.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * mix(1.0, crRough, crStr), 0.04, 1.0);").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = crBumpN(normal, crHgt, crBumpS * crStr);");
      sh.fragmentShader = fs; };
    const key0 = typeof mat.customProgramCacheKey === "function" ? mat.customProgramCacheKey.bind(mat) : () => "";
    mat.customProgramCacheKey = () => key0() + "|pkLand:" + K + (hard ? ":h" : "") + (toon ? ":t" : "");
    if (hard && st === "tower") { const c = mat.color; if (c && c.isColor) c.multiplyScalar(0.78); } /* a built floor under lamps reads darker than open sand */
    if (hard) { mat.roughness = Math.min(mat.roughness ?? 1, kind === "brass" || kind === "metal" ? 0.55 : 0.8); if (kind === "brass" || kind === "metal") mat.metalness = Math.max(mat.metalness || 0, 0.35); } /* a metal floor shines a little; soil never does */
    mat.userData.pkLandCraft = kind; mat.needsUpdate = true; out.kind = kind; out.hard = hard;
  } catch (e) { /* the land keeps its own look */ }
  return out;
}
try { Object.assign(globalThis, { pkLandKind, pkCraftLand }); } catch (e) {}
