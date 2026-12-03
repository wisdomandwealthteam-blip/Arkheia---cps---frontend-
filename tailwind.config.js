/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      // ARKHEIA dark palette, extracted from
      // wisdomandwealthteam-blip/ARKHEIA--CPS-- frontend/styles.css
      colors: {
        ink: "#E8EDF6", // --text
        paper: "#0F1420", // --bg
        card: "#1A2232", // --card
        line: "#263249", // --card-edge
        muted: "#9AA7BD", // --muted
        signal: "#4F8CFF", // --accent
        "signal-dark": "#3A6FD8", // --accent-dark
        // Existing bg-white panels become dark card surfaces; true-white
        // text for bg-signal buttons is restored in src/index.css.
        white: "#1A2232",
        risk: {
          low: "#3ECF8E", // --ok
          moderate: "#F0B429", // --warn
          elevated: "#F08C4F", // interpolated between --warn and --error
          high: "#EF5350", // --error
        },
      },
      fontFamily: {
        display: ["'IBM Plex Mono'", "monospace"],
        body: ["'Inter'", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
