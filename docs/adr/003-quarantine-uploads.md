# ADR 003 — Direct uploads with quarantine and finalize

Date 2026-12-03 · Status Accepted

## Context

Large files exceed the function request-body limit. The file must pass validation before it appears in a request.

## Decision

Create a short-lived, size-limited target for one quarantine key. Finalize explicitly after upload. Recheck access, size, bytes and quota, then promote the object and record the version and activity.

## Consequences

The client talks directly to storage. Cleanup compensates for failed transactions and the sweep removes abandoned uploads.
