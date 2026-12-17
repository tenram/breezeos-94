/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        retro: {
          beige: '#d9cdb8',
          beigelight: '#ede4d4',
          beigedark: '#b8a992',
          teal: '#008080',
          tealdark: '#005f5f',
          cyan: '#00e5ff',
          amber: '#ffb300',
          blue: '#000080',
          gray: '#c0c0c0',
          darkgray: '#808080',
          caribbean: '#00b4d8',
          sand: '#f4e9d8'
        }
      },
      fontFamily: {
        pixel: ['VT323', 'monospace'],
        retro: ['"Courier New"', 'Courier', 'monospace'],
        win95: ['"Segoe UI"', 'Tahoma', 'sans-serif']
      }
    },
  },
  plugins: [],
}
