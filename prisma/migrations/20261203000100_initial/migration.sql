-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "SlotKind" AS ENUM ('LOGO', 'IMAGE', 'DOCUMENT', 'FONT', 'ARCHIVE');

-- CreateEnum
CREATE TYPE "FileType" AS ENUM ('SVG', 'PDF', 'EPS', 'AI', 'PNG', 'JPEG', 'WEBP', 'HEIF', 'DOCX', 'XLSX', 'PPTX', 'WOFF2', 'WOFF', 'OTF', 'TTF', 'ZIP');

-- CreateEnum
CREATE TYPE "SlotState" AS ENUM ('MISSING', 'UPLOADED', 'NEEDS_CHANGES', 'ACCEPTED');

-- CreateEnum
CREATE TYPE "UploadSource" AS ENUM ('LINK', 'MEMBER');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('UPLOADED', 'REPLACED', 'ACCEPTED', 'CHANGES_REQUESTED', 'LINK_CREATED', 'LINK_REVOKED', 'LINK_EXPIRED', 'LINK_EXTENDED', 'REQUEST_CLOSED', 'REQUEST_REOPENED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workspace" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "logoKey" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "userId" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'OWNER',

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("userId","workspaceId")
);

-- CreateTable
CREATE TABLE "Template" (
    "id" UUID NOT NULL,
    "workspaceId" UUID,
    "systemKey" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "Template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TemplateSlot" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "kind" "SlotKind" NOT NULL,
    "allowedTypes" "FileType"[],
    "maxBytes" INTEGER NOT NULL,
    "required" BOOLEAN NOT NULL,

    CONSTRAINT "TemplateSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Request" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "brandColor" TEXT NOT NULL,
    "clientLogoKey" TEXT,
    "dueAt" DATE,
    "status" "RequestStatus" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMPTZ(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareLink" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenCiphertext" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMPTZ(3),
    "expirationLoggedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Slot" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "kind" "SlotKind" NOT NULL,
    "allowedTypes" "FileType"[],
    "maxBytes" INTEGER NOT NULL,
    "required" BOOLEAN NOT NULL,
    "state" "SlotState" NOT NULL DEFAULT 'MISSING',
    "currentVersionId" UUID,
    "acceptedVersionId" UUID,
    "reviewedVersionId" UUID,
    "changeNote" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Slot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FileVersion" (
    "id" UUID NOT NULL,
    "slotId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "thumbnailKey" TEXT,
    "originalName" TEXT NOT NULL,
    "cleanName" TEXT NOT NULL,
    "detectedType" "FileType" NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "uploadedVia" "UploadSource" NOT NULL,
    "linkId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "slotId" UUID,
    "versionId" UUID,
    "type" "ActivityType" NOT NULL,
    "actorUserId" UUID,
    "actorLinkId" UUID,
    "data" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityRead" (
    "userId" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "lastReadAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ActivityRead_pkey" PRIMARY KEY ("userId","workspaceId")
);

-- CreateTable
CREATE TABLE "PendingUpload" (
    "id" UUID NOT NULL,
    "linkId" UUID,
    "userId" UUID,
    "slotId" UUID NOT NULL,
    "quarantineKey" TEXT NOT NULL,
    "declaredName" TEXT NOT NULL,
    "declaredBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateBucket" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "RateBucket_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Membership_workspaceId_idx" ON "Membership"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Template_systemKey_key" ON "Template"("systemKey");

-- CreateIndex
CREATE INDEX "Template_workspaceId_idx" ON "Template"("workspaceId");

-- CreateIndex
CREATE INDEX "TemplateSlot_templateId_position_idx" ON "TemplateSlot"("templateId", "position");

-- CreateIndex
CREATE INDEX "Request_workspaceId_status_createdAt_idx" ON "Request"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Request_status_closedAt_idx" ON "Request"("status", "closedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ShareLink_tokenHash_key" ON "ShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ShareLink_requestId_idx" ON "ShareLink"("requestId");

-- CreateIndex
CREATE INDEX "ShareLink_expiresAt_idx" ON "ShareLink"("expiresAt");

-- CreateIndex
CREATE INDEX "Slot_requestId_position_idx" ON "Slot"("requestId", "position");

-- CreateIndex
CREATE INDEX "Slot_requestId_state_idx" ON "Slot"("requestId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "FileVersion_storageKey_key" ON "FileVersion"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "FileVersion_slotId_number_key" ON "FileVersion"("slotId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "FileVersion_id_slotId_key" ON "FileVersion"("id", "slotId");

-- CreateIndex
CREATE INDEX "Activity_workspaceId_createdAt_idx" ON "Activity"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_requestId_createdAt_idx" ON "Activity"("requestId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PendingUpload_quarantineKey_key" ON "PendingUpload"("quarantineKey");

-- CreateIndex
CREATE INDEX "PendingUpload_slotId_idx" ON "PendingUpload"("slotId");

-- CreateIndex
CREATE INDEX "PendingUpload_expiresAt_idx" ON "PendingUpload"("expiresAt");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Template" ADD CONSTRAINT "Template_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateSlot" ADD CONSTRAINT "TemplateSlot_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "Template"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_currentVersionId_id_fkey" FOREIGN KEY ("currentVersionId", "id") REFERENCES "FileVersion"("id", "slotId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_acceptedVersionId_id_fkey" FOREIGN KEY ("acceptedVersionId", "id") REFERENCES "FileVersion"("id", "slotId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_reviewedVersionId_id_fkey" FOREIGN KEY ("reviewedVersionId", "id") REFERENCES "FileVersion"("id", "slotId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FileVersion" ADD CONSTRAINT "FileVersion_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "Slot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FileVersion" ADD CONSTRAINT "FileVersion_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ShareLink"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_actorLinkId_fkey" FOREIGN KEY ("actorLinkId") REFERENCES "ShareLink"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityRead" ADD CONSTRAINT "ActivityRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityRead" ADD CONSTRAINT "ActivityRead_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingUpload" ADD CONSTRAINT "PendingUpload_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ShareLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingUpload" ADD CONSTRAINT "PendingUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingUpload" ADD CONSTRAINT "PendingUpload_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "Slot"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- File versions and activities are owned by the workflow, including during deletion.
ALTER TABLE "Slot"
  ADD CONSTRAINT "Slot_missing_version" CHECK ((state = 'MISSING') = ("currentVersionId" IS NULL)),
  ADD CONSTRAINT "Slot_accepted_version" CHECK ((state = 'ACCEPTED') = ("acceptedVersionId" IS NOT NULL)),
  ADD CONSTRAINT "Slot_accepted_current" CHECK (state <> 'ACCEPTED' OR "acceptedVersionId" = "currentVersionId"),
  ADD CONSTRAINT "Slot_needs_note" CHECK (state <> 'NEEDS_CHANGES' OR nullif(btrim("changeNote"), '') IS NOT NULL),
  ADD CONSTRAINT "Slot_max_size" CHECK ("maxBytes" BETWEEN 1 AND 52428800);

ALTER TABLE "TemplateSlot"
  ADD CONSTRAINT "TemplateSlot_max_size" CHECK ("maxBytes" BETWEEN 1 AND 52428800);

ALTER TABLE "Request"
  ADD CONSTRAINT "Request_brand_color" CHECK ("brandColor" ~ '^#[0-9A-F]{6}$'),
  ADD CONSTRAINT "Request_closed_date" CHECK ((status = 'CLOSED') = ("closedAt" IS NOT NULL));

ALTER TABLE "ShareLink"
  ADD CONSTRAINT "ShareLink_expiry" CHECK ("expiresAt" > "createdAt");

ALTER TABLE "PendingUpload"
  ADD CONSTRAINT "PendingUpload_owner" CHECK (num_nonnulls("linkId", "userId") = 1),
  ADD CONSTRAINT "PendingUpload_size" CHECK ("declaredBytes" BETWEEN 1 AND 52428800),
  ADD CONSTRAINT "PendingUpload_expiry" CHECK ("expiresAt" > "createdAt");

CREATE UNIQUE INDEX "ShareLink_one_active" ON "ShareLink" ("requestId") WHERE "revokedAt" IS NULL;

CREATE FUNCTION dropdesk_guard_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('dropdesk.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'dropdesk_append_only';
END;
$$;

CREATE FUNCTION dropdesk_guard_version_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE slot_state "SlotState";
BEGIN
  SELECT state INTO slot_state FROM "Slot" WHERE id = NEW."slotId" FOR UPDATE;
  IF slot_state = 'ACCEPTED' THEN
    RAISE EXCEPTION 'dropdesk_slot_locked';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "FileVersion_append_only"
  BEFORE UPDATE OR DELETE ON "FileVersion"
  FOR EACH ROW EXECUTE FUNCTION dropdesk_guard_append_only();

CREATE TRIGGER "FileVersion_slot_unlocked"
  BEFORE INSERT ON "FileVersion"
  FOR EACH ROW EXECUTE FUNCTION dropdesk_guard_version_insert();

CREATE TRIGGER "Activity_append_only"
  BEFORE UPDATE OR DELETE ON "Activity"
  FOR EACH ROW EXECUTE FUNCTION dropdesk_guard_append_only();
