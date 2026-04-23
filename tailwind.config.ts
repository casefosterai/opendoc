import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        bg: "#0A0A0B",
        surface: "#141416",
        surface2: "#1C1C20",
        line: "#26262B",
        lineStrong: "#3A3A42",
        fg: "#F4F4F5",
        fgMuted: "#9A9AA3",
        fgDim: "#636370",
        alert: "#FF4D4D",
        alertDim: "#8B2A2A",
        scoreGood: "#4ADE80",
        scoreWarn: "#FBBF24",
        scoreBad: "#FF4D4D",
      },
      letterSpacing: {
        tight: "-0.02em",
        tighter: "-0.04em",
        tightest: "-0.06em",
      },
      fontSize: {
        hero: ["clamp(4.5rem, 18vw, 10rem)", { lineHeight: "0.9", letterSpacing: "-0.05em" }],
        heroSub: ["clamp(2rem, 6vw, 3.5rem)", { lineHeight: "1.0", letterSpacing: "-0.03em" }],
      },
      animation: {
        "pulse-soft": "pulseSoft 1.8s ease-in-out infinite",
        "slide-up": "slideUp 0.4s cubic-bezier(0.22, 1, 0.36, 1)",
        "count-up": "countUp 1s cubic-bezier(0.22, 1, 0.36, 1)",
      },
      keyframes: {
        pulseSoft: {
          "0%, 100%": { opacity: "0.3" },
          "50%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        countUp: {
          "0%": { opacity: "0", transform: "translateY(20px) scale(0.92)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
