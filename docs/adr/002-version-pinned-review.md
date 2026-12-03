# ADR 002 — Version-pinned review

Date 2026-12-03 · Status Proposed

## Context

Clients may replace an upload while the agency is reviewing it.

## Decision

Pass the displayed version ID to every review action. Write conditionally on slot state and current version. Record the decision and activity in one transaction.

## Consequences

Reviewers reload the latest version after a conflict. Composite foreign keys bind version references to their own slots.
