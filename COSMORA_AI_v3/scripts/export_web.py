"""Train compact web models on verified POWER downloads. Keep the research cache untouched."""
import argparse
import json
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from cosmora_v3.data import fetch_location
from cosmora_v3.features import TrainOnlyScaler, build_features
from cosmora_v3.models import build_model
from cosmora_v3.splits import test_split


def export_city(location, config, cache):
    frame, source = fetch_location(location, config, cache_root=cache)
    if (not source.request_signature_checked or source.dropped_months or
            len(frame) != 300 or source.first_month != '2000-01' or source.last_month != '2024-12'):
        raise ValueError("Expected 300 consecutive POWER months from a matching request")
    seed = config["seeds"][0]
    result = dict(city=location["id"], lat=location["lat"], lon=location["lon"], seed=seed,
                  url=source.url, retrieved=source.retrieved_utc, sha256=source.payload_sha256,
                  history=frame.loc["2018":, ["t2m", "rain"]].values.tolist(), models={})
    for target in ("temp", "rain"):
        features, y, spec = build_features(frame, config, target)
        split = test_split(len(y), config)
        train = split.train_slice
        if str(features.index[split.eval_start].date()) != "2020-01-01":
            raise ValueError("Web replay requires the 2020–2024 test split")
        scaler = TrainOnlyScaler().fit(features.values[train])
        x = scaler.transform(features.values)
        net = build_model("ensemble", config, seed, spec.lookback).fit(x[train], y[train])
        # Use the 11 preceding feature rows for recurrent context, including
        # before the test boundary. All rows use only past observations.
        predictions = net.predict(x)[split.eval_slice]
        baseline = y[train].reshape(-1, 12).mean(axis=0)
        result["scaler"] = scaler.state()
        result["columns"] = spec.columns
        members = {}
        for name, state in net.export_state().items():
            members[name] = dict(mean=state["y_mean"], scale=state["y_std"],
                                 weights={k: v.round(8).tolist() for k, v in state["params"].items()})
        result["models"][target] = dict(members=members, baseline=baseline.round(6).tolist(),
                                         replay=predictions.round(6).tolist())
        truth = y[split.eval_slice]
        print(location["id"], target, "MAE", np.abs(predictions - truth).mean(),
              "seasonal MAE", np.abs(np.tile(baseline, 5) - truth).mean(), flush=True)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT, help="Root for the separate data/web POWER cache")
    args = parser.parse_args()
    config = json.loads((ROOT / "config/experiment_lk_power_2000_2024.json").read_text())
    config["power"]["cache_dir"] = "data/web"
    output = ROOT.parent / "src/lib/earth/models"
    output.mkdir(exist_ok=True)
    for city in config["locations"]:
        payload = export_city(city, config, args.cache)
        (output / (city["id"] + ".json")).write_text(
            json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
