#!/usr/bin/env python3
"""
Build the static-demo snapshot used by the frontend (no backend required).

Runs OFFLINE from local artifacts. It never connects to Supabase or
DigitalOcean, and only contacts OpenAI when --generate-summaries is passed
(one hard-capped batch; results are cached in scripts/static_demo/ so later
rebuilds never call the API again).

Inputs (repo + local disk):
  backend/models/saved_model.pkl, shap_background.pkl, feature_columns.pkl
        the trained XGBRanker + SHAP background used in production (git-ignored)
  backend/models/demo_products.json
        the 23-product catalogue exactly as seeded into Supabase
  backend/data/seed_demo_data.py
        DEMO_USERS + DEMO_INTERACTIONS: the three persona histories
  backend/data/clean_and_fix_products.py
        AMAZON_URL_UPDATES: the final direct /dp/ links applied to the live DB

The scoring, SHAP and card-text code is IMPORTED from backend/app, so every
value is what the live API would have returned for the same inputs.

Usage (from the repo root):
  py -3.11 scripts/build_static_demo.py                       # rebuild from cache, no network
  py -3.11 scripts/build_static_demo.py --fetch-images        # download + resize product images (needs Pillow)
  py -3.11 scripts/build_static_demo.py --generate-summaries  # ONE capped GPT-4o-mini batch for missing summaries
"""
from __future__ import annotations

import argparse
import ast
import asyncio
import hashlib
import io
import json
import logging
import math
import os
import sys
import urllib.request
import uuid
from datetime import datetime, timezone
from importlib.metadata import version as pkg_version
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
BACKEND = REPO / "backend"
MODELS = BACKEND / "models"
OUT_JSON = REPO / "frontend" / "src" / "data" / "demo-snapshot.json"
IMG_DIR = REPO / "frontend" / "public" / "products"
CACHE_DIR = REPO / "scripts" / "static_demo"
SUMMARY_CACHE = CACHE_DIR / "llm_summaries.json"
IMAGE_MANIFEST = CACHE_DIR / "image_manifest.json"

TOP_N = 5                 # the live UI requested limit=5
MAX_LLM_CALLS = 3 * TOP_N  # hard cap: one summary per persona top-5 recommendation
LLM_MODEL = "gpt-4o-mini"

# Point the backend's Settings at absolute artifact paths and make sure it
# cannot pick up a database URL or API key from the environment. Settings reads
# ".env" relative to the CWD; we run from the repo root, which has none.
os.environ["MODEL_PATH"] = str(MODELS / "saved_model.pkl")
os.environ["SHAP_BACKGROUND_PATH"] = str(MODELS / "shap_background.pkl")
os.environ["FEATURE_COLUMNS_PATH"] = str(MODELS / "feature_columns.pkl")
for _var in ("SUPABASE_DB_URL", "SUPABASE_URL", "SUPABASE_KEY", "OPENAI_API_KEY"):
    os.environ.pop(_var, None)
os.chdir(REPO)
sys.path.insert(0, str(BACKEND))

import warnings  # noqa: E402

warnings.filterwarnings("ignore")
logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("build_static_demo")
log.setLevel(logging.INFO)

import joblib  # noqa: E402
import numpy as np  # noqa: E402

from app.api.routes.recommendations import _card_reason  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.db import database as _db  # noqa: E402
from app.ml import llm_explainer as llm_mod  # noqa: E402
from app.ml.recommender import CATEGORY_BOOST, ModelManager  # noqa: E402
from app.ml.xai_engine import FEATURE_COLUMNS, FEATURE_LABELS, XAIEngine  # noqa: E402

assert _db._engine is None, "Refusing to run: a database engine was configured"

