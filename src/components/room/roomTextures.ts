import * as THREE from 'three';

// Instant Procedural & Photographic Texture Manager
// Ensures 100% instant render on frame 1 without Suspense hangs

class TextureManager {
  private loader = new THREE.TextureLoader();

  // 0. Warm Honey-Oak Plank Floor Texture
  // Replaces the flat near-black floor so the raking daylight actually lands on
  // something, and the contact shadows become readable. Lighter than the desk teak.
  public getFloorTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#b98a55';
      ctx.fillRect(0, 0, 1024, 1024);

      const plankH = 128;
      for (let r = 0; r < 8; r++) {
        const y0 = r * plankH;
        // Plank end joints (staggered)
        ctx.fillStyle = 'rgba(64, 32, 8, 0.55)';
        const off = (r % 2) * 128;
        for (let px = -128; px < 1024 + 128; px += 256) {
          ctx.fillRect(px + off, y0, 4, plankH);
        }
        // Longitudinal joint line
        ctx.fillStyle = 'rgba(64, 32, 8, 0.6)';
        ctx.fillRect(0, y0, 1024, 4);
        // Wood grain streaks
        for (let i = 0; i < 46; i++) {
          const gx = Math.random() * 1024;
          const gy = y0 + 10 + Math.random() * (plankH - 20);
          ctx.strokeStyle = `rgba(${86 + Math.random() * 44}, ${48 + Math.random() * 24}, ${14 + Math.random() * 14}, ${0.14 + Math.random() * 0.18})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.quadraticCurveTo(gx + 42, gy + (Math.random() * 20 - 10), gx + 92, gy + (Math.random() * 30 - 15));
          ctx.stroke();
        }
        // Knots
        for (let k = 0; k < 2; k++) {
          const kx = Math.random() * 1024;
          const ky = y0 + 20 + Math.random() * (plankH - 40);
          ctx.fillStyle = 'rgba(74, 40, 12, 0.5)';
          ctx.beginPath();
          ctx.ellipse(kx, ky, 7, 4, Math.random(), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Warm satin sheen
      const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
      grad.addColorStop(0, 'rgba(255, 238, 205, 0.12)');
      grad.addColorStop(1, 'rgba(45, 22, 6, 0.2)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 1024);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 0b. Subtle Lime-Washed Plaster Wall Texture
  // Breaks up the flat single-color walls with fine stucco mottling.
  public getStuccoTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f3efe0';
      ctx.fillRect(0, 0, 512, 512);

      // Fine plaster speckle
      for (let i = 0; i < 9000; i++) {
        const v = 140 + Math.random() * 70;
        ctx.fillStyle = `rgba(${v}, ${v - 4}, ${v - 28}, ${0.05 + Math.random() * 0.07})`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 1.4, 1.4);
      }
      // Soft broad mottling patches
      for (let i = 0; i < 26; i++) {
        const cx = Math.random() * 512;
        const cy = Math.random() * 512;
        const r = 60 + Math.random() * 140;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(210, 200, 175, ${0.03 + Math.random() * 0.05})`);
        g.addColorStop(1, 'rgba(210, 200, 175, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      // Faint vertical lime-wash brush streaks
      for (let i = 0; i < 60; i++) {
        const x = Math.random() * 512;
        ctx.strokeStyle = `rgba(235, 228, 205, ${0.03 + Math.random() * 0.05})`;
        ctx.lineWidth = 3 + Math.random() * 6;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (Math.random() * 30 - 15), 512);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 0c. Beige 1990s Keyboard Texture (top-down)
  public getKeyboardTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#cbbda6';
      ctx.fillRect(0, 0, 1024, 420);

      const key = (x: number, y: number, w: number, h: number, color = '#b3a68e') => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.roundRect(x, y + h - 2.5, w, 2.5, 4);
        ctx.fill();
      };
      const row = (y: number, count: number, off: number) => {
        const kw = 62;
        const gap = 5;
        for (let c = 0; c < count; c++) key(off + c * (kw + gap), y, kw, 40);
      };

      // Function row
      row(16, 14, 10);
      // Main staggered rows
      row(74, 14, 10);
      row(124, 13, 14);
      row(174, 13, 14);
      row(224, 12, 16);
      // Space bar + nav cluster
      key(300, 274, 420, 42);
      key(944, 274, 58, 42);
      key(830, 274, 64, 42);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 1. Teak Wood Desk Texture
  public getWoodDeskTexture(): THREE.Texture {
    // Generate instant procedural high-res wood texture
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#4a2c16';
      ctx.fillRect(0, 0, 512, 512);

      // Wood grain lines
      for (let y = 0; y < 512; y += 2) {
        const val = Math.sin(y * 0.05) * 15 + Math.sin(y * 0.015) * 20;
        ctx.fillStyle = `rgba(74, 38, 14, ${0.4 + (val + 35) / 100 * 0.4})`;
        ctx.fillRect(0, y, 512, 2);
      }

      // Warm highlight sheen
      const grad = ctx.createLinearGradient(0, 0, 512, 512);
      grad.addColorStop(0, 'rgba(255, 200, 150, 0.15)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);

    // Upgrade with photographic texture once loaded
    this.loader.load('/textures/wood_desk.jpg', (photoTex) => {
      photoTex.wrapS = THREE.RepeatWrapping;
      photoTex.wrapT = THREE.RepeatWrapping;
      photoTex.repeat.set(2, 2);
      photoTex.colorSpace = THREE.SRGBColorSpace;
      tex.image = photoTex.image;
      tex.needsUpdate = true;
    });

    return tex;
  }

  // 2. Caribbean Beach Panoramic Window Texture
  public getBeachTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 380);
      skyGrad.addColorStop(0, '#0ea5e9');
      skyGrad.addColorStop(0.5, '#38bdf8');
      skyGrad.addColorStop(1, '#dff3ff');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, 1024, 380);

