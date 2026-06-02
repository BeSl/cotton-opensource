/**
 * Генератор изображений для установщика из SVG логотипов
 * 
 * Требования:
 * npm install sharp bmp-js
 * 
 * Использование:
 * node generate-images.js
 */

import sharp from 'sharp';
import bmp from 'bmp-js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const LOGO_LIGHT = join(__dirname, '../../public/logo-light.svg');
const LOGO_DARK = join(__dirname, '../../public/logo-dark.svg');
const OUTPUT_DIR = __dirname;

// Создаем выходную директорию если не существует
if (!existsSync(OUTPUT_DIR)) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
}

/**
 * Создает изображение с логотипом и текстом
 */
async function createInstallerImage(config) {
  const { width, height, logoPath, outputPath, title, subtitle, format = 'bmp' } = config;
  
  const logoSvg = readFileSync(logoPath, 'utf-8');
  const isLight = logoPath.includes('light');
  
  // Цвета для светлой темы
  const bgColor = isLight ? '#FFFFFF' : '#1A1A1A';
  const textColor = isLight ? '#333333' : '#E0E0E0';
  const subtitleColor = isLight ? '#666666' : '#AAAAAA';
  const accentColor = '#AB47BC';
  
  // Размер логотипа
  const logoSize = Math.min(width, height) * 0.35;
  
  // Рендерим логотип
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(Math.round(logoSize), Math.round(logoSize))
    .png()
    .toBuffer();
  
  // Создаем SVG композицию
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${bgColor};stop-opacity:1" />
          <stop offset="100%" style="stop-color:${isLight ? '#F5F5FA' : '#0F0F0F'};stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bgGradient)"/>
      ${title ? `
        <text x="${width / 2}" y="${height * 0.7}" 
              text-anchor="middle" 
              fill="${textColor}" 
              font-family="Segoe UI, Arial, sans-serif" 
              font-size="${Math.round(height * 0.08)}" 
              font-weight="600">${title}</text>
      ` : ''}
      ${subtitle ? `
        <text x="${width / 2}" y="${height * 0.82}" 
              text-anchor="middle" 
              fill="${subtitleColor}" 
              font-family="Segoe UI, Arial, sans-serif" 
              font-size="${Math.round(height * 0.05)}" 
              font-weight="400">${subtitle}</text>
      ` : ''}
    </svg>
  `;
  
  // Композитим логотип и текст
  const base = await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: Math.round(height * 0.15),
      left: Math.round((width - logoSize) / 2)
    }]);
  
  // Сохраняем в нужном формате
  if (format === 'bmp') {
    // Для BMP нужен формат без альфа-канала (24-bit RGB)
    const { data, info } = await base.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    
    // Конвертируем RGB в формат bmp-js (добавляем альфа для библиотеки)
    const rgbaData = Buffer.alloc(info.width * info.height * 4);
    for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
      rgbaData[j] = data[i];       // R
      rgbaData[j + 1] = data[i + 1]; // G
      rgbaData[j + 2] = data[i + 2]; // B
      rgbaData[j + 3] = 255;         // A (полностью непрозрачный)
    }
    
    const bmpData = {
      width: info.width,
      height: info.height,
      data: rgbaData
    };
    
    // Кодируем в BMP
    const rawBmpData = bmp.encode(bmpData);
    writeFileSync(outputPath, rawBmpData.data);
  } else {
    await base.png().toFile(outputPath);
  }
  
  console.log(`✓ Создан: ${outputPath}`);
}

/**
 * Создает простое изображение с логотипом по центру
 */
async function createSimpleLogo(width, height, logoPath, outputPath, format = 'bmp') {
  const logoSvg = readFileSync(logoPath, 'utf-8');
  const isLight = logoPath.includes('light');
  const bgColor = isLight ? '#FFFFFF' : '#1A1A1A';
  
  const logoSize = Math.min(width, height) * 0.6;
  
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(Math.round(logoSize), Math.round(logoSize))
    .png()
    .toBuffer();
  
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${width}" height="${height}" fill="${bgColor}"/>
    </svg>
  `;
  
  const base = await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: Math.round((height - logoSize) / 2),
      left: Math.round((width - logoSize) / 2)
    }]);
  
  if (format === 'bmp') {
    const { data, info } = await base.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    
    const bmpData = {
      width: info.width,
      height: info.height,
      data: data
    };
    
    const rawBmpData = bmp.encode(bmpData);
    writeFileSync(outputPath, rawBmpData.data);
  } else {
    await base.png().toFile(outputPath);
  }
  
  console.log(`✓ Создан: ${outputPath}`);
}

// Генерируем все изображения
async function generateAll() {
  console.log('🎨 Генерация изображений для установщика...\n');
  
  try {
    // NSIS Header (150x57) - горизонтальный баннер
    await createInstallerImage({
      width: 150,
      height: 57,
      logoPath: LOGO_LIGHT,
      outputPath: join(OUTPUT_DIR, 'nsis-header.bmp'),
      title: '',
      subtitle: '',
      format: 'bmp'
    });
    
    // NSIS Sidebar (164x314) - вертикальный с логотипом и текстом
    await createInstallerImage({
      width: 164,
      height: 314,
      logoPath: LOGO_LIGHT,
      outputPath: join(OUTPUT_DIR, 'nsis-sidebar.bmp'),
      title: 'Cotton',
      subtitle: 'Desktop',
      format: 'bmp'
    });
    
    // WiX Banner (493x58)
    await createInstallerImage({
      width: 493,
      height: 58,
      logoPath: LOGO_LIGHT,
      outputPath: join(OUTPUT_DIR, 'banner.bmp'),
      title: '',
      subtitle: '',
      format: 'bmp'
    });
    
    // WiX Dialog (493x312)
    await createInstallerImage({
      width: 493,
      height: 312,
      logoPath: LOGO_LIGHT,
      outputPath: join(OUTPUT_DIR, 'dialog.bmp'),
      title: 'Cotton Desktop',
      subtitle: 'Современный мессенджер с голосовыми звонками',
      format: 'bmp'
    });
    
    // macOS DMG Background (660x400)
    await createSimpleLogo(
      660,
      400,
      LOGO_LIGHT,
      join(OUTPUT_DIR, 'dmg-background.png'),
      'png'
    );
    
    console.log('\n✅ Все изображения успешно созданы!');
    console.log('\n📦 Теперь можно собрать установщик:');
    console.log('   cd desktop-app');
    console.log('   pnpm tauri build');
    
  } catch (error) {
    console.error('❌ Ошибка:', error.message);
    process.exit(1);
  }
}

generateAll();