# Persona display data mirrors frontend/src/store/appStore.js (live UI).
PERSONA_UI = {
    "22222222-2222-2222-2222-222222222201": ("💻", "Electronics lover, gadget researcher"),
    "22222222-2222-2222-2222-222222222202": ("📚", "Voracious reader, non-fiction fan"),
    "22222222-2222-2222-2222-222222222203": ("👗", "Style-conscious, quality-first shopper"),
}


# ── Source loading ─────────────────────────────────────────────────────────────
def _module_assignments(path: Path) -> dict[str, ast.expr]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    out = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            out[node.targets[0].id] = node.value
    return out


def load_sources() -> tuple[list[dict], list[dict], list[dict]]:
    products = json.loads((MODELS / "demo_products.json").read_text(encoding="utf-8"))

    seed = _module_assignments(BACKEND / "data" / "seed_demo_data.py")
    users = ast.literal_eval(seed["DEMO_USERS"])
    interactions = ast.literal_eval(seed["DEMO_INTERACTIONS"])

    fix = _module_assignments(BACKEND / "data" / "clean_and_fix_products.py")
    tag = ast.literal_eval(fix["ASSOCIATE_TAG"])
    url_updates = eval(  # our own repo file: a dict of f-strings using ASSOCIATE_TAG
        compile(ast.Expression(fix["AMAZON_URL_UPDATES"]), "clean_and_fix_products.py", "eval"),
        {"__builtins__": {}},
        {"ASSOCIATE_TAG": tag},
    )
    for p in products:
        if p["id"] in url_updates:
            p["amazon_url"] = url_updates[p["id"]]
    log.info("Catalogue: %d products (%d with final /dp/ link updates)", len(products), len(url_updates))
    return products, users, interactions


# ── Replicas of the live API's DB aggregations (same semantics, in memory) ─────
def user_stats_for(user_id: str, interactions: list[dict], by_id: dict, now: datetime) -> dict:
    """ModelManager._get_user_stats: AVG ignores NULL ratings; COUNT counts all
    interactions; favourite category = category with the most DISTINCT products."""
    rows = [i for i in interactions if i["user_id"] == user_id]
    ratings = [i["rating"] for i in rows if i.get("rating") is not None]
    avg = sum(ratings) / len(ratings) if ratings else None
    distinct = {i["product_id"] for i in rows}
    counts: dict[str, int] = {}
    for pid in distinct:
        counts[by_id[pid]["category"]] = counts.get(by_id[pid]["category"], 0) + 1
    fav = max(counts, key=counts.get) if counts else None
    return {
        "user_avg_rating": float(avg) if avg else 3.5,
        "user_review_count": len(rows),
        # Interaction timestamps were not preserved. The personas were in active
        # use on the live site, so the snapshot treats their last activity as the
        # snapshot day: days_since = 0 -> recency_score = exp(0) = 1.0.
        "last_ts": now,
        "fav_category": fav,
    }


def explanation_user_summary_inputs(user_id: str, interactions: list[dict], by_id: dict):
    """explanations.py: favourite category counted per INTERACTION (join), not distinct product."""
    rows = [i for i in interactions if i["user_id"] == user_id]
    counts: dict[str, int] = {}
    for i in rows:
        c = by_id[i["product_id"]]["category"]
        counts[c] = counts.get(c, 0) + 1
    ratings = [i["rating"] for i in rows if i.get("rating") is not None]
    avg = sum(ratings) / len(ratings) if ratings else None
    return (max(counts, key=counts.get) if counts else None), (float(avg) if avg else 3.5), len(rows)


def candidates(products: list[dict]) -> list[dict]:
    """ModelManager._get_candidate_products: image+link required, review_count DESC,
    limit 50, price_percentile min-max over the candidate set (id breaks ties)."""
    rows = [p for p in products if p.get("image_url") and p.get("amazon_url")]
    rows.sort(key=lambda p: (-p["review_count"], p["id"]))
    rows = rows[:50]
    prices = [p["price"] for p in rows]
    lo, hi = min(prices), max(prices)
    span = hi - lo if hi > lo else 1.0
    return [{**p, "price_percentile": (p["price"] - lo) / span} for p in rows]


