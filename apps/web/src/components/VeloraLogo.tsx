import { VELORA_BRAND } from "@velora/shared-utils";

export function VeloraLogo() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-500/20 bg-velora-teal text-white shadow-sm dark:border-teal-400/20 dark:bg-velora-teal-light dark:text-velora-navy">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4.5 6.5L11.2 18.5C11.55 19.12 12.45 19.12 12.8 18.5L19.5 6.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 6.5L12 11.2L14.5 6.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="flex flex-col">
        <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          {VELORA_BRAND.name}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Personal Finance
        </span>
      </div>
    </div>
  );
}
