/** @type {import('tailwindcss').Config} */
function withCssVar(varName) {
  return ({ opacityValue }) => {
    if (opacityValue === undefined || opacityValue === 1 || opacityValue === '1') {
      return `var(${varName})`;
    }
    if (String(opacityValue).startsWith('var(')) {
      return `color-mix(in srgb, var(${varName}) calc(${opacityValue} * 100%), transparent)`;
    }
    const pct = Math.round(Number(opacityValue) * 1000) / 10;
    return `color-mix(in srgb, var(${varName}) ${pct}%, transparent)`;
  };
}

export default {
  darkMode: 'class',
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      maxWidth: {
        md: '36rem',
      },
      colors: {
        accent: withCssVar('--color-accent'),
        'accent-container': withCssVar('--color-accent-container'),
        'on-accent-container': withCssVar('--color-on-accent-container'),
        'user-digit': withCssVar('--color-user-digit'),
        'completed-digit': withCssVar('--color-completed-digit'),
        scrim: 'var(--bg-scrim)',
        success: withCssVar('--color-success'),
        'on-success': withCssVar('--color-on-success'),
        error: withCssVar('--color-error'),
        'on-error': withCssVar('--color-on-error'),
        'error-container': withCssVar('--color-error-container'),
        'on-error-container': withCssVar('--color-on-error-container'),
        'light-primary': withCssVar('--color-light-primary'),
        'light-on-primary': withCssVar('--color-light-on-primary'),
        'light-primary-container': withCssVar('--color-light-primary-container'),
        'light-on-primary-container': withCssVar('--color-light-on-primary-container'),
        'light-secondary': withCssVar('--color-light-secondary'),
        'light-on-secondary': withCssVar('--color-light-on-secondary'),
        'light-secondary-container': withCssVar('--color-light-secondary-container'),
        'light-on-secondary-container': withCssVar('--color-light-on-secondary-container'),
        'light-surface': withCssVar('--bg-page'),
        'light-surface-container-lowest': withCssVar('--bg-card'),
        'light-surface-container-low': withCssVar('--bg-surface-low'),
        'light-surface-container': withCssVar('--bg-surface-container'),
        'peer-cell': withCssVar('--bg-peer-cell'),
        'light-surface-container-high': withCssVar('--bg-surface-high'),
        'light-on-surface': withCssVar('--color-light-on-surface'),
        'light-on-surface-variant': withCssVar('--color-light-on-surface-variant'),
        'light-outline': withCssVar('--color-light-outline'),
        'light-outline-variant': withCssVar('--color-light-outline-variant'),
        'border-default': 'var(--border-color-default)',
        'border-block': 'var(--border-color-block)',
        'border-cell': 'var(--border-color-cell)',
        'border-divider': 'var(--border-color-divider)',
        'border-disabled': 'var(--border-color-disabled)',
        'border-swatch': 'var(--border-color-swatch)',
      },
      borderWidth: {
        DEFAULT: 'var(--border-width-thin)',
        2: 'var(--border-width-thick)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        modal: 'var(--shadow-modal)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        cell: 'var(--radius-cell)',
        DEFAULT: 'var(--radius-base)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        full: 'var(--radius-full)',
      },
      spacing: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px',
      },
      fontFamily: {
        display: ['"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        headline: ['"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        title: ['"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        body: ['"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        label: ['"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
        sudoku: ['"GoogleSansFlex-number"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'display-lg': ['36px', { lineHeight: '40px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'display-lg-mobile': ['28px', { lineHeight: '32px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'headline-md': ['22px', { lineHeight: '28px', letterSpacing: '-0.2px', fontWeight: '700' }],
        'title-md': ['16px', { lineHeight: '22px', letterSpacing: '0px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '500' }],
        'label-lg': ['13px', { lineHeight: '18px', letterSpacing: '0.2px', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '600' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.2px', fontWeight: '500' }],
        'mono-md': ['14px', { lineHeight: '18px', letterSpacing: '0px', fontWeight: '700' }],
        'mono-xs': ['10px', { lineHeight: '12px', letterSpacing: '0px', fontWeight: '700' }],
      },
      transitionDuration: {
        'tap-feedback': '100ms',
        'mode-switch': '180ms',
      },
      transitionTimingFunction: {
        'tap-feedback': 'ease-out',
        'mode-switch': 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
};
