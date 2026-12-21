import { AlertCircle, CheckCircle2, Info } from "lucide-react";

interface AlertBannerProps {
  variant: "error" | "success" | "info";
  message: string;
}

const STYLES = {
  error: "border-danger/25 bg-danger-soft text-danger",
  success: "border-sage/25 bg-sage-soft text-positive",
  info: "border-terracotta/25 bg-terracotta-soft text-ink-secondary",
};

export function AlertBanner({ variant, message }: AlertBannerProps) {
  const Icon =
    variant === "success" ? CheckCircle2 : variant === "error" ? AlertCircle : Info;
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${STYLES[variant]}`}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className="leading-relaxed">{message}</span>
    </div>
  );
}
