"""Depth 0 tissue: fixed properties that only events can change."""

from __future__ import annotations

from ..interfaces import Inputs, Secretions


class FixedTissue:
    depth = 0

    def __init__(self, name: str, **properties: float):
        self.name = name
        self.state = dict(properties)

    def properties(self) -> dict[str, float]:
        return dict(self.state)

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        return Secretions()

    def observe(self) -> dict[str, float]:
        return dict(self.state)
