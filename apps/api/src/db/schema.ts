import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").notNull(),
});

export const profiles = sqliteTable("profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  address: text("address").notNull(),
  city: text("city").notNull(),
  diet: text("diet").notNull(),
  allergens: text("allergens").notNull(), // JSON array
  defaultBudget: real("default_budget").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
});

export const restaurants = sqliteTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  cuisine: text("cuisine").notNull(),
  description: text("description").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  rating: real("rating").notNull(),
  openHours: text("open_hours").notNull(),
  isOpen: integer("is_open", { mode: "boolean" }).notNull(),
  priceBand: integer("price_band").notNull(),
});

export const dishes = sqliteTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  name: text("name").notNull(),
  vegType: text("veg_type").notNull(),
  jainFriendly: integer("jain_friendly", { mode: "boolean" }).notNull(),
  spiceLevel: integer("spice_level").notNull(),
  allergens: text("allergens").notNull(), // JSON array
  price: real("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: real("rating").notNull(),
});

export const carts = sqliteTable("carts", {
  userId: text("user_id").primaryKey().references(() => users.id),
  restaurantId: text("restaurant_id"),
  items: text("items").notNull(), // JSON array of CartItem
  updatedAt: text("updated_at").notNull(),
});

export const orders = sqliteTable("orders", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  restaurantId: text("restaurant_id").notNull(),
  items: text("items").notNull(),
  total: real("total").notNull(),
  status: text("status").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const confirmations = sqliteTable("confirmations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  cartHash: text("cart_hash").notNull(),
  cartSnapshot: text("cart_snapshot").notNull(),
  expiresAt: text("expires_at").notNull(),
  used: integer("used", { mode: "boolean" }).notNull(),
  acknowledgeHighValue: integer("acknowledge_high_value", { mode: "boolean" }).notNull(),
  createdAt: text("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});