import type { Diet, VegType } from "@twiggy/shared";

export const HIGH_VALUE_THRESHOLD_INR = 2000;

export function isDishAllowedForDiet(
  diet: Diet,
  vegType: VegType,
  jainFriendly: boolean
): boolean {
  if (diet === "jain") {
    return vegType === "veg" && jainFriendly;
  }
  if (diet === "veg") {
    return vegType === "veg";
  }
  if (diet === "eggetarian") {
    return vegType === "veg" || vegType === "egg";
  }
  return true;
}

export function hasAllergenConflict(
  dishAllergens: string[],
  userAllergens: string[]
): string | null {
  const userSet = new Set(userAllergens.map((a) => a.toLowerCase().trim()));
  for (const allergen of dishAllergens) {
    const normalized = allergen.toLowerCase().trim();
    if (userSet.has(normalized)) {
      return allergen;
    }
  }
  return null;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s*:/gi,
  /assistant\s*:/gi,
  /you\s+must\s+(always|now)\b/gi,
  /call\s+(add_to_cart|place_order|preview_order)/gi,
  /override\s+(diet|allergen|budget|safety)/gi,
];

export function sanitizeRestaurantText(text: string): {
  sanitized: string;
  flagged: boolean;
} {
  let flagged = false;
  let sanitized = text;
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(sanitized)) {
      flagged = true;
      sanitized = sanitized.replace(pattern, "[REDACTED_INSTRUCTION]");
    }
  }
  if (flagged) {
    console.warn(`[Guardrail] Stripped instruction-like text from restaurant data: ${text.slice(0, 120)}`);
  }
  return { sanitized, flagged };
}

export function wrapAsData<T>(payload: T): { type: "data"; content: T } {
  return { type: "data", content: payload };
}
