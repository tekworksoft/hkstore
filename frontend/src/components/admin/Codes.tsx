import { code128Svg, qrMatrix } from '@/lib/codes';

export function Barcode({ value, height = 40, className }: { value: string; height?: number; className?: string }) {
  try {
    const { width, path } = code128Svg(value, height);
    return (
      <svg className={className} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`Barcode ${value}`} shapeRendering="crispEdges">
        <rect width={width} height={height} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
    );
  } catch {
    return <span className="tiny muted">Cannot print this code</span>;
  }
}

export function QrCode({ value, className }: { value: string; className?: string }) {
  const { size, path } = qrMatrix(value);
  return (
    <svg className={className} viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
