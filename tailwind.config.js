/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F5F7F6",
        green: "#0F4C3A",
        ink: "#12201B",
        muted: "#4F625A",
        line: "#D5DDD8",
        mist: "#E4EFE9",
        accent: "#F2A900",
        error: "#B42318",
        "result-frame": "#0C3B2E",
      },
      fontFamily: {
        sans: ['"Source Sans 3"', "system-ui", "sans-serif"],
        serif: ['"Source Serif 4"', "Georgia", "serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      borderRadius: {
        DEFAULT: "4px",
        none: "0px",
        sm: "4px",
        md: "4px",
        lg: "4px",
        xl: "4px",
        "2xl": "4px",
        full: "4px",
      },
    },
  },
  plugins: [],
};
