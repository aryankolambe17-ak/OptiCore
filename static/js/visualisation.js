window.OptiCoreVisualisation = (function () {
  let currentRendered = null;
  let animFrameId = null;
  let lastCamera = { eye: { x: 1.75, y: 1.75, z: 1.35 } };

  function drawFrame(elementId, state, readoutEl) {
    const built = window.OptiCoreGeometry.buildForPayload(state);
    if (readoutEl) {
      readoutEl.textContent = `${built.label} · Drag to rotate · Scroll to zoom`;
    }

    const trace = {
      type: "mesh3d",
      x: built.mesh.x,
      y: built.mesh.y,
      z: built.mesh.z,
      i: built.mesh.i,
      j: built.mesh.j,
      k: built.mesh.k,
      color: built.color,
      opacity: 0.96,
      flatshading: false,
      lighting: {
        ambient: 0.55,
        diffuse: 0.9,
        specular: 0.45,
        roughness: 0.35,
        fresnel: 0.2
      },
      lightposition: { x: 90, y: 140, z: 220 },
      hoverinfo: "skip"
    };

    const layout = {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      margin: { l: 8, r: 8, t: 18, b: 8 },
      font: { color: "#eef6fc", size: 11 },
      scene: {
        bgcolor: "rgba(5, 13, 22, 0.45)",
        aspectmode: "data",
        xaxis: { title: "X (m)", color: "#8fa8c2", gridcolor: "#1a3047", zerolinecolor: "#284866" },
        yaxis: { title: "Y (m)", color: "#8fa8c2", gridcolor: "#1a3047", zerolinecolor: "#284866" },
        zaxis: { title: "Z (m)", color: "#8fa8c2", gridcolor: "#1a3047", zerolinecolor: "#284866" },
        camera: lastCamera
      }
    };

    Plotly.react(elementId, [trace], layout, {
      responsive: true,
      displaylogo: false,
      displayModeBar: false
    }).then((gd) => {
      if (gd && gd.layout && gd.layout.scene && gd.layout.scene.camera) {
        lastCamera = gd.layout.scene.camera;
      }
    });
  }

  function render3D(elementId, targetPayload, readoutEl) {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }

    const sameKind =
      currentRendered &&
      (currentRendered.shape || currentRendered.case) === (targetPayload.shape || targetPayload.case);

    if (!sameKind) {
      currentRendered = { ...targetPayload };
      drawFrame(elementId, currentRendered, readoutEl);
      return;
    }

    const startState = { ...currentRendered };
    const durationMs = 280;
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const frameState = window.OptiCoreGeometry.interpolateParams(startState, targetPayload, t);
      currentRendered = frameState;
      drawFrame(elementId, frameState, readoutEl);
      if (t < 1) {
        animFrameId = requestAnimationFrame(step);
      } else {
        animFrameId = null;
      }
    }

    animFrameId = requestAnimationFrame(step);
  }

  return { render3D };
})();