import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          foreground: 'var(--color-primary-foreground)',
        },
        sage: {
          DEFAULT: 'var(--color-sage)',
          light: 'var(--color-sage-light)',
        },
        olive: 'var(--color-olive)',
        cream: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        terracotta: {
          DEFAULT: 'var(--color-accent)',
          hover: 'var(--color-accent-hover)',
        },
        gold: 'var(--color-gold)',
        ink: {
          DEFAULT: 'var(--color-ink)',
          muted: 'var(--color-ink-muted)',
        },
        border: 'var(--color-border)',
      },
      fontFamily: {
        serif: ['var(--font-serif)'],
        sans: ['var(--font-sans)'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
      },
    },
  },
  plugins: [
    function ({ addVariant }) {
      // Only apply :hover styles on devices that support real hover (mouse/trackpad).
      // Prevents buttons/links from sticking in "hovered" state after a tap on touch screens.
      addVariant('hover', '@media (hover: hover) and (pointer: fine) { &:hover }');
      addVariant(
        'group-hover',
        '@media (hover: hover) and (pointer: fine) { &:is(:where(.group):hover *) }'
      );
    },
  ],
};

export default config;
