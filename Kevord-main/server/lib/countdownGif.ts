// Pure-TypeScript animated GIF89a countdown timer generator (zero native deps, Vercel-safe).
// Generates a crisp rounded pill showing "EXPIRES IN MM:SS" counting down second-by-second,
// transitioning from violet (>60s) -> amber (<=60s) -> red "CODE EXPIRED" (0s).

const WIDTH = 228;
const HEIGHT = 42;
const PIXEL_SCALE = 2; // 2x crisp bitmap font glyphs

// 16-color global palette (4-bit depth, minCodeSize = 4)
const PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [255, 255, 255], // 0: outer background (#FFFFFF)
  [245, 243, 255], // 1: violet pill bg (#F5F3FF)
  [196, 181, 253], // 2: violet pill border (#C4B5FD)
  [91, 33, 182], // 3: violet text / icon (#5B21B6)
  [254, 243, 199], // 4: amber pill bg (#FEF3C7)
  [252, 211, 77], // 5: amber pill border (#FCD34D)
  [146, 64, 14], // 6: amber text / icon (#92400E)
  [254, 226, 226], // 7: red pill bg (#FEE2E2)
  [252, 165, 165], // 8: red pill border (#FCA5A5)
  [220, 38, 38], // 9: red text / icon (#DC2626)
  [255, 255, 255], // 10..15 unused
  [255, 255, 255],
  [255, 255, 255],
  [255, 255, 255],
  [255, 255, 255],
  [255, 255, 255],
];

// Clean 5x7 uppercase bitmap glyphs
const FONT_5X7: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
};

// Minimalist 10x10 clock icon bitmap
const CLOCK_ICON: string[] = [
  '0011111100',
  '0110000110',
  '1100110011',
  '1000100001',
  '1000100001',
  '1000111001',
  '1000000001',
  '1100000011',
  '0110000110',
  '0011111100',
];

type PillTheme = 'violet' | 'amber' | 'red';

function themeColors(theme: PillTheme): {bg: number; border: number; fg: number} {
  if (theme === 'red') return {bg: 7, border: 8, fg: 9};
  if (theme === 'amber') return {bg: 4, border: 5, fg: 6};
  return {bg: 1, border: 2, fg: 3};
}

function getThemeForSeconds(sec: number): PillTheme {
  if (sec <= 0) return 'red';
  if (sec <= 60) return 'amber';
  return 'violet';
}

function drawPillFrame(text: string, theme: PillTheme): Uint8Array {
  const buf = new Uint8Array(WIDTH * HEIGHT); // initialized to 0 (white)
  const {bg, border, fg} = themeColors(theme);
  const radius = Math.floor(HEIGHT / 2) - 1;
  const cxLeft = radius + 1;
  const cxRight = WIDTH - radius - 2;
  const cy = HEIGHT / 2 - 0.5;
  const rOuterSq = radius * radius;
  const rInnerSq = (radius - 1.5) * (radius - 1.5);

  // Fill rounded pill + crisp 1.5px border
  for (let y = 0; y < HEIGHT; y += 1) {
    const dy = y - cy;
    for (let x = 0; x < WIDTH; x += 1) {
      let dx = 0;
      if (x < cxLeft) dx = cxLeft - x;
      else if (x > cxRight) dx = x - cxRight;

      const distSq = dx * dx + dy * dy;
      if (distSq <= rInnerSq) {
        buf[y * WIDTH + x] = bg;
      } else if (distSq <= rOuterSq) {
        buf[y * WIDTH + x] = border;
      }
    }
  }

  // Measure text + clock icon width
  const glyphW = 5 * PIXEL_SCALE;
  const glyphH = 7 * PIXEL_SCALE;
  const charGap = 2;
  const iconScale = 2;
  const iconW = 10 * iconScale;
  const iconGap = 9;
  const textW = text.length * glyphW + Math.max(0, text.length - 1) * charGap;
  const totalW = iconW + iconGap + textW;
  const startX = Math.floor((WIDTH - totalW) / 2);

  // Draw clock icon
  const iconY = Math.floor((HEIGHT - 10 * iconScale) / 2);
  for (let row = 0; row < CLOCK_ICON.length; row += 1) {
    const line = CLOCK_ICON[row];
    for (let col = 0; col < line.length; col += 1) {
      if (line[col] !== '1') continue;
      for (let sy = 0; sy < iconScale; sy += 1) {
        for (let sx = 0; sx < iconScale; sx += 1) {
          const px = startX + col * iconScale + sx;
          const py = iconY + row * iconScale + sy;
          if (px >= 0 && px < WIDTH && py >= 0 && py < HEIGHT) {
            buf[py * WIDTH + px] = fg;
          }
        }
      }
    }
  }

  // Draw text
  let cursorX = startX + iconW + iconGap;
  const textY = Math.floor((HEIGHT - glyphH) / 2);
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const glyph = FONT_5X7[ch] ?? FONT_5X7[' '];
    for (let row = 0; row < 7; row += 1) {
      const line = glyph[row];
      for (let col = 0; col < 5; col += 1) {
        if (line[col] !== '1') continue;
        for (let sy = 0; sy < PIXEL_SCALE; sy += 1) {
          for (let sx = 0; sx < PIXEL_SCALE; sx += 1) {
            const px = cursorX + col * PIXEL_SCALE + sx;
            const py = textY + row * PIXEL_SCALE + sy;
            if (px >= 0 && px < WIDTH && py >= 0 && py < HEIGHT) {
              buf[py * WIDTH + px] = fg;
            }
          }
        }
      }
    }
    cursorX += glyphW + charGap;
  }

  return buf;
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): Buffer {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxCodeLimit = 4096;

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let table = new Map<number, number>();

  const outBytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const emitCode = (code: number) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      outBytes.push(bitBuffer & 0xff);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };

  const resetTable = () => {
    table = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitCode(clearCode);
  let prefix = indices[0] ?? 0;

  for (let i = 1; i < indices.length; i += 1) {
    const pixel = indices[i];
    const key = (prefix << 8) | pixel;
    const found = table.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      emitCode(prefix);
      if (nextCode < maxCodeLimit) {
        table.set(key, nextCode);
        if (nextCode === 1 << codeSize && codeSize < 12) {
          codeSize += 1;
        }
        nextCode += 1;
      } else {
        emitCode(clearCode);
        resetTable();
      }
      prefix = pixel;
    }
  }

  emitCode(prefix);
  emitCode(eoiCode);
  if (bitCount > 0) {
    outBytes.push(bitBuffer & 0xff);
  }

  // Split into GIF sub-blocks (max 255 bytes each)
  const blocks: number[] = [minCodeSize];
  for (let i = 0; i < outBytes.length; i += 255) {
    const chunk = outBytes.slice(i, i + 255);
    blocks.push(chunk.length, ...chunk);
  }
  blocks.push(0x00);
  return Buffer.from(blocks);
}

