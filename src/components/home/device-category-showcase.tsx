import Link from "next/link";
import Image from "next/image";
import type { ElementType } from "react";
import {
  ArrowRight,
  Cpu,
  Tablet,
  Laptop,
  Sparkles,
  Smartphone as Phone,
  Headphones,
  Clock as Watch,
} from "lucide-react";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { devicesService } from "@/lib/services/devices.service";
import type { ApiDeviceType } from "@/lib/api-types";
import { cn } from "@/lib/utils";

// ─── category config ─────────────────────────────────────────────────────────

type CategoryConfig = {
  label: string;
  blurb: string;
  icon: ElementType;
  /**
   * Unsplash photo — dark, editorial, device-focused.
   * w=600&q=80 keeps bandwidth low; next/image optimises further.
   */
  image: string;
  imageAlt: string;
  /** Overlay gradient so text stays readable over the photo */
  overlay: string;
};

const CONFIGS: Record<string, CategoryConfig> = {
  smartphone: {
    label: "Phones",
    blurb: "iPhone, Samsung, Pixel & more",
    icon: Phone,
    image:
      "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&q=80&fit=crop",
    imageAlt: "Modern smartphones arranged on a dark surface",
    overlay: "from-black/70 via-black/30 to-transparent",
  },
  tablet: {
    label: "Tablets",
    blurb: "iPad, Galaxy Tab & Android",
    icon: Tablet,
    image:
      "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=600&q=80&fit=crop",
    imageAlt: "iPad Pro on a minimal desk",
    overlay: "from-black/65 via-black/25 to-transparent",
  },
  laptop: {
    label: "Laptops",
    blurb: "MacBook, Windows & gaming",
    icon: Laptop,
    image:
      "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=80&fit=crop",
    imageAlt: "MacBook on a wooden desk",
    overlay: "from-black/70 via-black/30 to-transparent",
  },
  earbuds: {
    label: "Earbuds",
    blurb: "Cases, pods & charging boxes",
    icon: Headphones,
    image:
      "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600&q=80&fit=crop",
    imageAlt: "Wireless earbuds in charging case",
    overlay: "from-black/70 via-black/30 to-transparent",
  },
  smartwatch: {
    label: "Smartwatches",
    blurb: "Watch bodies, straps & bands",
    icon: Watch,
    image:
      "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=600&q=80&fit=crop",
    imageAlt: "Apple Watch on a dark surface",
    overlay: "from-black/70 via-black/30 to-transparent",
  },
};

const TYPE_ORDER = ["smartphone", "tablet", "laptop", "earbuds", "smartwatch"];

const CORE_TYPES: ApiDeviceType[] = TYPE_ORDER.map((slug) => ({
  id: slug,
  name: CONFIGS[slug]?.label ?? slug,
  slug,
  isActive: true,
  createdAt: "",
}));

function configFor(type: ApiDeviceType): CategoryConfig {
  return (
    CONFIGS[type.slug] ?? {
      label: type.name,
      blurb: `Skins & wraps for ${type.name.toLowerCase()}`,
      icon: Cpu,
      image:
        "https://images.unsplash.com/photo-1468436139062-f60a71c5c892?w=600&q=80&fit=crop",
      imageAlt: "Device on a desk",
      overlay: "from-black/70 via-black/30 to-transparent",
    }
  );
}

function modelCount(type: ApiDeviceType): number | null {
  return type._count ? (type._count.models ?? 0) : null;
}

function orderIndex(slug: string): number {
  const i = TYPE_ORDER.indexOf(slug);
  return i === -1 ? TYPE_ORDER.length : i;
}

async function loadTypes(): Promise<{ types: ApiDeviceType[]; live: boolean }> {
  try {
    const types = (
      await devicesService.getDeviceTypes({ revalidate: 300 })
    ).filter((t) => t.isActive);
    if (types.length === 0) return { types: CORE_TYPES, live: false };
    return {
      types: [...types].sort(
        (a, b) =>
          orderIndex(a.slug) - orderIndex(b.slug) || a.name.localeCompare(b.name)
      ),
      live: true,
    };
  } catch {
    return { types: CORE_TYPES, live: false };
  }
}

// ─── card ────────────────────────────────────────────────────────────────────

