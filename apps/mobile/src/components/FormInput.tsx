import { useState } from "react";
import { Pressable, Text, TextInput, View, type TextInputProps } from "react-native";

interface FormInputProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  isPassword?: boolean;
}

export function FormInput({
  label,
  error,
  hint,
  isPassword = false,
  ...props
}: FormInputProps) {
  const [hidden, setHidden] = useState(isPassword);

  return (
    <View className="gap-1.5">
      <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
        {label}
      </Text>
      <View className="relative flex-row items-center">
        <TextInput
          placeholderTextColor="#8C8D83"
          secureTextEntry={hidden}
          className={`min-h-[44px] flex-1 rounded-lg border bg-velora-surface px-3.5 py-2.5 text-sm text-velora-ink dark:bg-velora-dk-surface dark:text-velora-dk-ink ${
            isPassword ? "pr-16" : ""
          } ${
            error
              ? "border-velora-danger dark:border-velora-dk-danger"
              : "border-velora-border-strong dark:border-velora-dk-border-strong"
          }`}
          {...props}
        />

        {isPassword && (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            accessibilityRole="button"
            className="absolute right-3 px-2 py-1"
          >
            <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
              {hidden ? "Show" : "Hide"}
            </Text>
          </Pressable>
        )}
      </View>

      {error ? (
        <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">{error}</Text>
      ) : hint ? (
        <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">{hint}</Text>
      ) : null}
    </View>
  );
}
