from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from threading import RLock
from typing import Any, Protocol

from app.models.telemetry import (
    AggregationInterval,
    IngestionRunStatus,
    LatestReading,
    ObservationRecord,
    StationRecord,
    TimeSeriesPoint,
)


class TelemetryRepository(Protocol):
    """Storage abstraction shared by PostgreSQL+PostGIS+TimescaleDB and in-memory test/dev store."""

    backend_name: str

    def upsert_stations(self, stations: list[StationRecord]) -> int: ...

    def upsert_observations(self, observations: list[ObservationRecord]) -> int: ...

    def list_stations(
        self,
        provider: str | None = None,
        bundesland: str | None = None,
        parameter: str | None = None,
        bbox: tuple[float, float, float, float] | None = None,
        active_only: bool = True,
    ) -> list[tuple[StationRecord, dict[str, LatestReading]]]: ...

    def get_station(self, station_id: str) -> StationRecord | None: ...

    def get_series(
        self,
        station_id: str,
        parameter: str,
        from_ts: datetime | None = None,
        to_ts: datetime | None = None,
        aggregation: AggregationInterval = AggregationInterval.RAW,
    ) -> list[TimeSeriesPoint]: ...

    def record_ingestion_run(self, run: IngestionRunStatus) -> None: ...

    def list_latest_ingestion_runs(self) -> list[IngestionRunStatus]: ...


def _bucket_timestamp(ts: datetime, aggregation: AggregationInterval) -> datetime:
    if aggregation == AggregationInterval.HOURLY:
        return ts.replace(minute=0, second=0, microsecond=0)
    if aggregation == AggregationInterval.DAILY:
        return ts.replace(hour=0, minute=0, second=0, microsecond=0)
    if aggregation == AggregationInterval.MONTHLY:
        return ts.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return ts


class InMemoryTelemetryRepository:
    """Thread-safe in-memory store for fast tests and zero-dependency local previews."""

    backend_name = "memory"

    def __init__(self) -> None:
        self._lock = RLock()
        self._stations: dict[str, StationRecord] = {}
        # Keyed by (station_id, observed_at, parameter_code) for idempotent upserts
        self._observations: dict[tuple[str, datetime, str], ObservationRecord] = {}
        self._latest: dict[str, dict[str, LatestReading]] = defaultdict(dict)
        self._runs: dict[str, IngestionRunStatus] = {}

    def upsert_stations(self, stations: list[StationRecord]) -> int:
        with self._lock:
            for station in stations:
                self._stations[station.station_id] = station
            return len(stations)

    def upsert_observations(self, observations: list[ObservationRecord]) -> int:
        with self._lock:
            for obs in observations:
                key = (obs.station_id, obs.observed_at, obs.parameter_code)
                self._observations[key] = obs
                current = self._latest[obs.station_id].get(obs.parameter_code)
                if current is None or obs.observed_at >= current.observed_at:
                    self._latest[obs.station_id][obs.parameter_code] = LatestReading(
                        value=obs.value,
                        unit=obs.unit,
                        observed_at=obs.observed_at,
                        provenance_tier=obs.provenance_tier,
                    )
            return len(observations)

    def list_stations(
        self,
        provider: str | None = None,
        bundesland: str | None = None,
        parameter: str | None = None,
        bbox: tuple[float, float, float, float] | None = None,
        active_only: bool = True,
    ) -> list[tuple[StationRecord, dict[str, LatestReading]]]:
        with self._lock:
            results: list[tuple[StationRecord, dict[str, LatestReading]]] = []
            for station in self._stations.values():
                if active_only and not station.is_active:
                    continue
                if provider and station.provider != provider:
                    continue
                if bundesland and (station.bundesland or "").lower() != bundesland.lower():
                    continue
                latest = dict(self._latest.get(station.station_id, {}))
                if parameter and parameter not in station.parameters and parameter not in latest:
                    continue
                if bbox is not None:
                    min_lon, min_lat, max_lon, max_lat = bbox
                    if not (
                        min_lon <= station.longitude <= max_lon
                        and min_lat <= station.latitude <= max_lat
                    ):
                        continue
                results.append((station, latest))
            results.sort(key=lambda item: item[0].name)
            return results

    def get_station(self, station_id: str) -> StationRecord | None:
        with self._lock:
            return self._stations.get(station_id)

    def get_series(
        self,
        station_id: str,
        parameter: str,
        from_ts: datetime | None = None,
        to_ts: datetime | None = None,
        aggregation: AggregationInterval = AggregationInterval.RAW,
    ) -> list[TimeSeriesPoint]:
        with self._lock:
            matched = [
                obs
                for obs in self._observations.values()
                if obs.station_id == station_id
                and obs.parameter_code == parameter
                and (from_ts is None or obs.observed_at >= from_ts)
                and (to_ts is None or obs.observed_at <= to_ts)
            ]
            matched.sort(key=lambda o: o.observed_at)
            if not matched:
                return []

            if aggregation == AggregationInterval.RAW:
                return [
                    TimeSeriesPoint(
                        timestamp=obs.observed_at,
                        value=obs.value,
                        unit=obs.unit,
                        sample_count=1,
                    )
                    for obs in matched
                ]

            buckets: dict[datetime, list[ObservationRecord]] = defaultdict(list)
            for obs in matched:
                buckets[_bucket_timestamp(obs.observed_at, aggregation)].append(obs)

            is_sum_param = parameter in {"precip_mm", "sunshine_s", "et0_mm"}
            points: list[TimeSeriesPoint] = []
            for bucket_ts in sorted(buckets):
                items = buckets[bucket_ts]
                agg_value = (
                    sum(i.value for i in items)
                    if is_sum_param
                    else sum(i.value for i in items) / len(items)
                )
                points.append(
                    TimeSeriesPoint(
                        timestamp=bucket_ts,
                        value=round(agg_value, 4),
                        unit=items[0].unit,
                        sample_count=len(items),
                    )
                )
            return points

    def record_ingestion_run(self, run: IngestionRunStatus) -> None:
        with self._lock:
            self._runs[run.provider] = run

    def list_latest_ingestion_runs(self) -> list[IngestionRunStatus]:
        with self._lock:
            return sorted(self._runs.values(), key=lambda r: r.provider)


