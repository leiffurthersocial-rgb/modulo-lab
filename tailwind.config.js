/** @type {import('tailwindcss').Config} */
/** Token colour that also supports Tailwind opacity modifiers (e.g. bg-accent/40) via color-mix. */
const v =
  (name) =>
  ({ opacityValue } = {}) =>
    opacityValue === undefined || opacityValue === '1'
      ? `var(--${name})`
      : `color-mix(in oklch, var(--${name}) ${
          isNaN(Number(opacityValue))
            ? `calc(${opacityValue} * 100%)`
            : `${Math.round(Number(opacityValue) * 100)}%`
        }, transparent)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    fontFamily: {
      sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
    },
    fontSize: {
      '2xs': ['11px', { lineHeight: '14px' }],
      xs: ['12px', { lineHeight: '16px' }],
      sm: ['13px', { lineHeight: '18px' }],
      base: ['14px', { lineHeight: '20px' }],
      md: ['16px', { lineHeight: '22px', letterSpacing: '-0.01em' }],
      lg: ['20px', { lineHeight: '26px', letterSpacing: '-0.02em' }],
      xl: ['24px', { lineHeight: '30px', letterSpacing: '-0.02em' }],
    },
    extend: {
      screens: {
        // Touch-first devices (iPad): bigger hit targets; no hover
        touch: { raw: '(pointer: coarse)' },
        hoverless: { raw: '(hover: none)' },
      },
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        muted: v('muted'),
        line: v('border'),
        'line-strong': v('border-strong'),
        fg: v('text'),
        'fg-2': v('text-2'),
        'fg-3': v('text-3'),
        accent: v('accent'),
        'accent-fg': v('accent-fg'),
        'accent-soft': v('accent-soft'),
        danger: v('danger'),
        warn: v('warn'),
        ok: v('ok'),
      },
      borderRadius: { DEFAULT: '6px', md: '6px', lg: '8px' },
      boxShadow: {
        pop: '0 8px 24px -8px rgb(0 0 0 / 0.14), 0 2px 6px -2px rgb(0 0 0 / 0.06)',
      },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.8,.2,1)' },
      transitionDuration: { DEFAULT: '140ms' },
      keyframes: {
        'fade-in': {
          from: { opacity: 0, transform: 'translateY(-2px)' },
          to: { opacity: 1, transform: 'none' },
        },
      },
      animation: { 'fade-in': 'fade-in 140ms cubic-bezier(.2,.8,.2,1)' },
    },
  },
  plugins: [],
};
