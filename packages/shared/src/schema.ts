import { z } from "zod";

export const dietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export type Diet = z.infer<typeof dietSchema>;

export const vegTypeSchema = z.enum(["veg", "egg", "nonveg"]);
export type VegType = z.infer<typeof vegTypeSchema>;

export const allergenSchema = z.string().min(1);

export const citySchema = z.enum(["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]);

export const profileSchema = z.object({
  id: z.string(),
  userId: z.string(),
  address: z.string(),
  city: citySchema,
  diet: dietSchema,
  allergens: z.array(z.string()),
  defaultBudget: z.number().positive(),
  lat: z.number(),
  lng: z.number(),
});
export type Profile = z.infer<typeof profileSchema>;

export const restaurantSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: citySchema,
  cuisine: z.string(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number(),
  openHours: z.string(),
  isOpen: z.boolean(),
  priceBand: z.number().int().min(1).max(4),
});
export type Restaurant = z.infer<typeof restaurantSchema>;

export const dishSchema = z.object({
  id: z.string(),
  restaurantId: z.string(),
  name: z.string(),
  vegType: vegTypeSchema,
  jainFriendly: z.boolean(),
  spiceLevel: z.number().int().min(1).max(5),
  allergens: z.array(z.string()),
  price: z.number().positive(),
  prepMinutes: z.number().int().positive(),
  rating: z.number(),
});
export type Dish = z.infer<typeof dishSchema>;

export const cartItemSchema = z.object({
  dishId: z.string(),
  restaurantId: z.string(),
  name: z.string(),
  quantity: z.number().int().positive(),
  price: z.number().positive(),
  allergens: z.array(z.string()),
  vegType: vegTypeSchema,
  jainFriendly: z.boolean(),
});
export type CartItem = z.infer<typeof cartItemSchema>;

export const cartSchema = z.object({
  userId: z.string(),
  restaurantId: z.string().nullable(),
  items: z.array(cartItemSchema),
  total: z.number(),
});
export type Cart = z.infer<typeof cartSchema>;

export const orderStatusSchema = z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const orderSchema = z.object({
  id: z.string(),
  userId: z.string(),
  restaurantId: z.string(),
  items: z.array(cartItemSchema),
  total: z.number(),
  status: orderStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Order = z.infer<typeof orderSchema>;

export const confirmationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  cartHash: z.string(),
  cartSnapshot: z.string(),
  expiresAt: z.string(),
  used: z.boolean(),
  acknowledgeHighValue: z.boolean(),
});
export type Confirmation = z.infer<typeof confirmationSchema>;

export const mcpToolResultSchema = z.object({
  ok: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional(),
});
export type McpToolResult = z.infer<typeof mcpToolResultSchema>;