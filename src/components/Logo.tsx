import { useCallback, useId, useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';

type LogoSize = 'sm' | 'md' | 'lg';

interface LogoProps {
  /** Controls the size of the mark and wordmark. Dashboard uses sm/md, auth screens use lg. */
  size?: LogoSize;
  /** Whether to render the "ROBASSISTER" wordmark next to the mark. */
  showWordmark?: boolean;
  className?: string;
}

const WORDMARK = 'ROBASSISTER';

const SIZES: Record<LogoSize, { mark: number; gap: string; text: string; weight: number }> = {
  sm: { mark: 30, gap: 'gap-2', text: 'text-base', weight: 700 },
  md: { mark: 38, gap: 'gap-2.5', text: 'text-xl', weight: 700 },
  lg: { mark: 52, gap: 'gap-3', text: 'text-3xl', weight: 900 },
};

/**
 * Glassmorphic Cyber-Pen mark: a frosted-glass pen nib with metallic edges,
 * etched circuit traces and a glowing teal core. Hover/tap tilts it in 3D,
 * sends an energy pulse down the slit and fires a spark at the tip.
 */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const ref = useRef<HTMLSpanElement>(null);

  const onMove = useCallback((e: PointerEvent<HTMLSpanElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--ry', `${x * 22}deg`);
    el.style.setProperty('--rx', `${-y * 22}deg`);
  }, []);

  const reset = useCallback(() => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  }, []);

  const fire = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove('is-firing');
    void el.offsetWidth; // restart animation
    el.classList.add('is-firing');
    window.setTimeout(() => el.classList.remove('is-firing'), 950);
  }, []);

  const g = (n: string) => `${n}-${uid}`;

  return (
    <span
      ref={ref}
      className={cn('cyberpen relative inline-flex shrink-0', className)}
      style={{ width: size, height: size }}
      onPointerMove={onMove}
      onPointerEnter={fire}
      onPointerLeave={reset}
      onPointerDown={fire}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width="100%" height="100%" className="cyberpen-svg" overflow="visible">
        <defs>
          <linearGradient id={g('tile')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.28" />
            <stop offset="0.55" stopColor="hsl(222 40% 10%)" stopOpacity="0.92" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id={g('glass')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.42" />
            <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={g('metal')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f2f7fa" />
            <stop offset="0.35" stopColor="#8a99a8" />
            <stop offset="0.6" stopColor="#e6eef3" />
            <stop offset="1" stopColor="#5d6b78" />
          </linearGradient>
          <linearGradient id={g('core')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.2" />
            <stop offset="1" stopColor="hsl(var(--primary))" />
          </linearGradient>
          <radialGradient id={g('spark')}>
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.35" stopColor="hsl(var(--primary))" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </radialGradient>
          <filter id={g('glow')} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="1.6" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <clipPath id={g('nib')}>
            <path d="M32 6 C41 12 46 22 46 32 L33.2 55 L30.8 55 L18 32 C18 22 23 12 32 6 Z" />
          </clipPath>
        </defs>

        {/* Glass tile */}
        <rect x="2" y="2" width="60" height="60" rx="17" fill={`url(#${g('tile')})`} />
        <rect x="2.5" y="2.5" width="59" height="59" rx="16.5" fill="none" stroke="hsl(var(--primary))" strokeOpacity="0.45" />
        <path d="M8 16 C8 10 12 6 18 6 H46" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" fill="none" strokeLinecap="round" />

        <g className="cyberpen-tilt">
          {/* Metallic rim */}
          <path d="M32 4 C42.5 10.5 48 21.5 48 32 L34 57.5 L30 57.5 L16 32 C16 21.5 21.5 10.5 32 4 Z" fill={`url(#${g('metal')})`} />
          {/* Frosted glass body */}
          <path d="M32 6 C41 12 46 22 46 32 L33.2 55 L30.8 55 L18 32 C18 22 23 12 32 6 Z" fill="hsl(222 40% 12%)" />
          <g clipPath={`url(#${g('nib')})`}>
            <path d="M32 6 C41 12 46 22 46 32 L33.2 55 L30.8 55 L18 32 C18 22 23 12 32 6 Z" fill={`url(#${g('glass')})`} />
            {/* Facet chamfer */}
            <path d="M32 6 L18 32 L32 55 Z" fill="#fff" fillOpacity="0.07" />
            {/* Circuit traces */}
            <g stroke="hsl(var(--primary))" strokeWidth="1" fill="none" strokeOpacity="0.85" strokeLinecap="round">
              <path d="M24 20 H27.5 L29.5 23 V30" />
              <path d="M40 20 H36.5 L34.5 23 V30" />
              <path d="M21.5 30 H25 L27 33" />
              <path d="M42.5 30 H39 L37 33" />
            </g>
            <g fill="hsl(var(--primary))">
              <circle cx="24" cy="20" r="1.2" />
              <circle cx="40" cy="20" r="1.2" />
              <circle cx="21.5" cy="30" r="1.1" />
              <circle cx="42.5" cy="30" r="1.1" />
            </g>
            {/* Sweep highlight */}
            <rect className="cyberpen-sweep" x="-20" y="0" width="12" height="64" fill="#fff" fillOpacity="0.28" transform="skewX(-20)" />
          </g>
          {/* Glowing core slit */}
          <path d="M32 33 V54" stroke={`url(#${g('core')})`} strokeWidth="1.8" strokeLinecap="round" filter={`url(#${g('glow')})`} />
          <path className="cyberpen-pulse" d="M32 14 V55" stroke="#fff" strokeWidth="2" strokeLinecap="round" pathLength={100} strokeDasharray="14 100" strokeDashoffset="14" filter={`url(#${g('glow')})`} />
          {/* Breather node */}
          <circle cx="32" cy="30" r="4.4" fill="hsl(222 40% 8%)" stroke={`url(#${g('metal')})`} strokeWidth="1.2" />
          <circle className="cyberpen-node" cx="32" cy="30" r="2.4" fill="hsl(var(--primary))" filter={`url(#${g('glow')})`} />
          {/* Spark at tip */}
          <circle className="cyberpen-spark" cx="32" cy="57" r="7" fill={`url(#${g('spark')})`} />
          <g className="cyberpen-rays" stroke="hsl(var(--primary))" strokeWidth="1.2" strokeLinecap="round">
            <path d="M32 59 V63" /><path d="M27 57 L24 59.5" /><path d="M37 57 L40 59.5" />
          </g>
        </g>
      </svg>
    </span>
  );
}

export function Logo({ size = 'md', showWordmark = true, className }: LogoProps) {
  const { mark, gap, text, weight } = SIZES[size];
  return (
    <div className={cn('logo-root inline-flex items-center', gap, className)} role="img" aria-label="RobAssister">
      <LogoMark size={mark} className="logo-mark" />
      {showWordmark && (
        <span aria-hidden="true" className={cn('font-logo leading-none tracking-[0.05em] text-foreground', text)} style={{ fontWeight: weight }}>
          {WORDMARK.split('').map((char, i) => (
            <span key={i} className="logo-letter" style={{ animationDelay: `${120 + i * 28}ms` }}>
              {char}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
