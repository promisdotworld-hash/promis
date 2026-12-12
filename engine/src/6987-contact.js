  /* ---------- contact shadows ----------
     A soft dark patch on the ground under every body, the way light is blocked right where something stands. The sun's shadow
     falls to one side and can be thin or missing (night, a far camera, a small shadow map), and without the patch feet look as if
     they float. It shrinks and fades as a body rises, which also shows how high a jump goes. One instanced draw for all bodies. */
  const contact = (() => {
    const MAX = 160, geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), op = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    geo.setAttribute("aOp", op);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uK: { value: world.blocks ? 0.5 : 0.62 } },
      vertexShader: "attribute float aOp; varying float vOp; varying vec2 vUv; void main(){ vUv = uv; vOp = aOp; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float uK; varying float vOp; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.15, 1.0, d); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * vOp * uK); }" });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.count = 0; scene.add(mesh);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), gone = new Map();
    return { tick(dt) {
      let i = 0; const cx = camera.position.x, cz = camera.position.z;
      for (const b of BODIES) {
        const g = b.group;
        if (!g || !g.parent) { const t = (gone.get(b) || 0) + dt; if (t > 8) { BODIES.delete(b); gone.delete(b); } else gone.set(b, t); continue; } gone.delete(b);
        if (i >= MAX || g.parent !== scene || !g.visible || b.waiting || (b.dead && b.dead > 1.4) || g.scale.x < 0.2) continue; // a seated driver is part of its vehicle
        const x = g.position.x, y = g.position.y, z = g.position.z; if (Math.abs(x - cx) > 70 || Math.abs(z - cz) > 70) continue;
        const gy = world.ground(x, z, y + 0.5), h = y - gy; if (h > 5 || h < -0.6) continue;
        if (!world.sky && !world.blocks && gy < world.seaY - 0.05) continue; // under water there is no ground to see
        const r = Math.max(0.35, (b.radius || 0.45) * 2.1) * g.scale.x, k = Math.max(0, 1 - Math.max(0, h) / 3.2);
        if (k <= 0.02) continue;
        if (!world.blocks) { const e = 0.45, hx = world.H(x - e, z) - world.H(x + e, z), hz = world.H(x, z - e) - world.H(x, z + e); n.set(hx, 2 * e, hz).normalize(); q.setFromUnitVectors(up, n); } else q.identity();
        const s = r * (1 - Math.min(Math.max(0, h), 3) * 0.13); pos.set(x, gy + 0.03, z); sc.set(s, 1, s * 0.92); m4.compose(pos, q, sc); mesh.setMatrixAt(i, m4); op.array[i] = k; i++;
      }
      mesh.count = i; mesh.instanceMatrix.needsUpdate = true; op.needsUpdate = true;
    } };
  })();
