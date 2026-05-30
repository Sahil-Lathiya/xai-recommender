"""
Pre-showcase product cleanup — uses direct DB connection (bypasses RLS):
  1. Delete all Scavio-fetched products (UUID-seeded picsum random images, duplicates)
  2. Keep the 23 seed products (Unsplash / OpenLibrary / consistent picsum images)
  3. Update seed product amazon_urls to /dp/ direct links where we have reliable ASINs

Run: py -3.11 backend/data/clean_and_fix_products.py
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

# Use direct DB connection so we bypass RLS (anon key cannot DELETE)
db_url = os.environ["SUPABASE_DB_URL"]
# Convert asyncpg URL to psycopg2-compatible sync URL
sync_url = db_url.replace("postgresql+asyncpg://", "postgresql://")

import sqlalchemy as sa
engine = sa.create_engine(sync_url)

ASSOCIATE_TAG = "xairecommende-21"
SEED_PREFIX = "11111111"

AMAZON_URL_UPDATES = {
    "11111111-1111-1111-1111-111111111101": f"https://www.amazon.co.uk/dp/B09XS7JWHH?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111104": f"https://www.amazon.co.uk/dp/B09HM94VDS?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111107": f"https://www.amazon.co.uk/dp/B09TMF6742?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111201": f"https://www.amazon.co.uk/dp/1847941834?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111202": f"https://www.amazon.co.uk/dp/0857197681?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111203": f"https://www.amazon.co.uk/dp/0349411905?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111204": f"https://www.amazon.co.uk/dp/0141033576?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111205": f"https://www.amazon.co.uk/dp/1449373321?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111206": f"https://www.amazon.co.uk/dp/0008264546?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111302": f"https://www.amazon.co.uk/dp/B07NJMGK2Z?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111402": f"https://www.amazon.co.uk/dp/B00FLYWNYQ?tag={ASSOCIATE_TAG}",
    "11111111-1111-1111-1111-111111111403": f"https://www.amazon.co.uk/dp/B014H2P42K?tag={ASSOCIATE_TAG}",
}

with engine.begin() as conn:
    # Step 1: Count before
    before = conn.execute(sa.text("SELECT COUNT(*) FROM products")).scalar()
    print(f"Products before: {before}")

    # Step 2: Delete non-seed products (cascades to recommendations, interactions)
    result = conn.execute(sa.text(
        "DELETE FROM products WHERE id::text NOT LIKE '11111111%'"
    ))
    deleted = result.rowcount
    print(f"Deleted {deleted} non-seed products (with cascaded recommendations/interactions).")

    # Step 3: Update amazon_urls
    updated = 0
    for product_id, url in AMAZON_URL_UPDATES.items():
        r = conn.execute(
            sa.text("UPDATE products SET amazon_url = :url WHERE id = :pid"),
            {"url": url, "pid": product_id}
        )
        updated += r.rowcount
    print(f"Updated {updated} products with direct /dp/ Amazon URLs.")

    # Step 4: Verify
    after = conn.execute(sa.text("SELECT COUNT(*) FROM products")).scalar()
    print(f"\nProducts after: {after}")

    rows = conn.execute(sa.text(
        "SELECT category, COUNT(*) as cnt FROM products GROUP BY category ORDER BY category"
    )).fetchall()
    for row in rows:
        print(f"  {row[0]}: {row[1]} products")

    dp_count = conn.execute(sa.text(
        "SELECT COUNT(*) FROM products WHERE amazon_url LIKE '%/dp/%'"
    )).scalar()
    print(f"\n/dp/ direct links: {dp_count}")
    print(f"s?k= search links: {after - dp_count}")

print("\nDone.")