      // Sun glow
      const sunGrad = ctx.createRadialGradient(820, 100, 6, 820, 100, 120);
      sunGrad.addColorStop(0, 'rgba(255, 251, 235, 1)');
      sunGrad.addColorStop(0.25, 'rgba(255, 243, 205, 0.9)');
      sunGrad.addColorStop(1, 'rgba(255, 243, 205, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(700, -20, 240, 240);
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(820, 100, 40, 0, Math.PI * 2);
      ctx.fill();

      // Puffy tropical clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      const drawCloud = (cx: number, cy: number, r: number) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.7, cy - r * 0.2, r * 0.75, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.7, cy, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      };
      drawCloud(240, 120, 38);
      drawCloud(560, 90, 46);

      // Distant island / headland silhouette on the horizon
      ctx.fillStyle = '#1e6b5c';
      ctx.beginPath();
      ctx.moveTo(180, 380);
      ctx.quadraticCurveTo(260, 300, 380, 380);
      ctx.closePath();
      ctx.fill();

      // Turquoise Ocean
      const oceanGrad = ctx.createLinearGradient(0, 380, 0, 540);
      oceanGrad.addColorStop(0, '#0e7490');
      oceanGrad.addColorStop(0.3, '#12b8ab');
      oceanGrad.addColorStop(1, '#22d3ee');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, 380, 1024, 160);

      // Near-shore turquoise shallows
      const shallowGrad = ctx.createLinearGradient(0, 540, 0, 600);
      shallowGrad.addColorStop(0, '#22d3ee');
      shallowGrad.addColorStop(1, '#7ce8df');
      ctx.fillStyle = shallowGrad;
      ctx.fillRect(0, 540, 1024, 60);

      // Foam / wave bands
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const y = 460 + i * 26;
        ctx.beginPath();
        for (let x = 0; x < 1024; x += 16) {
          const yy = y + Math.sin(x * 0.03 + i) * 5;
          x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }

