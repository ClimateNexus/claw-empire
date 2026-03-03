# Trading Research - Round 2 Consolidated Re-Review Package

Prepared by: Planning (`Clio`)  
Date: `2026-03-03`  
Scope: Consolidate unresolved round-1/round-2 review requirements into one evidence-first submission package for final re-review.

## 1) Decision

Current decision remains `NO-GO` for live Kalshi execution.

Reason: the merged evidence shows two distinct, compounding loss regimes that are both unresolved:

1. Strategy/lifecycle losses dominate realized P&L (forced exits, horizon mismatch, concentration).
2. Runtime/deployment controls previously failed and still contain fail-open/security drift risk.

## 2) Evidence Inputs (Reproducible)

Primary evidence artifacts used in this package:

- Trade attribution pack: `/tmp/qaqc_pnl_decline_evidence_merged_20260303.json`
- Deployment gate pack: `/tmp/deployment_gates_3d_qaqc.json`
- Morning runtime gate snapshot: `/Users/claw/Documents/Github/claw-polymarket/runs/phase3_gates_3d_morning.json`
- Post-hardening triage snapshot: `/Users/claw/Documents/Github/claw-polymarket/runs/live_triage_pnl_20260303-134525.md`
- Incident triage snapshot: `/Users/claw/Documents/Github/claw-polymarket/runs/incident_pnl_triage_20260303-143220.md`
- Replay gate trend: `/Users/claw/Documents/Github/claw-polymarket/runs/replay_eval_20260303-174945.md`

Core code paths audited and linked:

- Exit lifecycle and forced exits: `/Users/claw/Documents/Github/claw-polymarket/scripts/monitor.py`
- Entry friction and submit/retry path: `/Users/claw/Documents/Github/claw-polymarket/scripts/scanner.py`
- Deployment health gates: `/Users/claw/Documents/Github/claw-polymarket/scripts/check_deployment_gates.py`
- Watchdog and supervisor runtime controls: `/Users/claw/Documents/Github/claw-polymarket/scripts/run_service_watchdog.sh`, `/Users/claw/Documents/Github/claw-polymarket/scripts/service_supervisor.sh`
- Runtime installer/secret flow: `/Users/claw/Documents/Github/claw-polymarket/scripts/install_watchdog_launchd.sh`

Consistency references from prior department worktrees:

- QA reporting pattern reference: `/Users/claw/Documents/Github/tmp_repos/claw-empire-v1.2.3/.climpire-worktrees/107eef43/scripts/qa/run-comm-suite.mjs`
- DevSecOps task-report assembly reference: `/Users/claw/Documents/Github/tmp_repos/claw-empire-v1.2.3/.climpire-worktrees/546b648e/server/modules/routes/ops/task-reports/helpers.ts`

## 3) Root-Cause Evidence for P&L Decline (Code-Linked)

### RC-1: Forced lifecycle exits are the dominant realized-loss driver (highest impact)

Evidence:

- Realized P&L in merged attribution: `-20.724`.
- `stop_loss (-9.734) + max_hold_timeout (-9.460) = -19.194`, which is `92.62%` of matched losses.
- Positive-edge negative-loss exposure persists inside those reasons.

Artifact:

- `/tmp/qaqc_pnl_decline_evidence_merged_20260303.json`

Code links:

- Stop-loss trigger logic: `monitor.py:561-579`
- Max-hold trigger logic: `monitor.py:2481-2489`

### RC-2: Exit/pending reconciliation semantics can delay or block risk-off execution

Evidence:

- Sell path can skip new exits when pending reconcile entries exist (`skip_sell_pending_reconcile`).
- Reconcile function does not clear missing orders from pending map when not found in order history.

Code links:

- Pending skip gate: `monitor.py:2115-2133`
- Pending map append on partially-open logic: `monitor.py:2203-2218`
- Reconcile behavior for missing order IDs: `monitor.py:1491-1492`
- Terminal-partial treated open: `monitor.py:1093-1107`

Expected effect:

- Delayed flattening and stale exit states can amplify realized losses during volatility bursts.

### RC-3: Entry edge quality is compressed by friction and repricing dynamics

Evidence:

- Entry EV submit total: `+12.930676`
- Entry+exit fees: `-7.84`
- Entry expected slippage: `-4.31`
- Net before lifecycle exits: `+4.560676`, then final realized still `-20.724`

Artifact:

- `/tmp/qaqc_pnl_decline_evidence_merged_20260303.json`

Code links:

