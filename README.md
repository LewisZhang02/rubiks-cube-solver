# Rubik's Cube solver — short two-phase search

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/LewisZhang02/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/LewisZhang02/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

Entry for the make.fun bounty **Build the best Rubik's Cube solver,
6 December 2026** (rubiks-cube-solver-01-run-20261206).

`main.ts` (Node 22, built-ins only) reads each `/input/<id>/cube.txt`
54-letter facelet string and writes a half-turn-metric solution to
`/output/<id>/solution.txt`.

## Algorithm

- Kociemba two-phase search: phase 1 enumerates subgroup entries by
  increasing depth, pruned by twist/flip/slice tables plus
  corner-permutation and slice-projection lower bounds; phase 2 is
  solved optimally (IDA* with a transposition table) for each
  promising entry, tried in lower-bound order.
- The search also runs on the inverse cube and on two whole-cube
  rotations (different phase-1 subgroups); the shortest verified
  solution wins.
- Deterministic: all budgets are node counts, never the clock, so two
  runs write identical bytes. Tables are generated at startup.

## Local results

Practice set (kit): 10/10 solved, 716,323 points (house baseline
585,405). Stress: 30 random 16-18 move scrambles, 30/30 solved,
mean 18.67 moves; 10 random 25-move scrambles, 10/10 solved.
