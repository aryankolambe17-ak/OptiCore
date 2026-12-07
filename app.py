import math
from flask import Flask, jsonify, render_template, request
import numpy as np
import sympy as sp

app = Flask(__name__)
app.json.sort_keys = False
MAX_VOLUME = 1_000_000.0


def validate_positive_float(value, name, min_val=1e-9, max_val=MAX_VOLUME):
    try:
        num = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a valid number.")
    if not math.isfinite(num) or num < min_val or num > max_val:
        raise ValueError(f"{name} must be between {min_val} and {max_val}.")
    return num


def optimise_closed_cylinder(volume):
    r = sp.symbols("r", positive=True, real=True)
    V = sp.Float(volume)

    h_expr = V / (sp.pi * r**2)
    area_expr = sp.simplify(2 * sp.pi * r**2 + 2 * sp.pi * r * h_expr)

    first = sp.diff(area_expr, r)
    second = sp.diff(first, r)

    critical = sp.solve(sp.Eq(first, 0), r)
    positive_critical = [sp.N(c) for c in critical if c.is_real and float(sp.N(c)) > 0]
    if not positive_critical:
        raise ValueError("No positive critical point found for cylinder.")

    r_opt = float(positive_critical[0])
    h_opt = float(sp.N(h_expr.subs(r, r_opt)))
    area_opt = float(sp.N(area_expr.subs(r, r_opt)))
    second_at_opt = float(sp.N(second.subs(r, r_opt)))

    r_min = max(r_opt * 0.25, 0.001)
    r_max = r_opt * 2.5
    radii = np.linspace(r_min, r_max, 160)
    areas = 2 * np.pi * radii**2 + (2 * volume) / radii

    return {
        "shape": "cylinder",
        "title": "Closed Cylinder (Fixed Volume)",
        "volume": volume,
        "radius": r_opt,
        "height": h_opt,
        "area": area_opt,
        "ratio": h_opt / r_opt,
        "classification": "Minimum" if second_at_opt > 0 else "Stationary",
        "second_derivative_at_opt": second_at_opt,
        "plot_x": [float(x) for x in radii],
        "plot_y": [float(y) for y in areas],
        "x_label": "Radius r (m)",
        "y_label": "Surface Area A (m²)",
        "optimum_point": {"x": r_opt, "y": area_opt, "label": "Optimum (h = 2r)"},
        "assumptions": [
            "Closed cylinder with top and bottom circular faces included.",
            "Uniform wall thickness; sheet/plate area is proportional to surface area.",
            "No discrete manufacturing tolerances or minimum gauge limits."
        ],
        "limitations": [
            "Ignores structural buckling, internal pressure hoop stress, and joining/seam allowances."
        ],
        "interpretation": (
            f"For V = {volume:.4g} m³, minimum surface area ({area_opt:.4f} m²) occurs at "
            f"r = {r_opt:.4f} m and h = {h_opt:.4f} m, giving h/r = {h_opt / r_opt:.4f} (exact optimum: 2)."
        ),
       "derivation": {
    "given": "Fixed internal volume V; closed cylinder with two circular ends and one lateral wall.",
    "objective": "Minimise total surface area A = 2πr² + 2πrh.",
    "constraint": "V = πr²h  ⇒  h = V / (πr²).",
    "substitution": "A(r) = 2πr² + 2πr(V / (πr²)) = 2πr² + 2V/r.",
    "first_derivative": "dA/dr = 4πr − 2V/r².",
    "stationary_point": "Set dA/dr = 0  ⇒  4πr³ = 2V  ⇒  r* = (V / (2π))^(1/3), h* = 2r*.",
    "second_derivative": "d²A/dr² = 4π + 4V/r³ > 0 for all r > 0.",
    "conclusion": "The second derivative is positive for all r > 0. Therefore, the stationary point is the unique global minimum."
}
    }


