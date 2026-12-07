/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FBF8F3',
        sand: '#F3EDE3',
        ink: { DEFAULT: '#14284B', soft: '#3C4C6B', mute: '#5B6880' },
        teal: { DEFAULT: '#137F7B', light: '#D7EFEC', dark: '#0E625F' },
        leaf: { DEFAULT: '#2A7D52', light: '#DDF0E4' },
        coral: { DEFAULT: '#B4432F', light: '#FBE5DF' },
        amber: { light: '#FCF0D6', DEFAULT: '#8A5A00' },
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: { xl2: '1.25rem', xl3: '1.75rem' },
      boxShadow: { soft: '0 6px 24px -10px rgba(20,40,75,.25)' },
    },
  },
  plugins: [],
}
