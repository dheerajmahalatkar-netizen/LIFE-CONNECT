from datetime import datetime, timezone
from typing import Any
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge

BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]

# Synthetic 90-day baseline demand profile for Karnataka urban & semi-urban hospitals
# Clearly labelled as synthetic demonstration data when live historical volume is insufficient.
SYNTHETIC_DAILY_BASELINES = {
    "O+": 14.5,
    "O-": 4.2,
    "A+": 10.8,
    "A-": 2.6,
    "B+": 12.4,
    "B-": 3.1,
    "AB+": 3.8,
    "AB-": 1.4,
}


def generate_demand_forecast(current_inventory_by_group: dict[str, int]) -> dict[str, Any]:
    rng = np.random.default_rng(seed=42)
    days = np.arange(0, 90)
    forecasts: list[dict[str, Any]] = []
    trend_series: list[dict[str, Any]] = []

    for bg in BLOOD_GROUPS:
        base = SYNTHETIC_DAILY_BASELINES[bg]
        # Simulate weekday/weekend seasonality + slight upward demand trend + noise
        seasonal = 1.5 * np.sin(2 * np.pi * days / 7.0)
        trend = 0.025 * days
        noise = rng.normal(0, 0.9, size=len(days))
        daily_demand = np.maximum(1.0, base + seasonal + trend + noise)

        df = pd.DataFrame({
            "day_idx": days,
            "sin_week": np.sin(2 * np.pi * days / 7.0),
            "cos_week": np.cos(2 * np.pi * days / 7.0),
            "demand": daily_demand,
        })

        X = df[["day_idx", "sin_week", "cos_week"]].values
        y = df["demand"].values

        model = Ridge(alpha=1.0)
        model.fit(X, y)

        # Forecast next 7 days and next 30 days
        future_7 = np.arange(90, 97)
        X_7 = np.column_stack([future_7, np.sin(2 * np.pi * future_7 / 7.0), np.cos(2 * np.pi * future_7 / 7.0)])
        pred_7 = np.maximum(0.5, model.predict(X_7))

        future_30 = np.arange(90, 120)
        X_30 = np.column_stack([future_30, np.sin(2 * np.pi * future_30 / 7.0), np.cos(2 * np.pi * future_30 / 7.0)])
        pred_30 = np.maximum(0.5, model.predict(X_30))

        demand_7d = int(round(float(np.sum(pred_7))))
        demand_30d = int(round(float(np.sum(pred_30))))
        residual_std = float(np.std(y - model.predict(X)))
        ci_7d = int(round(1.96 * residual_std * np.sqrt(7)))

        current_units = current_inventory_by_group.get(bg, 0)
        gap_7d = demand_7d - current_units

        if current_units < demand_7d * 0.6:
            risk_level = "HIGH"
        elif current_units < demand_7d:
            risk_level = "MODERATE"
        else:
            risk_level = "LOW"

        forecasts.append(
            {
                "blood_group": bg,
                "current_inventory_units": current_units,
                "predicted_7d_demand": demand_7d,
                "predicted_30d_demand": demand_30d,
                "confidence_interval_7d": f"±{ci_7d} units (95% CI)",
                "projected_7d_shortage_units": max(0, gap_7d),
                "risk_level": risk_level,
            }
        )

    # Build 7-day aggregate chart series
    for i in range(7):
        day_num = i + 1
        total_pred = sum(
            max(1, int(round(SYNTHETIC_DAILY_BASELINES[bg] + 1.5 * np.sin(2 * np.pi * (90 + i) / 7.0) + 0.025 * (90 + i))))
            for bg in BLOOD_GROUPS
        )
        trend_series.append({"day": f"Day +{day_num}", "predicted_units": total_pred})

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_source": "SYNTHETIC_DEMO_BASELINE",
        "is_synthetic_demo": True,
        "model_metadata": {
            "algorithm": "Scikit-learn Ridge Regression with Weekly Harmonic Features",
            "features": ["day_idx (linear trend)", "sin_week (weekly seasonality)", "cos_week (weekly seasonality)"],
            "training_window_days": 90,
            "limitations": (
                "Forecasts use clearly labelled synthetic Karnataka baseline demand data combined with live "
                "database inventory levels. Replace with 90+ days of verified hospital issue logs before clinical procurement."
            ),
        },
        "forecasts": forecasts,
        "seven_day_trend": trend_series,
    }
