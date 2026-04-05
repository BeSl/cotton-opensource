# Cotton Messenger Design System 💜

## Brand Identity

Cotton is a modern, secure messenger focused on privacy, performance, and beautiful user experience.

## Color Palette

### Primary Colors

#### Purple Gradient
- **Primary Start**: `#4A26BA` (Deep Purple)
- **Primary End**: `#D6B6FF` (Light Lavender)
- **Gradient**: `linear-gradient(135deg, #4A26BA 0%, #D6B6FF 100%)`

#### Accent Colors
- **Purple Dark**: `#3A1D9A` (Darker shade for hover states)
- **Purple Light**: `#E6DCFF` (Lighter shade for backgrounds)
- **Purple Glow**: `#7B5FD3` (Mid-tone for glows and highlights)

### Theme Colors

#### Light Theme
```css
--cotton-bg-primary: #FFFFFF;
--cotton-bg-secondary: #F8F7FC;
--cotton-bg-tertiary: #F0EDFF;
--cotton-text-primary: #1A1A1A;
--cotton-text-secondary: #666666;
--cotton-text-tertiary: #999999;
--cotton-border: #E6E6E6;
--cotton-shadow: rgba(74, 38, 186, 0.1);
```

#### Dark Theme
```css
--cotton-bg-primary: #0F0F0F;
--cotton-bg-secondary: #1A1A1A;
--cotton-bg-tertiary: #252525;
--cotton-text-primary: #FFFFFF;
--cotton-text-secondary: #B3B3B3;
--cotton-text-tertiary: #808080;
--cotton-border: #333333;
--cotton-shadow: rgba(214, 182, 255, 0.1);
```

### Semantic Colors

#### Success
- **Light**: `#10B981`
- **Dark**: `#059669`

#### Warning
- **Light**: `#F59E0B`
- **Dark**: `#D97706`

#### Error
- **Light**: `#EF4444`
- **Dark**: `#DC2626`

#### Info
- **Light**: `#3B82F6`
- **Dark**: `#2563EB`

## Typography

### Font Families
- **Primary**: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Monospace**: `"JetBrains Mono", "Fira Code", Consolas, monospace`

### Font Sizes
```css
--cotton-text-xs: 0.75rem;    /* 12px */
--cotton-text-sm: 0.875rem;   /* 14px */
--cotton-text-base: 1rem;     /* 16px */
--cotton-text-lg: 1.125rem;   /* 18px */
--cotton-text-xl: 1.25rem;    /* 20px */
--cotton-text-2xl: 1.5rem;    /* 24px */
--cotton-text-3xl: 1.875rem;  /* 30px */
--cotton-text-4xl: 2.25rem;   /* 36px */
```

### Font Weights
```css
--cotton-font-light: 300;
--cotton-font-normal: 400;
--cotton-font-medium: 500;
--cotton-font-semibold: 600;
--cotton-font-bold: 700;
```

## Spacing

```css
--cotton-space-1: 0.25rem;   /* 4px */
--cotton-space-2: 0.5rem;    /* 8px */
--cotton-space-3: 0.75rem;   /* 12px */
--cotton-space-4: 1rem;      /* 16px */
--cotton-space-5: 1.25rem;   /* 20px */
--cotton-space-6: 1.5rem;    /* 24px */
--cotton-space-8: 2rem;      /* 32px */
--cotton-space-10: 2.5rem;   /* 40px */
--cotton-space-12: 3rem;     /* 48px */
--cotton-space-16: 4rem;     /* 64px */
```

## Border Radius

```css
--cotton-radius-sm: 0.25rem;   /* 4px */
--cotton-radius-md: 0.5rem;    /* 8px */
--cotton-radius-lg: 0.75rem;   /* 12px */
--cotton-radius-xl: 1rem;      /* 16px */
--cotton-radius-2xl: 1.5rem;   /* 24px */
--cotton-radius-full: 9999px;  /* Fully rounded */
```

## Shadows

```css
--cotton-shadow-sm: 0 1px 2px 0 rgba(74, 38, 186, 0.05);
--cotton-shadow-md: 0 4px 6px -1px rgba(74, 38, 186, 0.1);
--cotton-shadow-lg: 0 10px 15px -3px rgba(74, 38, 186, 0.1);
--cotton-shadow-xl: 0 20px 25px -5px rgba(74, 38, 186, 0.1);
--cotton-shadow-2xl: 0 25px 50px -12px rgba(74, 38, 186, 0.25);
--cotton-shadow-glow: 0 0 20px rgba(123, 95, 211, 0.5);
```

## Animations

### Transitions
```css
--cotton-transition-fast: 150ms cubic-bezier(0.4, 0, 0.2, 1);
--cotton-transition-base: 200ms cubic-bezier(0.4, 0, 0.2, 1);
--cotton-transition-slow: 300ms cubic-bezier(0.4, 0, 0.2, 1);
```

### Keyframes

#### Gradient Animation
```css
@keyframes cotton-gradient {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}
```

