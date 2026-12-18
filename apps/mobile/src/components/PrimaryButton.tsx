import { ActivityIndicator, Pressable, Text } from "react-native";

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary";
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;

  if (variant === "secondary") {
    return (
      <Pressable
        onPress={onPress}
        disabled={isDisabled}
        accessibilityRole="button"
        className={`items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3.5 active:opacity-80 dark:border-slate-700 dark:bg-velora-slate ${
          isDisabled ? "opacity-60" : ""
        }`}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#0D9488" />
        ) : (
          <Text className="text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</Text>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      className={`items-center justify-center rounded-xl bg-velora-teal px-4 py-3.5 active:opacity-85 dark:bg-velora-teal-light ${
        isDisabled ? "opacity-60" : ""
      }`}
    >
      {loading ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <Text className="text-sm font-semibold text-white dark:text-velora-navy">{label}</Text>
      )}
    </Pressable>
  );
}
