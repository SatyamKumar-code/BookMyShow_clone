/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bms: {
          crimson: '#F84464',
          'crimson-hover': '#E03554',
          slate: '#1F2533',
          'slate-dark': '#151923',
          canvas: '#F5F5F5',
          card: '#FFFFFF',
          text: '#333333',
          muted: '#666666',
          green: '#1EA83C',
          amber: '#F59E0B',
          booked: '#E5E7EB',
        },
      },
      fontFamily: {
        sans: [
          'Roboto',
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
