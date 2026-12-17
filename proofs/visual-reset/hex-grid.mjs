// Print a hex-color grid of the screenshot (coarse) to read the composition.
import { chromium } from 'playwright';
import fs from 'fs';
const path = process.argv[2];
const COLS = 24, ROWS = 14;
const buf = fs.readFileSync(path);
const b64 = buf.toString('base64');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.setContent('<canvas id="c"></canvas>');
const grid = await page.evaluate(async ({ b64, COLS, ROWS }) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const canvas = document.getElementById('c'); canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const hex = (i) => '#' + [data[i],data[i+1],data[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');
  const g = [];
  for (let ry=0; ry<ROWS; ry++) { let line=''; for (let cx=0; cx<COLS; cx++) { const x=Math.floor((cx+0.5)*img.width/COLS), y=Math.floor((ry+0.5)*img.height/ROWS); line += hex((y*img.width+x)*4)+' '; } g.push(line); }
  return g;
}, { b64, COLS, ROWS });
console.log(grid.join('\n'));
await browser.close();
