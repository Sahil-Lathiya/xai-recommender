# Five-minute demo walkthrough

## 1. Entry experience

Open [xairecommender.me](https://www.xairecommender.me) and select one of the three read-only personas. Explain that this is an intentional public demo-token flow, not a hidden shared password.

## 2. Ranking

Show how the ordered products and card reasons differ by persona. Describe the displayed percentage as a normalised ranking-strength indicator, not a calibrated probability.

## 3. Local explanation

Open **Why Recommended?** and point to:

- product-specific feature contributions;
- positive and negative direction;
- the canonical match value shared with the card;
- the optional natural-language summary;
- the counterfactual only when a material negative contribution exists.

Do not call SHAP causal. It explains the model's output for the supplied features.

## 4. Reliability behaviour

Refresh the same persona to demonstrate the in-process TTL cache. Explain that it is a process-local cache and resets on restart; do not describe it as Redis or a distributed four-tier system.

## 5. Security design

Explain that:

- every user-data endpoint verifies a bearer token;
- server-side ownership checks prevent UUID substitution;
- demo interactions are immutable;
- admin endpoints require a database-backed administrator role;
- the public frontend contains no administrator password.

## 6. Honest close

Finish with the limitations in the README: curated catalogue, no published leakage-safe ranking metric yet, no high-traffic load test and no claim of commercial production readiness.
