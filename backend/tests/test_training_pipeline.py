import importlib.util
from pathlib import Path

import pandas as pd


SCRIPT_PATH = Path(__file__).resolve().parents[2] / "scripts" / "train_local.py"
SPEC = importlib.util.spec_from_file_location("train_local", SCRIPT_PATH)
train_local = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(train_local)


def _interactions() -> pd.DataFrame:
    rows = []
    for user_number in range(12):
        for product_number in range(4):
            rows.append(
                {
                    "user_id": f"user-{user_number}",
                    "product_id": f"product-{product_number}",
                    "rating": float(1 + ((user_number + product_number) % 5)),
                    "timestamp": float(1_700_000_000 + user_number * 10 + product_number),
                }
            )
    return pd.DataFrame(rows)


def test_split_holds_out_complete_users() -> None:
    train_df, test_df = train_local.split_interactions(_interactions())

    assert set(train_df["user_id"]).isdisjoint(set(test_df["user_id"]))
    assert len(train_df) + len(test_df) == len(_interactions())


def test_training_features_are_leave_one_out() -> None:
    train_df, _ = train_local.split_interactions(_interactions())
    context = train_local.build_feature_context(train_df)
    X_train, y_train, groups = train_local.engineer_features(
        train_df,
        context,
        leave_one_out=True,
    )

    assert len(X_train) == len(y_train) == int(groups.sum())
    assert X_train.isna().sum().sum() == 0
    assert (X_train["user_review_count"] == 3).all()


def test_stable_fraction_is_repeatable_and_bounded() -> None:
    first = train_local._stable_fraction("product-123")
    second = train_local._stable_fraction("product-123")

    assert first == second
    assert 0.0 <= first <= 1.0
