-- Première migration : tout le modèle de la phase C (docs/03-modele-donnees.md).
-- Générée par Drizzle Kit depuis packages/db/src/schema, puis complétée à la main, au début
-- (extensions) et à la fin (« Écrit à la main »), par ce que Drizzle ne sait pas exprimer.
-- Une fois fusionnée, elle ne se modifie plus : tout changement est une nouvelle migration.
CREATE EXTENSION IF NOT EXISTS citext;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE TABLE "basket_items" (
	"user_id" uuid NOT NULL,
	"equipment_id" uuid NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "basket_items_user_id_equipment_id_pk" PRIMARY KEY("user_id","equipment_id")
);
--> statement-breakpoint
CREATE TABLE "email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"recipient" text NOT NULL,
	"template" text NOT NULL,
	"content" jsonb NOT NULL,
	"status" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"user_id" uuid NOT NULL,
	"notification_type" text NOT NULL,
	"in_app" boolean NOT NULL,
	"by_email" boolean NOT NULL,
	CONSTRAINT "notification_preferences_user_id_notification_type_pk" PRIMARY KEY("user_id","notification_type")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"notification_type" text NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"code" text PRIMARY KEY NOT NULL,
	"description" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ppe_qualifications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"granted_on" date NOT NULL,
	"valid_until" date,
	"granted_by" uuid,
	"revoked_on" date,
	CONSTRAINT "ppe_qualifications_validity_check" CHECK ("ppe_qualifications"."valid_until" >= "ppe_qualifications"."granted_on")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" uuid NOT NULL,
	"permission_code" text NOT NULL,
	CONSTRAINT "role_permissions_role_id_permission_code_pk" PRIMARY KEY("role_id","permission_code")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "saved_views" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"filters" jsonb NOT NULL,
	"is_shared" boolean DEFAULT false NOT NULL,
	CONSTRAINT "saved_views_user_name_key" UNIQUE("user_id","name")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	CONSTRAINT "user_roles_user_id_role_id_pk" PRIMARY KEY("user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"email" "citext" NOT NULL,
	"display_name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"invited_at" timestamp with time zone,
	"invited_by" uuid,
	"activated_at" timestamp with time zone,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "inspection_template_items" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"template_id" uuid NOT NULL,
	"sort_order" integer NOT NULL,
	"label" text NOT NULL,
	"help" text,
	"component_type_id" uuid,
	CONSTRAINT "inspection_template_items_order_key" UNIQUE("template_id","sort_order")
);
--> statement-breakpoint
CREATE TABLE "inspection_templates" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"period_months" integer NOT NULL,
	"source_label" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"replaces_template_id" uuid,
	CONSTRAINT "inspection_templates_name_version_key" UNIQUE("name","version"),
	CONSTRAINT "inspection_templates_period_check" CHECK ("inspection_templates"."period_months" > 0),
	CONSTRAINT "inspection_templates_version_check" CHECK ("inspection_templates"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "lifespan_rules" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"source" text NOT NULL,
	"source_label" text NOT NULL,
	"scope" text NOT NULL,
	"model_id" uuid,
	"manufacturer_id" uuid,
	"type_id" uuid,
	"category_id" uuid,
	"is_unlimited" boolean DEFAULT false NOT NULL,
	"from_manufacture_months" integer,
	"storage_months" integer,
	"from_first_use_months" integer,
	"valid_from" date NOT NULL,
	"valid_until" date,
	CONSTRAINT "lifespan_rules_source_check" CHECK ("lifespan_rules"."source" in ('standard', 'manufacturer')),
	CONSTRAINT "lifespan_rules_scope_check" CHECK (case "lifespan_rules"."scope"
        when 'model' then "lifespan_rules"."model_id" is not null and num_nonnulls("lifespan_rules"."manufacturer_id", "lifespan_rules"."type_id", "lifespan_rules"."category_id") = 0
        when 'manufacturer_type' then "lifespan_rules"."manufacturer_id" is not null and "lifespan_rules"."type_id" is not null and num_nonnulls("lifespan_rules"."model_id", "lifespan_rules"."category_id") = 0
        when 'type' then "lifespan_rules"."type_id" is not null and num_nonnulls("lifespan_rules"."model_id", "lifespan_rules"."manufacturer_id", "lifespan_rules"."category_id") = 0
        when 'category' then "lifespan_rules"."category_id" is not null and num_nonnulls("lifespan_rules"."model_id", "lifespan_rules"."manufacturer_id", "lifespan_rules"."type_id") = 0
        else false end),
	CONSTRAINT "lifespan_rules_durations_check" CHECK ("lifespan_rules"."is_unlimited" = (num_nonnulls("lifespan_rules"."from_manufacture_months", "lifespan_rules"."storage_months", "lifespan_rules"."from_first_use_months") = 0) and "lifespan_rules"."from_manufacture_months" > 0 and "lifespan_rules"."storage_months" > 0 and "lifespan_rules"."from_first_use_months" > 0),
	CONSTRAINT "lifespan_rules_validity_check" CHECK ("lifespan_rules"."valid_until" >= "lifespan_rules"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "model_components" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"set_model_id" uuid NOT NULL,
	"component_type_id" uuid NOT NULL,
	"default_component_model_id" uuid,
	"quantity" integer NOT NULL,
	CONSTRAINT "model_components_quantity_check" CHECK ("model_components"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"manufacturer_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"subtype_id" uuid,
	"reference" text NOT NULL,
	"name" text NOT NULL,
	"materials" text,
	"characteristics" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"loan_mode" text,
	"replacement_price_cents" integer,
	"manufacturer_url" text,
	"outing_margin_days" integer,
	"archived_at" timestamp with time zone,
	CONSTRAINT "models_manufacturer_reference_key" UNIQUE("manufacturer_id","reference"),
	CONSTRAINT "models_id_manufacturer_key" UNIQUE("id","manufacturer_id"),
	CONSTRAINT "models_loan_mode_check" CHECK ("models"."loan_mode" in ('not_loanable', 'official_outing', 'personal_allowed')),
	CONSTRAINT "models_replacement_price_check" CHECK ("models"."replacement_price_cents" >= 0),
	CONSTRAINT "models_outing_margin_check" CHECK ("models"."outing_margin_days" between 0 and 365)
);
--> statement-breakpoint
CREATE TABLE "equipment" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"internal_code" text NOT NULL,
	"internal_name" text,
	"model_id" uuid NOT NULL,
	"manufacturer_id" uuid NOT NULL,
	"parent_equipment_id" uuid,
	"serial_number" text,
	"serial_missing_reason" text,
	"lot_number" text,
	"manufactured_on" date,
	"manufactured_on_precision" text,
	"purchased_on" date,
	"first_use_status" text NOT NULL,
	"first_used_on" date,
	"first_used_on_precision" text,
	"length_m" numeric(5, 1),
	"site_id" uuid,
	"location_id" uuid,
	"color_code_id" uuid,
	"physical_condition" text NOT NULL,
	"safety_status" text NOT NULL,
	"availability" text NOT NULL,
	"is_loanable" boolean NOT NULL,
	"loan_mode" text,
	"end_of_life_state" text NOT NULL,
	"end_of_life_on" date,
	"end_of_life_rule_id" uuid,
	"next_inspection_due_on" date,
	"custom_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"purchase_line_id" uuid,
	"purchase_price_cents" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "equipment_internal_code_unique" UNIQUE("internal_code"),
	CONSTRAINT "equipment_location_needs_site_check" CHECK ("equipment"."location_id" is null or "equipment"."site_id" is not null),
	CONSTRAINT "equipment_serial_reason_check" CHECK (("equipment"."serial_number" is null) = ("equipment"."serial_missing_reason" is not null)),
	CONSTRAINT "equipment_serial_reason_values_check" CHECK ("equipment"."serial_missing_reason" in ('not_provided', 'illegible', 'to_enter')),
	CONSTRAINT "equipment_internal_name_check" CHECK (char_length("equipment"."internal_name") between 1 and 80),
	CONSTRAINT "equipment_not_own_parent_check" CHECK ("equipment"."parent_equipment_id" <> "equipment"."id"),
	CONSTRAINT "equipment_manufactured_precision_check" CHECK ("equipment"."manufactured_on_precision" in ('day', 'month', 'year')),
	CONSTRAINT "equipment_first_used_precision_check" CHECK ("equipment"."first_used_on_precision" in ('day', 'month', 'year')),
	CONSTRAINT "equipment_first_use_status_check" CHECK ("equipment"."first_use_status" in ('never_used', 'in_service')),
	CONSTRAINT "equipment_never_used_check" CHECK ("equipment"."first_use_status" <> 'never_used' or "equipment"."first_used_on" is null),
	CONSTRAINT "equipment_length_check" CHECK ("equipment"."length_m" > 0),
	CONSTRAINT "equipment_physical_condition_check" CHECK ("equipment"."physical_condition" in ('new', 'good', 'worn', 'damaged', 'unusable')),
	CONSTRAINT "equipment_safety_status_check" CHECK ("equipment"."safety_status" in ('authorized', 'to_inspect', 'immobilized', 'disposed')),
	CONSTRAINT "equipment_availability_check" CHECK ("equipment"."availability" in ('available', 'reserved', 'on_loan', 'in_maintenance', 'missing')),
	CONSTRAINT "equipment_loan_mode_check" CHECK ("equipment"."loan_mode" in ('not_loanable', 'official_outing', 'personal_allowed')),
	CONSTRAINT "equipment_end_of_life_state_check" CHECK ("equipment"."end_of_life_state" in ('known', 'undetermined', 'none')),
	CONSTRAINT "equipment_end_of_life_date_check" CHECK (("equipment"."end_of_life_state" = 'known') = ("equipment"."end_of_life_on" is not null)),
	CONSTRAINT "equipment_purchase_price_check" CHECK ("equipment"."purchase_price_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "physical_identifiers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"equipment_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"printed_at" timestamp with time zone,
	"printed_by" uuid,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" uuid,
	"removed_at" timestamp with time zone,
	"removal_reason" text,
	CONSTRAINT "physical_identifiers_kind_check" CHECK ("physical_identifiers"."kind" in ('qr', 'nfc', 'rfid')),
	CONSTRAINT "physical_identifiers_removal_reason_check" CHECK ("physical_identifiers"."removal_reason" in ('reprinted', 'label_missing')),
	CONSTRAINT "physical_identifiers_removal_check" CHECK (("physical_identifiers"."removed_at" is null) = ("physical_identifiers"."removal_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"fiscal_year" integer NOT NULL,
	"category_id" uuid NOT NULL,
	"planned_cents" integer NOT NULL,
	CONSTRAINT "budgets_year_category_key" UNIQUE("fiscal_year","category_id"),
	CONSTRAINT "budgets_planned_check" CHECK ("budgets"."planned_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"purchase_id" uuid NOT NULL,
	"model_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" integer,
	CONSTRAINT "purchase_lines_quantity_check" CHECK ("purchase_lines"."quantity" > 0),
	CONSTRAINT "purchase_lines_price_check" CHECK ("purchase_lines"."unit_price_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchases" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"supplier_id" uuid,
	"purchased_on" date NOT NULL,
	"invoice_reference" text,
	"total_cents" integer,
	"notes" text,
	CONSTRAINT "purchases_total_check" CHECK ("purchases"."total_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"equipment_id" uuid,
	"model_id" uuid,
	"inspection_id" uuid,
	"anomaly_id" uuid,
	"loan_id" uuid,
	"purchase_id" uuid,
	"ppe_qualification_id" uuid,
	"inspection_item_id" uuid,
	CONSTRAINT "documents_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "documents_kind_check" CHECK ("documents"."kind" in ('photo', 'manual', 'invoice', 'certificate')),
	CONSTRAINT "documents_size_check" CHECK ("documents"."size_bytes" > 0),
	CONSTRAINT "documents_single_owner_check" CHECK (num_nonnulls("documents"."equipment_id", "documents"."model_id", "documents"."inspection_id", "documents"."anomaly_id", "documents"."loan_id", "documents"."purchase_id", "documents"."ppe_qualification_id") = 1),
	CONSTRAINT "documents_item_needs_inspection_check" CHECK ("documents"."inspection_item_id" is null or "documents"."inspection_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"equipment_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_user_id" uuid,
	"reason" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"from_basket" boolean DEFAULT false NOT NULL,
	"loan_id" uuid,
	"inspection_id" uuid,
	"anomaly_id" uuid,
	"disposal_id" uuid,
	"corrects_event_id" uuid,
	CONSTRAINT "events_type_check" CHECK ("events"."event_type" in ('created', 'updated', 'put_into_service', 'inspected', 'anomaly_reported', 'immobilized', 'returned_to_service', 'loaned', 'returned', 'moved', 'component_attached', 'component_detached', 'component_replaced', 'length_changed', 'sent_to_maintenance', 'back_from_maintenance', 'declared_missing', 'found', 'disposal_proposed', 'disposal_approved', 'disposal_cancelled', 'end_of_life_recalculated', 'corrected', 'label_missing', 'anomaly_closed')),
	CONSTRAINT "events_lift_reason_check" CHECK ("events"."event_type" not in ('returned_to_service', 'disposal_cancelled') or "events"."reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "borrower_qualifications" (
	"borrower_id" uuid NOT NULL,
	"qualification_type_id" uuid NOT NULL,
	"declared_on" date NOT NULL,
	CONSTRAINT "borrower_qualifications_borrower_id_qualification_type_id_pk" PRIMARY KEY("borrower_id","qualification_type_id")
);
--> statement-breakpoint
CREATE TABLE "borrowers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"first_name" text,
	"last_name" text,
	"kind" text NOT NULL,
	"email" text,
	"licence_number" text,
	"email_informed_on" date,
	"user_id" uuid,
	"adult_confirmed_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"anonymized_at" timestamp with time zone,
	CONSTRAINT "borrowers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "borrowers_kind_check" CHECK ("borrowers"."kind" in ('member', 'instructor')),
	CONSTRAINT "borrowers_name_check" CHECK ("borrowers"."anonymized_at" is not null or num_nonnulls("borrowers"."first_name", "borrowers"."last_name") = 2)
);
--> statement-breakpoint
CREATE TABLE "licences" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"borrower_id" uuid NOT NULL,
	"fiscal_year" integer NOT NULL,
	"paid_on" date NOT NULL,
	"recorded_by" uuid NOT NULL,
	CONSTRAINT "licences_borrower_year_key" UNIQUE("borrower_id","fiscal_year")
);
--> statement-breakpoint
CREATE TABLE "loan_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"loan_id" uuid NOT NULL,
	"equipment_id" uuid NOT NULL,
	"returned_on" date,
	"received_by" uuid,
	"return_condition" text,
	CONSTRAINT "loan_lines_condition_check" CHECK ("loan_lines"."return_condition" in ('new', 'good', 'worn', 'damaged', 'unusable')),
	CONSTRAINT "loan_lines_return_check" CHECK (("loan_lines"."returned_on" is null) = ("loan_lines"."received_by" is null))
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"outing_id" uuid,
	"borrower_id" uuid NOT NULL,
	"picked_up_by_name" text,
	"handed_over_by" uuid NOT NULL,
	"loaned_on" date NOT NULL,
	"due_on" date,
	"status" text NOT NULL,
	"reservation_id" uuid,
	"return_site_id" uuid,
	"return_location_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "loans_kind_check" CHECK ("loans"."kind" in ('official_outing', 'personal')),
	CONSTRAINT "loans_status_check" CHECK ("loans"."status" in ('open', 'closed')),
	CONSTRAINT "loans_outing_check" CHECK (("loans"."kind" = 'official_outing') = ("loans"."outing_id" is not null)),
	CONSTRAINT "loans_personal_outing_check" CHECK ("loans"."kind" <> 'personal' or "loans"."reservation_id" is not null),
	CONSTRAINT "loans_due_check" CHECK ("loans"."due_on" >= "loans"."loaned_on"),
	CONSTRAINT "loans_return_location_needs_site_check" CHECK ("loans"."return_location_id" is null or "loans"."return_site_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "outings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"title" text NOT NULL,
	"start_on" date NOT NULL,
	"end_on" date NOT NULL,
	"place" text NOT NULL,
	"leader_borrower_id" uuid NOT NULL,
	"status" text NOT NULL,
	"approval_mode" text,
	"approved_by_name" text,
	"approved_by" uuid,
	"approved_on" date,
	"approval_noted_by" uuid,
	"approval_noted_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outings_dates_check" CHECK ("outings"."end_on" >= "outings"."start_on"),
	CONSTRAINT "outings_status_check" CHECK ("outings"."status" in ('planned', 'approved', 'done')),
	CONSTRAINT "outings_approval_mode_check" CHECK ("outings"."approval_mode" in ('president', 'noted')),
	CONSTRAINT "outings_approved_dated_check" CHECK ("outings"."status" <> 'approved' or "outings"."approved_on" is not null)
);
--> statement-breakpoint
CREATE TABLE "participations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"borrower_id" uuid NOT NULL,
	"fiscal_year" integer NOT NULL,
	"paid_on" date NOT NULL,
	"amount_cents" integer NOT NULL,
	"recorded_by" uuid NOT NULL,
	CONSTRAINT "participations_borrower_year_key" UNIQUE("borrower_id","fiscal_year"),
	CONSTRAINT "participations_amount_check" CHECK ("participations"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "qualification_types" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "qualification_types_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "reservation_allocations" (
	"reservation_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "reservation_allocations_reservation_id_type_id_site_id_pk" PRIMARY KEY("reservation_id","type_id","site_id"),
	CONSTRAINT "reservation_allocations_quantity_check" CHECK ("reservation_allocations"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "reservation_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"reservation_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_user_id" uuid,
	"reason" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "reservation_events_type_check" CHECK ("reservation_events"."event_type" in ('reservation_requested', 'reservation_approved', 'reservation_refused', 'reservation_expired', 'reservation_cancelled'))
);
--> statement-breakpoint
CREATE TABLE "reservation_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"reservation_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"accepted_quantity" integer,
	"missing_quantity" integer,
	CONSTRAINT "reservation_lines_type_key" UNIQUE("reservation_id","type_id"),
	CONSTRAINT "reservation_lines_quantity_check" CHECK ("reservation_lines"."quantity" > 0),
	CONSTRAINT "reservation_lines_accepted_check" CHECK ("reservation_lines"."accepted_quantity" between 0 and "reservation_lines"."quantity"),
	CONSTRAINT "reservation_lines_missing_check" CHECK ("reservation_lines"."missing_quantity" between 0 and "reservation_lines"."quantity")
);
--> statement-breakpoint
CREATE TABLE "reservation_sites" (
	"reservation_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	CONSTRAINT "reservation_sites_reservation_id_site_id_pk" PRIMARY KEY("reservation_id","site_id")
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"outing_id" uuid,
	"borrower_id" uuid,
	"site_id" uuid,
	"start_on" date NOT NULL,
	"end_on" date NOT NULL,
	"status" text NOT NULL,
	"outing_place" text,
	"created_by_loan" boolean DEFAULT false NOT NULL,
	"expires_on" date,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"refusal_reason" text,
	"cancelled_by" uuid,
	"cancelled_at" timestamp with time zone,
	"cancellation_reason" text,
	CONSTRAINT "reservations_kind_check" CHECK ("reservations"."kind" in ('official_outing', 'personal')),
	CONSTRAINT "reservations_status_check" CHECK ("reservations"."status" in ('active', 'requested', 'approved', 'refused', 'expired', 'fulfilled', 'cancelled')),
	CONSTRAINT "reservations_subject_check" CHECK (case "reservations"."kind" when 'personal' then "reservations"."borrower_id" is not null and "reservations"."outing_id" is null else "reservations"."outing_id" is not null end),
	CONSTRAINT "reservations_dates_check" CHECK ("reservations"."end_on" >= "reservations"."start_on"),
	CONSTRAINT "reservations_site_check" CHECK ("reservations"."site_id" is not null or ("reservations"."kind" = 'personal' and "reservations"."status" not in ('approved', 'fulfilled'))),
	CONSTRAINT "reservations_refusal_check" CHECK ("reservations"."status" <> 'refused' or "reservations"."refusal_reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "anomalies" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"equipment_id" uuid NOT NULL,
	"reported_by" uuid NOT NULL,
	"reported_on" date NOT NULL,
	"description" text NOT NULL,
	"severity" text,
	"nature" text,
	"declared_condition" text,
	"declared_by" uuid,
	"is_immobilizing" boolean NOT NULL,
	"loan_line_id" uuid,
	"status" text NOT NULL,
	"decision" text,
	"decided_by" uuid,
	"decided_on" date,
	"decision_note" text,
	"decided_condition" text,
	CONSTRAINT "anomalies_severity_check" CHECK ("anomalies"."severity" in ('minor', 'major', 'critical')),
	CONSTRAINT "anomalies_nature_check" CHECK ("anomalies"."nature" in ('damage', 'event', 'other')),
	CONSTRAINT "anomalies_status_check" CHECK ("anomalies"."status" in ('open', 'decided')),
	CONSTRAINT "anomalies_decision_check" CHECK ("anomalies"."decision" in ('returned_to_service', 'component_replaced', 'sent_to_maintenance', 'disposal_proposed', 'closed_in_service')),
	CONSTRAINT "anomalies_declared_condition_check" CHECK ("anomalies"."declared_condition" in ('new', 'good', 'worn', 'damaged', 'unusable')),
	CONSTRAINT "anomalies_decided_condition_check" CHECK ("anomalies"."decided_condition" in ('new', 'good', 'worn', 'damaged', 'unusable')),
	CONSTRAINT "anomalies_decided_check" CHECK (num_nonnulls("anomalies"."decision", "anomalies"."decided_by", "anomalies"."decided_on") = case "anomalies"."status" when 'decided' then 3 else 0 end),
	CONSTRAINT "anomalies_damage_condition_check" CHECK ("anomalies"."nature" is distinct from 'damage' or ("anomalies"."declared_condition" is not null and "anomalies"."declared_condition" in ('worn', 'damaged', 'unusable')))
);
--> statement-breakpoint
CREATE TABLE "disposals" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"equipment_id" uuid NOT NULL,
	"anomaly_id" uuid,
	"proposed_by" uuid NOT NULL,
	"proposed_on" date NOT NULL,
	"reason" text NOT NULL,
	"status" text NOT NULL,
	"approved_by" uuid,
	"approved_on" date,
	"previous_safety_status" text,
	"refused_by" uuid,
	"refused_on" date,
	"refusal_reason" text,
	"cancelled_by" uuid,
	"cancelled_on" date,
	"cancellation_reason" text,
	CONSTRAINT "disposals_status_check" CHECK ("disposals"."status" in ('proposed', 'approved', 'refused', 'cancelled')),
	CONSTRAINT "disposals_previous_status_check" CHECK ("disposals"."previous_safety_status" in ('authorized', 'to_inspect', 'immobilized', 'disposed')),
	CONSTRAINT "disposals_outcome_check" CHECK (case "disposals"."status"
        when 'approved' then num_nonnulls("disposals"."approved_by", "disposals"."approved_on") = 2
        when 'refused' then num_nonnulls("disposals"."refused_by", "disposals"."refused_on", "disposals"."refusal_reason") = 3
        when 'cancelled' then num_nonnulls("disposals"."cancelled_by", "disposals"."cancelled_on", "disposals"."cancellation_reason") = 3
        else true end)
);
--> statement-breakpoint
CREATE TABLE "inspection_results" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"inspection_id" uuid NOT NULL,
	"template_item_id" uuid NOT NULL,
	"component_equipment_id" uuid,
	"result" text NOT NULL,
	"comment" text,
	"is_bulk_compliant" boolean DEFAULT false NOT NULL,
	CONSTRAINT "inspection_results_item_key" UNIQUE NULLS NOT DISTINCT("inspection_id","template_item_id","component_equipment_id"),
	CONSTRAINT "inspection_results_result_check" CHECK ("inspection_results"."result" in ('compliant', 'watch', 'non_compliant'))
);
--> statement-breakpoint
CREATE TABLE "inspections" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"equipment_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"inspector_id" uuid NOT NULL,
	"inspected_on" date NOT NULL,
	"result" text NOT NULL,
	"physical_condition" text NOT NULL,
	"notes" text,
	"next_due_on" date,
	"anomaly_id" uuid,
	CONSTRAINT "inspections_kind_check" CHECK ("inspections"."kind" in ('periodic', 'commissioning', 'after_anomaly', 'after_repair')),
	CONSTRAINT "inspections_result_check" CHECK ("inspections"."result" in ('compliant', 'non_compliant')),
	CONSTRAINT "inspections_condition_check" CHECK ("inspections"."physical_condition" in ('new', 'good', 'worn', 'damaged', 'unusable'))
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "club_settings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"club_name" text NOT NULL,
	"fiscal_year_start_month" smallint DEFAULT 10 NOT NULL,
	"participation_amount_cents" integer,
	"obsolescence_n1_months" smallint DEFAULT 12 NOT NULL,
	"obsolescence_n2_months" smallint DEFAULT 24 NOT NULL,
	"long_loan_days" integer,
	"inspection_soon_days" integer DEFAULT 30 NOT NULL,
	"reminder_days_before_due" integer DEFAULT 2 NOT NULL,
	"near_end_of_life_days" integer DEFAULT 15 NOT NULL,
	"scan_required" boolean DEFAULT false NOT NULL,
	"borrower_retention_years" smallint DEFAULT 3 NOT NULL,
	"outing_margin_days" integer DEFAULT 0 NOT NULL,
	"reservation_request_expiry_days" integer DEFAULT 7 NOT NULL,
	CONSTRAINT "club_settings_month_check" CHECK ("club_settings"."fiscal_year_start_month" between 1 and 12),
	CONSTRAINT "club_settings_positive_check" CHECK ("club_settings"."participation_amount_cents" >= 0 and "club_settings"."obsolescence_n1_months" > 0 and "club_settings"."obsolescence_n2_months" > 0 and "club_settings"."long_loan_days" > 0 and "club_settings"."inspection_soon_days" >= 0 and "club_settings"."reminder_days_before_due" >= 0 and "club_settings"."near_end_of_life_days" >= 0 and "club_settings"."borrower_retention_years" > 0 and "club_settings"."outing_margin_days" >= 0 and "club_settings"."reservation_request_expiry_days" >= 0)
);
--> statement-breakpoint
CREATE TABLE "color_codes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"meaning" text,
	"archived_at" timestamp with time zone,
	CONSTRAINT "color_codes_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "custom_field_definitions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"type_id" uuid,
	"target" text NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"data_type" text NOT NULL,
	"unit" text,
	"options" jsonb,
	"is_required" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "custom_field_definitions_key" UNIQUE NULLS NOT DISTINCT("type_id","target","key"),
	CONSTRAINT "custom_field_definitions_target_check" CHECK ("custom_field_definitions"."target" in ('model', 'equipment'))
);
--> statement-breakpoint
CREATE TABLE "equipment_subtypes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"type_id" uuid NOT NULL,
	"name" text NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "equipment_subtypes_type_name_key" UNIQUE("type_id","name"),
	CONSTRAINT "equipment_subtypes_id_type_key" UNIQUE("id","type_id")
);
--> statement-breakpoint
CREATE TABLE "equipment_types" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"category_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"is_ppe" boolean NOT NULL,
	"unit" text NOT NULL,
	"loan_mode" text,
	"tracks_length" boolean DEFAULT false NOT NULL,
	"inspection_template_id" uuid,
	"archived_at" timestamp with time zone,
	CONSTRAINT "equipment_types_code_unique" UNIQUE("code"),
	CONSTRAINT "equipment_types_category_name_key" UNIQUE("category_id","name"),
	CONSTRAINT "equipment_types_code_check" CHECK ("equipment_types"."code" ~ '^[A-Z]{3}$'),
	CONSTRAINT "equipment_types_unit_check" CHECK ("equipment_types"."unit" in ('piece', 'pair', 'set')),
	CONSTRAINT "equipment_types_loan_mode_check" CHECK ("equipment_types"."loan_mode" in ('not_loanable', 'official_outing', 'personal_allowed'))
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"site_id" uuid NOT NULL,
	"parent_location_id" uuid,
	"code" text,
	"name" text NOT NULL,
	"color" text,
	"archived_at" timestamp with time zone,
	CONSTRAINT "locations_site_code_key" UNIQUE("site_id","code"),
	CONSTRAINT "locations_id_site_key" UNIQUE("id","site_id"),
	CONSTRAINT "locations_parent_check" CHECK ("locations"."parent_location_id" <> "locations"."id"),
	CONSTRAINT "locations_color_check" CHECK ("locations"."color" in ('ocre', 'moutarde', 'mousse', 'sarcelle', 'ardoise', 'lavande', 'prune', 'framboise', 'vieux-rose', 'indigo'))
);
--> statement-breakpoint
CREATE TABLE "manufacturers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"country" text,
	"website" text,
	"archived_at" timestamp with time zone,
	CONSTRAINT "manufacturers_name_unique" UNIQUE("name"),
	CONSTRAINT "manufacturers_country_check" CHECK ("manufacturers"."country" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"access_slots" text,
	"color" text,
	"lends_equipment" boolean DEFAULT false NOT NULL,
	"sort_order" integer NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "sites_name_unique" UNIQUE("name"),
	CONSTRAINT "sites_color_check" CHECK ("sites"."color" in ('ocre', 'moutarde', 'mousse', 'sarcelle', 'ardoise', 'lavande', 'prune', 'framboise', 'vieux-rose', 'indigo'))
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"website" text,
	"notes" text,
	"archived_at" timestamp with time zone,
	CONSTRAINT "suppliers_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "basket_items" ADD CONSTRAINT "basket_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "basket_items" ADD CONSTRAINT "basket_items_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppe_qualifications" ADD CONSTRAINT "ppe_qualifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppe_qualifications" ADD CONSTRAINT "ppe_qualifications_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_code_permissions_code_fk" FOREIGN KEY ("permission_code") REFERENCES "public"."permissions"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_views" ADD CONSTRAINT "saved_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_template_items" ADD CONSTRAINT "inspection_template_items_template_id_inspection_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."inspection_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_template_items" ADD CONSTRAINT "inspection_template_items_component_type_id_equipment_types_id_fk" FOREIGN KEY ("component_type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_templates" ADD CONSTRAINT "inspection_templates_replaces_template_id_inspection_templates_id_fk" FOREIGN KEY ("replaces_template_id") REFERENCES "public"."inspection_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifespan_rules" ADD CONSTRAINT "lifespan_rules_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifespan_rules" ADD CONSTRAINT "lifespan_rules_manufacturer_id_manufacturers_id_fk" FOREIGN KEY ("manufacturer_id") REFERENCES "public"."manufacturers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifespan_rules" ADD CONSTRAINT "lifespan_rules_type_id_equipment_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifespan_rules" ADD CONSTRAINT "lifespan_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_components" ADD CONSTRAINT "model_components_set_model_id_models_id_fk" FOREIGN KEY ("set_model_id") REFERENCES "public"."models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_components" ADD CONSTRAINT "model_components_component_type_id_equipment_types_id_fk" FOREIGN KEY ("component_type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_components" ADD CONSTRAINT "model_components_default_component_model_id_models_id_fk" FOREIGN KEY ("default_component_model_id") REFERENCES "public"."models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_manufacturer_id_manufacturers_id_fk" FOREIGN KEY ("manufacturer_id") REFERENCES "public"."manufacturers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_type_id_equipment_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_subtype_of_type_fk" FOREIGN KEY ("subtype_id","type_id") REFERENCES "public"."equipment_subtypes"("id","type_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_parent_equipment_id_equipment_id_fk" FOREIGN KEY ("parent_equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_color_code_id_color_codes_id_fk" FOREIGN KEY ("color_code_id") REFERENCES "public"."color_codes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_end_of_life_rule_id_lifespan_rules_id_fk" FOREIGN KEY ("end_of_life_rule_id") REFERENCES "public"."lifespan_rules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_purchase_line_id_purchase_lines_id_fk" FOREIGN KEY ("purchase_line_id") REFERENCES "public"."purchase_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_model_manufacturer_fk" FOREIGN KEY ("model_id","manufacturer_id") REFERENCES "public"."models"("id","manufacturer_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_location_of_site_fk" FOREIGN KEY ("location_id","site_id") REFERENCES "public"."locations"("id","site_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_identifiers" ADD CONSTRAINT "physical_identifiers_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_identifiers" ADD CONSTRAINT "physical_identifiers_printed_by_users_id_fk" FOREIGN KEY ("printed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_identifiers" ADD CONSTRAINT "physical_identifiers_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_anomaly_id_anomalies_id_fk" FOREIGN KEY ("anomaly_id") REFERENCES "public"."anomalies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_ppe_qualification_id_ppe_qualifications_id_fk" FOREIGN KEY ("ppe_qualification_id") REFERENCES "public"."ppe_qualifications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_inspection_item_id_inspection_template_items_id_fk" FOREIGN KEY ("inspection_item_id") REFERENCES "public"."inspection_template_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_anomaly_id_anomalies_id_fk" FOREIGN KEY ("anomaly_id") REFERENCES "public"."anomalies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_disposal_id_disposals_id_fk" FOREIGN KEY ("disposal_id") REFERENCES "public"."disposals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_corrects_event_id_events_id_fk" FOREIGN KEY ("corrects_event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrower_qualifications" ADD CONSTRAINT "borrower_qualifications_borrower_id_borrowers_id_fk" FOREIGN KEY ("borrower_id") REFERENCES "public"."borrowers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrower_qualifications" ADD CONSTRAINT "borrower_qualifications_qualification_type_id_qualification_types_id_fk" FOREIGN KEY ("qualification_type_id") REFERENCES "public"."qualification_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowers" ADD CONSTRAINT "borrowers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "licences" ADD CONSTRAINT "licences_borrower_id_borrowers_id_fk" FOREIGN KEY ("borrower_id") REFERENCES "public"."borrowers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "licences" ADD CONSTRAINT "licences_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_lines" ADD CONSTRAINT "loan_lines_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_lines" ADD CONSTRAINT "loan_lines_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_lines" ADD CONSTRAINT "loan_lines_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_outing_id_outings_id_fk" FOREIGN KEY ("outing_id") REFERENCES "public"."outings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_borrower_id_borrowers_id_fk" FOREIGN KEY ("borrower_id") REFERENCES "public"."borrowers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_handed_over_by_users_id_fk" FOREIGN KEY ("handed_over_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_return_site_id_sites_id_fk" FOREIGN KEY ("return_site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_return_location_of_site_fk" FOREIGN KEY ("return_location_id","return_site_id") REFERENCES "public"."locations"("id","site_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_leader_borrower_id_borrowers_id_fk" FOREIGN KEY ("leader_borrower_id") REFERENCES "public"."borrowers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_approval_noted_by_users_id_fk" FOREIGN KEY ("approval_noted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_borrower_id_borrowers_id_fk" FOREIGN KEY ("borrower_id") REFERENCES "public"."borrowers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_allocations" ADD CONSTRAINT "reservation_allocations_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_allocations" ADD CONSTRAINT "reservation_allocations_type_id_equipment_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_allocations" ADD CONSTRAINT "reservation_allocations_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_events" ADD CONSTRAINT "reservation_events_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_events" ADD CONSTRAINT "reservation_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_lines" ADD CONSTRAINT "reservation_lines_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_lines" ADD CONSTRAINT "reservation_lines_type_id_equipment_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_sites" ADD CONSTRAINT "reservation_sites_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_sites" ADD CONSTRAINT "reservation_sites_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_outing_id_outings_id_fk" FOREIGN KEY ("outing_id") REFERENCES "public"."outings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_borrower_id_borrowers_id_fk" FOREIGN KEY ("borrower_id") REFERENCES "public"."borrowers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_declared_by_users_id_fk" FOREIGN KEY ("declared_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_loan_line_id_loan_lines_id_fk" FOREIGN KEY ("loan_line_id") REFERENCES "public"."loan_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_anomaly_id_anomalies_id_fk" FOREIGN KEY ("anomaly_id") REFERENCES "public"."anomalies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_refused_by_users_id_fk" FOREIGN KEY ("refused_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disposals" ADD CONSTRAINT "disposals_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_results" ADD CONSTRAINT "inspection_results_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_results" ADD CONSTRAINT "inspection_results_template_item_id_inspection_template_items_id_fk" FOREIGN KEY ("template_item_id") REFERENCES "public"."inspection_template_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_results" ADD CONSTRAINT "inspection_results_component_equipment_id_equipment_id_fk" FOREIGN KEY ("component_equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_template_id_inspection_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."inspection_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_inspector_id_users_id_fk" FOREIGN KEY ("inspector_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_anomaly_id_anomalies_id_fk" FOREIGN KEY ("anomaly_id") REFERENCES "public"."anomalies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_type_id_equipment_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_subtypes" ADD CONSTRAINT "equipment_subtypes_type_id_equipment_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."equipment_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_types" ADD CONSTRAINT "equipment_types_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_types" ADD CONSTRAINT "equipment_types_inspection_template_id_inspection_templates_id_fk" FOREIGN KEY ("inspection_template_id") REFERENCES "public"."inspection_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_same_site_fk" FOREIGN KEY ("parent_location_id","site_id") REFERENCES "public"."locations"("id","site_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_outbox_unsent_idx" ON "email_outbox" USING btree ("created_at") WHERE "email_outbox"."sent_at" is null;--> statement-breakpoint
CREATE INDEX "notifications_unread_idx" ON "notifications" USING btree ("user_id","created_at" DESC NULLS FIRST) WHERE "notifications"."read_at" is null;--> statement-breakpoint
CREATE INDEX "ppe_qualifications_user_idx" ON "ppe_qualifications" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "equipment_serial_key" ON "equipment" USING btree ("manufacturer_id","serial_number") WHERE "equipment"."serial_number" is not null;--> statement-breakpoint
CREATE INDEX "equipment_model_idx" ON "equipment" USING btree ("model_id");--> statement-breakpoint
CREATE INDEX "equipment_site_availability_idx" ON "equipment" USING btree ("site_id","availability");--> statement-breakpoint
CREATE INDEX "equipment_safety_status_idx" ON "equipment" USING btree ("safety_status");--> statement-breakpoint
CREATE INDEX "equipment_end_of_life_idx" ON "equipment" USING btree ("end_of_life_on");--> statement-breakpoint
CREATE INDEX "equipment_next_inspection_idx" ON "equipment" USING btree ("next_inspection_due_on");--> statement-breakpoint
CREATE INDEX "equipment_parent_idx" ON "equipment" USING btree ("parent_equipment_id");--> statement-breakpoint
CREATE INDEX "equipment_internal_code_trgm_idx" ON "equipment" USING gin ("internal_code" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "equipment_serial_number_trgm_idx" ON "equipment" USING gin ("serial_number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "equipment_internal_name_trgm_idx" ON "equipment" USING gin ("internal_name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "physical_identifiers_active_value_key" ON "physical_identifiers" USING btree ("value") WHERE "physical_identifiers"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "physical_identifiers_active_equipment_kind_key" ON "physical_identifiers" USING btree ("equipment_id","kind") WHERE "physical_identifiers"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "events_equipment_date_idx" ON "events" USING btree ("equipment_id","occurred_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "events_type_date_idx" ON "events" USING btree ("event_type","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "borrowers_licence_number_key" ON "borrowers" USING btree ("licence_number") WHERE "borrowers"."licence_number" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "loan_lines_open_equipment_key" ON "loan_lines" USING btree ("equipment_id") WHERE "loan_lines"."returned_on" is null;--> statement-breakpoint
CREATE INDEX "loan_lines_loan_idx" ON "loan_lines" USING btree ("loan_id");--> statement-breakpoint
CREATE INDEX "loans_borrower_status_idx" ON "loans" USING btree ("borrower_id","status");--> statement-breakpoint
CREATE INDEX "loans_outing_idx" ON "loans" USING btree ("outing_id");--> statement-breakpoint
CREATE INDEX "reservation_events_reservation_idx" ON "reservation_events" USING btree ("reservation_id","occurred_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "reservations_active_site_period_idx" ON "reservations" USING btree ("site_id","start_on","end_on") WHERE "reservations"."status" in ('active', 'requested', 'approved');--> statement-breakpoint
CREATE INDEX "reservations_borrower_idx" ON "reservations" USING btree ("borrower_id");--> statement-breakpoint
CREATE INDEX "reservations_outing_idx" ON "reservations" USING btree ("outing_id");--> statement-breakpoint
CREATE INDEX "anomalies_open_equipment_idx" ON "anomalies" USING btree ("equipment_id") WHERE "anomalies"."status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "disposals_current_equipment_key" ON "disposals" USING btree ("equipment_id") WHERE "disposals"."status" in ('proposed', 'approved');--> statement-breakpoint
CREATE INDEX "inspections_equipment_date_idx" ON "inspections" USING btree ("equipment_id","inspected_on" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "club_settings_single_row" ON "club_settings" USING btree ((true));--> statement-breakpoint
-- ---------------------------------------------------------------------------------------------
-- Écrit à la main
-- ---------------------------------------------------------------------------------------------

-- RM-09 : deux versions d'une règle de même source et de même portée ne se chevauchent pas.
-- Le dernier jour de validité est inclus. Une clé vide compte comme une valeur : sans coalesce,
-- NULL ne serait jamais égal à NULL et la contrainte ne refuserait rien.
ALTER TABLE "lifespan_rules" ADD CONSTRAINT "lifespan_rules_no_overlap" EXCLUDE USING gist (
	"source" WITH =,
	"scope" WITH =,
	(coalesce("model_id", '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
	(coalesce("manufacturer_id", '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
	(coalesce("type_id", '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
	(coalesce("category_id", '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
	(daterange("valid_from", "valid_until", '[]')) WITH &&
);--> statement-breakpoint

-- D-08 : la composition n'a qu'un niveau. Un composant ne se rattache ni à un équipement lui-même
-- rattaché, ni s'il a lui-même des composants. FOR SHARE bloque le parent le temps de la
-- transaction : deux rattachements simultanés ne peuvent pas former deux niveaux.
CREATE FUNCTION "equipment_single_level"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	grand_parent uuid;
BEGIN
	SELECT parent_equipment_id INTO grand_parent
		FROM equipment WHERE id = NEW.parent_equipment_id FOR SHARE;
	IF grand_parent IS NOT NULL THEN
		RAISE EXCEPTION 'Composition sur un seul niveau (D-08) : le parent de % est lui-même un composant', NEW.internal_code
			USING ERRCODE = 'check_violation', CONSTRAINT = 'equipment_single_level';
	END IF;
	IF EXISTS (SELECT 1 FROM equipment WHERE parent_equipment_id = NEW.id) THEN
		RAISE EXCEPTION 'Composition sur un seul niveau (D-08) : % a déjà des composants', NEW.internal_code
			USING ERRCODE = 'check_violation', CONSTRAINT = 'equipment_single_level';
	END IF;
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "equipment_single_level" BEFORE INSERT OR UPDATE OF "parent_equipment_id" ON "equipment"
	FOR EACH ROW WHEN (NEW.parent_equipment_id IS NOT NULL) EXECUTE FUNCTION "equipment_single_level"();--> statement-breakpoint

-- RM-07 : les journaux sont en ajout seul, même pour le propriétaire de la base.
CREATE FUNCTION "refuse_journal_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'Le journal « % » est en ajout seul (RM-07) : % refusé', TG_TABLE_NAME, TG_OP
		USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "events_append_only" BEFORE UPDATE OR DELETE OR TRUNCATE ON "events"
	FOR EACH STATEMENT EXECUTE FUNCTION "refuse_journal_change"();--> statement-breakpoint
CREATE TRIGGER "reservation_events_append_only" BEFORE UPDATE OR DELETE OR TRUNCATE ON "reservation_events"
	FOR EACH STATEMENT EXECUTE FUNCTION "refuse_journal_change"();--> statement-breakpoint

-- [HYPOTHÈSE H235] La date du jour de la vue : celle que l'API donne pour la transaction
-- (« app.today »), la même que celle passée à packages/domain ; sinon, le jour à Paris.
CREATE FUNCTION "app_today"() RETURNS date LANGUAGE sql STABLE AS $$
	SELECT coalesce(
		nullif(current_setting('app.today', true), '')::date,
		(now() AT TIME ZONE 'Europe/Paris')::date
	)
$$;--> statement-breakpoint

-- Statut effectif et verdicts (phase C) : la même règle qu'evaluateVerdict et
-- effectiveSafetyStatus, dans packages/domain/src/verdict.ts. La vue ne calcule aucune date
-- limite : elle compare les dates en cache à la date du jour (D-22).
CREATE VIEW "equipment_effective_status" AS
WITH facts AS (
	SELECT
		e.id,
		e.parent_equipment_id,
		e.availability,
		e.is_loanable AS loan_enabled,
		e.end_of_life_on,
		app_today() AS today,
		-- RM-28 : équipement, puis modèle, puis type ; sans valeur, non empruntable (H136).
		coalesce(e.loan_mode, m.loan_mode, t.loan_mode, 'not_loanable') AS loan_mode,
		-- H119 : un site qui ne prête pas ; un équipement sans site n'est pas bloqué.
		coalesce(s.lends_equipment, true) AS site_lends,
		-- H118 : un type EPI sans liste, qu'aucune liste d'ensemble ne vise comme composant.
		t.is_ppe AND t.inspection_template_id IS NULL AND NOT EXISTS (
			SELECT 1 FROM inspection_template_items i WHERE i.component_type_id = t.id
		) AS checklist_missing,
		-- Le statut enregistré lu avec l'échéance ; l'équipement reste en règle le jour même (H1).
		CASE
			WHEN e.safety_status = 'authorized' AND t.inspection_template_id IS NOT NULL
				AND (e.next_inspection_due_on IS NULL OR e.next_inspection_due_on < app_today())
				THEN 'to_inspect'
			ELSE e.safety_status
		END AS due_status,
		e.end_of_life_state = 'known' AND e.end_of_life_on < app_today() AS end_of_life_passed,
		e.end_of_life_state = 'undetermined' AS end_of_life_unknown
	FROM equipment e
	JOIN models m ON m.id = e.model_id
	JOIN equipment_types t ON t.id = m.type_id
	LEFT JOIN sites s ON s.id = e.site_id
), own AS (
	SELECT f.*,
		f.due_status = 'authorized' AND NOT f.checklist_missing
			AND NOT f.end_of_life_passed AND NOT f.end_of_life_unknown AS own_usable
	FROM facts f
), sets AS (
	-- RM-10 : un composant non utilisable rend l'ensemble non utilisable.
	SELECT parent_equipment_id AS id, bool_or(NOT own_usable) AS component_unusable
	FROM own WHERE parent_equipment_id IS NOT NULL GROUP BY parent_equipment_id
), judged AS (
	SELECT o.*,
		coalesce(c.component_unusable, false) AS component_unusable,
		o.own_usable AND NOT coalesce(c.component_unusable, false) AS usable
	FROM own o LEFT JOIN sets c ON c.id = o.id
), decided AS (
	SELECT j.*,
		j.usable AND j.availability = 'available' AND j.loan_enabled
			AND j.loan_mode <> 'not_loanable' AND j.parent_equipment_id IS NULL AND j.site_lends AS loanable,
		-- RM-33 : une information, jamais une restriction.
		j.usable AND j.end_of_life_on IS NOT NULL AND j.end_of_life_on - j.today
			<= coalesce((SELECT near_end_of_life_days FROM club_settings), 15) AS end_of_life_near,
		-- La raison de « non autorisé », la plus grave d'abord.
		CASE
			WHEN j.due_status IN ('disposed', 'immobilized') THEN NULL
			WHEN j.end_of_life_passed THEN 'end_of_life'
			WHEN j.component_unusable THEN 'component_unusable'
			WHEN j.checklist_missing THEN 'checklist_missing'
			WHEN j.end_of_life_unknown THEN 'end_of_life_unknown'
		END AS not_authorized_reason
	FROM judged j
)
SELECT
	id AS equipment_id,
	CASE WHEN not_authorized_reason IS NOT NULL THEN 'not_authorized' ELSE due_status END AS effective_status,
	not_authorized_reason,
	-- Le titre du bandeau, du plus grave au plus favorable (validé le 27/11).
	CASE
		WHEN due_status IN ('disposed', 'immobilized') THEN due_status
		WHEN end_of_life_passed THEN 'end_of_life'
		WHEN component_unusable THEN 'not_usable'
		WHEN due_status = 'to_inspect' AND NOT checklist_missing THEN 'to_inspect'
		WHEN checklist_missing OR end_of_life_unknown THEN 'to_complete'
		WHEN NOT loanable THEN 'usable'
		WHEN end_of_life_near THEN 'end_of_life_near'
		ELSE 'loanable'
	END AS verdict,
	usable AS is_usable,
	loanable AS is_loanable,
	loan_mode,
	end_of_life_near AS is_end_of_life_near,
	today AS as_of
FROM decided;
