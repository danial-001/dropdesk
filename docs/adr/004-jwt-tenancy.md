# ADR 004 — JWT sessions and workspace tenancy

Date 2026-12-03 · Status Proposed

## Context

Agencies need separate workspaces and account persistence.

## Decision

Use an HttpOnly JWT cookie signed with HS256. Resolve live membership on every request. Scope service queries by workspace and treat another workspace’s resources as missing.

## Consequences

Deleted users and memberships lose access immediately. Rotating the signing key expires existing sessions.
