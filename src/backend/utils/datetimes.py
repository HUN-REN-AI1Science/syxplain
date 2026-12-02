"""Datetime helpers."""

from datetime import datetime, timezone


def to_naive_utc(value: datetime | None) -> datetime | None:
    """
    A time as the database stores run times (created_at, ...): naive UTC. A time with a
    zone is converted; a naive one is taken to be UTC already.
    """
    if value is None or value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)