      // White sand shore with texture
      const sandGrad = ctx.createLinearGradient(0, 600, 0, 640);
      sandGrad.addColorStop(0, '#fef7d8');
      sandGrad.addColorStop(1, '#f6e3a8');
      ctx.fillStyle = sandGrad;
      ctx.fillRect(0, 600, 1024, 40);
      ctx.fillStyle = 'rgba(214, 188, 130, 0.25)';
      for (let i = 0; i < 240; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * 1024, 600 + Math.random() * 40, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Palm tree silhouettes framing the left & right edges
      const drawPalm = (px: number, py: number, s: number, lean: number) => {
        ctx.strokeStyle = '#065f46';
        ctx.lineWidth = 10 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + lean * 40 * s, py - 90 * s, px + lean * 90 * s, py - 190 * s);
        ctx.stroke();
        // Fronds
        ctx.fillStyle = '#0b6b45';
        for (let f = 0; f < 6; f++) {
          const a = -Math.PI / 2 + (f - 2.5) * 0.42;
          const tipX = px + lean * 90 * s + Math.cos(a) * 78 * s;
          const tipY = py - 190 * s + Math.sin(a) * 78 * s;
          ctx.beginPath();
          ctx.moveTo(px + lean * 90 * s, py - 190 * s);
          ctx.quadraticCurveTo(
            (px + lean * 90 * s + tipX) / 2,
            (py - 190 * s + tipY) / 2 - 14 * s,
            tipX,
            tipY
          );
          ctx.quadraticCurveTo(
            (px + lean * 90 * s + tipX) / 2,
            (py - 190 * s + tipY) / 2,
            px + lean * 90 * s,
            py - 190 * s
          );
          ctx.fill();
        }
      };
      drawPalm(80, 470, 1.15, -0.6);
      drawPalm(944, 500, 0.95, 0.75);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    // Load high-resolution photograph
    this.loader.load('/textures/caribbean_beach.jpg', (photoTex) => {
      photoTex.colorSpace = THREE.SRGBColorSpace;
      tex.image = photoTex.image;
      tex.needsUpdate = true;
    });

    return tex;
  }

  // 3. Byte Magazine August 1994 Cover Texture
  public getByteMagazineTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, 400, 560);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px sans-serif';
      ctx.fillText('BYTE', 28, 65);
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('AUGUST 1994 · THE FUTURE OF COMPUTING', 28, 95);

      ctx.fillStyle = '#1e1e1e';
      ctx.fillRect(20, 120, 360, 320);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('PENTIUM vs POWERPC', 36, 170);
      ctx.font = '16px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('BENCHMARK SHOOTOUT', 36, 205);
      ctx.fillText('• OS/2 WARP 3.0 PREVIEW', 36, 260);
      ctx.fillText('• 32-BIT VISUAL BASIC', 36, 300);
      ctx.fillText('• CARIBBEAN RESORT TECH', 36, 340);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.loader.load('/textures/byte_magazine.jpg', (photoTex) => {
      photoTex.colorSpace = THREE.SRGBColorSpace;
      tex.image = photoTex.image;
      tex.needsUpdate = true;
    });

    return tex;
  }

  // 4. Audio Cassette Tape Texture
  public getCassetteTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 260;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, 400, 260);

      // Label
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(40, 25, 320, 170);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('CARIBBEAN CHILLOUT 1994', 55, 60);
      ctx.font = '12px monospace';
      ctx.fillText('SIDE A: DUB & REGGAE CLASSICS', 55, 82);
      ctx.fillText('TDK D-90 · NORMAL BIAS', 55, 102);

      // Tape windows & hubs
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(100, 120, 200, 55);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(140, 147, 18, 0, Math.PI * 2);
      ctx.arc(260, 147, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.loader.load('/textures/cassette.jpg', (photoTex) => {
      photoTex.colorSpace = THREE.SRGBColorSpace;
      tex.image = photoTex.image;
      tex.needsUpdate = true;
    });

    return tex;
  }
}

export const roomTextures = new TextureManager();
