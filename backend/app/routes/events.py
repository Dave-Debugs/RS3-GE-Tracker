from __future__ import annotations

import asyncio
import time
from collections.abc import AsyncIterable
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent

from ..deps import get_event_bus
from ..services.events import EventBus

router = APIRouter(prefix="/api/events", tags=["events"])

EventBusDep = Annotated[EventBus, Depends(get_event_bus)]


@router.get("", response_class=EventSourceResponse)
async def stream_events(
    request: Request,
    bus: EventBusDep,
) -> AsyncIterable[ServerSentEvent]:
    q = bus.subscribe()
    try:
        yield ServerSentEvent(
            event="connected",
            data={"status": "live", "ts": int(time.time())},
        )
        while True:
            if await request.is_disconnected():
                break
            try:
                msg = await asyncio.wait_for(q.get(), timeout=20.0)
                yield ServerSentEvent(event=msg["event"], data=msg["data"])
            except asyncio.TimeoutError:
                yield ServerSentEvent(
                    event="ping",
                    data={"ts": int(time.time())},
                )
    finally:
        bus.unsubscribe(q)