class PostgresTelemetryRepository:
    """PostgreSQL + PostGIS + TimescaleDB repository powered by psycopg3."""

    backend_name = "postgres_timescaledb"

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn.replace("postgresql+psycopg://", "postgresql://")

    def _connect(self) -> Any:
        import psycopg

        return psycopg.connect(self._dsn, connect_timeout=3)

    def ping(self) -> bool:
        try:
            with self._connect() as conn, conn.cursor() as cur:
                cur.execute("SELECT 1")
            return True
        except Exception:
            return False

    def upsert_stations(self, stations: list[StationRecord]) -> int:
        if not stations:
            return 0
        import json

        sql = """
            INSERT INTO stations (
                station_id, provider, external_id, name, bundesland,
                elevation_m, geom, parameters, is_active, metadata, updated_at
            )
            VALUES (
                %s, %s, %s, %s, %s,
                %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326), %s::jsonb, %s, %s::jsonb, NOW()
            )
            ON CONFLICT (station_id) DO UPDATE SET
                name = EXCLUDED.name,
                bundesland = EXCLUDED.bundesland,
                elevation_m = EXCLUDED.elevation_m,
                geom = EXCLUDED.geom,
                parameters = EXCLUDED.parameters,
                is_active = EXCLUDED.is_active,
                metadata = EXCLUDED.metadata,
                updated_at = NOW()
        """
        rows = [
            (
                s.station_id,
                s.provider,
                s.external_id,
                s.name,
                s.bundesland,
                s.elevation_m,
                s.longitude,
                s.latitude,
                json.dumps(s.parameters),
                s.is_active,
                json.dumps(s.metadata),
            )
            for s in stations
        ]
        with self._connect() as conn, conn.cursor() as cur:
            cur.executemany(sql, rows)
            conn.commit()
        return len(rows)

    def upsert_observations(self, observations: list[ObservationRecord]) -> int:
        if not observations:
            return 0
        sql = """
            INSERT INTO observations (
                station_id, observed_at, parameter_code, value, unit, quality_flag, provenance_tier
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (station_id, observed_at, parameter_code) DO UPDATE SET
                value = EXCLUDED.value,
                unit = EXCLUDED.unit,
                quality_flag = EXCLUDED.quality_flag,
                provenance_tier = EXCLUDED.provenance_tier
        """
        rows = [
            (
                o.station_id,
                o.observed_at,
                o.parameter_code,
                o.value,
                o.unit,
                o.quality_flag,
                o.provenance_tier.value,
            )
            for o in observations
        ]
        with self._connect() as conn, conn.cursor() as cur:
            cur.executemany(sql, rows)
            conn.commit()
        return len(rows)

    def list_stations(
        self,
        provider: str | None = None,
        bundesland: str | None = None,
        parameter: str | None = None,
        bbox: tuple[float, float, float, float] | None = None,
        active_only: bool = True,
    ) -> list[tuple[StationRecord, dict[str, LatestReading]]]:
        where_clauses: list[str] = []
        params: list[Any] = []
        if active_only:
            where_clauses.append("s.is_active = TRUE")
        if provider:
            where_clauses.append("s.provider = %s")
            params.append(provider)
        if bundesland:
            where_clauses.append("LOWER(s.bundesland) = LOWER(%s)")
            params.append(bundesland)
        if parameter:
            where_clauses.append("s.parameters ? %s")
            params.append(parameter)
        if bbox is not None:
            where_clauses.append("ST_Intersects(s.geom, ST_MakeEnvelope(%s, %s, %s, %s, 4326))")
            params.extend(bbox)

        where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
        sql = f"""
            SELECT
                s.station_id, s.provider, s.external_id, s.name, s.bundesland,
                s.elevation_m, ST_Y(s.geom) AS lat, ST_X(s.geom) AS lon,
                s.parameters, s.is_active, s.metadata
            FROM stations s
            {where_sql}
            ORDER BY s.name ASC
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, params)
            station_rows = cur.fetchall()
            station_ids = [r[0] for r in station_rows]
            latest_by_station: dict[str, dict[str, LatestReading]] = defaultdict(dict)
            if station_ids:
                cur.execute(
                    """
                    SELECT DISTINCT ON (station_id, parameter_code)
                        station_id, parameter_code, value, unit, observed_at, provenance_tier
                    FROM observations
                    WHERE station_id = ANY(%s)
                    ORDER BY station_id, parameter_code, observed_at DESC
                    """,
                    (station_ids,),
                )
                for st_id, p_code, val, unit, obs_at, tier in cur.fetchall():
                    latest_by_station[st_id][p_code] = LatestReading(
                        value=val,
                        unit=unit,
                        observed_at=obs_at,
                        provenance_tier=tier,
                    )

        results: list[tuple[StationRecord, dict[str, LatestReading]]] = []
        for row in station_rows:
            station = StationRecord(
                station_id=row[0],
                provider=row[1],
                external_id=row[2],
                name=row[3],
                bundesland=row[4],
                elevation_m=row[5],
                latitude=row[6],
                longitude=row[7],
                parameters=list(row[8] or []),
                is_active=row[9],
                metadata=dict(row[10] or {}),
            )
            results.append((station, dict(latest_by_station.get(station.station_id, {}))))
        return results

    def get_station(self, station_id: str) -> StationRecord | None:
        sql = """
            SELECT
                station_id, provider, external_id, name, bundesland,
                elevation_m, ST_Y(geom), ST_X(geom), parameters, is_active, metadata
            FROM stations
            WHERE station_id = %s
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, (station_id,))
            row = cur.fetchone()
        if row is None:
            return None
        return StationRecord(
            station_id=row[0],
            provider=row[1],
            external_id=row[2],
            name=row[3],
            bundesland=row[4],
            elevation_m=row[5],
            latitude=row[6],
            longitude=row[7],
            parameters=list(row[8] or []),
            is_active=row[9],
            metadata=dict(row[10] or {}),
        )

    def get_series(
        self,
        station_id: str,
        parameter: str,
        from_ts: datetime | None = None,
        to_ts: datetime | None = None,
        aggregation: AggregationInterval = AggregationInterval.RAW,
    ) -> list[TimeSeriesPoint]:
        clauses = ["station_id = %s", "parameter_code = %s"]
        params: list[Any] = [station_id, parameter]
        if from_ts is not None:
            clauses.append("observed_at >= %s")
            params.append(from_ts)
        if to_ts is not None:
            clauses.append("observed_at <= %s")
            params.append(to_ts)
        where_sql = " AND ".join(clauses)

        if aggregation == AggregationInterval.RAW:
            sql = f"""
                SELECT observed_at, value, unit, 1
                FROM observations
                WHERE {where_sql}
                ORDER BY observed_at ASC
            """
        else:
            bucket_map = {
                AggregationInterval.HOURLY: "1 hour",
                AggregationInterval.DAILY: "1 day",
                AggregationInterval.MONTHLY: "30 days",
            }
            agg_fn = "SUM" if parameter in {"precip_mm", "sunshine_s", "et0_mm"} else "AVG"
            sql = f"""
                SELECT
                    time_bucket('{bucket_map[aggregation]}', observed_at) AS bucket,
                    {agg_fn}(value) AS agg_val,
                    MIN(unit) AS unit,
                    COUNT(*) AS cnt
                FROM observations
                WHERE {where_sql}
                GROUP BY bucket
                ORDER BY bucket ASC
            """

        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()

        return [
            TimeSeriesPoint(
                timestamp=r[0], value=round(float(r[1]), 4), unit=r[2], sample_count=r[3]
            )
            for r in rows
        ]

    def record_ingestion_run(self, run: IngestionRunStatus) -> None:
        sql = """
            INSERT INTO ingestion_runs (
                provider, dataset_id, status, started_at, finished_at,
                stations_upserted, observations_upserted, latest_observation_at, error_message
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                sql,
                (
                    run.provider,
                    run.dataset_id,
                    run.status,
                    run.started_at,
                    run.finished_at,
                    run.stations_upserted,
                    run.observations_upserted,
                    run.latest_observation_at,
                    run.error_message,
                ),
            )
            conn.commit()

    def list_latest_ingestion_runs(self) -> list[IngestionRunStatus]:
        sql = """
            SELECT DISTINCT ON (provider)
                provider, dataset_id, status, started_at, finished_at,
                stations_upserted, observations_upserted, latest_observation_at, error_message
            FROM ingestion_runs
            ORDER BY provider, started_at DESC
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql)
            rows = cur.fetchall()
        return [
            IngestionRunStatus(
                provider=r[0],
                dataset_id=r[1],
                status=r[2],
                started_at=r[3],
                finished_at=r[4],
                stations_upserted=r[5],
                observations_upserted=r[6],
                latest_observation_at=r[7],
                error_message=r[8],
            )
            for r in rows
        ]
