import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Menggabungkan class Tailwind tanpa konflik.
 * Class terakhir menang untuk utility yang sama.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
