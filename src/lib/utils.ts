import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrExact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Whole-rupee amounts render as ₹299; amounts with paise (GST totals, order
 * totals) render exactly as charged — ₹401.82 — so the UI matches Razorpay.
 */
export function formatINR(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return Math.abs(value - Math.round(value)) > 0.005
    ? inrExact.format(value)
    : inrWhole.format(value);
}

export function formatDate(ts: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(ts));
}

export function orderNumber(id: string): string {
  return `PX-${id.toUpperCase().slice(0, 10)}`;
}
