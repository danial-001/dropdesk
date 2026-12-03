# ADR 006 — Demo limits and retention

Date 2026-12-03 · Status Proposed

## Context

The deployment needs predictable storage and request usage.

## Decision

Apply configurable workspace quota and open-request limits. A protected daily job sweeps abandoned uploads and purges files from requests closed past retention.

## Consequences

Settings display the limits. Retention deletes stored files, and the database purge path is explicitly scoped.
