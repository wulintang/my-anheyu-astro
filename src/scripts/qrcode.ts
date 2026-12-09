/*
 * 轻量 QR Code 生成器（纯实现，无依赖）。
 * 用于文章分享海报：把文章 URL 编成二维码绘制到 canvas。
 * 移植自 Nayuki 的 QR Code generator（MIT），只保留 byte 模式 + 纠错级别 M。
 * 支持版本 1-40，容量足够放任意文章链接。
 */

const ECC_CODEWORDS_PER_BLOCK: number[] = [
  -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26,
  26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
];
const NUM_ERROR_CORRECTION_BLOCKS: number[] = [
  -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14,
  16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
];

function numRawDataModules(ver: number): number {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) result -= 36;
  }
  return result;
}

function numDataCodewords(ver: number): number {
  return (
    numRawDataModules(ver) / 8 -
    ECC_CODEWORDS_PER_BLOCK[ver] * NUM_ERROR_CORRECTION_BLOCKS[ver]
  );
}

function reedSolomonMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function reedSolomonDivisor(degree: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < degree - 1; i++) result.push(0);
  result.push(1);
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = reedSolomonMultiply(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = reedSolomonMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data: number[], divisor: number[]): number[] {
  const result = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] ^= reedSolomonMultiply(coef, factor);
    });
  }
  return result;
}

function getBit(x: number, i: number): boolean {
  return ((x >>> i) & 1) !== 0;
}

function utf8Bytes(text: string): number[] {
  const out: number[] = [];
  const enc = new TextEncoder().encode(text);
  for (const b of enc) out.push(b);
  return out;
}

/** 生成二维码布尔矩阵，true = 黑块。 */
export function generateQrMatrix(text: string): boolean[][] {
  const data = utf8Bytes(text);

  // 选择最小可用版本（byte 模式，纠错 M）
  let version = 0;
  for (let v = 1; v <= 40; v++) {
    const ccbits = v <= 9 ? 8 : 16;
    const capacityBits = numDataCodewords(v) * 8;
    if (4 + ccbits + data.length * 8 <= capacityBits) {
      version = v;
      break;
    }
  }
  if (!version) throw new Error('QR: 内容过长');

  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  // ---------- 构造数据位流 ----------
  const bits: number[] = [];
  const appendBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  appendBits(0b0100, 4); // byte mode
  appendBits(data.length, version <= 9 ? 8 : 16);
  for (const b of data) appendBits(b, 8);

  const capacityBits = numDataCodewords(version) * 8;
  appendBits(0, Math.min(4, capacityBits - bits.length)); // terminator
  appendBits(0, (8 - (bits.length % 8)) % 8); // 对齐到字节
  const pad = [0xec, 0x11];
  let padIndex = 0;
  while (bits.length < capacityBits) {
    appendBits(pad[padIndex % 2], 8);
    padIndex++;
  }

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCodewords.push(b);
  }

  // ---------- 分块 + 纠错 ----------
  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[version];
  const eccLen = ECC_CODEWORDS_PER_BLOCK[version];
  const shortBlockLen = Math.floor(dataCodewords.length / numBlocks);
  const numShortBlocks = numBlocks - (dataCodewords.length % numBlocks);
  const blocks: { data: number[]; ecc: number[] }[] = [];
  const divisor = reedSolomonDivisor(eccLen);
  let offset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const len = shortBlockLen + (i < numShortBlocks ? 0 : 1);
    const blockData = dataCodewords.slice(offset, offset + len);
    offset += len;
    blocks.push({ data: blockData, ecc: reedSolomonRemainder(blockData, divisor) });
  }

  // ---------- 交织数据 + 纠错码 ----------
  const codewords: number[] = [];
  for (let col = 0; col < shortBlockLen + 1; col++) {
    for (let i = 0; i < numBlocks; i++) {
      if (col < blocks[i].data.length) codewords.push(blocks[i].data[col]);
    }
  }
  for (let col = 0; col < eccLen; col++) {
    for (let i = 0; i < numBlocks; i++) codewords.push(blocks[i].ecc[col]);
  }

  // ---------- 绘制功能图形 ----------
  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };

  // 定时图案（先画，随后 finder 会覆盖其落在三角的部分）
  for (let i = 0; i < size; i++) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }

  // 定位图案（三个角）
  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunction(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  // 对齐图案
  const alignPos: number[] = [];
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (numAlign * 2 - 2)) * 2;
    for (let pos = size - 7; alignPos.length < numAlign; pos -= step) alignPos.unshift(pos);
    for (let i = 0; i < numAlign; i++) {
      for (let j = 0; j < numAlign; j++) {
        if (
          (i === 0 && j === 0) ||
          (i === 0 && j === numAlign - 1) ||
          (i === numAlign - 1 && j === 0)
        ) {
          continue;
        }
        const cx = alignPos[j];
        const cy = alignPos[i];
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }
  }

  // 版本信息（version >= 7）
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const verBits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = getBit(verBits, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunction(a, b, bit);
      setFunction(b, a, bit);
    }
  }

  // 格式信息占位（纠错 M = 0b00，mask 用 0）
  const drawFormatBits = (mask: number) => {
    const data = (0 << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const formatBits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFunction(8, i, getBit(formatBits, i));
    setFunction(8, 7, getBit(formatBits, 6));
    setFunction(8, 8, getBit(formatBits, 7));
    setFunction(7, 8, getBit(formatBits, 8));
    for (let i = 9; i < 15; i++) setFunction(14 - i, 8, getBit(formatBits, i));
    for (let i = 0; i < 8; i++) setFunction(size - 1 - i, 8, getBit(formatBits, i));
    for (let i = 8; i < 15; i++) setFunction(8, size - 15 + i, getBit(formatBits, i));
    setFunction(8, size - 8, true);
  };
  drawFormatBits(0);

  // ---------- 放置码字（蛇形，跳过功能格） ----------
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // 跳过垂直定时列
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && bitIndex < codewords.length * 8) {
          modules[y][x] = getBit(codewords[bitIndex >>> 3], 7 - (bitIndex & 7));
          bitIndex++;
        }
      }
    }
  }

  // ---------- 应用 mask 0 ----------
  // 固定 mask 0（Nayuki 证明任意 mask 都可读，0 只是不一定最优）。
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isFunction[y][x] && (x + y) % 2 === 0) modules[y][x] = !modules[y][x];
    }
  }
  drawFormatBits(0);

  return modules;
}

/** 把二维码矩阵画到 canvas（含 quiet zone），返回 data URL。 */
export function qrToDataUrl(text: string, sizePx = 120): string {
  const matrix = generateQrMatrix(text);
  const dim = matrix.length;
  const quiet = 2;
  const total = dim + quiet * 2;
  const scale = Math.max(1, Math.floor(sizePx / total));
  const canvas = document.createElement('canvas');
  canvas.width = total * scale;
  canvas.height = total * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建二维码 Canvas');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      if (matrix[y][x]) {
        ctx.fillRect(
          (x + quiet) * scale,
          (y + quiet) * scale,
          scale,
          scale
        );
      }
    }
  }
  return canvas.toDataURL('image/png');
}
