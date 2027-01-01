from functools import lru_cache
from pathlib import Path

import yaml

from app.models.sources import (
    DataSource,
    DataSourceCategory,
    IntegrationStatus,
    ProvenanceTier,
)

SOURCES_FILE = Path(__file__).resolve().parent.parent / "data" / "sources.yaml"


@lru_cache
def load_data_sources() -> tuple[DataSource, ...]:
    with SOURCES_FILE.open("r", encoding="utf-8") as fh:
        raw = yaml.safe_load(fh) or {}

    items = raw.get("sources", [])
    sources = tuple(DataSource.model_validate(item) for item in items)

    seen_ids: set[str] = set()
    for src in sources:
        if src.id in seen_ids:
            raise ValueError(f"Duplicate data source id in sources.yaml: {src.id}")
        seen_ids.add(src.id)

    return sources


def filter_data_sources(
    category: DataSourceCategory | None = None,
    tier: ProvenanceTier | None = None,
    status: IntegrationStatus | None = None,
) -> list[DataSource]:
    results = list(load_data_sources())
    if category is not None:
        results = [s for s in results if s.category == category]
    if tier is not None:
        results = [s for s in results if s.provenance_tier == tier]
    if status is not None:
        results = [s for s in results if s.status == status]
    return results


def get_data_source_by_id(source_id: str) -> DataSource | None:
    for src in load_data_sources():
        if src.id == source_id:
            return src
    return None
