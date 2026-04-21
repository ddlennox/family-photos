import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Soft, photo-friendly palette. Kept deliberately small.
        ink: {
          900: "#111113",
          700: "#3a3a40",
          500: "#6b6b74",
          300: "#c9c9cf",
        },
        paper: {
          DEFAULT: "#fbfbfa",
          soft: "#f4f3f1",
        },
        accent: "#c25b3f", // warm terracotta — used sparingly
      },
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "-apple-system",
          "BlinkMacSystemFont",
          "Inter",
          "Segoe UI",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        serif: [
          "ui-serif",
          "Iowan Old Style",
          "Georgia",
          "Cambria",
          "Times New Roman",
          "serif",
        ],
      },
      borderRadius: {
        xl: "14px",
        "2xl": "20px",
        "3xl": "28px",
      },
      boxShadow: {
        soft: "0 1px 2px rgba(17,17,19,0.04), 0 8px 24px rgba(17,17,19,0.06)",
        lift: "0 2px 4px rgba(17,17,19,0.06), 0 18px 40px rgba(17,17,19,0.10)",
      },
    },
  },
  plugins: [],
};

export default config;
