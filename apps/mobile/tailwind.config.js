/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        velora: {
          navy: "#0B1120",
          charcoal: "#111827",
          slate: "#1E293B",
          teal: "#0D9488",
          "teal-light": "#14B8A6",
          emerald: "#10B981",
        },
      },
    },
  },
  plugins: [],
};
