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
      <Text className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</Text>
      <View className="relative flex-row items-center">
        <TextInput
          placeholderTextColor="#94A3B8"
          secureTextEntry={hidden}
          className={`flex-1 rounded-xl border bg-white px-4 py-3.5 text-sm text-slate-900 dark:bg-velora-navy dark:text-slate-50 ${
            isPassword ? "pr-16" : ""
          } ${
            error
              ? "border-red-500 dark:border-red-400"
              : "border-slate-200 dark:border-slate-700"
          }`}
          {...props}
        />

        {isPassword && (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            accessibilityRole="button"
            className="absolute right-3 px-2 py-1"
          >
            <Text className="text-xs font-semibold text-velora-teal dark:text-velora-teal-light">
              {hidden ? "Show" : "Hide"}
            </Text>
          </Pressable>
        )}
      </View>

      {error ? (
        <Text className="text-xs font-medium text-red-600 dark:text-red-400">{error}</Text>
      ) : hint ? (
        <Text className="text-xs text-slate-500 dark:text-slate-400">{hint}</Text>
      ) : null}
    </View>
  );
}
