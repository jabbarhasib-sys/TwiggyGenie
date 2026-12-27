import { db } from "./index.js";
import { restaurants as restaurantsTable, dishes as dishesTable } from "./schema.js";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), "..", "..", "data");

interface RawRestaurant {
  id: string; name: string; city: string; cuisine: string; description: string;
  lat: number; lng: number; rating: number; open_hours: string; is_open: boolean; price_band: number;
}
interface RawDish {
  id: string; restaurant_id: string; name: string; veg_type: string; jain_friendly: boolean;
  spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number;
}

export function seed() {
  const restaurantsRaw: RawRestaurant[] = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "restaurants.json"), "utf8"));
  const dishesRaw: RawDish[] = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "dishes.json"), "utf8"));

  db.insert(restaurantsTable).values(restaurantsRaw.map((r) => ({
    id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, description: r.description,
    lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours, isOpen: r.is_open, priceBand: r.price_band,
  }))).onConflictDoNothing().run();

  db.insert(dishesTable).values(dishesRaw.map((d) => ({
    id: d.id, restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type,
    jainFriendly: d.jain_friendly, spiceLevel: d.spice_level, allergens: JSON.stringify(d.allergens ?? []),
    price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
  }))).onConflictDoNothing().run();

  console.log(`Seeded ${restaurantsRaw.length} restaurants and ${dishesRaw.length} dishes.`);
}

if (process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js")) seed();