def optimise_cuboid(volume):
    side = volume ** (1.0 / 3.0)
    area = 6.0 * (side ** 2)

    # Vary aspect ratio k = l / w while keeping h = V / (k * w^2) and w = (V / k)^(1/3)
    k_vals = np.linspace(0.35, 3.0, 150)
    w_vals = (volume / k_vals) ** (1.0 / 3.0)
    l_vals = k_vals * w_vals
    h_vals = volume / (l_vals * w_vals)
    area_vals = 2.0 * (l_vals * w_vals + w_vals * h_vals + h_vals * l_vals)

    return {
        "shape": "cuboid",
        "title": "Closed Cuboid (Fixed Volume)",
        "volume": volume,
        "length": side,
        "width": side,
        "height": side,
        "area": area,
        "classification": "Minimum",
        "plot_x": [float(k) for k in k_vals],
        "plot_y": [float(a) for a in area_vals],
        "x_label": "Aspect Ratio k = l / w (with h = V / (k w²))",
        "y_label": "Surface Area A (m²)",
        "optimum_point": {"x": 1.0, "y": area, "label": "Cube Optimum (l = w = h)"},
        "assumptions": [
            "Closed rectangular prism (all six faces included).",
            "Fixed volume V with positive side lengths l, w, h > 0."
        ],
        "limitations": [
            "Real enclosures may face footprint/height constraints that prevent a pure cube."
        ],
        "interpretation": (
            f"For V = {volume:.4g} m³, surface area is minimised when all three sides are equal "
            f"(l = w = h = {side:.4f} m), yielding A_min = {area:.4f} m²."
        ),
       
"derivation": {
    "given": "Fixed internal volume V; closed cylinder with two circular ends and one lateral wall.",
    "objective": "Minimise total surface area A = 2*pi*r^2 + 2*pi*r*h.",
    "constraint": "V = pi*r^2*h  ->  h = V / (pi*r^2).",
    "substitution": "A(r) = 2*pi*r^2 + 2*pi*r*(V / (pi*r^2)) = 2*pi*r^2 + 2*V/r.",
    "first_derivative": "dA/dr = 4*pi*r - 2*V/r^2.",
   "stationary_point": "Set dA/dr = 0 -> 4*pi*r^3 = 2*V -> r* = (V / (2*pi))^(1/3), h* = 2*r*.",
    "second_derivative": "d^2A/dr^2 = 4*pi + 4*V/r^3 > 0 for all r > 0.",
    "conclusion": "The second derivative is positive for all r > 0. Therefore, the stationary point is the unique global minimum."
},

    }


def calculate_sphere(volume):
    radius = ((3.0 * volume) / (4.0 * math.pi)) ** (1.0 / 3.0)
    area = 4.0 * math.pi * (radius ** 2)

    r_vals = np.linspace(max(radius * 0.2, 0.001), radius * 2.0, 140)
    a_vals = 4.0 * np.pi * (r_vals ** 2)

    return {
        "shape": "sphere",
        "title": "Sphere (Specified Volume)",
        "volume": volume,
        "radius": radius,
        "area": area,
        "classification": "Determined",
        "plot_x": [float(r) for r in r_vals],
        "plot_y": [float(a) for a in a_vals],
        "x_label": "Radius r (m)",
        "y_label": "Surface Area A = 4πr² (m²)",
        "optimum_point": {"x": radius, "y": area, "label": "Specified Volume Radius"},
        "assumptions": [
            "Ideal sphere with no internal cavities or wall thickness offset."
        ],
        "limitations": [
            "Single degree of freedom: fixing V uniquely fixes r; there is no free shape variable to optimise."
        ],
        "interpretation": (
            f"A sphere of volume V = {volume:.4g} m³ has a unique radius r = {radius:.4f} m "
            f"and surface area A = {area:.4f} m²—the lowest surface-to-volume ratio of any 3D shape."
        ),
        "derivation": {
            "given": "Fixed volume V = (4/3)πr³.",
            "objective": "Evaluate surface area A = 4πr² (no remaining free geometric variable).",
            "constraint": "r = (3V / (4π))^(1/3).",
            "substitution": "A = 4π(3V / (4π))^(2/3) = (36π V²)^(1/3).",
            "first_derivative": "dA/dr = 8πr (shows how area scales with radius if r changes).",
            "stationary_point": "No interior optimisation over shape parameters; radius is uniquely determined by V.",
            "second_derivative": "d²A/dr² = 8π > 0.",
            "conclusion": "Radius and area are uniquely fixed by V; spheres are benchmarked for minimal surface area."
        }
    }


