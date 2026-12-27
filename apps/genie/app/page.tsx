"use client";

import { useCallback, useState } from "react";
import DishOrbitCarousel, { type Dish } from "@/components/ui/dish-orbit-carousel";

const SIGNATURE_DISHES: Dish[] = [
  {
    title: "Char grill",
    subtitle: "Ribeye",
    image: "https://images.unsplash.com/photo-1600891964092-4316c288032e?w=500&h=500&fit=crop&crop=entropy&auto=format",
    alt: "Char-grilled ribeye steak on a dark plate",
    rating: 4.8,
    chef: "Chef Marco Vela",
    kitchen: "The Ember Grill • New York",
    description:
      "A thick-cut ribeye seared over open coals, finished with rosemary butter and flaky salt.",
    likes: 1842,
    ingredients: ["Ribeye", "Sea salt", "Rosemary", "Butter", "Garlic"],
    accent: "#ff5a3c",
  },
  {
    title: "Garden",
    subtitle: "Harvest Salad",
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=500&h=500&fit=crop&crop=entropy&auto=format",
    alt: "Rainbow harvest salad with leafy greens and grains",
    rating: 4.6,
    chef: "Chef Ines Duarte",
    kitchen: "Verdant Table • Lisbon",
    description:
      "Peppery leaves, roasted squash, and toasted seeds under a sharp cider vinaigrette.",
    likes: 963,
    ingredients: ["Arugula", "Squash", "Pumpkin seeds", "Cider", "Feta"],
    accent: "#34d399",
  },
  {
    title: "Sea",
    subtitle: "Bass",
    image: "https://images.unsplash.com/photo-1618998488619-a337a8384abd?w=500&h=500&fit=crop&crop=entropy&auto=format",
    alt: "Pan-seared sea bass fillet with lemon",
    rating: 4.9,
    chef: "Chef Tomás Reyes",
    kitchen: "Coral Kitchen • Sydney",
    description:
      "Crispy-skinned sea bass over saffron broth with charred citrus and fresh herbs.",
    likes: 2217,
    ingredients: ["Sea bass", "Saffron", "Lemon", "Parsley", "Olive oil"],
    accent: "#38bdf8",
  },
  {
    title: "Sun",
    subtitle: "Melon",
    image: "https://images.unsplash.com/photo-1627004436588-5518211588e8?w=500&h=500&fit=crop&crop=entropy&auto=format",
    alt: "Chilled melon with mint and lime",
    rating: 4.4,
    chef: "Chef Anouk Lind",
    kitchen: "Sunroom Desserts • Copenhagen",
    description:
      "Chilled honeydew with torn mint, lime zest, and a whisper of smoked salt.",
    likes: 611,
    ingredients: ["Honeydew", "Mint", "Lime", "Mascarpone", "Smoked salt"],
    accent: "#f472b6",
  },
  {
    title: "Sunny",
    subtitle: "Side up",
    image: "https://images.unsplash.com/photo-1525351484163-7529414344d8?w=500&h=500&fit=crop&crop=entropy&auto=format",
    alt: "Sunny-side-up egg on toast with avocado",
    rating: 4.7,
    chef: "Chef Bo Hansen",
    kitchen: "Morning Fold • Oslo",
    description:
      "A runny-yolk egg over sourdough, smashed avocado, and a dust of chili flakes.",
    likes: 1308,
    ingredients: ["Egg", "Sourdough", "Avocado", "Chilli flakes", "Buttermilk"],
    accent: "#fbbf24",
  },
];

const BACKDROP =
  "https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=1200&h=900&fit=crop&crop=entropy&auto=format";

export default function DishOrbitDemoPage() {
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  return (
    <main className="dsh-demo">
      <DishOrbitCarousel
        dishes={SIGNATURE_DISHES}
        backdrop={BACKDROP}
        onPlay={(dish) => flash(`Playing ${dish.title} ${dish.subtitle}`)}
        onOrder={(dish, i) => flash(`Adding ${dish.title} ${dish.subtitle} to cart (#${i + 1})`)}
        onChange={(i) => {
          const d = SIGNATURE_DISHES[i];
          if (d) flash(`Now showing: ${d.title} ${d.subtitle}`);
        }}
      />

      {toast ? (
        <div className="dsh-demo-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </main>
  );
}