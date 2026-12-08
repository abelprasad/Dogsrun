SET local check_function_bodies = off;

CREATE SEQUENCE "public"."dogsrun_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;

CREATE TABLE "public"."admins" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "email"      text                     NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  CONSTRAINT "admins_email_key" UNIQUE (email),
  CONSTRAINT "admins_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."admins"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."alerts" (
  "id"          uuid                     NOT NULL DEFAULT extensions.uuid_generate_v4(),
  "dog_id"      uuid                     NOT NULL,
  "rescue_id"   uuid                     NOT NULL,
  "criteria_id" uuid,
  "sent_at"     timestamp with time zone DEFAULT now(),
  "status"      text                     DEFAULT 'sent'::text,
  CONSTRAINT "alerts_dog_rescue_unique" UNIQUE (dog_id, rescue_id),
  CONSTRAINT "alerts_pkey" PRIMARY KEY (id),
  CONSTRAINT "alerts_status_check" CHECK ((status = ANY (ARRAY['sent'::text, 'opened'::text, 'responded'::text, 'declined'::text])))
);

ALTER TABLE "public"."alerts"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."dogs" (
  "id"                 uuid                     NOT NULL DEFAULT extensions.uuid_generate_v4(),
  "shelter_id"         uuid                     NOT NULL,
  "name"               text,
  "breed"              text,
  "mix"                boolean                  DEFAULT false,
  "age_years"          numeric,
  "weight_lbs"         numeric,
  "sex"                text,
  "color"              text[],
  "status"             text                     NOT NULL DEFAULT 'available'::text,
  "intake_date"        date                     DEFAULT CURRENT_DATE,
  "notes"              text,
  "photo_url"          text,
  "created_at"         timestamp with time zone DEFAULT now(),
  "description"        text,
  "parvo"              boolean                  DEFAULT false,
  "tripod"             boolean                  DEFAULT false,
  "blind"              boolean                  DEFAULT false,
  "other_issues"       boolean                  DEFAULT false,
  "other_issues_notes" text,
  "state"              text,
  "euthanasia_date"    timestamp with time zone,
  "dogsrun_id"         text                     DEFAULT ('DR-'::text || lpad((nextval('public.dogsrun_id_seq'::regclass))::text, 5, '0'::text)),
  CONSTRAINT "dogs_dogsrun_id_key" UNIQUE (dogsrun_id),
  CONSTRAINT "dogs_pkey" PRIMARY KEY (id),
  CONSTRAINT "dogs_sex_check" CHECK ((sex = ANY (ARRAY['male'::text, 'female'::text, 'unknown'::text]))),
  CONSTRAINT "dogs_status_check" CHECK ((status = ANY (ARRAY['available'::text, 'pending'::text, 'adopted'::text, 'deceased'::text, 'transferred'::text, 'urgent'::text])))
);

ALTER TABLE "public"."dogs"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."organizations" (
  "id"              uuid                     NOT NULL DEFAULT extensions.uuid_generate_v4(),
  "name"            text                     NOT NULL,
  "type"            text                     NOT NULL,
  "email"           text                     NOT NULL,
  "phone"           text,
  "address"         text,
  "city"            text,
  "state"           text,
  "zip"             text,
  "is_approved"     boolean                  DEFAULT false,
  "created_at"      timestamp with time zone DEFAULT now(),
  "is_active"       boolean                  DEFAULT true,
  "approval_status" text                     NOT NULL DEFAULT 'pending'::text,
  "tax_doc_url"     text,
  "is_test"         boolean                  NOT NULL DEFAULT false,
  CONSTRAINT "organizations_pkey" PRIMARY KEY (id),
  CONSTRAINT "organizations_type_check" CHECK ((type = ANY (ARRAY['shelter'::text, 'rescue'::text])))
);

