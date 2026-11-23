/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        coastal: {
          black: '#0d0b0a',
          dark: '#1a1410',
          brown: '#3d2b1f',
          coffee: '#6b4423',
          orange: '#e67e22',
          cream: '#f5e6d3',
          sand: '#d4c4b0',
          muted: '#8b7355',
        },
      },
      fontFamily: {
        display: ['Playfair Display', 'Georgia', 'serif'],
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
      },
      backdropBlur: {
        glass: '12px',
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0,0,0,0.37)',
        glow: '0 0 20px rgba(230, 126, 34, 0.3)',
      },
      animation: {
        'login-glow': 'login-glow 3s ease-in-out infinite',
        shimmer: 'shimmer 2.5s ease-in-out infinite',
      },
      keyframes: {
        'login-glow': {
          '0%, 100%': { boxShadow: '0 0 20px rgba(230, 126, 34, 0.25)' },
          '50%': { boxShadow: '0 0 32px rgba(230, 126, 34, 0.45)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% center' },
          '100%': { backgroundPosition: '200% center' },
        },
      },
    },
  },
  plugins: [],
};