function DeviceCategoryCard({
  type,
  badge,
  count,
  delay,
  priority,
}: {
  type: ApiDeviceType;
  badge?: string;
  count: number | null;
  delay: number;
  priority?: boolean;
}) {
  const cfg  = configFor(type);
  const Icon = cfg.icon;
  const sub  =
    count === null
      ? cfg.blurb
      : count > 0
        ? `${count} models`
        : "Launching soon";

  return (
    <ScrollReveal
      className="reveal h-full"
      style={{ "--reveal-delay": `${delay}ms` } as React.CSSProperties}
    >
      <Link
        href={`/devices/${type.slug}`}
        aria-label={`Shop ${cfg.label} skins${count !== null ? ` — ${count} models` : ""}`}
        className="group relative block h-full overflow-hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {/* Photo */}
        <div className="relative aspect-[3/4] w-full overflow-hidden">
          <Image
            src={cfg.image}
            alt={cfg.imageAlt}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
            priority={priority}
          />
          {/* Gradient overlay */}
          <div
            className={cn(
              "absolute inset-0 bg-gradient-to-t",
              cfg.overlay
            )}
          />
          {/* Badge */}
          {badge && (
            <span
              className={cn(
                "absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest",
                badge === "Bestseller"
                  ? "bg-primary text-white"
                  : badge === "Coming soon"
                    ? "bg-white/20 text-white backdrop-blur-sm ring-1 ring-white/20"
                    : "bg-white text-foreground"
              )}
            >
              {badge}
            </span>
          )}
          {/* Arrow — appears on hover */}
          <span className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-white/15 text-white opacity-0 backdrop-blur-sm ring-1 ring-white/20 transition-all duration-200 group-hover:opacity-100">
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </span>
        </div>

        {/* Label bar */}
        <div className="border border-t-0 border-border/60 rounded-b-2xl bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted">
              <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold leading-tight tracking-tight">
                {cfg.label}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>
            </div>
          </div>
        </div>
      </Link>
    </ScrollReveal>
  );
}

// ─── Custom studio card ───────────────────────────────────────────────────────

function CustomStudioCard({ delay }: { delay: number }) {
  return (
    <ScrollReveal
      className="reveal h-full"
      style={{ "--reveal-delay": `${delay}ms` } as React.CSSProperties}
    >
      <Link
        href="/customize"
        aria-label="Create a custom skin in the studio"
        className="group relative block h-full overflow-hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {/* Dark photo base */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-foreground">
          <Image
            src="https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=80&fit=crop"
            alt="Artist painting on canvas"
            fill
            sizes="(max-width: 640px) 50vw, 20vw"
            className="object-cover opacity-40 transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          />
          {/* Gradient + ambient glow */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1c1a17]/90 via-[#1c1a17]/40 to-transparent" />
          <div className="pointer-events-none absolute -right-6 -top-6 size-32 rounded-full bg-primary/40 blur-3xl" />

          {/* Centred sparkle icon */}
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="grid size-16 place-items-center rounded-2xl bg-white/10 text-white ring-1 ring-white/20 backdrop-blur-sm">
              <Sparkles className="size-8" aria-hidden="true" />
            </span>
          </div>

          {/* Badge */}
          <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-foreground">
            Custom
          </span>
          {/* Arrow */}
          <span className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-white/15 text-white opacity-0 backdrop-blur-sm ring-1 ring-white/20 transition-all duration-200 group-hover:opacity-100">
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </span>
        </div>

        {/* Label bar */}
        <div className="rounded-b-2xl bg-foreground px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/10">
              <Sparkles className="size-4 text-white/70" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold leading-tight tracking-tight text-white">
                Custom skins
              </p>
              <p className="mt-0.5 truncate text-xs text-white/50">
                Upload art, build your own
              </p>
            </div>
          </div>
        </div>
      </Link>
    </ScrollReveal>
  );
}

// ─── section ─────────────────────────────────────────────────────────────────

export async function DeviceCategoryShowcase() {
  const { types, live } = await loadTypes();

  const counts  = types.map(modelCount);
  const topCount = live ? Math.max(...counts.map((c) => c ?? 0)) : 0;
  const bestId  =
    topCount > 0
      ? types[counts.findIndex((c) => c === topCount)]?.id
      : undefined;

  return (
    <section
      className="container-x section-pad"
      aria-labelledby="device-categories-heading"
    >
      {/* Header */}
      <ScrollReveal className="reveal flex items-end justify-between gap-4">
        <div className="max-w-xl">
          <p className="text-label-sm text-primary">Device categories</p>
          <h2 id="device-categories-heading" className="mt-1.5 text-headline-lg">
            Shop by device
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Phones, tablets, laptops and more — every skin is precision-cut for
            your exact model.
          </p>
        </div>
        <Link
          href="/devices"
          className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline sm:inline-flex"
        >
          All devices <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </ScrollReveal>

      {/* Cards grid */}
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
        {types.map((type, i) => {
          const count = counts[i];
          const badge =
            count === 0
              ? "Coming soon"
              : type.id === bestId
                ? "Bestseller"
                : undefined;

          return (
            <li key={type.id} className="min-w-0">
              <DeviceCategoryCard
                type={type}
                badge={badge}
                count={count}
                delay={Math.min(i, 5) * 50}
                priority={i < 3}
              />
            </li>
          );
        })}

        {/* Custom studio */}
        <li className="min-w-0">
          <CustomStudioCard delay={types.length * 50} />
        </li>
      </ul>

      {/* Mobile "all devices" link */}
      <div className="mt-6 sm:hidden">
        <Link
          href="/devices"
          className="flex items-center justify-center gap-1.5 rounded-xl border py-3 text-sm font-semibold text-primary glass-sm"
        >
          All devices <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