def optimise_closed_cone(volume):
    # Closed right circular cone (curved lateral surface + circular base) for fixed V = (1/3) pi r^2 h
    # h = 3V / (pi r^2), slant height s = sqrt(r^2 + h^2)
    # A(r) = pi r^2 + pi r sqrt(r^2 + 9 V^2 / (pi^2 r^4)) = pi r^2 + sqrt(pi^2 r^6 + 9 V^2) / r ...
    # Simpler exact form: A(r) = pi r^2 + pi * sqrt(r^4 + (3V/(pi r))^2) wait: r^2 * sqrt(r^2 + h^2) = sqrt(r^6 + r^4 h^2)
    r = sp.symbols("r", positive=True, real=True)
    V = sp.Float(volume)
    h_expr = (3 * V) / (sp.pi * r**2)
    area_expr = sp.simplify(sp.pi * r**2 + sp.pi * r * sp.sqrt(r**2 + h_expr**2))

    first = sp.diff(area_expr, r)
    second = sp.diff(first, r)

    # Numerical root finding for dA/dr = 0 over positive r
    r_opt_sym = sp.nsolve(first, r, (volume / math.pi) ** (1.0 / 3.0))
    r_opt = float(sp.N(r_opt_sym))
    h_opt = float(sp.N(h_expr.subs(r, r_opt)))
    slant_opt = math.hypot(r_opt, h_opt)
    area_opt = float(sp.N(area_expr.subs(r, r_opt)))
    second_at_opt = float(sp.N(second.subs(r, r_opt)))

    r_vals = np.linspace(max(r_opt * 0.35, 0.001), r_opt * 2.4, 150)
    h_vals = (3.0 * volume) / (np.pi * r_vals**2)
    a_vals = np.pi * r_vals**2 + np.pi * r_vals * np.sqrt(r_vals**2 + h_vals**2)

    return {
        "shape": "cone",
        "title": "Closed Right Circular Cone (Fixed Volume)",
        "convention": "Closed cone (includes circular base + lateral surface)",
        "volume": volume,
        "radius": r_opt,
        "height": h_opt,
        "slant_height": slant_opt,
        "area": area_opt,
        "ratio": h_opt / r_opt,
        "classification": "Minimum" if second_at_opt > 0 else "Stationary",
        "second_derivative_at_opt": second_at_opt,
        "plot_x": [float(x) for x in r_vals],
        "plot_y": [float(y) for y in a_vals],
        "x_label": "Base Radius r (m)",
        "y_label": "Total Surface Area A (m²)",
        "optimum_point": {"x": r_opt, "y": area_opt, "label": "Minimum Area Cone"},
        "assumptions": [
            "Closed right circular cone: A = πr² + πr√(r² + h²), with base included.",
            "Fixed internal volume V = (1/3)πr²h."
        ],
        "limitations": [
            "Open cones (without base) have a different area equation and different optimal proportions."
        ],
        "interpretation": (
            f"For a closed cone of volume V = {volume:.4g} m³, minimum surface area ({area_opt:.4f} m²) "
            f"occurs at r = {r_opt:.4f} m and h = {h_opt:.4f} m (h/r = {h_opt / r_opt:.4f}, h = √2·r ≈ 1.4142r)."
        ),
        "derivation": {
            "given": "Fixed volume V = (1/3)πr²h for a closed right circular cone.",
            "objective": "Minimise A = πr² + πr√(r² + h²) (base + lateral area).",
            "constraint": "h = 3V / (πr²).",
            "substitution": "Substitute h(r) into A(r, h(r)) to obtain a single-variable function of r.",
            "first_derivative": "Compute dA/dr analytically via SymPy and solve dA/dr = 0 for r > 0.",
            "stationary_point": "At the closed-cone minimum, h/r = √2 (≈ 1.4142) and slant height s = √3·r.",
            "second_derivative": "d²A/dr² > 0 at r*, confirming a local/global minimum.",
            "conclusion": "Balancing base area against lateral area yields the optimal slenderness ratio."
        }
    }


