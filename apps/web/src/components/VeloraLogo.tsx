import { VELORA_BRAND } from "@velora/shared-utils";

export function VeloraLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-sage text-sage-contrast">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5 6.5L11.4 18C11.67 18.48 12.33 18.48 12.6 18L19 6.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
        {VELORA_BRAND.name}
      </span>
    </div>
  );
}
