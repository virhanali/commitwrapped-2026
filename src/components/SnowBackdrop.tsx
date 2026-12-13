import { useMemo } from 'react';

interface Flake {
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
}

export default function SnowBackdrop() {
  const flakes = useMemo<Flake[]>(
    () =>
      Array.from({ length: 80 }, (_, i) => ({
        left: `${(i * 37.13) % 100}%`,
        size: 2 + ((i * 7) % 4),
        duration: `${10 + ((i * 13) % 14)}s`,
        delay: `${-((i * 17) % 22)}s`,
        opacity: 0.25 + ((i * 11) % 50) / 80,
      })),
    [],
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,199,183,0.10),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(245,196,81,0.07),transparent_50%)]" />
      {flakes.map((f, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-full bg-white"
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animation: `snowfall ${f.duration} linear infinite`,
            animationDelay: f.delay,
          }}
        />
      ))}
    </div>
  );
}
