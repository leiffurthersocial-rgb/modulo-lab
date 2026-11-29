/**
 * PDF renderer for report blocks (jsPDF, loaded lazily). Text uses the built-in Helvetica;
 * charts are embedded as 2× PNGs rendered exactly like the on-screen preview (white background).
 */
import { jsPDF } from 'jspdf';
import type { Study } from '@/model/types';
import { chartPngBlob } from '@/features/charts/export';
import { pdfSafe, type Block } from './model';

const PAGE_W = 210;
const PAGE_H = 297;
const M = 18; // margin (mm)
const CONTENT_W = PAGE_W - 2 * M;
const INK: [number, number, number] = [35, 33, 30];
const MUTED: [number, number, number] = [107, 102, 94];
const RULE: [number, number, number] = [210, 206, 199];
const ACCENT: [number, number, number] = [48, 80, 184];

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

export async function renderReportPdf(
  study: Study,
  blocks: Block[],
  onProgress?: (msg: string) => void,
): Promise<Blob> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: pdfSafe(study.name), creator: 'Modulo Lab' });
  let y = M;

  const ensure = (h: number) => {
    if (y + h > PAGE_H - M - 6) {
      doc.addPage();
      y = M;
    }
  };
  const text = (
    s: string,
    size: number,
    color: [number, number, number],
    style: 'normal' | 'bold' = 'normal',
    gap = 1.6,
  ) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(pdfSafe(s), CONTENT_W) as string[];
    const lh = size * 0.42;
    for (const line of lines) {
      ensure(lh);
      doc.text(line, M, y + lh * 0.8);
      y += lh;
    }
    y += gap;
  };

  const table = (head: string[], rows: string[][], align: ('l' | 'r')[], note?: string) => {
    const size = head.length > 9 ? 7 : 8;
    const lh = size * 0.45 + 1.6;
    doc.setFontSize(size);
    // Column widths from content (capped), scaled to fit the page width
    const widths = head.map((h, i) => {
      doc.setFont('helvetica', 'bold');
      let w = doc.getTextWidth(pdfSafe(h));
      doc.setFont('helvetica', 'normal');
      for (const r of rows.slice(0, 200)) w = Math.max(w, doc.getTextWidth(pdfSafe(r[i] ?? '')));
      return Math.min(w + 3, i === 0 ? 60 : 40);
    });
    const total = widths.reduce((a, b) => a + b, 0);
    const scale = total > CONTENT_W ? CONTENT_W / total : 1;
    const ws = widths.map((w) => w * scale);
    const fit = (s: string, w: number) => {
      const t = pdfSafe(s);
      if (doc.getTextWidth(t) <= w - 1.5) return t;
      let out = t;
      while (out.length > 1 && doc.getTextWidth(out + '…') > w - 1.5) out = out.slice(0, -1);
      return out + '…';
    };
    const drawRow = (cells: string[], bold: boolean) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setTextColor(...(bold ? MUTED : INK));
      let x = M;
      cells.forEach((c, i) => {
        const s = fit(c ?? '', ws[i]);
        if (align[i] === 'r') doc.text(s, x + ws[i] - 1, y + lh * 0.68, { align: 'right' });
        else doc.text(s, x + 0.5, y + lh * 0.68);
        x += ws[i];
      });
      y += lh;
    };
    const header = () => {
      drawRow(head, true);
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.25);
      doc.line(M, y, M + ws.reduce((a, b) => a + b, 0), y);
      y += 0.6;
    };
    ensure(lh * 3);
    header();
    rows.forEach((r) => {
      if (y + lh > PAGE_H - M - 6) {
        doc.addPage();
        y = M;
        header();
      }
      drawRow(r, false);
    });
    doc.setDrawColor(...RULE);
    doc.line(M, y, M + ws.reduce((a, b) => a + b, 0), y);
    y += 2.5;
    if (note) text(note, 7, MUTED, 'normal', 2);
    y += 2;
  };

  const chartHeight = (id: string) => {
    const spec = study.charts.find((c) => c.id === id);
    const ratio = spec
      ? ({ '4:3': 3 / 4, '16:9': 9 / 16, '1:1': 1, '3:2': 2 / 3 }[spec.style.aspect] ?? 0.75)
      : 0.75;
    return Math.min(CONTENT_W, 150) * ratio + 14;
  };
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    // Keep headings with the start of what follows (no orphaned headings at page bottoms)
    if (b.t === 'h2' || b.t === 'h3') {
      const next = blocks[bi + 1];
      const need = !next
        ? 0
        : next.t === 'chart'
          ? chartHeight(next.chartId)
          : next.t === 'table'
            ? 28
            : 12;
      ensure((b.t === 'h2' ? 14 : 10) + need);
    }
    switch (b.t) {
      case 'title':
        text(b.text, 20, INK, 'bold', 1);
        text(b.sub, 9, MUTED, 'normal', 3);
        doc.setDrawColor(...ACCENT);
        doc.setLineWidth(0.6);
        doc.line(M, y, M + 24, y);
        y += 6;
        break;
      case 'h2':
        ensure(14);
        y += 3;
        text(b.text, 13, INK, 'bold', 2);
        break;
      case 'h3':
        ensure(10);
        text(b.text, 10, INK, 'bold', 1.5);
        break;
      case 'p':
        text(b.text, b.muted ? 7.5 : 9, b.muted ? MUTED : INK, 'normal', 2.5);
        break;
      case 'interp': {
        doc.setFontSize(9);
        const lines = doc.splitTextToSize(pdfSafe(b.text), CONTENT_W - 4) as string[];
        const h = lines.length * 9 * 0.42 + 1;
        ensure(h);
        doc.setDrawColor(...ACCENT);
        doc.setLineWidth(0.6);
        doc.line(M, y, M, y + h);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...INK);
        lines.forEach((l, i) => doc.text(l, M + 3, y + 9 * 0.42 * (i + 0.8)));
        y += h + 2.5;
        break;
      }
      case 'table':
        table(b.head, b.rows, b.align, b.note);
        break;
      case 'chart': {
        const spec = study.charts.find((c) => c.id === b.chartId);
        if (!spec) break;
        onProgress?.(`Rendering “${spec.name}”…`);
        const png = await blobToDataUrl(await chartPngBlob(study, spec, 2, 'white'));
        const ratio =
          { '4:3': 3 / 4, '16:9': 9 / 16, '1:1': 1, '3:2': 2 / 3 }[spec.style.aspect] ?? 0.75;
        const w = Math.min(CONTENT_W, 150);
        const h = w * ratio;
        ensure(h + 14);
        text(b.title, 10, INK, 'bold', 1);
        doc.addImage(png, 'PNG', M, y, w, h, undefined, 'FAST');
        y += h + 2;
        if (b.caption) text(b.caption, 7.5, MUTED, 'normal', 4);
        break;
      }
    }
  }

  // Footer with page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(pdfSafe(`${study.name} · Modulo Lab`), M, PAGE_H - 10);
    doc.text(`${i} / ${pages}`, PAGE_W - M, PAGE_H - 10, { align: 'right' });
  }
  return doc.output('blob');
}
