// Generates smooth 3D mesh data and interpolates dimensions for dynamic updates
window.OptiCoreGeometry = (function () {
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function interpolateParams(prev, next, alpha) {
    const e = easeOutCubic(Math.max(0, Math.min(1, alpha)));
    const keys = [
      "radius",
      "height",
      "length",
      "width",
      "required_radius",
      "pipe_length",
      "volume",
      "area"
    ];
    const out = { ...next };
    for (const k of keys) {
      if (typeof prev[k] === "number" && typeof next[k] === "number") {
        out[k] = lerp(prev[k], next[k], e);
      }
    }
    return out;
  }

  function cylinderMesh(radius, height, radialSegments = 84, heightRings = 16) {
    const x = [], y = [], z = [], i = [], j = [], k = [];
    const r = Math.max(radius, 1e-4);
    const h = Math.max(height, 1e-4);

    for (let ring = 0; ring <= heightRings; ring++) {
      const zVal = (h * ring) / heightRings;
      for (let s = 0; s < radialSegments; s++) {
        const theta = (2 * Math.PI * s) / radialSegments;
        x.push(r * Math.cos(theta));
        y.push(r * Math.sin(theta));
        z.push(zVal);
      }
    }

    const stride = radialSegments;
    for (let ring = 0; ring < heightRings; ring++) {
      const rowA = ring * stride;
      const rowB = (ring + 1) * stride;
      for (let s = 0; s < radialSegments; s++) {
        const next = (s + 1) % radialSegments;
        const a = rowA + s;
        const b = rowA + next;
        const c = rowB + next;
        const d = rowB + s;
        i.push(a, a);
        j.push(b, c);
        k.push(c, d);
      }
    }

    const bCenter = x.length;
    x.push(0); y.push(0); z.push(0);
    const tCenter = x.length;
    x.push(0); y.push(0); z.push(h);
    const topRowStart = heightRings * stride;

    for (let s = 0; s < radialSegments; s++) {
      const next = (s + 1) % radialSegments;
      i.push(bCenter); j.push(next); k.push(s);
      i.push(tCenter); j.push(topRowStart + s); k.push(topRowStart + next);
    }

    return { x, y, z, i, j, k };
  }

  function cuboidMesh(length, width, height) {
    const l = Math.max(length, 1e-4);
    const w = Math.max(width, 1e-4);
    const h = Math.max(height, 1e-4);
    const hx = l / 2, hy = w / 2;

    const x = [-hx, hx, hx, -hx, -hx, hx, hx, -hx];
    const y = [-hy, -hy, hy, hy, -hy, -hy, hy, hy];
    const z = [0, 0, 0, 0, h, h, h, h];

    const tris = [
      [0, 1, 2], [0, 2, 3],
      [4, 6, 5], [4, 7, 6],
      [0, 5, 1], [0, 4, 5],
      [2, 7, 3], [2, 6, 7],
      [0, 3, 7], [0, 7, 4],
      [1, 6, 2], [1, 5, 6]
    ];

    return {
      x, y, z,
      i: tris.map((t) => t[0]),
      j: tris.map((t) => t[1]),
      k: tris.map((t) => t[2])
    };
  }

  // Builds a smooth polar-lathe surface of revolution from profile points [r, z]
  function latheMesh(profilePoints, radialSegments = 84) {
    const x = [], y = [], z = [], i = [], j = [], k = [];
    const rings = profilePoints.length;

    for (let ir = 0; ir < rings; ir++) {
      const [rad, zVal] = profilePoints[ir];
      for (let s = 0; s < radialSegments; s++) {
        const theta = (2 * Math.PI * s) / radialSegments;
        x.push(rad * Math.cos(theta));
        y.push(rad * Math.sin(theta));
        z.push(zVal);
      }
    }

    for (let ir = 0; ir < rings - 1; ir++) {
      const rowA = ir * radialSegments;
      const rowB = (ir + 1) * radialSegments;
      for (let s = 0; s < radialSegments; s++) {
        const next = (s + 1) % radialSegments;
        const a = rowA + s;
        const b = rowA + next;
        const c = rowB + next;
        const d = rowB + s;
        i.push(a, a);
        j.push(b, c);
        k.push(c, d);
      }
    }

    return { x, y, z, i, j, k };
  }

  function sphereMesh(radius) {
    const r = Math.max(radius, 1e-4);
    const latSteps = 48;
    const profile = [];
    // Start slightly inside poles (1e-4 * r) so normals & triangles stay clean
    for (let iv = 0; iv <= latSteps; iv++) {
      const phi = (Math.PI * iv) / latSteps;
      const rad = Math.max(r * Math.sin(phi), 1e-4 * r);
      const zVal = r * Math.cos(phi);
      profile.push([rad, zVal]);
    }
    return latheMesh(profile, 84);
  }

  function hemisphereMesh(radius) {
    const r = Math.max(radius, 1e-4);
    const domeSteps = 32;
    const baseSteps = 8;
    const profile = [];

    // Dome from apex (phi = 0) down to equator (phi = pi/2, z = 0)
    for (let iv = 0; iv <= domeSteps; iv++) {
      const phi = ((Math.PI / 2) * iv) / domeSteps;
      const rad = Math.max(r * Math.sin(phi), 1e-4 * r);
      const zVal = r * Math.cos(phi);
      profile.push([rad, zVal]);
    }

    // Closed flat base cap along z = 0 inward toward center
    for (let ib = 1; ib <= baseSteps; ib++) {
      const frac = 1 - ib / baseSteps;
      const rad = Math.max(r * frac, 1e-4 * r);
      profile.push([rad, 0]);
    }

    return latheMesh(profile, 84);
  }

  function coneMesh(radius, height) {
    const r = Math.max(radius, 1e-4);
    const h = Math.max(height, 1e-4);
    const hSteps = 24;
    const baseSteps = 8;
    const profile = [];

    // Closed base cap from center out to rim (z = 0)
    for (let ib = 0; ib <= baseSteps; ib++) {
      const frac = ib / baseSteps;
      const rad = Math.max(r * frac, 1e-4 * r);
      profile.push([rad, 0]);
    }

    // Lateral surface from rim (z = 0) up to apex (z = h)
    for (let ih = 1; ih <= hSteps; ih++) {
      const frac = ih / hSteps;
      const rad = Math.max(r * (1 - frac), 1e-4 * r);
      const zVal = h * frac;
      profile.push([rad, zVal]);
    }

    return latheMesh(profile, 84);
  }

  function buildForPayload(payload) {
    const kind = payload.shape || payload.case;
    if (kind === "cuboid") {
      return {
        mesh: cuboidMesh(payload.length, payload.width, payload.height),
        label: `Cuboid: l=${payload.length.toFixed(3)}m · w=${payload.width.toFixed(3)}m · h=${payload.height.toFixed(3)}m`,
        color: "#38bdf8"
      };
    }
    if (kind === "sphere") {
      return {
        mesh: sphereMesh(payload.radius),
        label: `Sphere: r=${payload.radius.toFixed(3)}m · d=${(2 * payload.radius).toFixed(3)}m`,
        color: "#22d3ee"
      };
    }
    if (kind === "cone") {
      return {
        mesh: coneMesh(payload.radius, payload.height),
        label: `Closed Cone: r=${payload.radius.toFixed(3)}m · h=${payload.height.toFixed(3)}m`,
        color: "#60a5fa"
      };
    }
    if (kind === "hemisphere") {
      return {
        mesh: hemisphereMesh(payload.radius),
        label: `Closed Hemisphere: r=${payload.radius.toFixed(3)}m · h=${payload.height.toFixed(3)}m`,
        color: "#2dd4bf"
      };
    }
    if (kind === "fluid_flow") {
      const r = payload.required_radius;
      const len = Math.min(payload.pipe_length, Math.max(r * 12, 0.25));
      return {
        mesh: cylinderMesh(r, len, 84, 16),
        label: `Pipe Bore: r_min=${(payload.required_radius * 1000).toFixed(2)}mm · L=${payload.pipe_length.toFixed(2)}m`,
        color: "#22d3ee"
      };
    }
    const r = payload.radius;
    const h = payload.height || payload.length || (2 * r);
    return {
      mesh: cylinderMesh(r, h, 84, 16),
      label: `Closed Cylinder: r=${r.toFixed(3)}m · h=${h.toFixed(3)}m · h/r=${(h / r).toFixed(2)}`,
      color: "#22d3ee"
    };
  }

  return { buildForPayload, interpolateParams };
})();