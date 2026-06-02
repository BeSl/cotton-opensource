# Installer Assets

Эта папка содержит ресурсы для кастомизации установщиков Cotton Desktop.

## 🚀 Быстрый старт

Автоматическая генерация всех изображений из SVG логотипов:

```bash
cd desktop-app/src-tauri/installer-assets
npm install
npm run generate
```

Это создаст все необходимые изображения для установщиков Windows и macOS!

## 📋 Требования к изображениям

### Windows NSIS
- **nsis-header.bmp** - 150x57 пикселей, 24-bit BMP
- **nsis-sidebar.bmp** - 164x314 пикселей, 24-bit BMP

### Windows WiX (MSI)
- **banner.bmp** - 493x58 пикселей, 24-bit BMP
- **dialog.bmp** - 493x312 пикселей, 24-bit BMP

### macOS DMG
- **dmg-background.png** - 660x400 пикселей, PNG с прозрачностью

## 🎨 Автоматическая генерация

Скрипт `generate-images.js` автоматически создает все изображения из SVG логотипов:
- Использует `logo-light.svg` для светлых тем установщиков
- Добавляет текст и брендинг
- Конвертирует в правильные форматы (24-bit BMP для Windows)
- Создает композиции с логотипом по центру

## 🛠️ Ручное создание (опционально)

Если хотите создать изображения вручную, используйте любой графический редактор (Photoshop, GIMP, Figma).

### Рекомендации по дизайну:
- Используйте брендовые цвета Cotton (градиент #E040FB → #AB47BC → #4A148C)
- Добавьте логотип приложения
- Для Windows: светлый фон (#FFFFFF) с акцентными элементами
- Для macOS: красивый фон с иконкой приложения

### Конвертация PNG в BMP:
```bash
# Используя ImageMagick
magick convert input.png -type truecolor -define bmp:format=bmp3 output.bmp
```

## 🌍 Локализация

Файл **russian.nsh** содержит русские переводы для NSIS установщика.

## 📦 Сборка установщика

После генерации изображений:

```bash
cd desktop-app
pnpm tauri build
```

Установщики будут созданы в `desktop-app/src-tauri/target/release/bundle/`
