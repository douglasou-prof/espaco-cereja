import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EEF6FB",
          100: "#D7EAF5",
          200: "#AFD5EA",
          300: "#7FBADB",
          400: "#4E9CC8",
          500: "#2A82B5",
          600: "#0F72A8",
          700: "#0A5E8F",
          800: "#064C78",
          900: "#054C78",
          950: "#032B45",
        },
        cherry: {
          50: "#FDF2F4",
          100: "#FBE0E5",
          500: "#D81B3C",
          600: "#C8102E",
          700: "#A30D26",
        },
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(3,43,69,0.06), 0 8px 24px -12px rgba(3,43,69,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
