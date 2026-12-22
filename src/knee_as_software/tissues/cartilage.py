"""Articular cartilage at depth 1: one lumped compartment.

State is four numbers. The rules are deliberately simple and their constants are
placeholders (see parameters/registry.yaml). What matters at this stage is the
structure of the loop, not the values.

Rules
- Strain is a load index (stress relative to the compartment's habitual stress) scaled so that
  habitual load on healthy matrix gives the optimal strain; it rises as the matrix softens.
- Proteoglycan is replaced continuously. Synthesis needs living cells and is highest
  with enough loading cycles and strain near an optimum (too little or too much both reduce it).
  Cytokine exposure raises breakdown (slow integrator) and suppresses synthesis (fast).
- Collagen is write-once. It is lost to fatigue above a strain threshold, faster when
  proteoglycan is depleted, and to proteases under catabolic drive. It never recovers.
- Thickness erodes only once collagen is damaged.
- Cells decline slowly with age and die faster under overload.
- Turnover in the adjacent subchondral bone (local interface) adds to breakdown.
- Damaged cartilage has random rapid-thinning episodes (when the simulation has a seed).
"""

from __future__ import annotations

import math

from ..interfaces import Inputs, LeakyIntegrator, Secretions

DAYS_PER_YEAR = 365.25


class LumpedCartilage:
    depth = 1

    def __init__(self, name: str, params: dict[str, float], thickness_mm: float, rng=None):
        self.name = name
        self.p = params
        self.rng = rng
        self.flare_years_left = 0.0
        self.initial_thickness_mm = thickness_mm
        self.thickness_mm = thickness_mm
        self.proteoglycan = 1.0
        self.collagen = 1.0
        self.cells = 1.0
        self.strain = 0.0
        self.cytokine_fast = LeakyIntegrator(tau=params["cytokine_fast_tau_days"])
        self.cytokine_slow = LeakyIntegrator(tau=params["cytokine_slow_tau_days"])

    def modulus_mpa(self) -> float:
        floor = self.p["modulus_pg_floor"]
        pg_factor = floor + (1.0 - floor) * self.proteoglycan
        collagen_floor = self.p["modulus_collagen_floor"]
        collagen_factor = collagen_floor + (1.0 - collagen_floor) * self.collagen
        return self.p["modulus_mpa"] * pg_factor * collagen_factor

    def observed_thickness_mm(self) -> float:
        """Structural thickness times a reversible swelling term that follows proteoglycan.

        With proteoglycan_thickness_fraction = 0, thickness only reflects structural loss.
        Above 0, proteoglycan depletion thins the tissue and recovery thickens it again.
        """
        swelling = 1.0 - self.p["proteoglycan_thickness_fraction"] * (1.0 - self.proteoglycan)
        return self.thickness_mm * swelling

    def properties(self) -> dict[str, float]:
        observed = self.observed_thickness_mm()
        return {
            "thickness_mm": observed,
            "thickness_loss_mm": self.initial_thickness_mm - observed,
            "modulus_mpa": self.modulus_mpa(),
        }

    def step(self, dt: float, inputs: Inputs) -> Secretions:
        p = self.p
        years = dt / DAYS_PER_YEAR
        cycles_per_day = inputs.load.get("cycles_per_day", 0.0)
        cytokine = inputs.fluid.get("cytokine", 0.0)

        # Strain is expressed relative to habitual loading: at a load index of 1 with healthy
        # matrix it equals optimal_strain, and it rises as load rises or the matrix softens.
        load_index = inputs.load.get("load_index", 0.0)
        self.strain = p["optimal_strain"] * load_index * p["modulus_mpa"] / self.modulus_mpa()

        # Exposure, not instantaneous concentration (architecture section 8).
        # Below cytokine_threshold, exposure has no effect (0 means any exposure counts).
        threshold = p["cytokine_threshold"]
        acute = max(0.0, self.cytokine_fast.step(cytokine, dt) / self.cytokine_fast.tau - threshold)
        chronic = max(0.0, self.cytokine_slow.step(cytokine, dt) / self.cytokine_slow.tau - threshold)
        catabolic = p["cytokine_sensitivity"] * chronic + p["bone_signal_sensitivity"] * inputs.local.get("bone_turnover", 0.0)

        # Proteoglycan turnover.
        strain_signal = math.exp(-0.5 * ((self.strain - p["optimal_strain"]) / p["strain_tolerance"]) ** 2)
        base = p["unloaded_synthesis_fraction"]
        activity = base + (1.0 - base) * cycles_per_day / (cycles_per_day + p["activity_half_steps"])
        synthesis = p["synthesis_reserve"] * self.cells * strain_signal * activity / (1.0 + acute)
        target = min(1.0, synthesis / (1.0 + catabolic))
        rate = math.log(2.0) / p["pg_half_life_years"] * (1.0 + catabolic)
        pg_before = self.proteoglycan
        self.proteoglycan = target + (pg_before - target) * math.exp(-rate * years)

        # Collagen: fatigue above threshold, plus protease attack once proteoglycan is depleted.
        excess = max(0.0, self.strain - p["collagen_strain_threshold"])
        exposure = 1.0 + p["collagen_exposure_gain"] * (1.0 - self.proteoglycan)
        million_cycles = cycles_per_day * dt / 1e6
        fatigue = p["collagen_fatigue_rate"] * million_cycles * excess**2 * exposure
        protease = p["collagen_protease_rate"] * catabolic * (1.0 - self.proteoglycan) * years
        collagen_before = self.collagen
        self.collagen = max(0.0, self.collagen - fatigue - protease)

        # Thickness erodes in proportion to collagen damage.
        wear = p["wear_rate_per_year"] * (1.0 - self.collagen) * years
        self.thickness_mm = max(0.0, self.thickness_mm * (1.0 - wear))

        # Rapid-thinning episodes: in damaged cartilage, an episode starts at random (hazard rising with
        # collagen damage) and removes a fixed fraction per year of the thickness above a floor while it lasts.
        # Only with a random number generator.
        if self.rng is not None:
            if self.flare_years_left <= 0.0:
                hazard = p["flare_hazard_per_year"] * (1.0 - self.collagen)
                if hazard > 0.0 and self.rng.random() < 1.0 - math.exp(-hazard * years):
                    self.flare_years_left = p["flare_duration_years"]
            if self.flare_years_left > 0.0:
                floor = p["flare_floor_fraction"] * self.initial_thickness_mm
                excess_mm = max(0.0, self.thickness_mm - floor)
                self.thickness_mm -= excess_mm * p["flare_loss_fraction_per_year"] * years
                self.flare_years_left -= years

        # Cells.
        death = (p["cell_loss_per_year"] + p["cell_overload_death_rate"] * excess) * years
        self.cells = max(0.0, self.cells * (1.0 - death))

        lost = p["proteoglycan_fragment_weight"] * max(0.0, pg_before - self.proteoglycan) + (collagen_before - self.collagen)
        return Secretions(
            fluid={"matrix_fragments": lost / dt},
            local={"cartilage_thickness_fraction": self.observed_thickness_mm() / self.initial_thickness_mm},
        )

    def observe(self) -> dict[str, float]:
        observed = self.observed_thickness_mm()
        return {
            "thickness_mm": observed,
            "thickness_fraction": observed / self.initial_thickness_mm,
            "structural_thickness_fraction": self.thickness_mm / self.initial_thickness_mm,
            "proteoglycan": self.proteoglycan,
            "collagen": self.collagen,
            "cells": self.cells,
            "strain": self.strain,
            "flare": float(self.flare_years_left > 0.0),
        }
