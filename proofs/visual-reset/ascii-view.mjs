// Render a screenshot as a coarse ASCII color-class grid (24x15) to "see" the
// layout without image support. Classes: . sky, ~ ocean, # sand, W cream wall,
// M wood/beige, K dark, R red, G green, B blue-beige, ? other.
import { chromium } from 'playwright';
import fs from 'fs';
const path = process.argv[2];
const COLS = 48, ROWS = 27;
const buf = fs.readFileSync(path);
const b64 = buf.toString('base64');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.setContent('<canvas id="c"></canvas>');
const result = await page.evaluate(async ({ b64, COLS, ROWS }) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const canvas = document.getElementById('c'); canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const cls = (r,g,b) => {
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b);
    if (mx<70) return 'K';
    if (r>200 && g<80 && b<80) return 'R';
    if (g>150 && r<110 && b<120) return 'G';
    if (b>160 && b>r+20 && b>=g) return '.';
    if (g>110 && b>120 && g>=b-30 && r<190) return '~';
    if (r>200 && g>185 && b<195 && r>=g && g>b) return '#';
    if (r>175 && g>165 && b>120 && (mx-mn)<80) return 'W';
    if (r>80 && r<200 && r>=g && g>=b) return 'M';
    if (b>=r && b>=g && r>110) return 'B';
    return '?';
  };
  const grid = [];
  for (let ry=0; ry<ROWS; ry++) {
    let line = '';
    for (let cx=0; cx<COLS; cx++) {
      const x = Math.floor((cx+0.5)*img.width/COLS);
      const y = Math.floor((ry+0.5)*img.height/ROWS);
      const i=(y*img.width+x)*4;
      line += cls(data[i],data[i+1],data[i+2]);
    }
    grid.push(line);
  }
  return grid;
}, { b64, COLS, ROWS });
console.log(result.join('\n'));
await browser.close();
