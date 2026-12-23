from __future__ import annotations

from fastapi import Request

from .collector.scheduler import CollectorScheduler
from .db.repository import Repository
from .services.events import EventBus


def get_repo(request: Request) -> Repository:
    return request.app.state.repo


def get_scheduler(request: Request) -> CollectorScheduler:
    return request.app.state.scheduler


def get_event_bus(request: Request) -> EventBus:
    return request.app.state.events
