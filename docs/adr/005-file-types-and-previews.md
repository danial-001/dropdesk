# ADR 005 — File signatures and safe previews

Date 2026-12-03 · Status Accepted

## Context

File extensions and browser-provided content types can disagree with file contents.

## Decision

Allow-list detected file formats per slot. Reject SVGs with active or external content. Render supported previews to WebP on the server and serve originals as attachments.

## Consequences

PDFs and fonts use type icons, and HEIF previews depend on decoder support. Malware scanning is outside v1.
