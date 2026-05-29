"""
One-shot fix: replace all m.media-amazon.com image URLs with picsum.photos URLs.

Amazon CDN images 404 frequently as codes expire. Picsum images are permanent,
free, and load correctly cross-origin from any domain.

Each product gets a unique deterministic image based on its UUID, so the same
product always shows the same photo across page loads and server restarts.

Run from repo root:
    py -3.11 backend/data/fix_product_images.py
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from supabase import create_client

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_KEY"]

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

resp = sb.table("products").select("id,name,image_url").execute()
products = resp.data or []

fixed = 0
skipped = 0

for p in products:
    url = p.get("image_url") or ""
    if "m.media-amazon.com" not in url:
        skipped += 1
        continue

    # Deterministic picsum seed = product UUID (no ASIN needed)
    new_url = f"https://picsum.photos/seed/{p['id']}/400/400"
    sb.table("products").update({"image_url": new_url}).eq("id", p["id"]).execute()
    fixed += 1
    print(f"Fixed: {p['name'][:60]}")

print(f"\nDone — {fixed} images fixed, {skipped} already OK (Unsplash/picsum/OpenLibrary).")
