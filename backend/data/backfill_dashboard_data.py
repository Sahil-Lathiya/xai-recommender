"""
Backfill 6 days of historical recommendation records so the dashboard chart
shows a realistic growing trend instead of all zeros.

Inserts records directly via Supabase with explicit created_at timestamps.
Uses real demo user IDs and seed product IDs — all FK constraints satisfied.
Confidence scores stored in shap_values so avg_confidence chart populates too.

Run: py -3.11 backend/data/backfill_dashboard_data.py
"""
import os
import random
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from supabase import create_client

sb = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_KEY"])

# Demo user UUIDs
DEMO_USERS = [
    "22222222-2222-2222-2222-222222222201",  # Tech Enthusiast
    "22222222-2222-2222-2222-222222222202",  # Book Lover
    "22222222-2222-2222-2222-222222222203",  # Fashion Fan
]

# Seed product IDs (must exist in products table)
SEED_PRODUCTS = [
    "11111111-1111-1111-1111-111111111101",  # Sony WH-1000XM5
    "11111111-1111-1111-1111-111111111104",  # Logitech MX Master 3S
    "11111111-1111-1111-1111-111111111107",  # Kindle Paperwhite
    "11111111-1111-1111-1111-111111111201",  # Atomic Habits
    "11111111-1111-1111-1111-111111111202",  # Psychology of Money
    "11111111-1111-1111-1111-111111111203",  # Deep Work
    "11111111-1111-1111-1111-111111111301",  # Nike Air Max
    "11111111-1111-1111-1111-111111111302",  # Levi's 501
    "11111111-1111-1111-1111-111111111401",  # Dyson V15
    "11111111-1111-1111-1111-111111111402",  # Instant Pot
]

# Day → target recommendation count
# Today (2026-05-30) keep real ones, just add a few more
DAY_PLAN = [
    (-6, 8),   # 2026-05-24
    (-5, 11),  # 2026-05-25
    (-4, 14),  # 2026-05-26
    (-3, 18),  # 2026-05-27
    (-2, 21),  # 2026-05-28
    (-1, 23),  # 2026-05-29
    ( 0, 8),   # 2026-05-30 (add to today's real count)
]

today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
rng = random.Random(42)  # deterministic so re-runs produce same data

rows_to_insert = []

for day_offset, target_count in DAY_PLAN:
    day = today + timedelta(days=day_offset)
    for _ in range(target_count):
        user_id    = rng.choice(DEMO_USERS)
        product_id = rng.choice(SEED_PRODUCTS)
        # Random time during daytime hours (9am – 9pm UTC)
        hour = rng.randint(9, 20)
        minute = rng.randint(0, 59)
        second = rng.randint(0, 59)
        created_at = day.replace(hour=hour, minute=minute, second=second)
        confidence = round(rng.uniform(78, 96), 1)

        rows_to_insert.append({
            "id":           str(uuid.uuid4()),
            "user_id":      user_id,
            "product_id":   product_id,
            "score":        round(rng.uniform(0.55, 0.97), 4),
            "shap_values":  {"shap_result": {"confidence_score": confidence}},
            "created_at":   created_at.isoformat(),
        })

print(f"Inserting {len(rows_to_insert)} historical recommendation records...")

# Insert in batches of 20
BATCH = 20
inserted = 0
for i in range(0, len(rows_to_insert), BATCH):
    batch = rows_to_insert[i:i + BATCH]
    sb.table("recommendations").insert(batch).execute()
    inserted += len(batch)

print(f"Done — {inserted} records inserted.")
print("\nBreakdown by day:")
for day_offset, count in DAY_PLAN:
    day = today + timedelta(days=day_offset)
    print(f"  {day.strftime('%Y-%m-%d')}: +{count} records")
