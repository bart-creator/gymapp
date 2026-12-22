CREATE TABLE `body_weights` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`person_id` text NOT NULL,
	`measured_at` integer NOT NULL,
	`grams` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cycles` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`number` integer NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer
);
--> statement-breakpoint
CREATE TABLE `exercise_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`exercise_id` text NOT NULL,
	`person_id` text NOT NULL,
	`text` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`slug` text,
	`name` text NOT NULL,
	`load_type` text NOT NULL,
	`step_g` integer,
	`bar_g` integer NOT NULL,
	`measure` text NOT NULL,
	`media_uri` text,
	`animation_note` text
);
--> statement-breakpoint
CREATE TABLE `people` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`slug` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plan_items` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`day` integer NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`label` text NOT NULL,
	`warmup_sets` integer NOT NULL,
	`warmup_reps` integer,
	`min_sets` integer NOT NULL,
	`max_sets` integer NOT NULL,
	`reps_min` integer NOT NULL,
	`reps_max` integer NOT NULL,
	`per_side` integer NOT NULL,
	`rest_min_s` integer,
	`rest_max_s` integer NOT NULL,
	`check_only` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `set_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`workout_item_id` text NOT NULL,
	`person_id` text NOT NULL,
	`kind` text NOT NULL,
	`set_index` integer NOT NULL,
	`load_g` integer,
	`reps` integer,
	`seconds` integer,
	`difficulty` text,
	`completed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_items` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`workout_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`label` text NOT NULL,
	`warmup_sets` integer NOT NULL,
	`warmup_reps` integer,
	`min_sets` integer NOT NULL,
	`max_sets` integer NOT NULL,
	`reps_min` integer NOT NULL,
	`reps_max` integer NOT NULL,
	`per_side` integer NOT NULL,
	`rest_min_s` integer,
	`rest_max_s` integer NOT NULL,
	`check_only` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_participants` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`workout_id` text NOT NULL,
	`person_id` text NOT NULL,
	`week` integer NOT NULL,
	`finished_at` integer,
	`counted` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workouts` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text,
	`client_updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`cycle_id` text NOT NULL,
	`day` integer NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`state_json` text
);