def calculate_closed_hemisphere(volume):
    # Closed hemisphere: includes circular base of area pi r^2 + curved dome 2 pi r^2 => A = 3 pi r^2
    # Volume V = (2/3) pi r^3 => r = (3V / (2 pi))^(1/3)
    radius = ((3.0 * volume) / (2.0 * math.pi)) ** (1.0 / 3.0)
    area = 3.0 * math.pi * (radius ** 2)

    r_vals = np.linspace(max(radius * 0.25, 0.001), radius * 2.0, 140)
    a_vals = 3.0 * np.pi * (r_vals ** 2)

    return {
        "shape": "hemisphere",
        "title": "Closed Hemisphere (Specified Volume)",
        "convention": "Closed hemisphere (includes flat circular base: A = 3πr²)",
        "volume": volume,
        "radius": radius,
        "height": radius,
        "area": area,
        "classification": "Determined",
        "plot_x": [float(r) for r in r_vals],
        "plot_y": [float(a) for a in a_vals],
        "x_label": "Radius r (m)",
        "y_label": "Total Surface Area A = 3πr² (m²)",
        "optimum_point": {"x": radius, "y": area, "label": "Specified Volume Radius"},
        "assumptions": [
            "Closed hemisphere: includes curved dome (2πr²) and flat circular base (πr²), so A = 3πr².",
            "Fixed volume V = (2/3)πr³, uniquely fixing radius r = (3V/(2π))^(1/3)."
        ],
        "limitations": [
            "If the base is open (dome only), surface area is 2πr² for the same volume."
        ],
        "interpretation": (
            f"For a closed hemisphere of volume V = {volume:.4g} m³, radius is r = {radius:.4f} m "
            f"(height = r) and total surface area including base is A = {area:.4f} m²."
        ),
        "derivation": {
            "given": "Fixed volume V = (2/3)πr³ for a closed hemisphere (dome + circular base).",
            "objective": "Determine total surface area A = 2πr² + πr² = 3πr².",
            "constraint": "r = (3V / (2π))^(1/3).",
            "substitution": "A = 3π(3V / (2π))^(2/3).",
            "first_derivative": "dA/dr = 6πr (rate of change of surface area with respect to radius).",
            "stationary_point": "Radius is uniquely fixed by V; no secondary shape variable exists.",
            "second_derivative": "d²A/dr² = 6π > 0.",
            "conclusion": "Closed hemisphere surface area and dimensions are uniquely determined by V."
        }
    }


def calculate_sensitivity(volume):
    cyl = optimise_closed_cylinder(volume)
    r = cyl["radius"]
    A = cyl["area"]
    return {
        "volume": volume,
        "radius_sensitivity": r / (3.0 * volume),
        "height_sensitivity": (2.0 * r) / (3.0 * volume),
        "area_sensitivity": (2.0 * A) / (3.0 * volume)
    }


def build_shape_comparison(volume, cost_per_m2):
    cyl = optimise_closed_cylinder(volume)
    cub = optimise_cuboid(volume)
    sph = calculate_sphere(volume)
    con = optimise_closed_cone(volume)
    hem = calculate_closed_hemisphere(volume)

    items = [
        {
            "key": "sphere",
            "name": "Sphere",
            "dimensions": f"r = {sph['radius']:.4f} m",
            "area": sph["area"],
            "cost": sph["area"] * cost_per_m2,
            "convention": "Full sphere (A = 4πr²)"
        },
        {
            "key": "hemisphere",
            "name": "Closed Hemisphere",
            "dimensions": f"r = {hem['radius']:.4f} m, h = {hem['height']:.4f} m",
            "area": hem["area"],
            "cost": hem["area"] * cost_per_m2,
            "convention": "Closed base included (A = 3πr²)"
        },
        {
            "key": "cylinder",
            "name": "Optimal Cylinder",
            "dimensions": f"r = {cyl['radius']:.4f} m, h = {cyl['height']:.4f} m (h/r = 2)",
            "area": cyl["area"],
            "cost": cyl["area"] * cost_per_m2,
            "convention": "Closed ends + wall (A = 2πr² + 2πrh)"
        },
        {
            "key": "cone",
            "name": "Optimal Closed Cone",
            "dimensions": f"r = {con['radius']:.4f} m, h = {con['height']:.4f} m",
            "area": con["area"],
            "cost": con["area"] * cost_per_m2,
            "convention": "Closed base + lateral (A = πr² + πrs)"
        },
        {
            "key": "cuboid",
            "name": "Optimal Cuboid (Cube)",
            "dimensions": f"l = w = h = {cub['length']:.4f} m",
            "area": cub["area"],
            "cost": cub["area"] * cost_per_m2,
            "convention": "Closed 6 faces (A = 6s²)"
        }
    ]

    min_area = min(x["area"] for x in items)
    for row in items:
        # Efficiency relative to minimum-area benchmark at equal volume V
        row["efficiency_pct"] = (min_area / row["area"]) * 100.0
        row["excess_area"] = row["area"] - min_area

    return {
        "volume": volume,
        "cost_per_m2": cost_per_m2,
        "benchmark_area": min_area,
        "shapes": items
    }


