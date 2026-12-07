document.addEventListener("DOMContentLoaded", function () {
  let latestPayload = null;
  let latestComparison = null;

  const els = {
    modeSelect: document.getElementById("modeSelect"),
    shapeSelect: document.getElementById("shapeSelect"),
    caseSelect: document.getElementById("caseSelect"),
    shapeSelectorGroup: document.getElementById("shapeSelectorGroup"),
    caseSelectorGroup: document.getElementById("caseSelectorGroup"),
    volumeControls: document.getElementById("volumeControls"),
    pressureControls: document.getElementById("pressureControls"),
    flowControls: document.getElementById("flowControls"),
    customRadiusGroup: document.getElementById("customRadiusGroup"),
    volumeInput: document.getElementById("volumeInput"),
    volumeSlider: document.getElementById("volumeSlider"),
    sliderReadout: document.getElementById("sliderReadout"),
    customRadiusInput: document.getElementById("customRadiusInput"),
    costInput: document.getElementById("costInput"),
    pvRadius: document.getElementById("pvRadius"),
    pvPressure: document.getElementById("pvPressure"),
    pvStress: document.getElementById("pvStress"),
    pvLength: document.getElementById("pvLength"),
    pvCostKg: document.getElementById("pvCostKg"),
    flowRate: document.getElementById("flowRate"),
    pressureDrop: document.getElementById("pressureDrop"),
    viscosity: document.getElementById("viscosity"),
    pipeLength: document.getElementById("pipeLength"),
    calcBtn: document.getElementById("calcBtn"),
    resetBtn: document.getElementById("resetBtn"),
    pdfBtn: document.getElementById("pdfBtn"),
    statusMsg: document.getElementById("statusMsg"),
    errorMsg: document.getElementById("errorMsg"),
    visualTitle: document.getElementById("visualTitle"),
    dimReadout: document.getElementById("dimReadout"),
    kpiGrid: document.getElementById("kpiGrid"),
    comparisonBox: document.getElementById("comparisonBox"),
    interpretationBox: document.getElementById("interpretationBox"),
    derivationBox: document.getElementById("derivationBox"),
    assumptionsBox: document.getElementById("assumptionsBox")
  };

  function setError(msg) {
    els.errorMsg.textContent = msg || "";
  }

  function syncControlVisibility() {
    const mode = els.modeSelect.value;
    const caseName = els.caseSelect.value;

    els.shapeSelectorGroup.style.display = mode === "shape" ? "block" : "none";
    els.caseSelectorGroup.style.display = mode === "case" ? "block" : "none";

    const isPressure = mode === "case" && caseName === "pressure_vessel";
    const isFlow = mode === "case" && caseName === "fluid_flow";

    els.volumeControls.style.display = (!isPressure && !isFlow) ? "block" : "none";
    els.pressureControls.style.display = isPressure ? "block" : "none";
    els.flowControls.style.display = isFlow ? "block" : "none";
    els.customRadiusGroup.style.display =
      (mode === "shape" && els.shapeSelect.value === "cylinder") ||
      (mode === "case" && caseName === "cylinder_vessel")
        ? "block"
        : "none";
  }

  function renderAnalysisPanel(payload) {
    const cards = [];
    if (payload.radius !== undefined) cards.push(["Radius r", `${payload.radius.toFixed(4)} m`]);
    if (payload.height !== undefined) cards.push(["Height h", `${payload.height.toFixed(4)} m`]);
    if (payload.length !== undefined && payload.shape === "cuboid") {
      cards.push(["Side l = w = h", `${payload.length.toFixed(4)} m`]);
    }
    if (payload.area !== undefined) cards.push(["Surface Area A", `${payload.area.toFixed(4)} m²`]);
    if (payload.t_min !== undefined) cards.push(["Min Thickness t", `${(payload.t_min * 1000).toFixed(3)} mm`]);
    if (payload.mass !== undefined) cards.push(["Shell Mass", `${payload.mass.toFixed(3)} kg`]);
    if (payload.cost !== undefined) cards.push(["Est. Cost", `₹${payload.cost.toFixed(2)}`]);
    if (payload.required_radius !== undefined) cards.push(["Min Bore r", `${(payload.required_radius * 1000).toFixed(3)} mm`]);
    if (payload.achieved_flow !== undefined) cards.push(["Flow Rate Q", `${(payload.achieved_flow * 1000).toFixed(3)} L/s`]);
    if (payload.classification) cards.push(["Classification", payload.classification]);

    els.kpiGrid.innerHTML = cards
      .map(([k, v]) => `<div class="kpi-card"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");

    if ((payload.shape === "cylinder" || payload.case === "cylinder_vessel") && payload.area !== undefined) {
      const rCust = Number(els.customRadiusInput.value);
      const costPerM2 = Number(els.costInput.value) || 500;
      if (Number.isFinite(rCust) && rCust > 0) {
        const hCust = payload.volume / (Math.PI * rCust * rCust);
        const aCust = 2 * Math.PI * rCust * rCust + 2 * Math.PI * rCust * hCust;
        const extraArea = Math.max(0, aCust - payload.area);
        const savedPct = aCust > 0 ? ((aCust - payload.area) / aCust) * 100 : 0;
        const extraCost = extraArea * costPerM2;
        els.comparisonBox.innerHTML = `
          <h3>Custom vs. Optimal Cylinder</h3>
          <p>Custom h = <b>${hCust.toFixed(4)} m</b>, Custom A = <b>${aCust.toFixed(4)} m²</b> vs Optimal A = <b>${payload.area.toFixed(4)} m²</b>.</p>
          <p>Area Saved: <b>${extraArea.toFixed(4)} m² (${savedPct.toFixed(2)}%)</b> · Cost Savings: <b>₹${extraCost.toFixed(2)}</b></p>
        `;
      }
    } else {
      els.comparisonBox.innerHTML = "";
    }

    els.interpretationBox.innerHTML = `<h3>Engineering Interpretation</h3><p>${payload.interpretation || ""}</p>`;

    const d = payload.derivation || {};
    const steps = [
      ["Given", d.given],
      ["Objective", d.objective],
      ["Constraint", d.constraint],
      ["Substitution", d.substitution],
      ["First Derivative", d.first_derivative],
      ["Stationary / Boundary Point", d.stationary_point],
      ["Second Derivative", d.second_derivative],
      ["Conclusion", d.conclusion]
    ].filter(([, val]) => Boolean(val));

    els.derivationBox.innerHTML =
      `<h3>Calculus Derivation</h3>` +
      steps.map(([label, eq]) => `<div><b>${label}:</b></div><div class="step-eq">${eq}</div>`).join("");

    const assump = (payload.assumptions || []).map((a) => `<li>${a}</li>`).join("");
    const limit = (payload.limitations || []).map((l) => `<li>${l}</li>`).join("");
    els.assumptionsBox.innerHTML = `
      <h3>Assumptions &amp; Limitations</h3>
      <ul>${assump}${limit}</ul>
    `;
  }

  async function runCalculation() {
    setError("");
    syncControlVisibility();
    const mode = els.modeSelect.value;
    const costPerM2 = Number(els.costInput.value) || 500;
    const customRadius = Number(els.customRadiusInput.value) || 0.65;

    try {
      if (mode === "compare") {
        const volume = Number(els.volumeInput.value);
        const res = await fetch("/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ volume, cost_per_m2: costPerM2 })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Comparison failed.");
        latestComparison = data;
        els.visualTitle.textContent = `Equal-Volume Shape Comparison (V = ${volume.toFixed(4)} m³)`;
        els.dimReadout.textContent = `Benchmark minimum surface area: ${data.benchmark_area.toFixed(4)} m²`;

        const rows = data.shapes.map((s) => `
          <tr>
            <td><b>${s.name}</b></td>
            <td>${s.dimensions}</td>
            <td>${s.area.toFixed(3)} m²</td>
            <td>₹${s.cost.toFixed(2)}</td>
            <td>${s.efficiency_pct.toFixed(1)}%</td>
          </tr>
        `).join("");

        els.kpiGrid.innerHTML = "";
        els.comparisonBox.innerHTML = `
          <h3>Comparison Table</h3>
          <table class="comp-table">
            <thead><tr><th>Shape</th><th>Dims</th><th>Area</th><th>Cost</th><th>Eff.</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        `;
        els.interpretationBox.innerHTML = `<h3>Efficiency Note</h3><p>All shapes evaluated at identical internal volume V = ${volume.toFixed(4)} m³ and unit cost ₹${costPerM2.toFixed(2)}/m².</p>`;
        els.derivationBox.innerHTML = "";
        els.assumptionsBox.innerHTML = `<ul>${data.shapes.map((s) => `<li><b>${s.name}:</b> ${s.convention}</li>`).join("")}</ul>`;

        window.OptiCoreVisualisation.render3D(
          "model3D",
          { shape: "sphere", radius: Math.cbrt((3 * volume) / (4 * Math.PI)) },
          els.dimReadout
        );
        window.OptiCoreCharts.renderComparisonBar("mainChart", data);
        Plotly.purge("secondaryChart");
        els.statusMsg.textContent = "Shape comparison updated.";
        return;
      }

      latestComparison = null;
      let endpoint = "/api/shape";
      let body = {};

      if (mode === "shape") {
        body = { shape: els.shapeSelect.value, volume: Number(els.volumeInput.value) };
      } else {
        endpoint = "/api/case-study";
        const c = els.caseSelect.value;
        if (c === "cylinder_vessel") {
          body = { case: c, volume: Number(els.volumeInput.value) };
        } else if (c === "pressure_vessel") {
          body = {
            case: c,
            internal_radius: Number(els.pvRadius.value),
            internal_pressure: Number(els.pvPressure.value) * 1000,
            allowable_stress: Number(els.pvStress.value) * 1e6,
            length: Number(els.pvLength.value),
            cost_per_kg: Number(els.pvCostKg.value)
          };
        } else if (c === "fluid_flow") {
          body = {
            case: c,
            flow_rate_ls: Number(els.flowRate.value),
            pressure_drop_pa: Number(els.pressureDrop.value) * 1000,
            viscosity_pas: Number(els.viscosity.value) / 1000,
            length: Number(els.pipeLength.value),
            pipe_cost_per_m3: costPerM2 * 24
          };
        }
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Calculation error.");

      latestPayload = data;
      els.visualTitle.textContent = data.title;
      renderAnalysisPanel(data);
      window.OptiCoreVisualisation.render3D("model3D", data, els.dimReadout);
      window.OptiCoreCharts.renderMainCurve("mainChart", data);
      window.OptiCoreCharts.renderSecondaryChart("secondaryChart", data, costPerM2, customRadius);
      els.statusMsg.textContent = "Calculation complete.";
    } catch (err) {
      setError(err.message);
      els.statusMsg.textContent = "Input or calculation error.";
    }
  }

 

 function pdfSafeText(str) {
    return String(str || "")
      .replace(/\$/g, "")
      .replace(/~/g, " ")
      .replace(/\^/g, "^")
      .replace(/π/g, "pi")
      .replace(/⇒/g, "->")
      .replace(/−/g, "-")
      .replace(/²/g, "^2")
      .replace(/³/g, "^3")
      .replace(/⁴/g, "^4")
      .replace(/·/g, "*")
      .replace(/√/g, "sqrt")
      .replace(/≤/g, "<=")
      .replace(/≥/g, ">=")
      .replace(/≈/g, "~=")
      .replace(/∝/g, "proportional to ")
      .replace(/Δ/g, "Delta ")
      .replace(/μ/g, "mu")
      .replace(/σ/g, "sigma")
      .replace(/θ/g, "theta")
      .replace(/ρ/g, "rho")
      .replace(/₹/g, "INR ")
      .replace(/[^\x20-\x7E]/g, "");
  }


  async function generatePdfReport() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      setError("jsPDF library not loaded.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 42;
    const contentW = pageW - margin * 2;
    let y = 0;

    function ensureSpace(needed) {
      if (y + needed > pageH - 44) {
        doc.addPage();
        y = 44;
      }
    }

    function sectionHeading(title) {
      ensureSpace(28);
      doc.setFillColor(13, 26, 43);
      doc.rect(margin, y, contentW, 20, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(34, 211, 238);
      doc.text(pdfSafeText(title).toUpperCase(), margin + 8, y + 14);
      y += 28;
      doc.setTextColor(25, 35, 48);
    }

    doc.setFillColor(10, 22, 36);
    doc.rect(0, 0, pageW, 74, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(34, 211, 238);
    doc.text("OPTICORE", margin, 30);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(215, 232, 245);
    doc.text("Engineering Optimisation Studio | Applied Calculus Report", margin, 47);
    doc.setFontSize(8.5);
    doc.setTextColor(150, 175, 198);
    doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 62);
    y = 92;

    if (!latestPayload && !latestComparison) {
      doc.setTextColor(30, 41, 59);
      doc.setFontSize(11);
      doc.text("No active simulation found. Run a calculation before exporting.", margin, y);
      doc.save("OptiCore_Optimisation_Report.pdf");
      return;
    }

    const title = latestComparison
      ? `Equal-Volume Shape Comparison (V = ${latestComparison.volume.toFixed(4)} m^3)`
      : latestPayload.title;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(title), margin, y);
    y += 18;

    if (latestPayload) {
      sectionHeading("1. Key Calculated Results & Inputs");
      const kpis = [];
      if (latestPayload.volume !== undefined) kpis.push(`Target Volume V: ${latestPayload.volume.toFixed(4)} m^3`);
      if (latestPayload.radius !== undefined) kpis.push(`Optimal Radius r: ${latestPayload.radius.toFixed(4)} m`);
      if (latestPayload.height !== undefined) kpis.push(`Optimal Height h: ${latestPayload.height.toFixed(4)} m`);
      if (latestPayload.length !== undefined && latestPayload.shape === "cuboid") {
        kpis.push(`Optimal Cube Side (l = w = h): ${latestPayload.length.toFixed(4)} m`);
      }
      if (latestPayload.area !== undefined) kpis.push(`Surface Area A: ${latestPayload.area.toFixed(4)} m^2`);
      if (latestPayload.ratio !== undefined) kpis.push(`Aspect Ratio h/r: ${latestPayload.ratio.toFixed(4)}`);
      if (latestPayload.t_min !== undefined) kpis.push(`Min Wall Thickness t_min: ${(latestPayload.t_min * 1000).toFixed(3)} mm`);
      if (latestPayload.mass !== undefined) kpis.push(`Shell Mass: ${latestPayload.mass.toFixed(3)} kg`);
      if (latestPayload.cost !== undefined) kpis.push(`Estimated Cost: INR ${latestPayload.cost.toFixed(2)}`);
      if (latestPayload.required_radius !== undefined) kpis.push(`Min Bore Radius r_min: ${(latestPayload.required_radius * 1000).toFixed(3)} mm`);
      if (latestPayload.achieved_flow !== undefined) kpis.push(`Flow Rate Q: ${(latestPayload.achieved_flow * 1000).toFixed(3)} L/s`);
      if (latestPayload.classification) kpis.push(`Classification: ${latestPayload.classification}`);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      for (const item of kpis) {
        ensureSpace(15);
        doc.text(`* ${pdfSafeText(item)}`, margin + 6, y);
        y += 15;
      }
      y += 6;

      sectionHeading("2. Engineering Interpretation");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const interpLines = doc.splitTextToSize(pdfSafeText(latestPayload.interpretation || ""), contentW);
      ensureSpace(interpLines.length * 14 + 8);
      doc.text(interpLines, margin, y);
      y += interpLines.length * 14 + 10;

      if (latestPayload.derivation) {
        sectionHeading("3. Mathematical Formulation & Derivation");
        const orderedSteps = [
          ["Step 1 - Given", latestPayload.derivation.given],
          ["Step 2 - Objective Function", latestPayload.derivation.objective],
          ["Step 3 - Constraint", latestPayload.derivation.constraint],
          ["Step 4 - Substitution", latestPayload.derivation.substitution],
          ["Step 5 - First Derivative", latestPayload.derivation.first_derivative],
          ["Step 6 - Stationary / Boundary Point", latestPayload.derivation.stationary_point],
          ["Step 7 - Second Derivative Test", latestPayload.derivation.second_derivative],
          ["Step 8 - Conclusion", latestPayload.derivation.conclusion]
        ].filter(([, val]) => Boolean(val));

        for (const [label, eq] of orderedSteps) {
         const safeEquation = pdfSafeText(eq)
  .replace(/([0-9])pi/g, "$1*pi")
  .replace(/pi([a-z])/gi, "pi*$1")
  

const wrapped = doc.splitTextToSize(safeEquation, contentW - 12);
          ensureSpace(wrapped.length * 13 + 20);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          doc.text(label, margin, y);
          y += 13;

          doc.setFont("courier", "normal");
          doc.setFontSize(9.5);
          doc.setTextColor(30, 41, 59);
          doc.text(wrapped, margin + 8, y);
          y += wrapped.length * 13 + 6;
        }
      }

      const notes = [
        ...(latestPayload.assumptions || []).map((a) => `Assumption: ${a}`),
        ...(latestPayload.limitations || []).map((l) => `Limitation: ${l}`)
      ];
      if (notes.length > 0) {
        sectionHeading("4. Assumptions & Limitations");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.5);
        for (const note of notes) {
          const lines = doc.splitTextToSize(`* ${pdfSafeText(note)}`, contentW - 6);
          ensureSpace(lines.length * 13 + 4);
          doc.text(lines, margin + 4, y);
          y += lines.length * 13 + 4;
        }
      }
    }

    try {
      const chartEl = document.getElementById("mainChart");
      if (chartEl && chartEl.data && chartEl.data.length > 0) {
        const imgUrl = await Plotly.toImage(chartEl, { format: "png", width: 800, height: 380 });
        sectionHeading("5. Optimisation Response Graph");
        const imgH = (contentW * 380) / 800;
        ensureSpace(imgH + 10);
        doc.addImage(imgUrl, "PNG", margin, y, contentW, imgH);
        y += imgH + 10;
      }
    } catch (e) {
      console.warn("Could not embed chart image in PDF:", e);
    }

    doc.save("OptiCore_Optimisation_Report.pdf");
  }

  els.volumeSlider.addEventListener("input", () => {
    const v = Math.pow(10, Number(els.volumeSlider.value));
    els.volumeInput.value = v.toFixed(4);
    els.sliderReadout.textContent = `${v.toFixed(4)} m³`;
    runCalculation();
  });

  els.volumeInput.addEventListener("input", () => {
    const v = Number(els.volumeInput.value);
    if (Number.isFinite(v) && v >= 0.001 && v <= 1000) {
      els.volumeSlider.value = Math.log10(v);
      els.sliderReadout.textContent = `${v.toFixed(4)} m³`;
    }
    runCalculation();
  });

  [
    els.modeSelect, els.shapeSelect, els.caseSelect,
    els.customRadiusInput, els.costInput,
    els.pvRadius, els.pvPressure, els.pvStress, els.pvLength, els.pvCostKg,
    els.flowRate, els.pressureDrop, els.viscosity, els.pipeLength
  ].forEach((el) => el.addEventListener("change", runCalculation));

  [
    els.customRadiusInput, els.costInput,
    els.pvRadius, els.pvPressure, els.pvStress, els.pvLength, els.pvCostKg,
    els.flowRate, els.pressureDrop, els.viscosity, els.pipeLength
  ].forEach((el) => el.addEventListener("input", runCalculation));

  els.calcBtn.addEventListener("click", runCalculation);
  els.resetBtn.addEventListener("click", () => {
    els.modeSelect.value = "shape";
    els.shapeSelect.value = "cylinder";
    els.caseSelect.value = "cylinder_vessel";
    els.volumeInput.value = "1.0";
    els.volumeSlider.value = "0";
    els.sliderReadout.textContent = "1.0000 m³";
    els.customRadiusInput.value = "0.65";
    els.costInput.value = "500";
    runCalculation();
  });
  els.pdfBtn.addEventListener("click", generatePdfReport);

  runCalculation();
});