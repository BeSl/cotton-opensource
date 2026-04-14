// Скрипт для генерации placeholder изображений для установщика
// Запуск: node generate-placeholders.js

const fs = require('fs');
const path = require('path');

// Простая генерация BMP файлов (24-bit)
function createBMP(width, height, filename) {
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  
  const buffer = Buffer.alloc(fileSize);
  
  // BMP Header
  buffer.write('BM', 0);
  buffer.writeUInt32LE(fileSize, 2);
  buffer.writeUInt32LE(54, 10); // Pixel data offset
  
  // DIB Header (BITMAPINFOHEADER)
  buffer.writeUInt32LE(40, 14); // Header size
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(height, 22);
  buffer.writeUInt16LE(1, 26); // Color planes
  buffer.writeUInt16LE(24, 28); // Bits per pixel
  buffer.writeUInt32LE(0, 30); // Compression (none)
  buffer.writeUInt32LE(pixelArraySize, 34);
  buffer.writeInt32LE(2835, 38); // Horizontal resolution
  buffer.writeInt32LE(2835, 42); // Vertical resolution
  
  // Gradient colors (Cotton brand colors)
  const startColor = { r: 143, g: 176, b: 255 }; // #8fb0ff
  const endColor = { r: 171, g: 71, b: 188 }; // #ab47bc
  
  // Fill pixel data with gradient
  let offset = 54;
  for (let y = 0; y < height; y++) {
    const ratio = y / height;
    const r = Math.round(startColor.r + (endColor.r - startColor.r) * ratio);
    const g = Math.round(startColor.g + (endColor.g - startColor.g) * ratio);
    const b = Math.round(startColor.b + (endColor.b - startColor.b) * ratio);
    
    for (let x = 0; x < width; x++) {
      buffer[offset++] = b;
      buffer[offset++] = g;
      buffer[offset++] = r;
    }
    
    // Padding
    for (let p = 0; p < rowSize - width * 3; p++) {
      buffer[offset++] = 0;
    }
  }
  
  fs.writeFileSync(filename, buffer);
  console.log(`✓ Created ${filename} (${width}x${height})`);
}

// Генерация PNG для macOS (простой градиент)
function createPNG(width, height, filename) {
  // Для PNG нужна библиотека, поэтому создаем инструкцию
  const instruction = `
To create ${filename}:
1. Use any image editor (Photoshop, GIMP, Figma)
2. Create ${width}x${height}px canvas
3. Add gradient from #8fb0ff to #ab47bc
4. Add Cotton logo in center
5. Export as PNG with transparency
`;
  
  fs.writeFileSync(filename + '.txt', instruction);
  console.log(`ℹ Instructions saved to ${filename}.txt`);
}

console.log('Generating installer placeholder images...\n');

// Windows NSIS
createBMP(150, 57, 'nsis-header.bmp');
createBMP(164, 314, 'nsis-sidebar.bmp');

// Windows WiX
createBMP(493, 58, 'banner.bmp');
createBMP(493, 312, 'dialog.bmp');

// macOS DMG
createPNG(660, 400, 'dmg-background.png');

console.log('\n✓ Placeholder images generated!');
console.log('\nNext steps:');
console.log('1. Replace placeholder BMPs with your branded designs');
console.log('2. Create dmg-background.png using the instructions');
console.log('3. Run: pnpm tauri build');
