// Analyze PNG regions: distinct 5-bit buckets, mean RGB, blue-ish sky fraction.
import { chromium } from 'playwright';
import fs from 'fs';
const files = JSON.parse(process.env.FILES);
const browser = await chromium.launch({ headless: true });
for (const [label, path] of Object.entries(files)) {
  const buf = fs.readFileSync(path);
  const b64 = buf.toString('base64');
  const page = await browser.newPage();
  await page.setContent('<canvas id="c"></canvas>');
  const stats = await page.evaluate(async ({b64, width, height}) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const canvas = document.getElementById('c');
    canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    const reg = (x0,y0,x1,y1) => {
      const distinct = new Set(); let sum=0,n=0,bluePx=0,total=0;
      for (let y=y0; y<y1; y+=3) for (let x=x0; x<x1; x+=3) {
        const i=(y*img.width+x)*4; const r=data[i],g=data[i+1],b=data[i+2];
        distinct.add(((r>>3)<<10)|((g>>3)<<5)|(b>>3));
        sum+=r+g+b; n+=3; total++;
        if (b>150 && b>r && (b-r)>25) bluePx++;
      }
      return { buckets: distinct.size, meanRgb: Math.round(sum/n), blueFrac: +(bluePx/total).toFixed(3) };
    };
    const W=img.width, H=img.height;
    return {
      full: reg(0,0,W,H),
      leftWindow: reg(Math.floor(W*0.04), Math.floor(H*0.1), Math.floor(W*0.32), Math.floor(H*0.72)),
      centerDesk: reg(Math.floor(W*0.3), Math.floor(H*0.35), Math.floor(W*0.75), Math.floor(H*0.8)),
    };
  }, {b64, width:0, height:0});
  console.log(label, JSON.stringify(stats));
  await page.close();
}
await browser.close();