def score_to_confidence_factory(raw_scores: list[float]):
    """Exact copy of the nested _score_to_confidence in recommendations.py."""
    s_min, s_max = min(raw_scores), max(raw_scores)
    spread = s_max - s_min
    high, low = 97, 76

    def conv(s: float, rank: int = 0) -> int:
        if spread < 1e-6:
            step = max(1, (high - low) // max(1, len(raw_scores) - 1))
            return high - rank * step
        t = (s - s_min) / spread
        return int(round(low + t * (high - low)))

    return conv


def signal_summary(contribs: list[dict], rank: int, total: int, persona: str) -> str:
    pos = [c for c in contribs if c["shap_value"] > 1e-9]
    neg = [c for c in contribs if c["shap_value"] < -1e-9]
    parts = [f"Ranked #{rank} of {total} for {persona}."]
    if pos:
        parts.append(f"Biggest upward driver: {max(pos, key=lambda c: c['shap_value'])['human_label']}.")
    if neg:
        parts.append(f"Biggest downward driver: {min(neg, key=lambda c: c['shap_value'])['human_label']}.")
    return " ".join(parts)


def _sha(obj) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode("utf-8")).hexdigest()


# ── Images ─────────────────────────────────────────────────────────────────────
def fetch_images(products: list[dict]) -> None:
    from PIL import Image  # pip install pillow (only needed for --fetch-images)

    IMG_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for p in products:
        src = p["image_url"]
        dest = IMG_DIR / f"{p['id']}.jpg"
        try:
            req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0 (static-demo-build)"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
            img = Image.open(io.BytesIO(data)).convert("RGB")
            img.thumbnail((480, 600))
            img.save(dest, "JPEG", quality=82, optimize=True, progressive=True)
            manifest[p["id"]] = {"source_url": src, "file": f"/products/{dest.name}",
                                 "bytes": dest.stat().st_size, "size": list(img.size)}
            log.info("image ok   %-45s %6d B %s", p["name"][:45], dest.stat().st_size, img.size)
        except Exception as exc:  # keep the card, fall back to the placeholder like the live UI
            manifest[p["id"]] = {"source_url": src, "file": None, "error": type(exc).__name__}
            log.warning("image FAIL %-45s %s", p["name"][:45], type(exc).__name__)
    IMAGE_MANIFEST.write_text(json.dumps(manifest, indent=2), encoding="utf-8")


