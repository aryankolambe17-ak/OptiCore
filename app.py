from flask import Flask, render_template, request, jsonify
import sympy as sp
import numpy as np
import math

app = Flask(__name__)


def optimise_closed_cylinder(volume):
    r = sp.symbols("r", positive=True, real=True)
    V = sp.Float(volume)

    # Define the cylinder's height using its fixed volume
    h_expr = V / (sp.pi * r**2)

    # Surface area function
    area_expr = sp.simplify(
        2 * sp.pi * r**2 + 2 * sp.pi * r * h_expr
    )

    # Calculate derivatives
    first = sp.diff(area_expr, r)
    second = sp.diff(first, r)

    # Find the positive critical point
    critical = sp.solve(sp.Eq(first, 0), r)
    positive_critical = [
        sp.N(c) for c in critical
        if c.is_real and float(sp.N(c)) > 0
    ]

    if not positive_critical:
        raise ValueError("No positive critical point was found.")

    # Calculate optimal dimensions
    r_opt = float(positive_critical[0])
    h_opt = float(sp.N(h_expr.subs(r, r_opt)))
    area_opt = float(sp.N(area_expr.subs(r, r_opt)))
    second_at_opt = float(sp.N(second.subs(r, r_opt)))

    return {
        "area_expr": str(area_expr),
        "first_derivative": str(sp.factor(first)),
        "second_derivative": str(sp.factor(second)),

        "radius": r_opt,
        "height": h_opt,
        "area": area_opt,
        "second_at_opt": second_at_opt,
        "classification": "Minimum" if second_at_opt > 0 else "Not a minimum",
        "ratio": h_opt / r_opt,

        "derivation_steps": [
            {
                "title": "Step 1: Define the objective",
                "equation": "A = 2πr² + 2πrh",
                "explanation": "The total surface area consists of two circular ends and the curved surface."
            },
            {
                "title": "Step 2: Apply the volume constraint",
                "equation": "V = πr²h",
                "explanation": "The volume is fixed. Rearranging gives h = V/(πr²)."
            },
            {
                "title": "Step 3: Substitute the constraint",
                "equation": "A(r) = 2πr² + 2V/r",
                "explanation": "Express area using only radius."
            },
            {
                "title": "Step 4: Differentiate",
                "equation": "A'(r) = 4πr - 2V/r²",
                "explanation": "Differentiate the objective function."
            },
            {
                "title": "Step 5: Find the critical point",
                "equation": "A'(r) = 0",
                "explanation": "Set the first derivative equal to zero."
            },
            {
                "title": "Step 6: Second derivative test",
                "equation": "A''(r) = 4π + 4V/r³",
                "explanation": "The second derivative is positive for all positive radii."
            },
            {
                "title": "Step 7: Global minimum",
                "equation": "A(r) → ∞ as r → 0⁺ and r → ∞",
                "explanation": "The unique stationary point is therefore the global minimum."
            }
        ]
    }

def calculate_sensitivity(volume):
    """
    Calculate how the optimal cylinder dimensions
    and minimum surface area change with volume.
    """

    result = optimise_closed_cylinder(volume)

    radius = result["radius"]
    area = result["area"]

    # First-order sensitivity derivatives
    dr_dV = radius / (3 * volume)
    dh_dV = 2 * dr_dV
    dA_dV = (2 * area) / (3 * volume)

    return {
        "volume": volume,
        "radius_sensitivity": dr_dV,
        "height_sensitivity": dh_dV,
        "area_sensitivity": dA_dV
    }

@app.route("/", methods=["GET", "POST"])
def index():
    result = None
    error = None
    volume = 1.0

    if request.method == "POST":
        try:
            volume = float(request.form.get("volume", "1"))
            if not math.isfinite(volume) or volume <= 0 or volume > 1_000_000:
                raise ValueError("Enter a volume greater than 0 and no more than 1,000,000 m³.")
            result = optimise_closed_cylinder(volume)
            result["sensitivity"] = calculate_sensitivity(volume)
            print("DEBUG - INPUT VOLUME:", volume)
            print("DEBUG - RADIUS:", result["radius"])
            print("DEBUG - HEIGHT:", result["height"])
            print("DEBUG - AREA:", result["area"])

            # Build plot data around the optimum.
            r0 = result["radius"]
            radii = np.linspace(max(r0 * 0.25, 0.001), r0 * 2.5, 180)
            areas = 2 * np.pi * radii**2 + 2 * volume / radii
            result["plot_radii"] = [round(float(x), 6) for x in radii]
            result["plot_areas"] = [round(float(y), 6) for y in areas]
        except Exception as exc:
            error = str(exc)

    return render_template("index.html", result=result, error=error, volume=volume)

@app.route("/api/optimise", methods=["POST"])
def api_optimise():
    try:
        data = request.get_json(silent=True) or {}
        volume = float(data.get("volume", 0))

        if not math.isfinite(volume) or volume <= 0 or volume > 1_000_000:
            return jsonify({
                "error": "Enter a volume greater than 0 and no more than 1,000,000 m³."
            }), 400

        result = optimise_closed_cylinder(volume)
        sensitivity = calculate_sensitivity(volume)

        r0 = result["radius"]
        radii = np.linspace(max(r0 * 0.25, 0.001), r0 * 2.5, 180)
        areas = 2 * np.pi * radii**2 + 2 * volume / radii

        return jsonify({
            "volume": volume,
            "radius": result["radius"],
            "height": result["height"],
            "area": result["area"],
            "ratio": result["ratio"],
            "classification": result["classification"],
            "sensitivity": sensitivity,
            "plot_radii": [float(x) for x in radii],
            "plot_areas": [float(y) for y in areas]
        })

    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        app.logger.exception("Live optimisation failed")
        return jsonify({"error": "The optimisation calculation failed."}), 500

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )