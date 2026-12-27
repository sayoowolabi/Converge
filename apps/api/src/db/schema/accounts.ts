import { sql } from "drizzle-orm";
import { boolean, pgSchema, primaryKey, text, timestamp, uuid, check } from "drizzle-orm/pg-core";
// Enum values come from shared so the API and web app use the same lists
import { appRoles, userStatuses } from "@converge/shared";
// citext is an extension used for case insensitive text columns
import { citext } from "./types";

// The accounts schema is used to store user accounts and their roles.
// 'accounts' is used so as to not clash with Supabase's 'auth' schema
export const accounts = pgSchema("accounts");

// Enums for user status and app roles
export const userStatus = accounts.enum("user_status", userStatuses);
export const appRole = accounts.enum("app_role", appRoles);

// The users table
export const users = accounts.table("users", {
  id: uuid("id").primaryKey(), // copied from Supabase's auth.users table
  email: citext("email").notNull().unique(), // citext so that mary@example.com and Mary@example.com count as the same email
  fullName: text("full_name").notNull(),
  avatarUrl: text("avatar_url"),
  bio: text("bio"),
  status: userStatus("status").notNull().default("active"),
  personalisationEnabled: boolean("personalisation_enabled").notNull().default(true), // a flag for if the recommendations can use a user's activity data
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
},
  (t) => [
    check("deleted_status_matches", sql`(${t.status} = 'deleted') = (${t.deletedAt} IS NOT NULL)`), // ensures that if a user is marked as deleted, the deletedAt timestamp must be set, and vice versa
  ],
);

// The user roles table is a join table between users and app roles, 
// Each user can have multiple roles, and each role can be assigned to multiple users.
export const userRoles = accounts.table(
  "user_roles",
  {
    // restrict, not cascade: users are anonymised rather than deleted, so a hard delete failing here is a safety net
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    role: appRole("role").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] })], // composite primary key to ensure a user can't have the same role twice
);