#### Pulse Animation
```css
@keyframes cotton-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
```

#### Glow Animation
```css
@keyframes cotton-glow {
  0%, 100% { box-shadow: 0 0 20px rgba(123, 95, 211, 0.5); }
  50% { box-shadow: 0 0 40px rgba(123, 95, 211, 0.8); }
}
```

## Component Styles

### Buttons

#### Primary Button
```css
.cotton-btn-primary {
  background: linear-gradient(135deg, #4A26BA 0%, #D6B6FF 100%);
  color: white;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-weight: 600;
  transition: all 200ms;
  box-shadow: 0 4px 6px -1px rgba(74, 38, 186, 0.1);
}

.cotton-btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 15px -3px rgba(74, 38, 186, 0.2);
}
```

#### Secondary Button
```css
.cotton-btn-secondary {
  background: transparent;
  color: #4A26BA;
  border: 2px solid #4A26BA;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-weight: 600;
  transition: all 200ms;
}

.cotton-btn-secondary:hover {
  background: #4A26BA;
  color: white;
}
```

### Cards

```css
.cotton-card {
  background: var(--cotton-bg-primary);
  border: 1px solid var(--cotton-border);
  border-radius: 1rem;
  padding: 1.5rem;
  box-shadow: var(--cotton-shadow-md);
  transition: all 200ms;
}

.cotton-card:hover {
  box-shadow: var(--cotton-shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.cotton-input {
  background: var(--cotton-bg-secondary);
  border: 2px solid var(--cotton-border);
  border-radius: 0.5rem;
  padding: 0.75rem 1rem;
  font-size: 1rem;
  transition: all 200ms;
}

.cotton-input:focus {
  outline: none;
  border-color: #4A26BA;
  box-shadow: 0 0 0 3px rgba(74, 38, 186, 0.1);
}
```

## Logo Guidelines

### Logo Variants
- **Full Logo**: Cotton wordmark with icon
- **Icon Only**: Cotton icon for small spaces
- **Monochrome**: Black/white versions for special cases

### Logo Colors
- **Primary**: Purple gradient (#4A26BA to #D6B6FF)
- **Light Background**: Full color logo
- **Dark Background**: White or light purple logo
- **Monochrome**: Single color when needed

### Clear Space
Maintain minimum clear space around logo equal to the height of the "C" in Cotton.

### Minimum Size
- **Full Logo**: 120px width minimum
- **Icon Only**: 32px minimum

## Iconography

### Style
- **Line Weight**: 2px
- **Corner Radius**: Rounded
- **Style**: Outlined with optional filled variants
- **Color**: Inherit from context or use purple gradient for emphasis

### Icon Sizes
```css
--cotton-icon-xs: 16px;
--cotton-icon-sm: 20px;
--cotton-icon-md: 24px;
--cotton-icon-lg: 32px;
--cotton-icon-xl: 48px;
```

## Accessibility

### Contrast Ratios
- **Normal Text**: Minimum 4.5:1
- **Large Text**: Minimum 3:1
- **UI Components**: Minimum 3:1

### Focus States
All interactive elements must have visible focus indicators:
```css
:focus-visible {
  outline: 2px solid #4A26BA;
  outline-offset: 2px;
}
```

### Motion
Respect `prefers-reduced-motion` for users who prefer less animation:
```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

## Platform-Specific Guidelines

### Web
- Use CSS custom properties for theming
- Support system theme preference
- Optimize for responsive design

### Desktop (Electron)
- Native window controls
- System tray integration
- Platform-specific keyboard shortcuts

### iOS
- Follow iOS Human Interface Guidelines
- Use native navigation patterns
- Support Dynamic Type

### Android
- Follow Material Design principles adapted to Cotton brand
- Use native Android components where appropriate
- Support system theme

## Usage Examples

### CSS Variables Setup
```css
:root {
  /* Colors */
  --cotton-primary: #4A26BA;
  --cotton-primary-light: #D6B6FF;
  --cotton-gradient: linear-gradient(135deg, #4A26BA 0%, #D6B6FF 100%);
  
  /* Spacing */
  --cotton-space-unit: 0.25rem;
  
  /* Typography */
  --cotton-font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

[data-theme="dark"] {
  --cotton-bg-primary: #0F0F0F;
  --cotton-text-primary: #FFFFFF;
}
```

### React Component Example
```tsx
import './cotton-design.css';

function CottonButton({ children, variant = 'primary' }) {
  return (
    <button className={`cotton-btn cotton-btn-${variant}`}>
      {children}
    </button>
  );
}
```

## Brand Voice

### Tone
- **Friendly**: Approachable and warm
- **Professional**: Trustworthy and reliable
- **Modern**: Contemporary and forward-thinking
- **Empowering**: Puts users in control

### Messaging
- Focus on privacy and security
- Emphasize ease of use
- Highlight cross-platform availability
- Celebrate community

---

**Cotton Messenger** 💜 - Secure, Private, Beautiful
