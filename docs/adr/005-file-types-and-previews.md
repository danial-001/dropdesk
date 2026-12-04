# ADR 005 — File signatures and safe previews

Date 2026-12-03 · Updated 2026-12-04 · Status Accepted

## Context

File extensions and browser-provided content types can disagree with file contents.

## Decision

Store originals of any format after verifying size and access. Use the detected signature to choose optional WebP previews. SVGs with active or external content remain private attachments and receive no preview. Files without a recognized signature use generic metadata and safe attachment downloads.

## Consequences

PDFs and fonts use type icons, and HEIF previews depend on decoder support. Malware scanning is outside v1.
