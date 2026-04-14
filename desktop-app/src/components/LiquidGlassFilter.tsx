/**
 * SVG displacement filter for "liquid glass" effect.
 * Based on: https://codepen.io/jh3y/pen/EajLxJV
 *
 * This creates a chromatic aberration + displacement effect that simulates
 * glass refraction when applied via backdrop-filter: url(#liquidGlass).
 */

export function LiquidGlassFilter() {
  return (
    <svg
      className="absolute h-0 w-0"
      xmlns="http://www.w3.org/2000/svg"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      aria-hidden="true"
    >
      <defs>
        <filter id="liquidGlass" colorInterpolationFilters="sRGB">
          <feImage
            href={generateDisplacementDataUri()}
            x="0"
            y="0"
            width="100%"
            height="100%"
            result="map"
          />

          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            id="liquidGlassRed"
            xChannelSelector="R"
            yChannelSelector="G"
            scale={80}
            result="dispRed"
          />
          <feColorMatrix
            in="dispRed"
            type="matrix"
            values="1 0 0 0 0
                    0 0 0 0 0
                    0 0 0 0 0
                    0 0 0 1 0"
            result="red"
          />

          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            id="liquidGlassGreen"
            xChannelSelector="R"
            yChannelSelector="G"
            scale={80}
            result="dispGreen"
          />
          <feColorMatrix
            in="dispGreen"
            type="matrix"
            values="0 0 0 0 0
                    0 1 0 0 0
                    0 0 0 0 0
                    0 0 0 1 0"
            result="green"
          />

          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            id="liquidGlassBlue"
            xChannelSelector="R"
            yChannelSelector="G"
            scale={80}
            result="dispBlue"
          />
          <feColorMatrix
            in="dispBlue"
            type="matrix"
            values="0 0 0 0 0
                    0 0 0 0 0
                    0 0 1 0 0
                    0 0 0 1 0"
            result="blue"
          />

          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" result="output" />

          <feGaussianBlur in="output" stdDeviation="0.4" />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Generates a displacement map as a data URI.
 * This creates a gradient-based distortion pattern.
 */
function generateDisplacementDataUri(): string {
  const width = 400;
  const height = 100;
  const border = 4;

  const svg = `
    <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="lgRed" x1="100%" y1="0%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#000"/>
          <stop offset="100%" stop-color="red"/>
        </linearGradient>
        <linearGradient id="lgBlue" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#000"/>
          <stop offset="100%" stop-color="blue"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${width}" height="${height}" fill="black"/>
      <rect x="0" y="0" width="${width}" height="${height}" rx="16" fill="url(#lgRed)"/>
      <rect x="0" y="0" width="${width}" height="${height}" rx="16" fill="url(#lgBlue)" style="mix-blend-mode: difference"/>
      <rect x="${border}" y="${border}" width="${width - border * 2}" height="${height - border * 2}" rx="16" fill="hsl(0 0% 50% / 0.9)" style="filter:blur(8px)"/>
    </svg>
  `.trim();

  const encoded = encodeURIComponent(svg);
  return `data:image/svg+xml,${encoded}`;
}
