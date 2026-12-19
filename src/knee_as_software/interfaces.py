"""Core interfaces for knee_as_software. See docs/architecture.md, sections 4, 6, 8, 12.

These are definitions only. No tissue or mechanics model is implemented yet.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Protocol


@dataclass
class LeakyIntegrator:
    """Running exposure to a signal: dE/dt = x - E / tau.

    tau is the time constant in days. A short tau tracks acute exposure,
    a long tau tracks chronic exposure.
    """

    tau: float
    value: float = 0.0

    def step(self, x: float, dt: float) -> float:
        """Advance by dt days with the input held at x. Exact for constant x."""
        decay = math.exp(-dt / self.tau)
        self.value = self.value * decay + x * self.tau * (1.0 - decay)
        return self.value


@dataclass
class Inputs:
    """Everything a tissue module receives for one step."""

    load: dict[str, float] = field(default_factory=dict)       # mechanical channel
    fluid: dict[str, float] = field(default_factory=dict)      # synovial fluid pool
    local: dict[str, float] = field(default_factory=dict)      # adjacent-tissue interface
    systemic: dict[str, float] = field(default_factory=dict)   # blood-borne, vascular tissues only


@dataclass
class Secretions:
    """What a tissue module releases for one step."""

    fluid: dict[str, float] = field(default_factory=dict)
    local: dict[str, float] = field(default_factory=dict)


class TissueModule(Protocol):
    """Common interface for every tissue at any depth."""

    name: str
    depth: int  # 0 fixed, 1 lumped, 2 cell-level

    def properties(self) -> dict[str, float]:
        """Mechanical properties computed from current state."""
        ...

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        """Advance state by dt days and return secretions."""
        ...

    def observe(self) -> dict[str, float]:
        """Quantities a study could measure."""
        ...


class MechanicsProvider(Protocol):
    """Turns person-level loading and tissue properties into per-tissue loads."""

    def loads(
        self,
        person: dict[str, float],
        tissue_properties: dict[str, dict[str, float]],
    ) -> dict[str, dict[str, float]]:
        """Return a load dictionary for each tissue, keyed by tissue name."""
        ...