def solve_pressure_vessel_case(internal_radius, internal_pressure, allowable_stress, length, cost_per_kg, density):
    # Simplified educational thin-wall hoop stress model: sigma_h = P * r / t <= sigma_allow
    # Material volume of cylindrical shell (simplified open-ended hoop model): V_mat ≈ 2 * pi * r * t * L
    # Minimum thickness from stress limit: t_min = P * r / sigma_allow
    t_min = (internal_pressure * internal_radius) / allowable_stress

    t_vals = np.linspace(max(t_min * 0.5, 0.0005), max(t_min * 2.5, 0.01), 140)
    shell_vol_vals = 2.0 * np.pi * internal_radius * t_vals * length
    mass_vals = shell_vol_vals * density
    cost_vals = mass_vals * cost_per_kg
    hoop_stress_vals = (internal_pressure * internal_radius) / t_vals

    opt_shell_vol = 2.0 * np.pi * internal_radius * t_min * length
    opt_mass = opt_shell_vol * density
    opt_cost = opt_mass * cost_per_kg

    return {
        "case": "pressure_vessel",
        "title": "Case Study 2: Pressure Vessel Wall Thickness (Educational)",
        "t_min": t_min,
        "hoop_stress_at_tmin": (internal_pressure * internal_radius) / t_min,
        "shell_volume": opt_shell_vol,
        "mass": opt_mass,
        "cost": opt_cost,
        "radius": internal_radius,
        "length": length,
        "wall_thickness": t_min,
        "plot_x": [float(t * 1000.0) for t in t_vals],  # mm
        "plot_y": [float(c) for c in cost_vals],
        "stress_y": [float(s / 1e6) for s in hoop_stress_vals],  # MPa
        "allowable_stress_mpa": allowable_stress / 1e6,
        "x_label": "Wall Thickness t (mm)",
        "y_label": "Shell Material Cost (₹)",
        "optimum_point": {"x": t_min * 1000.0, "y": opt_cost, "label": "Stress-Limited Min t"},
        "assumptions": [
            "Educational thin-wall hoop stress approximation: σ_θ = P·r / t.",
            "Cylindrical shell material mass estimated as m = ρ · (2πr·t·L) for fixed r, L, P."
        ],
        "limitations": [
            "EDUCATIONAL MODEL ONLY: Not a certified pressure-vessel design code (e.g., ASME BPVC).",
            "Real pressure vessels require safety factors, joint efficiencies, end-cap/head stresses, corrosion allowance, fatigue checks, and licensed engineering review."
        ],
        "interpretation": (
            f"Under this simplified hoop-stress constraint (σ_allow = {allowable_stress / 1e6:.1f} MPa), "
            f"the minimum allowable thickness is t_min = {t_min * 1000:.2f} mm, giving a shell cost of ₹{opt_cost:.2f}."
        ),
        "derivation": {
            "given": "Internal radius r, internal pressure P, pipe/shell length L, allowable stress σ_allow, density ρ, unit cost c_m.",
            "objective": "Minimise shell material usage/cost M(t) = c_m · ρ · (2πr·t·L) (linearly increasing with t).",
            "constraint": "Hoop stress σ_θ(t) = P·r / t ≤ σ_allow  ⇒  t ≥ P·r / σ_allow.",
            "substitution": "Because dM/dt = 2πrLρc_m > 0, cost decreases as t decreases toward the constraint boundary.",
            "first_derivative": "dM/dt = 2πrLρc_m (constant positive slope with respect to thickness t).",
            "stationary_point": "Boundary-constrained optimum at t* = P·r / σ_allow (no interior stationary point).",
            "second_derivative": "d²M/dt² = 0 (linear material-cost relation in t).",
            "conclusion": "The minimum-material feasible design lies on the active stress constraint t* = Pr/σ_allow."
        }
    }


