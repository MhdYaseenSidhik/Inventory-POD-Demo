const v = (n) => `var(--${n})`;
/** All values come from src/styles/tokens.css. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    screens: { xs: '30rem', sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' },
    extend: {
      colors: {
        bg: v('c-bg'), surface: v('c-surface'), raised: v('c-raised'), sunken: v('c-sunken'),
        line: v('c-line'), ink: v('c-ink'), muted: v('c-muted'), faint: v('c-faint'),
        accent: v('c-accent'), 'accent-ink': v('c-accent-ink'), 'accent-soft': v('c-accent-soft'),
        success: v('c-success'), 'success-soft': v('c-success-soft'),
        warning: v('c-warning'), 'warning-soft': v('c-warning-soft'),
        danger: v('c-danger'), 'danger-soft': v('c-danger-soft'),
        info: v('c-info'), 'info-soft': v('c-info-soft'),
        shade: v('c-shade'),
      },
      fontFamily: { sans: v('font-sans') },
      fontSize: {
        xs: [v('fs-12'), v('lh-12')], sm: [v('fs-14'), v('lh-14')], base: [v('fs-16'), v('lh-16')],
        lg: [v('fs-20'), v('lh-20')], xl: [v('fs-24'), v('lh-24')], '2xl': [v('fs-32'), v('lh-32')],
      },
      spacing: { 1: v('s-1'), 2: v('s-2'), 3: v('s-3'), 4: v('s-4'), 6: v('s-6'), 8: v('s-8'), 12: v('s-12'), 16: v('s-16'),
        ctl: v('h-ctl'), 'ctl-lg': v('h-ctl-lg'), nav: v('w-nav') },
      borderRadius: { sm: v('r-sm'), md: v('r-md'), full: '9999px' },
      boxShadow: { 1: v('e-1'), 2: v('e-2'), 3: v('e-3') },
      maxWidth: { page: v('w-page') },
      transitionDuration: { DEFAULT: v('motion-dur') },
      transitionTimingFunction: { DEFAULT: v('motion-ease') },
    },
  },
  plugins: [],
};