- Strict friction path: `scanner.py:1201-1215`
- Cost-aware threshold: `scanner.py:1218-1229`
- Submit-time EV guard: `scanner.py:4171-4178`
- Retry repricing path: `scanner.py:2681-2724`
- Final placed order metrics: `scanner.py:4444-4471`

### RC-4: Model underperforms market baseline on key side segment (NO)

Evidence:

- 3-day brier summary: model `0.119434987` vs market `0.113637963`.
- NO side: model `0.048118112` vs market `0.026145205` (material underperformance).

Artifacts:

- `/tmp/qaqc_pnl_decline_evidence_merged_20260303.json`
- `/tmp/deployment_gates_3d_qaqc.json`

Code link:

- Model-vs-market gate and side checks: `check_deployment_gates.py:246-314`

### RC-5: Concentration on one family/side worsens drawdown clustering

Evidence:

- Incident triage concentration: `KXBTCD-26MAR0617 NO` had `10` entries in the incident window.
- Same incident shows NO side dominating contracts and exits.

Artifact:

- `/Users/claw/Documents/Github/claw-polymarket/runs/incident_pnl_triage_20260303-143220.md`

### RC-6: Runtime/deployment faults were causal for earlier drawdown regime

Evidence chain:

- Morning gate snapshot: watchdog inactive/code 127, order failure rate `27.27%`, realized today `-14.82`.
- Post-hardening triage: order failures `0`, no new placements in guard-blocked window, realized delta `+9.49` vs prior EOD.
- Later drawdown to `-18.68` occurred with `order_failure_rate=0`, dominated by `stop_loss` and `max_hold_timeout` exits.

Artifacts:

- `/Users/claw/Documents/Github/claw-polymarket/runs/phase3_gates_3d_morning.json`
- `/Users/claw/Documents/Github/claw-polymarket/runs/live_triage_pnl_20260303-134525.md`
- `/Users/claw/Documents/Github/claw-polymarket/runs/incident_pnl_triage_20260303-143220.md`
- `/Users/claw/Documents/Github/claw-polymarket/runs/replay_eval_20260303-174945.md`

Interpretation:

- Infra/runtime faults materially contributed to earlier losses.
- After stabilization, strategy/lifecycle policy became the primary residual loss source.

## 4) Consolidated Runtime/Deployment Fault Timeline (Trade-Attributed)

| Timestamp (UTC) | Runtime state | P&L / trade evidence | Conclusion |
|---|---|---|---|
| `2026-03-03T11:41:31` | Watchdog unhealthy (`code 127`), order failures high (`12/44`), multiple failed gates | Realized today `-14.82` | Infra/runtime fault regime active and loss-correlated |
| `2026-03-03T13:45:25` | Hardened window, order failures `0`, guard blocking new entries | Delta vs prior EOD `+9.49` | Runtime hardening prevented further failure-driven bleed |
| `2026-03-03T14:32:20` | Open positions flat, guard active, exits dominated by stop/max-hold | Realized today `-18.68` | Residual losses now strategy/lifecycle-dominant |

## 5) Ranked Remediation Package (Merged, One Submission)

No new remediation tracks are introduced. This package consolidates existing review demands into one ranked list.

| Rank | ID | Remediation Item | Expected P&L Impact | Owner | Dependencies | Delivery Target | Acceptance Criteria |
|---|---|---|---|---|---|---|---|
| 1 | `P0-A` | Exit policy-horizon realignment and forced-exit cleanup (`stop_loss`, `max_hold_timeout`, pending reconcile semantics) | Highest | Development Aria + Operations Atlas | QA/QC Hawk | `2026-03-04` | `positive_edge_negative_exit_rate <= 5%`; `(stop_loss + max_hold_timeout) loss share <= 30%`; no repeated pending-reconcile skip loops in runtime logs |
| 2 | `P0-B` | Effective-friction-aware entry gate + maker-first execution invariants | Very High | Development Aria | Operations Atlas | `2026-03-05` | `entry_EV_submit >= 2x (fees + expected_slippage)` on accepted entries; repriced submission re-checks EV before placement |
| 3 | `P0-C` | Hard concentration budgeting by event+side+cluster | High | Planning Sage + Development Aria | Design Pixel | `2026-03-05` | `single family-side <= 35%` daily contracts; enforced order-block logs for cap hits |
| 4 | `P0-D` | Side/horizon segmented residual-alpha model gating (NO quarantine until pass) | High | Research James + Development Aria | QA/QC Hawk | `2026-03-10` | `model_brier <= market_brier` overall and side-level with min sample thresholds; walk-forward OOS pass on 3d and 7d windows |
| 5 | `P0-E` | Runtime/deployment fail-closed reliability + security hardening (watchdog gate, zero-attempt GO block, supervisor escalation, secret/dependency controls) | High | DevSecOps Vault + Operations Atlas | Development Aria | `2026-03-06` | watchdog gate fails on non-zero status; `order_attempts=0` cannot produce GO; `monitor_uptime >= 99.5%`; `negative_inventory_keys == 0`; single secret location; reproducible dependency lock |
| 6 | `P0-F` | Pre-trade go/no-go cockpit with hard visual gates and order blocking | Medium-High | Design Pixel + QA/QC Hawk | Planning Sage + Development Aria | `2026-03-07` | one decision screen blocks order when any gate is red; override path requires owner, reason, expiry, and audit trail |

