window.OptiCoreCharts = (function () {
  const baseLayout = {
    paper_bgcolor: "rgba(5, 13, 22, 0.92)",
    plot_bgcolor: "rgba(5, 13, 22, 0.92)",
    font: { color: "#eef6fc", size: 11 },
    margin: { l: 74, r: 24, t: 52, b: 68 }
  };

  function renderMainCurve(elementId, payload) {
    const traces = [
      {
        x: payload.plot_x,
        y: payload.plot_y,
        type: "scatter",
        mode: "lines",
        name: payload.y_label,
        line: { color: "#22d3ee", width: 3 },
        hovertemplate: `${payload.x_label}: %{x:.4f}<br>${payload.y_label}: %{y:.4f}<extra></extra>`
      }
    ];

    const annotations = [];

    if (payload.optimum_point) {
      traces.push({
        x: [payload.optimum_point.x],
        y: [payload.optimum_point.y],
        type: "scatter",
        mode: "markers",
        name: payload.optimum_point.label,
        marker: { color: "#f59e0b", size: 11, line: { color: "#07111a", width: 1.5 } },
        hovertemplate: `${payload.optimum_point.label}<br>x: %{x:.4f}<br>y: %{y:.4f}<extra></extra>`
      });

      // Place callout cleanly to the upper-right of the minimum so it doesn't collide with the curve
      annotations.push({
        x: payload.optimum_point.x,
        y: payload.optimum_point.y,
        text: payload.optimum_point.label,
        showarrow: true,
        arrowhead: 2,
        arrowsize: 1,
        arrowwidth: 1.5,
        arrowcolor: "#f59e0b",
        ax: 38,
        ay: -34,
        bgcolor: "rgba(13, 26, 43, 0.92)",
        bordercolor: "#f59e0b",
        borderwidth: 1,
        borderpad: 4,
        font: { color: "#fef3c7", size: 11 }
      });
    }

    const layout = {
      ...baseLayout,
      title: { text: payload.title, font: { size: 13, color: "#eef6fc" } },
      showlegend: false,
      annotations,
      xaxis: {
        title: { text: payload.x_label, standoff: 10 },
        gridcolor: "#1b2e42",
        color: "#8ca3b8",
        automargin: true
      },
      yaxis: {
        title: { text: payload.y_label, standoff: 10 },
        gridcolor: "#1b2e42",
        color: "#8ca3b8",
        automargin: true
      }
    };

    Plotly.react(elementId, traces, layout, { responsive: true, displayModeBar: false });
  }

  function renderSecondaryChart(elementId, payload, costPerM2, customRadius) {
    if (payload.case === "pressure_vessel") {
      const traces = [
        {
          x: payload.plot_x,
          y: payload.stress_y,
          type: "scatter",
          mode: "lines",
          name: "Hoop Stress (MPa)",
          line: { color: "#3b82f6", width: 2.5 }
        },
        {
          x: payload.plot_x,
          y: payload.plot_x.map(() => payload.allowable_stress_mpa),
          type: "scatter",
          mode: "lines",
          name: "Allowable Limit (MPa)",
          line: { color: "#f59e0b", width: 2, dash: "dash" }
        }
      ];
      Plotly.react(elementId, traces, {
        ...baseLayout,
        title: { text: "Hoop Stress vs. Wall Thickness", font: { size: 13 } },
        xaxis: { title: { text: "Wall Thickness t (mm)", standoff: 10 }, gridcolor: "#1b2e42", color: "#8ca3b8", automargin: true },
        yaxis: { title: { text: "Stress (MPa)", standoff: 10 }, gridcolor: "#1b2e42", color: "#8ca3b8", automargin: true }
      }, { responsive: true, displayModeBar: false });
      return;
    }

    if (payload.case === "fluid_flow") {
      const traces = [
        {
          x: payload.plot_x,
          y: payload.plot_y,
          type: "scatter",
          mode: "lines",
          name: "Flow Q (L/s)",
          line: { color: "#22d3ee", width: 2.5 }
        },
        {
          x: payload.plot_x,
          y: payload.plot_x.map(() => payload.target_flow_ls),
          type: "scatter",
          mode: "lines",
          name: "Required Q (L/s)",
          line: { color: "#f59e0b", width: 2, dash: "dash" }
        }
      ];
      Plotly.react(elementId, traces, {
        ...baseLayout,
        title: { text: "Flow Rate Sensitivity to Bore Radius (Q ∝ r⁴)", font: { size: 13 } },
        xaxis: { title: { text: "Inner Radius r (mm)", standoff: 10 }, gridcolor: "#1b2e42", color: "#8ca3b8", automargin: true },
        yaxis: { title: { text: "Flow Rate Q (L/s)", standoff: 10 }, gridcolor: "#1b2e42", color: "#8ca3b8", automargin: true }
      }, { responsive: true, displayModeBar: false });
      return;
    }

    const optArea = payload.area;
    const rCust = customRadius > 0 ? customRadius : (payload.radius || 0.5) * 1.4;
    const hCust = payload.volume / (Math.PI * rCust * rCust);
    const custArea = 2 * Math.PI * rCust * rCust + 2 * Math.PI * rCust * hCust;
    const optCost = optArea * costPerM2;
    const custCost = custArea * costPerM2;
    const maxCost = Math.max(optCost, custCost, 1);

    Plotly.react(elementId, [{
      x: ["Optimal Area Cost", "Custom Cylinder Cost"],
      y: [optCost, custCost],
      type: "bar",
      text: [`INR ${optCost.toFixed(2)}`, `INR ${custCost.toFixed(2)}`],
      textposition: "outside",
      cliponaxis: false,
      marker: { color: ["#22d3ee", "#f59e0b"] }
    }], {
      ...baseLayout,
      margin: { ...baseLayout.margin, t: 62 },
      showlegend: false,
      title: { text: "Estimated Material Cost Comparison", font: { size: 13 } },
      xaxis: { color: "#8ca3b8", automargin: true },
      yaxis: {
        title: { text: "Cost (INR)", standoff: 10 },
        range: [0, maxCost * 1.25],
        gridcolor: "#1b2e42",
        color: "#8ca3b8",
        automargin: true
      }
    }, { responsive: true, displayModeBar: false });
  }

  function renderComparisonBar(elementId, comparisonData) {
    const names = comparisonData.shapes.map((s) => s.name);
    const areas = comparisonData.shapes.map((s) => s.area);
    const maxArea = Math.max(...areas, 1);

    Plotly.react(elementId, [{
      x: names,
      y: areas,
      type: "bar",
      text: areas.map((a) => `${a.toFixed(3)} m²`),
      textposition: "outside",
      cliponaxis: false,
      marker: { color: ["#22d3ee", "#38bdf8", "#3b82f6", "#818cf8", "#f59e0b"] }
    }], {
      ...baseLayout,
      margin: { ...baseLayout.margin, t: 62 },
      showlegend: false,
      title: { text: `Surface Area at V = ${comparisonData.volume.toFixed(4)} m³`, font: { size: 13 } },
      xaxis: { color: "#8ca3b8", automargin: true },
      yaxis: {
        title: { text: "Surface Area (m²)", standoff: 10 },
        range: [0, maxArea * 1.25],
        gridcolor: "#1b2e42",
        color: "#8ca3b8",
        automargin: true
      }
    }, { responsive: true, displayModeBar: false });
  }

  return { renderMainCurve, renderSecondaryChart, renderComparisonBar };
})();