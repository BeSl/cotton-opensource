/**
 * Генератор КРАСИВЫХ изображений для кастомного установщика
 * Темная тема с градиентами и современным дизайном
 */

import sharp from 'sharp';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const LOGO_DARK = join(__dirname, '../../public/logo-dark.svg');
const OUTPUT_DIR = __dirname;

if (!existsSync(OUTPUT_DIR)) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
}

/**
 * Создает красивый welcome экран с темным градиентом
 */
async function createWelcomeScreen() {
  const width = 164;
  const height = 314;
  
  const logoSvg = readFileSync(LOGO_DARK, 'utf-8');
  const logoSize = 110;
  
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(logoSize, logoSize)
    .png()
    .toBuffer();
  
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:#1a0a2e;stop-opacity:1" />
          <stop offset="50%" style="stop-color:#16213e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#0f0f1e;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#E040FB;stop-opacity:0.8" />
          <stop offset="50%" style="stop-color:#AB47BC;stop-opacity:0.6" />
          <stop offset="100%" style="stop-color:#7B1FA2;stop-opacity:0.4" />
        </linearGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
          <feMerge>
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <radialGradient id="spotlight" cx="50%" cy="40%">
          <stop offset="0%" style="stop-color:#AB47BC;stop-opacity:0.15" />
          <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
        </radialGradient>
      </defs>
      
      <rect width="${width}" height="${height}" fill="url(#bgGrad)"/>
      <rect width="${width}" height="${height}" fill="url(#spotlight)"/>
      
      <circle cx="30" cy="40" r="50" fill="url(#accentGrad)" opacity="0.1"/>
      <circle cx="${width - 25}" cy="${height - 60}" r="70" fill="url(#accentGrad)" opacity="0.08"/>
      
      <circle cx="20" cy="${height - 100}" r="2" fill="#E040FB" opacity="0.6" filter="url(#glow)"/>
      <circle cx="${width - 30}" cy="80" r="2" fill="#AB47BC" opacity="0.5" filter="url(#glow)"/>
      <circle cx="50" cy="${height - 40}" r="1.5" fill="#CE93D8" opacity="0.4"/>
      
      <text x="${width / 2}" y="${height - 45}" 
            text-anchor="middle" 
            fill="#FFFFFF" 
            font-family="Segoe UI, Arial" 
            font-size="22" 
            font-weight="300" 
            letter-spacing="4"
            filter="url(#glow)">Cotton</text>
      
      <text x="${width / 2}" y="${height - 25}" 
            text-anchor="middle" 
            fill="#E0E0E0" 
            opacity="0.7"
            font-family="Segoe UI, Arial" 
            font-size="12" 
            font-weight="400"
            letter-spacing="1">Desktop</text>
      
      <text x="${width / 2}" y="${height - 8}" 
            text-anchor="middle" 
            fill="#AB47BC" 
            opacity="0.5"
            font-family="Segoe UI, Arial" 
            font-size="9">v0.1.0</text>
    </svg>
  `;
  
  await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: 70,
      left: Math.round((width - logoSize) / 2)
    }])
    .png()
    .toFile(join(OUTPUT_DIR, 'welcome.bmp'));
  
  console.log('✓ Создан: welcome.bmp (164x314) - темная тема');
}

/**
 * Создает header с темным градиентом
 */
async function createHeader() {
  const width = 150;
  const height = 57;
  
  const logoSvg = readFileSync(LOGO_DARK, 'utf-8');
  const logoSize = 42;
  
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(logoSize, logoSize)
    .png()
    .toBuffer();
  
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="headerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:#1a1a2e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#16213e;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:#E040FB;stop-opacity:0.6" />
          <stop offset="50%" style="stop-color:#AB47BC;stop-opacity:0.8" />
          <stop offset="100%" style="stop-color:#7B1FA2;stop-opacity:0.6" />
        </linearGradient>
        <filter id="textGlow">
          <feGaussianBlur stdDeviation="1.5" result="coloredBlur"/>
          <feMerge>
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      
      <rect width="${width}" height="${height}" fill="url(#headerGrad)"/>
      <rect x="0" y="${height - 2}" width="${width}" height="2" fill="url(#lineGrad)"/>
      
      <text x="${logoSize + 12}" y="30" 
            fill="#FFFFFF" 
            font-family="Segoe UI, Arial" 
            font-size="15" 
            font-weight="600"
            filter="url(#textGlow)">Cotton</text>
      
      <text x="${logoSize + 12}" y="46" 
            fill="#B0B0B0" 
            font-family="Segoe UI, Arial" 
            font-size="10">Desktop</text>
    </svg>
  `;
  
  await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: Math.round((height - logoSize) / 2),
      left: 6
    }])
    .png()
    .toFile(join(OUTPUT_DIR, 'header.bmp'));
  
  console.log('✓ Создан: header.bmp (150x57) - темная тема');
}

/**
 * Создает большой banner для WiX
 */