# ── LLM summaries (one capped batch) ──────────────────────────────────────────
async def generate_summaries(jobs: list[dict], cache: dict) -> dict:
    missing = [j for j in jobs if cache.get(j["rec_id"], {}).get("input_sha") != j["input_sha"]]
    if not missing:
        log.info("All %d summaries already cached - no API calls made.", len(jobs))
        return cache
    if len(missing) > MAX_LLM_CALLS:
        raise SystemExit(f"Refusing: {len(missing)} summaries needed > hard cap {MAX_LLM_CALLS}")

    from dotenv import dotenv_values
    from langchain_core.output_parsers import StrOutputParser
    from langchain_core.prompts import ChatPromptTemplate
    from langchain_openai import ChatOpenAI

    key = (dotenv_values(BACKEND / ".env").get("OPENAI_API_KEY") or "").strip()
    if not key:
        raise SystemExit("OPENAI_API_KEY not found in backend/.env")

    # Same prompt + parameters as LLMExplainer._get_chain, but max_retries=0 so
    # the number of requests can never exceed the cap.
    llm = ChatOpenAI(model=LLM_MODEL, api_key=key, max_tokens=settings.OPENAI_MAX_TOKENS,
                     temperature=0.4, request_timeout=20, max_retries=0)
    del key
    prompt = ChatPromptTemplate.from_messages([("system", llm_mod._SYSTEM_PROMPT), ("human", "{human_input}")])
    llm_mod.llm_explainer._chain = prompt | llm | StrOutputParser()

    calls = 0
    for j in missing:
        if calls >= MAX_LLM_CALLS:
            break
        llm_mod.embedding_cache.clear()        # one request per recommendation
        before = llm_mod._total_llm_calls
        calls += 1
        text = await llm_mod.llm_explainer.explain(**j["llm_args"])
        ok = llm_mod._total_llm_calls > before  # incremented only on a real completion
        cache[j["rec_id"]] = {
            "text": text,
            "source": LLM_MODEL if ok else "template-fallback",
            "input_sha": j["input_sha"],
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        log.info("summary %-2d %-18s %s", calls, "gpt" if ok else "TEMPLATE FALLBACK", j["label"])
    log.info("LLM batch done: %d request(s) made (cap %d), est. tokens %d",
             calls, MAX_LLM_CALLS, llm_mod._total_tokens_estimated)
    return cache


# ── Main build ─────────────────────────────────────────────────────────────────
def build(args) -> None:
    products, users, interactions = load_sources()
    by_id = {p["id"]: p for p in products}
    if args.fetch_images:
        fetch_images(products)

    now = datetime.now(timezone.utc)
    model = joblib.load(settings.MODEL_PATH)
    feature_cols = joblib.load(settings.FEATURE_COLUMNS_PATH)
    assert list(feature_cols) == FEATURE_COLUMNS, "feature order mismatch"
    mm = ModelManager()
    xai = XAIEngine()
    xai.initialize(model)

    cands = candidates(products)
    personas, explanations, llm_jobs = [], {}, []

    for u in users:
        uid = u["id"]
        stats = user_stats_for(uid, interactions, by_id, now)
        vectors = [mm._build_feature_vector(stats, p) for p in cands]
        X = np.array(vectors, dtype=np.float32)
        raw = model.predict(X).astype(np.float64)
        boosted = raw.copy()
        fav = stats["fav_category"]
        if fav:
            for i, p in enumerate(cands):
                if p["category"] == fav:
                    boosted[i] *= CATEGORY_BOOST
        order = np.argsort(boosted)[::-1]  # identical ranking call to ModelManager.predict

        ranking = []
        for rank0, idx in enumerate(order):
            p = cands[idx]
            div = CATEGORY_BOOST if fav and p["category"] == fav else 1.0
            ranking.append({
                "product_id": p["id"],
                "rec_id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"rec:{uid}:{p['id']}")),
                "rank": rank0 + 1,
                "score": float(np.clip(boosted[idx] / div, 0.0, 1.0)),
                "model_score": round(float(raw[idx]), 6),
                "feature_vector": [round(float(v), 6) for v in vectors[idx]],
                "top_reason": _card_reason(p, stats, False),
            })

        conv = score_to_confidence_factory([r["score"] for r in ranking[:TOP_N]])
        for i, r in enumerate(ranking[:TOP_N]):
            r["confidence_score"] = conv(r["score"], i)

        fav_i, avg_i, cnt_i = explanation_user_summary_inputs(uid, interactions, by_id)
        user_summary = asyncio.run(llm_mod.llm_explainer.generate_user_summary(fav_i, avg_i, cnt_i))

        for r in ranking:
            p = by_id[r["product_id"]]
            shap_res = dict(xai.explain(r["feature_vector"], r["rec_id"]))
            additivity = abs(shap_res["base_value"]
                             + sum(c["shap_value"] for c in shap_res["feature_contributions"])
                             - r["model_score"])
            assert additivity < 1e-3, f"SHAP values do not sum to the model score ({additivity})"
            contribs = [
                {**c, "raw_value": round(c["raw_value"], 6), "shap_value": round(c["shap_value"], 6),
                 "human_label": FEATURE_LABELS.get(c["feature"], c["human_label"])}
                for c in shap_res["feature_contributions"]
            ]
            counterfactual = shap_res["counterfactual"]
            negs = [c for c in shap_res["feature_contributions"] if c["shap_value"] < 0]
            if negs and abs(negs[0]["shap_value"]) * 25 < 1:
                # Same guard as the later hardening branch: never print "~0% higher".
                counterfactual = ("No single measured feature has a material negative "
                                  "effect on this recommendation.")
            in_top = r["rank"] <= TOP_N
            explanations[r["rec_id"]] = {
                "recommendation_id": r["rec_id"],
                "persona_id": uid,
                "product_id": p["id"],
                "rank": r["rank"],
                "in_top_n": in_top,
                # One canonical match value: the card's confidence (top-N only).
                "confidence_score": r.get("confidence_score"),
                "shap_values": {
                    "base_value": round(float(shap_res["base_value"]), 6),
                    "feature_contributions": contribs,
                    "top_3_reasons": shap_res["top_3_reasons"],
                },
                "counterfactual": counterfactual,
                "signal_summary": signal_summary(contribs, r["rank"], len(ranking), u["name"]),
            }
            if in_top:
                llm_args = {
                    "product_name": p["name"], "price": p["price"], "rating": p["rating"],
                    "review_count": p["review_count"], "top_3_reasons": shap_res["top_3_reasons"],
                    "user_summary": user_summary, "product_id": p["id"],
                }
                llm_jobs.append({"rec_id": r["rec_id"], "llm_args": llm_args,
                                 "input_sha": _sha({**llm_args, "model": LLM_MODEL,
                                                    "system": llm_mod._SYSTEM_PROMPT,
                                                    "human": llm_mod._HUMAN_TEMPLATE}),
                                 "label": f"{u['name']} -> {p['name']}"})

        emoji, tagline = PERSONA_UI.get(uid, ("👤", ""))
        hist = [i for i in interactions if i["user_id"] == uid]
        personas.append({
            "id": uid, "name": u["name"], "email": u["email"], "emoji": emoji, "tagline": tagline,
            "stats": {
                "interactions": stats["user_review_count"],
                "avg_rating_given": round(stats["user_avg_rating"], 2),
                "favourite_category": fav,
                "user_summary": user_summary,
            },
            "history": [{"product_id": i["product_id"], "action_type": i["action_type"],
                         "rating": i.get("rating")} for i in hist],
            "ranking": [{k: r[k] for k in ("product_id", "rec_id", "rank", "score", "model_score",
                                           "top_reason") if k in r} | (
                {"confidence_score": r["confidence_score"]} if "confidence_score" in r else {})
                for r in ranking],
        })

    if args.preview:
        for per in personas:
            print(f"\n== {per['name']}  stats={per['stats']}")
            for r in per["ranking"]:
                e = explanations[r["rec_id"]]
                top = ", ".join(f"{c['feature']}={c['shap_value']:+.3f}"
                                for c in e["shap_values"]["feature_contributions"][:3])
                print(f"  #{r['rank']:<2} {by_id[r['product_id']]['name'][:38]:38} {by_id[r['product_id']]['category']:11}"
                      f" raw={r['model_score']:+.4f} score={r['score']:.4f} conf={r.get('confidence_score', '-')!s:>3}"
                      f" | {top}")
        print("\nTop-5 summary jobs:", len(llm_jobs))
        print("Sample counterfactual:", explanations[personas[0]["ranking"][0]["rec_id"]]["counterfactual"])
        print("Sample top-3:", explanations[personas[0]["ranking"][0]["rec_id"]]["shap_values"]["top_3_reasons"])
        print("Sample LLM input:", llm_jobs[0]["llm_args"])
        print("Global importance:", [(g["feature_name"], g["importance_score"]) for g in xai.global_importance()])
        return

    # Summaries: cached text, plus one capped batch only when explicitly requested.
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache = json.loads(SUMMARY_CACHE.read_text(encoding="utf-8")) if SUMMARY_CACHE.exists() else {}
    if args.generate_summaries:
        cache = asyncio.run(generate_summaries(llm_jobs, cache))
        SUMMARY_CACHE.write_text(json.dumps(cache, indent=2, ensure_ascii=False), encoding="utf-8")
    dropped = []
    for j in llm_jobs:
        entry = cache.get(j["rec_id"])
        if not entry or entry.get("input_sha") != j["input_sha"]:
            dropped.append(j["label"])
            continue
        explanations[j["rec_id"]]["llm_explanation"] = entry["text"]
        explanations[j["rec_id"]]["summary_source"] = entry["source"]
    if dropped:
        raise SystemExit("Missing summaries (run with --generate-summaries):\n  " + "\n  ".join(dropped))

    manifest = json.loads(IMAGE_MANIFEST.read_text(encoding="utf-8")) if IMAGE_MANIFEST.exists() else {}
    catalogue = []
    for p in sorted(products, key=lambda p: p["id"]):
        local = (manifest.get(p["id"]) or {}).get("file")
        catalogue.append({
            "id": p["id"], "name": p["name"], "category": p["category"], "price": p["price"],
            "rating": p["rating"], "review_count": p["review_count"], "description": p.get("description"),
            "image_url": local or "/placeholder-product.svg", "amazon_url": p["amazon_url"],
        })

    params = model.get_params()
    snapshot = {
        "meta": {
            "kind": "static-demo-snapshot",
            "generated_at": now.isoformat(timespec="seconds"),
            "generator": "scripts/build_static_demo.py",
            "model_sha256": hashlib.sha256((MODELS / "saved_model.pkl").read_bytes()).hexdigest(),
            "libraries": {lib: pkg_version(lib) for lib in ("xgboost", "shap", "numpy")},
            "top_n": TOP_N,
            "assumptions": [
                "Persona histories = the 30 seeded interactions (backend/data/seed_demo_data.py).",
                "Interaction timestamps were not preserved; recency uses days_since_last_interaction = 0.",
                "Catalogue = the 23 seeded products with the final direct Amazon links from 30 May 2026.",
                "Match % is the live API's normalisation of ranking scores within each persona's top 5 (76-97); it is not a probability.",
            ],
        },
        "model": {
            "type": type(model).__name__,
            "objective": params.get("objective"),
            "n_estimators": params.get("n_estimators"),
            "max_depth": params.get("max_depth"),
            "learning_rate": params.get("learning_rate"),
            "features": FEATURE_COLUMNS,
            "feature_labels": FEATURE_LABELS,
            "explainer": "SHAP TreeExplainer (interventional, 50-point k-means background)",
            "training_data": "Amazon Reviews 2023 - All_Beauty, 50,000 sampled reviews (scripts/train_local.py)",
            "metrics_published": False,
        },
        "global_importance": xai.global_importance(),
        "catalogue": catalogue,
        "personas": personas,
        "explanations": explanations,
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(snapshot, indent=1, ensure_ascii=False), encoding="utf-8")
    log.info("Wrote %s (%d KB): %d personas, %d explanations, %d GPT + %d template summaries",
             OUT_JSON.relative_to(REPO), OUT_JSON.stat().st_size // 1024, len(personas), len(explanations),
             sum(1 for e in explanations.values() if e.get("summary_source") == LLM_MODEL),
             sum(1 for e in explanations.values() if e.get("summary_source") == "template-fallback"))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--preview", action="store_true", help="print rankings + SHAP and exit (no writes)")
    ap.add_argument("--fetch-images", action="store_true", help="download + resize product images")
    ap.add_argument("--generate-summaries", action="store_true",
                    help=f"call {LLM_MODEL} once per missing top-{TOP_N} summary (hard cap {MAX_LLM_CALLS})")
    build(ap.parse_args())
