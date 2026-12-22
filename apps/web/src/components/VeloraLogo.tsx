import { useId } from "react";
import { VELORA_BRAND } from "@velora/shared-utils";

interface VeloraLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function VeloraLogo({ size = 28, showWordmark = true }: VeloraLogoProps) {
  const maskId = useId().replace(/:/g, "");

  return (
    <div className="flex items-center gap-2.5">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <defs>
          <mask id={`velora-8d-${maskId}`}>
            <rect width="64" height="64" fill="white" />
            <rect x="6" y="22.8" width="28" height="4.8" fill="black" />
            <rect x="9" y="30.6" width="25" height="4.8" fill="black" />
          </mask>
        </defs>
        <path
          d="M12.5 11H23.2L33.6 45.2L46.4 11H51.8L35 53H28.6L12.5 11Z"
          fill="var(--v-ink)"
          mask={`url(#velora-8d-${maskId})`}
        />
        <rect x="9" y="23.9" width="24" height="2.6" rx="0.5" fill="var(--v-sage)" />
        <rect x="11.5" y="31.7" width="21.5" height="2.6" rx="0.5" fill="var(--v-terracotta)" />
        <rect x="42.5" y="11" width="12.5" height="2.2" fill="var(--v-ink)" />
      </svg>
      {showWordmark && (
        <span className="text-[16px] font-medium tracking-[-0.03em] text-ink">
          {VELORA_BRAND.name}
        </span>
      )}
    </div>
  );
}
