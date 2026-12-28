import { pgTable, pgEnum, uuid, varchar, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";

export const deviceStatus = pgEnum("device_status", ["pending", "active", "revoked"]);
export const subscriptionStatus = pgEnum("subscription_status", ["trial", "active", "expired", "suspended"]);
export const nodeStatus = pgEnum("node_status", ["provisioning", "online", "offline", "maintenance"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  phoneE164: varchar("phone_e164", { length: 20 }).notNull().unique(),
  displayName: varchar("display_name", { length: 120 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const devices = pgTable("devices", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  deviceName: varchar("device_name", { length: 120 }).notNull(),
  platform: varchar("platform", { length: 24 }).notNull(),
  publicKey: text("public_key"),
  status: deviceStatus("status").default("pending").notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, (table) => [index("devices_user_id_idx").on(table.userId)]);

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: subscriptionStatus("status").default("trial").notNull(),
  planCode: varchar("plan_code", { length: 48 }).notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, (table) => [index("subscriptions_user_id_idx").on(table.userId)]);

export const nodes = pgTable("nodes", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  displayName: varchar("display_name", { length: 120 }).notNull(),
  regionCode: varchar("region_code", { length: 8 }).notNull(),
  status: nodeStatus("status").default("provisioning").notNull(),
  endpointHost: varchar("endpoint_host", { length: 255 }),
  capacity: jsonb("capacity").$type<{ maxClients?: number; currentClients?: number }>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const auditEvents = pgTable("audit_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  action: varchar("action", { length: 100 }).notNull(),
  resourceType: varchar("resource_type", { length: 80 }).notNull(),
  resourceId: varchar("resource_id", { length: 128 }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, (table) => [index("audit_events_created_at_idx").on(table.createdAt)]);
