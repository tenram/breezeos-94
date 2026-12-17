// Color-classification scan of a screenshot: find where sky/ocean/sand/wall/
// wood classes land, and their bounding boxes. Locates the exterior region.
import { chromium } from 'playwright';
import fs from 'fs';

const path = process.argv[2];
const buf = fs.readFileSync(path);
const b64 = buf.toString('base64');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.setContent('<canvas id="c"></canvas>');
const result = await page.evaluate(async (b64) => {
  const img = new Image();
  img.src = 'data:image/png;base64,' + b64;
  await img.decode();
  const canvas = document.getElementById('c');
  canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const W = img.width, H = img.height;
  const classes = {
    sky: { minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, n: 0 },
    ocean: { minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, n: 0 },
    sand: { minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, n: 0 },
    cream: { minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, n: 0 },
    wood: { minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, n: 0 },
    dark: { minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, n: 0 },
  };
  const add = (c, x, y) => { c.n++; c.minX=Math.min(c.minX,x); c.maxX=Math.max(c.maxX,x); c.minY=Math.min(c.minY,y); c.maxY=Math.max(c.maxY,y); };
  for (let y=0; y<H; y+=2) for (let x=0; x<W; x+=2) {
    const i=(y*W+x)*4, r=data[i], g=data[i+1], b=data[i+2];
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b);
    if (b>150 && b>r+25 && b>=g) add(classes.sky, x, y);
    else if (g>120 && b>120 && g>b-40 && r<180) add(classes.ocean, x, y);
    else if (r>200 && g>180 && b<200 && r>=g && g>b) add(classes.sand, x, y);
    else if (r>190 && g>180 && b>140 && (mx-mn)<70) add(classes.cream, x, y);
    else if (r>80 && r<190 && r>=g && g>b && (r-b)>40) add(classes.wood, x, y);
    else if (mx<90) add(classes.dark, x, y);
  }
  const out = {};
  for (const [k,v] of Object.entries(classes)) {
    out[k] = { n: v.n, box: v.n ? [v.minX, v.minY, v.maxX, v.maxY] : null };
  }
  out.dimensions = { width: W, height: H };
  return out;
}, b64);
console.log(JSON.stringify(result, null, 1));
await browser.close();