function writeU16LE(val: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(val & 0xffff, 0);
  return b;
}

function formatTimerLabel(seconds: number): string {
  if (seconds <= 0) return 'CODE EXPIRED';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `EXPIRES ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function generateCountdownGif(
  remainingSeconds: number,
  options?: {maxFrames?: number}
): Buffer {
  const clampedStart = Math.max(0, Math.min(300, Math.ceil(remainingSeconds)));
  const maxFrames = Math.max(1, Math.min(301, options?.maxFrames ?? 301));
  const chunks: Buffer[] = [];

  // GIF89a header + Logical Screen Descriptor (4-bit global color table -> 16 colors)
  chunks.push(Buffer.from('GIF89a', 'ascii'));
  chunks.push(writeU16LE(WIDTH));
  chunks.push(writeU16LE(HEIGHT));
  // Packed: GCT flag=1, color res=3 (4-bit), sort=0, GCT size=3 (2^(3+1)=16 colors) -> 0b10110011 = 0xB3
  chunks.push(Buffer.from([0xb3, 0x00, 0x00]));

  // Global Color Table
  const gct = Buffer.alloc(PALETTE.length * 3);
  for (let i = 0; i < PALETTE.length; i += 1) {
    gct[i * 3] = PALETTE[i][0];
    gct[i * 3 + 1] = PALETTE[i][1];
    gct[i * 3 + 2] = PALETTE[i][2];
  }
  chunks.push(gct);

  // Build frame sequence from clampedStart down to 0 (capped by maxFrames).
  // Omit NETSCAPE2.0 looping so the countdown plays ONCE and stops on 00:00 / CODE EXPIRED.
  const endSec = Math.max(0, clampedStart - (maxFrames - 1));
  let prevFrame: Uint8Array | null = null;
  let prevTheme: PillTheme | null = null;

  for (let sec = clampedStart; sec >= endSec; sec -= 1) {
    const theme = getThemeForSeconds(sec);
    const full = drawPillFrame(formatTimerLabel(sec), theme);
    const delayCs = sec === 0 ? 0 : 100; // 100 centiseconds = 1.00s

    // Graphic Control Extension (disposal=1 keep frame in place so dirty-rect updates work cleanly)
    chunks.push(
      Buffer.from([0x21, 0xf9, 0x04, 0x04, delayCs & 0xff, (delayCs >> 8) & 0xff, 0x00, 0x00])
    );

    if (!prevFrame || prevTheme !== theme) {
      // Full frame when starting or when pill color theme switches (violet -> amber -> red)
      chunks.push(
        Buffer.concat([
          Buffer.from([0x2c]),
          writeU16LE(0),
          writeU16LE(0),
          writeU16LE(WIDTH),
          writeU16LE(HEIGHT),
          Buffer.from([0x00]),
        ])
      );
      chunks.push(lzwEncode(full, 4));
    } else {
      // Compute tight dirty rectangle containing only changed digit pixels
      let minX = WIDTH;
      let minY = HEIGHT;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < HEIGHT; y += 1) {
        const rowOff = y * WIDTH;
        for (let x = 0; x < WIDTH; x += 1) {
          if (full[rowOff + x] !== prevFrame[rowOff + x]) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX < minX) {
        // Identical frame fallback: 1x1 pixel
        minX = 0;
        minY = 0;
        maxX = 0;
        maxY = 0;
      }

      const subW = maxX - minX + 1;
      const subH = maxY - minY + 1;
      const subBuf = new Uint8Array(subW * subH);
      for (let y = 0; y < subH; y += 1) {
        const srcOff = (minY + y) * WIDTH + minX;
        subBuf.set(full.subarray(srcOff, srcOff + subW), y * subW);
      }

      chunks.push(
        Buffer.concat([
          Buffer.from([0x2c]),
          writeU16LE(minX),
          writeU16LE(minY),
          writeU16LE(subW),
          writeU16LE(subH),
          Buffer.from([0x00]),
        ])
      );
      chunks.push(lzwEncode(subBuf, 4));
    }

    prevFrame = full;
    prevTheme = theme;
  }

  // GIF Trailer
  chunks.push(Buffer.from([0x3b]));
  return Buffer.concat(chunks);
}