ALTER TABLE "public"."organizations"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."rescue_criteria" (
  "id"             uuid                     NOT NULL DEFAULT extensions.uuid_generate_v4(),
  "rescue_id"      uuid                     NOT NULL,
  "breeds"         text[],
  "max_age_years"  numeric,
  "max_weight_lbs" numeric,
  "sex_preference" text,
  "accepts_mixes"  boolean                  DEFAULT true,
  "states_served"  text[],
  "is_active"      boolean                  DEFAULT true,
  "created_at"     timestamp with time zone DEFAULT now(),
  "accepts_parvo"  boolean                  DEFAULT false,
  "accepts_tripod" boolean                  DEFAULT false,
  "accepts_blind"  boolean                  DEFAULT false,
  "accepts_other"  boolean                  DEFAULT false,
  "colors"         text[],
  "age_ranges"     text[],
  "size_classes"   text[],
  CONSTRAINT "rescue_criteria_pkey" PRIMARY KEY (id),
  CONSTRAINT "rescue_criteria_rescue_id_key" UNIQUE (rescue_id),
  CONSTRAINT "rescue_criteria_sex_preference_check" CHECK ((sex_preference = ANY (ARRAY['male'::text, 'female'::text, 'any'::text])))
);

ALTER TABLE "public"."rescue_criteria"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
  RETURNS event_trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog'
  AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

ALTER TABLE "public"."alerts"
  ADD CONSTRAINT "alerts_dog_id_fkey" FOREIGN KEY (dog_id) REFERENCES public.dogs(id) ON DELETE CASCADE;

ALTER TABLE "public"."alerts"
  ADD CONSTRAINT "alerts_rescue_id_fkey" FOREIGN KEY (rescue_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."dogs"
  ADD CONSTRAINT "dogs_shelter_id_fkey" FOREIGN KEY (shelter_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."alerts"
  ADD CONSTRAINT "alerts_criteria_id_fkey" FOREIGN KEY (criteria_id) REFERENCES public.rescue_criteria(id);

ALTER TABLE "public"."rescue_criteria"
  ADD CONSTRAINT "rescue_criteria_rescue_id_fkey" FOREIGN KEY (rescue_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

CREATE POLICY "Admins can read admins table" ON "public"."admins"
  FOR SELECT
  TO PUBLIC
  USING ((email = (auth.jwt() ->> 'email'::text)));

CREATE POLICY "Rescues can view their own alerts" ON "public"."alerts"
  FOR SELECT
  TO PUBLIC
  USING ((rescue_id IN ( SELECT organizations.id
   FROM public.organizations
  WHERE (organizations.email = (auth.jwt() ->> 'email'::text)))));

CREATE POLICY "Rescues see available dogs" ON "public"."dogs"
  FOR SELECT
  TO PUBLIC
  USING ((status = 'available'::text));

CREATE POLICY "Shelters insert own dogs" ON "public"."dogs"
  FOR INSERT
  TO PUBLIC
  WITH CHECK ((shelter_id IN ( SELECT organizations.id
   FROM public.organizations
  WHERE (organizations.email = (auth.jwt() ->> 'email'::text)))));

CREATE POLICY "Shelters see own dogs" ON "public"."dogs"
  FOR SELECT
  TO PUBLIC
  USING ((shelter_id IN ( SELECT organizations.id
   FROM public.organizations
  WHERE (organizations.email = (auth.jwt() ->> 'email'::text)))));

CREATE POLICY "Orgs can update themselves" ON "public"."organizations"
  FOR UPDATE
  TO PUBLIC
  USING ((email = (auth.jwt() ->> 'email'::text)));

CREATE POLICY "Orgs see themselves" ON "public"."organizations"
  FOR SELECT
  TO PUBLIC
  USING ((email = (auth.jwt() ->> 'email'::text)));

CREATE POLICY "Rescues manage own criteria" ON "public"."rescue_criteria"
  FOR ALL
  TO PUBLIC
  USING ((rescue_id IN ( SELECT organizations.id
   FROM public.organizations
  WHERE (organizations.email = (auth.jwt() ->> 'email'::text)))));

CREATE POLICY "Allow authenticated uploads" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((bucket_id = 'dog-photos'::text));

CREATE POLICY "Users can upload their own tax docs" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'tax-docs'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE EVENT TRIGGER "ensure_rls"
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION "public"."rls_auto_enable"();

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."dogsrun_id_seq" TO "anon", "authenticated";

REVOKE ALL ON SEQUENCE "public"."dogsrun_id_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."dogsrun_id_seq" TO "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."dogsrun_id_seq" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."admins" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."admins" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."admins" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."admins" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."alerts" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."alerts" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."alerts" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."alerts" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."dogs" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."dogs" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."dogs" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."dogs" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."organizations" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."organizations" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."organizations" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."organizations" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rescue_criteria" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."rescue_criteria" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rescue_criteria" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rescue_criteria" TO "service_role";