async function createBanner() {
  const width = 493;
  const height = 58;
  
  const logoSvg = readFileSync(LOGO_DARK, 'utf-8');
  const logoSize = 48;
  
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(logoSize, logoSize)
    .png()
    .toBuffer();
  
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bannerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:#1a1a2e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#16213e;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="accentLine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:#E040FB;stop-opacity:0.5" />
          <stop offset="50%" style="stop-color:#AB47BC;stop-opacity:0.7" />
          <stop offset="100%" style="stop-color:#7B1FA2;stop-opacity:0.5" />
        </linearGradient>
      </defs>
      
      <rect width="${width}" height="${height}" fill="url(#bannerGrad)"/>
      <rect x="0" y="${height - 1}" width="${width}" height="1" fill="url(#accentLine)"/>
      
      <text x="${logoSize + 18}" y="28" 
            fill="#FFFFFF" 
            font-family="Segoe UI, Arial" 
            font-size="19" 
            font-weight="600">Cotton Desktop</text>
      
      <text x="${logoSize + 18}" y="46" 
            fill="#B0B0B0" 
            font-family="Segoe UI, Arial" 
            font-size="11">Мессенджер с голосовыми и видео звонками</text>
    </svg>
  `;
  
  await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: Math.round((height - logoSize) / 2),
      left: 8
    }])
    .png()
    .toFile(join(OUTPUT_DIR, 'banner.bmp'));
  
  console.log('✓ Создан: banner.bmp (493x58) - темная тема');
}

/**
 * Создает dialog с большим логотипом
 */
async function createDialog() {
  const width = 493;
  const height = 312;
  
  const logoSvg = readFileSync(LOGO_DARK, 'utf-8');
  const logoSize = 150;
  
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(logoSize, logoSize)
    .png()
    .toBuffer();
  
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dialogGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#1a0a2e;stop-opacity:1" />
          <stop offset="50%" style="stop-color:#16213e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#0f0f1e;stop-opacity:1" />
        </linearGradient>
        <radialGradient id="spotlight1" cx="30%" cy="30%">
          <stop offset="0%" style="stop-color:#E040FB;stop-opacity:0.12" />
          <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
        </radialGradient>
        <radialGradient id="spotlight2" cx="70%" cy="70%">
          <stop offset="0%" style="stop-color:#AB47BC;stop-opacity:0.1" />
          <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
          <feMerge>
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      
      <rect width="${width}" height="${height}" fill="url(#dialogGrad)"/>
      <rect width="${width}" height="${height}" fill="url(#spotlight1)"/>
      <rect width="${width}" height="${height}" fill="url(#spotlight2)"/>
      
      <circle cx="80" cy="60" r="100" fill="#E040FB" opacity="0.04"/>
      <circle cx="${width - 80}" cy="${height - 60}" r="120" fill="#AB47BC" opacity="0.04"/>
      
      <circle cx="120" cy="180" r="2" fill="#E040FB" opacity="0.6" filter="url(#glow)"/>
      <circle cx="${width - 100}" cy="140" r="2" fill="#AB47BC" opacity="0.5" filter="url(#glow)"/>
      <circle cx="200" cy="${height - 80}" r="1.5" fill="#CE93D8" opacity="0.4"/>
      <circle cx="${width - 150}" cy="80" r="1.5" fill="#E040FB" opacity="0.4"/>
      
      <text x="${width / 2}" y="235" 
            text-anchor="middle"
            fill="#FFFFFF" 
            font-family="Segoe UI, Arial" 
            font-size="28" 
            font-weight="600"
            filter="url(#glow)">Cotton Desktop</text>
      
      <text x="${width / 2}" y="262" 
            text-anchor="middle"
            fill="#B0B0B0" 
            font-family="Segoe UI, Arial" 
            font-size="13">Мессенджер с голосовыми и видео звонками</text>
      
      <text x="${width / 2}" y="285" 
            text-anchor="middle"
            fill="#AB47BC" 
            opacity="0.6"
            font-family="Segoe UI, Arial" 
            font-size="11">версия 0.1.0</text>
    </svg>
  `;
  
  await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: 50,
      left: Math.round((width - logoSize) / 2)
    }])
    .png()
    .toFile(join(OUTPUT_DIR, 'dialog.bmp'));
  
  console.log('✓ Создан: dialog.bmp (493x312) - темная тема');
}

/**
 * Создает DMG background для macOS
 */
async function createDMGBackground() {
  const width = 660;
  const height = 400;
  
  const logoSvg = readFileSync(LOGO_DARK, 'utf-8');
  const logoSize = 140;
  
  const logoBuffer = await sharp(Buffer.from(logoSvg))
    .resize(logoSize, logoSize)
    .png()
    .toBuffer();
  
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dmgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#1a0a2e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#16213e;stop-opacity:1" />
        </linearGradient>
        <radialGradient id="glow1" cx="25%" cy="25%">
          <stop offset="0%" style="stop-color:#E040FB;stop-opacity:0.08" />
          <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
        </radialGradient>
        <radialGradient id="glow2" cx="75%" cy="75%">
          <stop offset="0%" style="stop-color:#AB47BC;stop-opacity:0.06" />
          <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
        </radialGradient>
      </defs>
      
      <rect width="${width}" height="${height}" fill="url(#dmgGrad)"/>
      <rect width="${width}" height="${height}" fill="url(#glow1)"/>
      <rect width="${width}" height="${height}" fill="url(#glow2)"/>
      
      <circle cx="120" cy="100" r="140" fill="#E040FB" opacity="0.03"/>
      <circle cx="${width - 120}" cy="${height - 100}" r="160" fill="#AB47BC" opacity="0.03"/>
    </svg>
  `;
  
  await sharp(Buffer.from(svg))
    .composite([{
      input: logoBuffer,
      top: 60,
      left: 140
    }])
    .png()
    .toFile(join(OUTPUT_DIR, 'dmg-background.png'));
  
  console.log('✓ Создан: dmg-background.png (660x400) - темная тема');
}

async function generateAll() {
  console.log('🎨 Генерация КРАСИВЫХ изображений (темная тема)...\n');
  
  try {
    await createWelcomeScreen();
    await createHeader();
    await createBanner();
    await createDialog();
    await createDMGBackground();
    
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
