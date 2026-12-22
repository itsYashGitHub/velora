import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  rightLabel?: string;
  onRightPress?: () => void;
  backLabel?: string;
}

export function ScreenHeader({
  title,
  subtitle,
  rightLabel,
  onRightPress,
  backLabel = "Back",
}: ScreenHeaderProps) {
  return (
    <View className="flex-row items-center justify-between border-b border-velora-border pb-3.5 dark:border-velora-dk-border">
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        className="min-h-[36px] justify-center rounded-lg px-2 py-1 active:opacity-60"
      >
        <Text className="text-sm font-medium text-velora-sage dark:text-velora-dk-sage">
          ‹ {backLabel}
        </Text>
      </Pressable>

      <View className="flex-1 items-center px-2">
        <Text className="text-[15px] font-semibold text-velora-ink dark:text-velora-dk-ink">
          {title}
        </Text>
        {subtitle && (
          <Text
            numberOfLines={1}
            className="mt-0.5 text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted"
          >
            {subtitle}
          </Text>
        )}
      </View>

      {rightLabel && onRightPress ? (
        <Pressable
          onPress={onRightPress}
          accessibilityRole="button"
          className="min-h-[36px] justify-center rounded-lg px-2 py-1 active:opacity-60"
        >
          <Text className="text-sm font-medium text-velora-sage dark:text-velora-dk-sage">
            {rightLabel}
          </Text>
        </Pressable>
      ) : (
        <View className="w-14" />
      )}
    </View>
  );
}
