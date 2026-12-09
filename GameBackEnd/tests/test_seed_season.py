"""seed.py's season step: it creates the default season only on a database with no seasons."""

import importlib.util
import os
from datetime import datetime

from db.models import Season


def _load_seed():
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "scripts", "seed.py")
    spec = importlib.util.spec_from_file_location("seed_under_test", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _season(db, season_id, is_active, finalized):
    db.add(Season(
        id=season_id,
        name=season_id,
        is_active=is_active,
        finalized=finalized,
        start_date=datetime(2026, 1, 1),
        end_date=datetime(2026, 2, 1),
    ))
    db.commit()


def test_creates_the_default_season_on_an_empty_database(db):
    seed = _load_seed()

    season = seed._ensure_seed_season(db)

    assert season.name == seed.SEASON["name"]
    assert db.query(Season).count() == 1


def test_returns_the_active_season(db):
    seed = _load_seed()
    _season(db, "s-active", is_active=True, finalized=False)

    season = seed._ensure_seed_season(db)

    assert season.id == "s-active"
    assert db.query(Season).count() == 1


def test_adds_nothing_when_seasons_exist_but_none_is_active(db):
    seed = _load_seed()
    _season(db, "s-finalized", is_active=False, finalized=True)

    assert seed._ensure_seed_season(db) is None
    assert seed._ensure_seed_season(db) is None
    assert db.query(Season).count() == 1