def solve_fluid_flow_case(target_flow_m3s, delta_p, viscosity, length, pipe_cost_per_m3):
    # Hagen-Poiseuille for laminar Newtonian flow in horizontal circular pipe:
    # Q = (pi * dP * r^4) / (8 * mu * L)
    # Solve for minimum radius r_min to achieve target flow Q_req:
    # r_min^4 = (8 * mu * L * Q_req) / (pi * dP)
    r_min = ((8.0 * viscosity * length * target_flow_m3s) / (math.pi * delta_p)) ** 0.25

    # Suppose we balance pipe wall material volume (proportional to cross-sectional area pi * r^2 * L)
    # against flow capacity Q(r). Let objective J(r) = material_cost(r) + penalty_or_energy_proxy.
    # Here we show Q(r) and required material volume V_wall(r) = pi * r^2 * L (assuming wall ratio alpha=0.1*r).
    r_vals = np.linspace(max(r_min * 0.5, 1e-4), max(r_min * 2.0, 2e-3), 140)
    q_vals = (np.pi * delta_p * (r_vals ** 4)) / (8.0 * viscosity * length)
    q_opt = (np.pi * delta_p * (r_min ** 4)) / (8.0 * viscosity * length)
    material_vol = np.pi * (r_min ** 2) * length

    return {
        "case": "fluid_flow",
        "title": "Case Study 3: Laminar Pipe Flow (Hagen–Poiseuille)",
        "target_flow": target_flow_m3s,
        "required_radius": r_min,
        "achieved_flow": q_opt,
        "pipe_length": length,
        "material_volume_proxy": material_vol,
        "material_cost_proxy": material_vol * pipe_cost_per_m3,
        "plot_x": [float(r * 1000.0) for r in r_vals],  # mm
        "plot_y": [float(q * 1000.0) for q in q_vals],  # L/s (0.001 m^3/s = 1 L/s)
        "target_flow_ls": target_flow_m3s * 1000.0,
        "x_label": "Pipe Inner Radius r (mm)",
        "y_label": "Volumetric Flow Rate Q (L/s)",
        "optimum_point": {"x": r_min * 1000.0, "y": q_opt * 1000.0, "label": "Min Radius for Q_req"},
        "assumptions": [
            "Steady, fully developed, laminar flow of an incompressible Newtonian fluid.",
            "Straight horizontal circular pipe of rigid walls and uniform radius."
        ],
        "limitations": [
            "Valid only for laminar flow (typically Reynolds number Re < 2100); breaks down in turbulent flow.",
            "Flow rate scales with r⁴: doubling radius increases flow 16-fold for the same ΔP/L."
        ],
        "interpretation": (
            f"To deliver Q = {target_flow_m3s * 1000:.3f} L/s over L = {length:.2f} m, the minimum required "
            f"inner radius is r_min = {r_min * 1000:.2f} mm (Q scales as r⁴, so small radius changes strongly impact flow)."
        ),
        "derivation": {
            "given": "Hagen–Poiseuille equation Q = (π ΔP r⁴) / (8 μ L), required flow Q_req, ΔP, μ, L.",
            "objective": "Minimise pipe cross-section / material footprint (∝ r²) subject to Q(r) ≥ Q_req.",
            "constraint": "(π ΔP r⁴) / (8 μ L) ≥ Q_req.",
            "substitution": "Binding constraint gives r_min = ((8 μ L Q_req) / (π ΔP))^(1/4).",
            "first_derivative": "dQ/dr = (π ΔP r³) / (2 μ L) > 0 for r > 0 (strictly increasing with radius).",
            "stationary_point": "No unconstrained interior maximum; minimum feasible radius occurs at Q(r) = Q_req.",
            "second_derivative": "d²Q/dr² = (3 π ΔP r²) / (2 μ L) > 0.",
            "conclusion": "Because Q(r) rises rapidly with r⁴, r_min = ((8μLQ_req)/(πΔP))^(1/4) satisfies flow at minimal bore size."
        }
    }


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/shape", methods=["POST"])
def api_shape():
    try:
        data = request.get_json(silent=True) or {}
        shape = str(data.get("shape", "cylinder")).lower()
        volume = validate_positive_float(data.get("volume", 1.0), "Volume", 1e-4, MAX_VOLUME)

        if shape == "cylinder":
            payload = optimise_closed_cylinder(volume)
            payload["sensitivity"] = calculate_sensitivity(volume)
        elif shape == "cuboid":
            payload = optimise_cuboid(volume)
        elif shape == "sphere":
            payload = calculate_sphere(volume)
        elif shape == "cone":
            payload = optimise_closed_cone(volume)
        elif shape == "hemisphere":
            payload = calculate_closed_hemisphere(volume)
        else:
            return jsonify({"error": f"Unsupported shape '{shape}'."}), 400

        return jsonify(payload)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        app.logger.exception("Error in /api/shape")
        return jsonify({"error": "Failed to calculate shape optimisation."}), 500


