import clsx from 'clsx';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { ChartSpec, Study } from '@/model/types';
import { useUi } from '@/store/useUi';
import { renderChart } from './render';

/**
 * Renders the exact export SVG and scales it to the container via viewBox (no layout shift: the
 * wrapper reserves the aspect ratio before the SVG is attached).
 */
export const ChartCanvas = memo(function ChartCanvas({
  study,
  spec,
  className,
  testId,
  fit,
}: {
  study: Study;
  spec: ChartSpec;
  className?: string;
  testId?: string;
  /** Render at the container's width (legible in narrow panels) instead of the export width. */
  fit?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [fitW, setFitW] = useState<number | null>(null);
  useUi((s) => s.theme); // re-render on theme change
  const appDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  useLayoutEffect(() => {
    if (!fit || !ref.current) return;
    const host = ref.current;
    const ro = new ResizeObserver(() => setFitW(Math.max(320, Math.round(host.clientWidth))));
    ro.observe(host);
    return () => ro.disconnect();
  }, [fit]);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host || (fit && !fitW)) return;
    try {
      const s = fit && fitW ? { ...spec, style: { ...spec.style, width: fitW } } : spec;
      const { svg } = renderChart(study, s, { appDark });
      svg.setAttribute('width', '100%');
      svg.removeAttribute('height');
      svg.style.display = 'block';
      svg.style.height = 'auto';
      svg.setAttribute('aria-label', spec.style.title || spec.name);
      host.replaceChildren(svg);
    } catch (e) {
      host.textContent = `Could not draw chart: ${e instanceof Error ? e.message : String(e)}`;
    }
  }, [study, spec, fit, fitW, appDark]);
  const [w, h] = spec.style.aspect.split(':').map(Number);
  return (
    <div
      ref={ref}
      data-testid={testId}
      className={clsx('w-full', className)}
      style={{ aspectRatio: `${w} / ${h}` }}
    />
  );
});
