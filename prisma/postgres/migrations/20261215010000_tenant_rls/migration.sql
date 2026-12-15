-- T-031: row-level security per hospital, lab or imaging center (tenant).
-- The app sets the tenant for a transaction with set_config('app.tenant_id', <id>, true).
-- With no tenant set, the platform sees every row (admin screens, scheduled jobs, the import pipeline);
-- with a tenant set, a query sees and writes only that tenant's rows, whatever the WHERE clause says.
-- FORCE makes the rule apply to the table owner too. Superusers always bypass RLS, so the app must
-- connect as an ordinary role (see docs/database.md).

CREATE OR REPLACE FUNCTION app_tenant_allows(tenant text) RETURNS boolean
  LANGUAGE sql STABLE
  AS $$ SELECT coalesce(current_setting('app.tenant_id', true), '') IN ('', tenant) $$;

ALTER TABLE "LabTest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabTest" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "LabTest" USING (app_tenant_allows("labId")) WITH CHECK (app_tenant_allows("labId"));

ALTER TABLE "LabStaff" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabStaff" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "LabStaff" USING (app_tenant_allows("labId")) WITH CHECK (app_tenant_allows("labId"));

ALTER TABLE "LabSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabSettings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "LabSettings" USING (app_tenant_allows("labId")) WITH CHECK (app_tenant_allows("labId"));

ALTER TABLE "PatientIdentifier" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientIdentifier" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "PatientIdentifier" USING (app_tenant_allows("hospitalId")) WITH CHECK (app_tenant_allows("hospitalId"));

ALTER TABLE "ImportBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImportBatch" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ImportBatch" USING (app_tenant_allows("hospitalId")) WITH CHECK (app_tenant_allows("hospitalId"));

ALTER TABLE "CodeMapping" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CodeMapping" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "CodeMapping" USING (app_tenant_allows("hospitalId")) WITH CHECK (app_tenant_allows("hospitalId"));

ALTER TABLE "ApiKey" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApiKey" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ApiKey" USING (app_tenant_allows("hospitalId")) WITH CHECK (app_tenant_allows("hospitalId"));

ALTER TABLE "WebhookEndpoint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebhookEndpoint" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "WebhookEndpoint" USING (app_tenant_allows("hospitalId")) WITH CHECK (app_tenant_allows("hospitalId"));
