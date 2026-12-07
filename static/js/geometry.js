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

  function cylinderMesh(radius, height, radialSegments = 72, heightRings = 12) {
    const x = [], y = [], z = [], i = [], j = [], k = [];
    const r = Math.max(radius, 1e-4);
    const h = Math.max(height, 1e-4);

    // Smoothly subdivided rings along Z for clean lighting & shading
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

    // Bottom and top caps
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

  function ellipsoidCapMesh(rx, ry, rz, phiStart, phiEnd, uSteps = 56, vSteps = 40) {
    const x = [], y = [], z = [], i = [], j = [], k = [];
    const ax = Math.max(rx, 1e-4);
    const ay = Math.max(ry, 1e-4);
    const az = Math.max(rz, 1e-4);

    for (let iv = 0; iv <= vSteps; iv++) {
      const phi = phiStart + ((phiEnd - phiStart) * iv) / vSteps;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      for (let iu = 0; iu <= uSteps; iu++) {
        const theta = (2 * Math.PI * iu) / uSteps;
        x.push(ax * sinPhi * Math.cos(theta));
        y.push(ay * sinPhi * Math.sin(theta));
        z.push(az * cosPhi);
      }
    }

    const stride = uSteps + 1;
    for (let iv = 0; iv < vSteps; iv++) {
      for (let iu = 0; iu < uSteps; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        i.push(a, a);
        j.push(c, d);
        k.push(d, b);
      }
    }

    return { x, y, z, i, j, k };
  }

  function sphereMesh(radius) {
    return ellipsoidCapMesh(radius, radius, radius, 0, Math.PI, 56, 40);
  }

  function hemisphereMesh(radius) {
    const dome = ellipsoidCapMesh(radius, radius, radius, 0, Math.PI / 2, 56, 24);
    // Add flat circular base cap at z = 0 so closed hemisphere is solid
    const segs = 56;
    const r = Math.max(radius, 1e-4);
    const baseStart = dome.x.length;
    for (let s = 0; s < segs; s++) {
      const theta = (2 * Math.PI * s) / segs;
      dome.x.push(r * Math.cos(theta));
      dome.y.push(r * Math.sin(theta));
      dome.z.push(0);
    }
    const centerIdx = dome.x.length;
    dome.x.push(0); dome.y.push(0); dome.z.push(0);
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      dome.i.push(centerIdx);
      dome.j.push(next);
      dome.k.push(baseStart + s);
    }
    return dome;
  }

  function coneMesh(radius, height, radialSegments = 72, heightRings = 10) {
    const x = [], y = [], z = [], i = [], j = [], k = [];
    const r = Math.max(radius, 1e-4);
    const h = Math.max(height, 1e-4);

    // Subdivided rings from base (t=0, radius=r) to near-apex (t=1, radius -> tiny)
    for (let ring = 0; ring <= heightRings; ring++) {
      const frac = ring / heightRings;
      const ringR = ring === heightRings ? r * 0.002 : r * (1 - frac);
      const zVal = h * frac;
      for (let s = 0; s < radialSegments; s++) {
        const theta = (2 * Math.PI * s) / radialSegments;
        x.push(ringR * Math.cos(theta));
        y.push(ringR * Math.sin(theta));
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

    // Closed circular base cap at z = 0
    const bCenter = x.length;
    x.push(0); y.push(0); z.push(0);
    for (let s = 0; s < radialSegments; s++) {
      const next = (s + 1) % radialSegments;
      i.push(bCenter); j.push(next); k.push(s);
    }

    return { x, y, z, i, j, k };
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
        mesh: cylinderMesh(r, len, 72, 12),
        label: `Pipe Bore: r_min=${(payload.required_radius * 1000).toFixed(2)}mm · L=${payload.pipe_length.toFixed(2)}m`,
        color: "#22d3ee"
      };
    }
    const r = payload.radius;
    const h = payload.height || payload.length || (2 * r);
    return {
      mesh: cylinderMesh(r, h, 72, 12),
      label: `Closed Cylinder: r=${r.toFixed(3)}m · h=${h.toFixed(3)}m · h/r=${(h / r).toFixed(2)}`,
      color: "#22d3ee"
    };
  }

  return { buildForPayload, interpolateParams };
})();