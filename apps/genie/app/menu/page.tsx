"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import DishOrbitCarousel, { type Dish } from "@/components/ui/dish-orbit-carousel";

const SIGNATURE_DISHES: Dish[] = [
  {
    title: "Mysore",
    subtitle: "Masala Dosa",
    image: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500&h=500&fit=crop",
    rating: 4.8,
    chef: "Chef Raghavendra",
    kitchen: "Chaat Hub 1 • Bengaluru",
    description: "Crisp fermented crepe layered with fiery red garlic chutney and spiced potato masala.",
    likes: 412,
    ingredients: ["Rice", "Urad Dal", "Red Chilli", "Potato", "Ghee"],
    accent: "#f97316",
  },
  {
    title: "Paneer",
    subtitle: "Tikka Bowl",
    image: "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=500&h=500&fit=crop",
    rating: 4.7,
    chef: "Chef Ananya",
    kitchen: "Tandoor Tales • Mumbai",
    description: "Char-grilled cottage cheese cubes marinated in smoked hung curd, served with mint chutney.",
    likes: 328,
    ingredients: ["Paneer", "Yogurt", "Kashmiri Chilli", "Mint", "Jeera"],
    accent: "#10b981",
  },
  {
    title: "Hyderabadi",
    subtitle: "Veg Biryani",
    image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&h=500&fit=crop",
    rating: 4.9,
    chef: "Chef Farhan",
    kitchen: "Royal Point 3 • Hyderabad",
    description: "Slow-cooked basmati rice infused with saffron, caramelized onions, and whole aromatic spices.",
    likes: 589,
    ingredients: ["Basmati", "Saffron", "Cardamom", "Mint", "Cashew"],
    accent: "#eab308",
  },
  {
    title: "Jain",
    subtitle: "Thali Special",
    image: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=500&h=500&fit=crop",
    rating: 4.6,
    chef: "Chef Meera",
    kitchen: "Sattvic Kitchen • Pune",
    description: "100% Jain-friendly platter with dal tadka, paneer sabzi, phulka, and jeera rice. No onion or garlic.",
    likes: 274,
    ingredients: ["Toor Dal", "Paneer", "Wheat", "Cumin", "Coriander"],
    accent: "#38bdf8",
  },
];

export default function MenuShowcasePage() {
  const router = useRouter();

  return (
    <div className="relative">
      <div className="fixed top-4 left-4 z-50">
        <Link
          href="/"
          className="px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-xs font-semibold text-white hover:border-orange-500 transition-all shadow-lg"
        >
          ← Back to Genie Chat
        </Link>
      </div>
      <DishOrbitCarousel
        dishes={SIGNATURE_DISHES}
        onOrder={(dish) => {
          router.push(`/?q=${encodeURIComponent(`Order ${dish.title} ${dish.subtitle}`)}`);
        }}
      />
    </div>
  );
}
