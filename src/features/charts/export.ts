import interWoff2 from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import { downloadBlob, slug } from '@/io/download';
import type { ChartSpec, Study } from '@/model/types';
import { renderChart } from './render';

export type ExportBackground = 'theme' | 'white' | 'transparent';

let fontCss: Promise<string> | null = null;

/** @font-face rule with Inter embedded as base64, so exported files render identically anywhere. */
function embeddedFontCss(): Promise<string> {
  if (!fontCss) {
    fontCss = fetch(interWoff2)
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        let bin = '';
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i += 0x8000)
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return `@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;src:url(data:font/woff2;base64,${btoa(bin)}) format("woff2");}`;
      })
      .catch(() => '');
  }
  return fontCss;
}

export async function chartSvgString(
  study: Study,
  spec: ChartSpec,
  background: ExportBackground,
): Promise<{ svg: string; width: number; height: number }> {
  const appDark = document.documentElement.classList.contains('dark');
  const { svg, width, height } = renderChart(study, spec, { background, appDark });
  const css = await embeddedFontCss();
  if (css) {
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = css;
    defs.append(style);
    svg.insertBefore(defs, svg.firstChild);
  }
  svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  const text =
    '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg);
  return { svg: text, width, height };
}

export async function chartPngBlob(
  study: Study,
  spec: ChartSpec,
  scale: number,
  background: ExportBackground,
): Promise<Blob> {
  const { svg, width, height } = await chartSvgString(study, spec, background);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not rasterise chart'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))),
        'image/png',
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadChart(
  study: Study,
  spec: ChartSpec,
  format: 'png' | 'svg',
  opts: { scale?: number; background?: ExportBackground } = {},
) {
  const bg = opts.background ?? 'theme';
  const name = slug(spec.name || 'chart');
  if (format === 'svg') {
    const { svg } = await chartSvgString(study, spec, bg);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);
  } else {
    const scale = opts.scale ?? 2;
    const blob = await chartPngBlob(study, spec, scale, bg);
    downloadBlob(blob, `${name}${scale === 1 ? '' : `@${scale}x`}.png`);
  }
}
