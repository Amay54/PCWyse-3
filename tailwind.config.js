/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#2563eb", // Vibrant Blue
          hover: "#1d4ed8",
          light: "#dbeafe",
          dark: "#1e3a8a",
        },
        secondary: {
          DEFAULT: "#ffffff",
          hover: "#f3f4f6",
        },
        success: {
          DEFAULT: "#16a34a", // Green
          hover: "#15803d",
          light: "#dcfce7",
        },
        warning: {
          DEFAULT: "#d97706", // Amber
          hover: "#b45309",
          light: "#fef3c7",
        },
        danger: {
          DEFAULT: "#dc2626", // Red
          hover: "#b91c1c",
          light: "#fee2e2",
        },
        neutral: {
          DEFAULT: "#4b5563", // Gray
          light: "#f3f4f6",
          dark: "#1f2937",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
}