@app.route("/api/compare", methods=["POST"])
def api_compare():
    try:
        data = request.get_json(silent=True) or {}
        volume = validate_positive_float(data.get("volume", 1.0), "Volume", 1e-4, MAX_VOLUME)
        cost_per_m2 = validate_positive_float(data.get("cost_per_m2", 500.0), "Material cost", 0.01, 1_000_000.0)
        return jsonify(build_shape_comparison(volume, cost_per_m2))
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        app.logger.exception("Error in /api/compare")
        return jsonify({"error": "Failed to compute shape comparison."}), 500


@app.route("/api/case-study", methods=["POST"])
def api_case_study():
    try:
        data = request.get_json(silent=True) or {}
        case = str(data.get("case", "cylinder_vessel")).lower()

        if case == "cylinder_vessel":
            volume = validate_positive_float(data.get("volume", 1.0), "Volume", 1e-4, MAX_VOLUME)
            payload = optimise_closed_cylinder(volume)
            payload["sensitivity"] = calculate_sensitivity(volume)
            payload["case"] = "cylinder_vessel"
            payload["title"] = "Case Study 1: Material-Efficient Cylindrical Vessel"
            return jsonify(payload)

        if case == "pressure_vessel":
            r_in = validate_positive_float(data.get("internal_radius", 0.5), "Internal radius", 0.01, 50.0)
            p_int = validate_positive_float(data.get("internal_pressure", 1_000_000.0), "Internal pressure (Pa)", 100.0, 500_000_000.0)
            sigma_allow = validate_positive_float(data.get("allowable_stress", 120_000_000.0), "Allowable stress (Pa)", 1_000.0, 2_000_000_000.0)
            length = validate_positive_float(data.get("length", 2.0), "Length", 0.05, 200.0)
            cost_kg = validate_positive_float(data.get("cost_per_kg", 150.0), "Cost per kg", 0.1, 100_000.0)
            density = validate_positive_float(data.get("density", 7850.0), "Density", 100.0, 30_000.0)
            return jsonify(solve_pressure_vessel_case(r_in, p_int, sigma_allow, length, cost_kg, density))

        if case == "fluid_flow":
            q_ls = validate_positive_float(data.get("flow_rate_ls", 5.0), "Target flow rate (L/s)", 0.001, 10_000.0)
            dp_pa = validate_positive_float(data.get("pressure_drop_pa", 50_000.0), "Pressure drop (Pa)", 1.0, 100_000_000.0)
            mu = validate_positive_float(data.get("viscosity_pas", 0.001), "Dynamic viscosity (Pa·s)", 1e-6, 100.0)
            length = validate_positive_float(data.get("length", 10.0), "Pipe length (m)", 0.1, 10_000.0)
            cost_m3 = validate_positive_float(data.get("pipe_cost_per_m3", 12000.0), "Material cost per m³", 1.0, 10_000_000.0)
            return jsonify(solve_fluid_flow_case(q_ls / 1000.0, dp_pa, mu, length, cost_m3))

        return jsonify({"error": f"Unknown case study '{case}'."}), 400
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        app.logger.exception("Error in /api/case-study")
        return jsonify({"error": "Failed to run case study."}), 500


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)