## 6) Pre-Trade Go/No-Go Cockpit Specification (Design Requirement Closure)

Mandatory cockpit gates (all must be green to set LIVE=ON):

1. Edge gate: `best_edge >= edge_threshold + spread + effective_friction + ci_penalty + safety_buffer`
2. Liquidity gate: depth/spread supports full unwind within configured slippage budget
3. Max-loss gate: projected tail loss within per-trade and daily loss budget
4. Concentration gate: event-side-cluster exposure and count caps pass
5. Lifecycle gate: no timeout-driven liquidation while edge remains positive for resolution-class trades
6. Model gate: segmented model-vs-market performance pass (overall and by side)
7. Ops gate: uptime, reconcile integrity, watchdog health, deployment-gate integrity pass

UX/decision behavior:

- Hard blocker: if any gate is red, order submission API call is blocked.
- Override policy: explicit owner, rationale, expiry time, and post-trade review ticket required.
- Evidence links: each gate card must deep-link to the exact artifact/log line proving current value.

## 7) Hard Go/No-Go Gate Set (Consolidated)

Current failed thresholds from latest evidence:

1. `positive_edge_negative_exit_rate` current `52.94%` (target `<= 5%`)
2. `(stop_loss + max_hold_timeout) loss share` current `92.62%` (target `<= 30%`)
3. `model_brier <= market_brier` current fail overall and NO side
4. `entry_EV_submit / (fees + expected_slippage)` current `1.06x` (target `>= 2.0x`)
5. `single family-side daily concentration` current `74.75%` (target `<= 35%`)
6. `monitor_uptime_ratio` current `7.39%` in latest gate pack (target `>= 99.5%`)
7. `negative_inventory_keys` current `5` (target `0`)
8. `order_failure_rate` must stay `< max_order_failure_rate` while maintaining non-zero attempt coverage
9. `watchdog_health_gate` must be fail-closed for status-script return-code failures
10. `GO` decision prohibited when `order_attempts == 0`

## 8) Residual-Risk Register (No New Subtasks)

All remaining gaps are documented as residual risks for explicit acceptance in this round.

| Residual Risk | Impact | Owner | Dependency | Decision Deadline |
|---|---|---|---|---|
| Lifecycle exits continue realizing losses before edge convergence | High, repeated intraday drawdown bursts | Development Aria | `P0-A` | `2026-03-04` |
| Fee/slippage bleed continues despite positive modeled EV | High, net expectancy inversion | Planning Sage | `P0-B` | `2026-03-05` |
| NO-side alpha decay persists | High, directional drift drawdown | Research James | `P0-D` | `2026-03-10` |
| Runtime/deployment drift reappears from fail-open controls | Medium-High, execution integrity degradation | DevSecOps Vault + Operations Atlas | `P0-E` | `2026-03-06` |
| Historical unmatched exit lot (`18 YES`) leaves attribution uncertainty tail | Medium, attribution confidence tail risk | QA/QC Hawk | `P0-E` | `2026-03-06` |

## 9) Re-Review Submission Statement

This package closes round-2 consolidation requirements in one response by providing:

- Code-linked, trade-level root-cause evidence with reproducible artifacts.
- Ranked remediation with expected P&L impact, owner, dependencies, date, and acceptance criteria.
- One merged infra/security evidence chain tying drawdowns to runtime/deployment behavior with prevention-control proof.
- Explicit pre-trade go/no-go cockpit specification with hard gates.
- Residual-risk notes for remaining uncertainty, with accountable owners and deadlines.

Final request to reviewers: evaluate this merged package as the single re-review basis for final round decision.
