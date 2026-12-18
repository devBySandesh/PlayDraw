export interface SampleDiagramSpec {
  id: 'missing_friction' | 'clear_sliding' | 'static_equilibrium';
  title: string;
  subtitle: string;
  tag: string;
  angleDeg: number;
  massKg: number;
  frictionCoeff: number | null;
}

export const SAMPLE_DIAGRAMS: SampleDiagramSpec[] = [
  {
    id: 'missing_friction',
    title: 'Missing friction',
    subtitle: '30° slope · 2 kg block · μ omitted',
    tag: 'Tests missing-field confirmation',
    angleDeg: 30,
    massKg: 2,
    frictionCoeff: null,
  },
  {
    id: 'clear_sliding',
    title: 'Clear sliding',
    subtitle: '38° slope · 5 kg block · μ = 0.15',
    tag: 'Net downward acceleration',
    angleDeg: 38,
    massKg: 5,
    frictionCoeff: 0.15,
  },
  {
    id: 'static_equilibrium',
    title: 'Static equilibrium',
    subtitle: '18° slope · 4 kg block · μ = 0.55',
    tag: 'Friction holds block still',
    angleDeg: 18,
    massKg: 4,
    frictionCoeff: 0.55,
  },
];

export function buildSampleDiagramSvg(spec: SampleDiagramSpec): string {
  const rad = (spec.angleDeg * Math.PI) / 180;
  const baseRightX = 640;
  const baseY = 420;
  const rampLen = 400;
  const topX = Math.round(baseRightX - rampLen * Math.cos(rad));
  const topY = Math.round(baseY - rampLen * Math.sin(rad));

  const tx = Math.cos(rad);
  const ty = Math.sin(rad);
  const nx = Math.sin(rad);
  const ny = -Math.cos(rad);

  const cx = Math.round(topX + 180 * tx + 32 * nx);
  const cy = Math.round(topY + 180 * ty + 32 * ny);

  const frictionNote =
    spec.frictionCoeff !== null
      ? `<text x="90" y="96" fill="#8C4E2C" font-size="24" font-family="Georgia, serif" font-style="italic">μ = ${spec.frictionCoeff.toFixed(2)}</text>`
      : `<text x="90" y="96" fill="#6C7680" font-size="20" font-family="Georgia, serif" font-style="italic">(roughness not given)</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
    <defs>
      <pattern id="nb-grid" width="32" height="32" patternUnits="userSpaceOnUse">
        <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#E5DEC9" stroke-width="1.2"/>
      </pattern>
      <marker id="ink-arrow" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto">
        <path d="M 0 1 L 9 5 L 0 9 z" fill="#1B2A36"/>
      </marker>
    </defs>
    <rect width="800" height="520" fill="#FBF8F0"/>
    <rect width="800" height="520" fill="url(#nb-grid)"/>

    <!-- Notebook heading -->
    <text x="90" y="60" fill="#1B2A36" font-size="24" font-family="Georgia, serif" font-weight="bold">Inclined Plane Diagram</text>
    ${frictionNote}

    <!-- Ground line -->
    <line x1="70" y1="${baseY}" x2="720" y2="${baseY}" stroke="#1B2A36" stroke-width="3.5" stroke-linecap="round"/>

    <!-- Ramp wedge -->
    <polygon points="${topX},${topY} ${baseRightX},${baseY} ${topX},${baseY}" fill="rgba(224,234,226,0.35)" stroke="#1B2A36" stroke-width="3.5" stroke-linejoin="round"/>

    <!-- Right angle mark -->
    <polyline points="${topX},${baseY - 22} ${topX + 22},${baseY - 22} ${topX + 22},${baseY}" fill="none" stroke="#1B2A36" stroke-width="2"/>

    <!-- Angle arc & label -->
    <path d="M ${baseRightX - 74} ${baseY} A 74 74 0 0 1 ${Math.round(baseRightX - 74 * Math.cos(rad))} ${Math.round(baseY - 74 * Math.sin(rad))}" fill="none" stroke="#8C4E2C" stroke-width="2.5"/>
    <text x="${baseRightX - 135}" y="${baseY - 18}" fill="#1B2A36" font-size="26" font-family="Georgia, serif" font-weight="bold">θ = ${spec.angleDeg}°</text>

    <!-- Block -->
    <g transform="translate(${cx}, ${cy}) rotate(${spec.angleDeg})">
      <rect x="-46" y="-32" width="92" height="64" rx="4" fill="#FFFFFF" stroke="#1B2A36" stroke-width="3.5"/>
      <text x="0" y="9" text-anchor="middle" fill="#1B2A36" font-size="24" font-family="Georgia, serif" font-weight="bold">m = ${spec.massKg} kg</text>
    </g>

    <!-- Gravity arrow -->
    <line x1="${cx}" y1="${cy + 10}" x2="${cx}" y2="${cy + 115}" stroke="#1B2A36" stroke-width="2.8" marker-end="url(#ink-arrow)"/>
    <text x="${cx + 12}" y="${cy + 112}" fill="#1B2A36" font-size="22" font-family="Georgia, serif" font-style="italic">mg</text>
  </svg>`;
}

export async function sampleSpecToPngDataUrl(spec: SampleDiagramSpec): Promise<string> {
  const svgMarkup = buildSampleDiagramSvg(spec);
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render sample diagram.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 520;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(img, 0, 0, 800, 520);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
