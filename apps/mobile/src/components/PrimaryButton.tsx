import { ActivityIndicator, Pressable, Text } from "react-native";

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;

  if (variant === "danger") {
    return (
      <Pressable
        onPress={onPress}
        disabled={isDisabled}
        accessibilityRole="button"
        className={`min-h-[44px] items-center justify-center rounded-lg bg-velora-danger px-4 py-3 active:opacity-85 dark:bg-velora-dk-danger ${
          isDisabled ? "opacity-55" : ""
        }`}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text className="text-sm font-medium text-white">{label}</Text>
        )}
      </Pressable>
    );
  }

  if (variant === "secondary") {
    return (
      <Pressable
        onPress={onPress}
        disabled={isDisabled}
        accessibilityRole="button"
        className={`min-h-[44px] items-center justify-center rounded-lg border border-velora-border-strong bg-velora-surface px-4 py-3 active:opacity-75 dark:border-velora-dk-border-strong dark:bg-velora-dk-surface ${
          isDisabled ? "opacity-55" : ""
        }`}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#5E7161" />
        ) : (
          <Text className="text-sm font-medium text-velora-ink dark:text-velora-dk-ink">
            {label}
          </Text>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      className={`min-h-[44px] items-center justify-center rounded-lg bg-velora-sage px-4 py-3 active:opacity-85 dark:bg-velora-dk-sage ${
        isDisabled ? "opacity-55" : ""
      }`}
    >
      {loading ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <Text className="text-sm font-medium text-white dark:text-velora-dk-canvas">{label}</Text>
      )}
    </Pressable>
  );
}
