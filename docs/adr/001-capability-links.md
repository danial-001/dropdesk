# ADR 001 — Capability links and private storage

Date 2026-12-03 · Status Proposed

## Context

Clients need one account-free entry point, and agencies need to recover the link later.

## Decision

Use a 256-bit token scoped to one request. Persist its SHA-256 hash for lookup and AES-256-GCM ciphertext for owner copy. Resolve it against expiry, revocation and request status for each client operation. Store originals privately and serve them through authorized attachment routes.

## Consequences

A leaked link can fill or replace eligible slots until it is closed. Client requests receive no-referrer and no-index headers. Stored hashes support a unique index.
