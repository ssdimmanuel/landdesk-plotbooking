import DxfParser from 'dxf-parser';
import { ImportedPlotDraft, LayoutFeature, PlotFacing } from '../types';

export type CadUnit = 'feet' | 'meters' | 'inches';

export interface ParsedDxfResult {
  svgWidth: number;
  svgHeight: number;
  layers: string[];
  recommendedPlotLayer: string;
  features: LayoutFeature[];
  plots: ImportedPlotDraft[];
  entityCount: number;
}

interface Pt {
  x: number;
  y: number;
}

function cleanMtext(raw: string): string {
  return raw
    .replace(/\\P/g, ' ')
    .replace(/\{\\[^;]+;/g, '')
    .replace(/[{}]/g, '')
    .replace(/\\[A-Za-z][^;]*;/g, '')
    .trim();
}

function polygonArea(pts: Pt[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(area) / 2;
}

function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isClosedPolyline(entity: any, verts: Pt[]): boolean {
  if (verts.length < 3) return false;
  if (entity.shape === true) return true;
  if (typeof entity.flags === 'number' && (entity.flags & 1) === 1) return true;
  const first = verts[0];
  const last = verts[verts.length - 1];
  const dist = Math.hypot(first.x - last.x, first.y - last.y);
  return dist < 0.05;
}

function layerStyle(layer: string): { stroke: string; fill: string; strokeWidth: number } {
  const l = layer.toLowerCase();
  if (l.includes('park') || l.includes('osr') || l.includes('green') || l.includes('garden')) {
    return { stroke: '#16a34a', fill: '#dcfce7', strokeWidth: 1.8 };
  }
  if (l.includes('road') || l.includes('street') || l.includes('avenue')) {
    return { stroke: '#475569', fill: '#e2e8f0', strokeWidth: 1.8 };
  }
  if (l.includes('bound') || l.includes('outer') || l.includes('compound')) {
    return { stroke: '#0f172a', fill: 'none', strokeWidth: 2.5 };
  }
  if (l.includes('amen') || l.includes('club') || l.includes('oht')) {
    return { stroke: '#0284c7', fill: '#e0f2fe', strokeWidth: 1.6 };
  }
  return { stroke: '#64748b', fill: 'none', strokeWidth: 1.25 };
}

function unitAreaToSqft(cadArea: number, unit: CadUnit): number {
  if (unit === 'meters') return cadArea * 10.7639;
  if (unit === 'inches') return cadArea / 144;
  return cadArea;
}

function unitLenToFeet(cadLen: number, unit: CadUnit): number {
  if (unit === 'meters') return cadLen * 3.28084;
  if (unit === 'inches') return cadLen / 12;
  return cadLen;
}

export function parseDxfFile(
  dxfText: string,
  options: {
    cadUnit?: CadUnit;
    plotLayer?: string;
    basePricePerSqft?: number;
  } = {}
): ParsedDxfResult {
  const parser = new DxfParser();
  const dxf = parser.parseSync(dxfText);
  if (!dxf || !Array.isArray(dxf.entities) || dxf.entities.length === 0) {
    throw new Error('No readable 2D CAD entities were found in this DXF file.');
  }

  const cadUnit = options.cadUnit ?? 'feet';
  const basePrice = options.basePricePerSqft ?? 3200;

  const layersSet = new Set<string>();
  const allPoints: Pt[] = [];
  const textLabels: { x: number; y: number; text: string; layer: string; height: number }[] = [];

  for (const ent of dxf.entities as any[]) {
    const layer = String(ent.layer || '0');
    layersSet.add(layer);

    if (ent.type === 'LINE' && Array.isArray(ent.vertices)) {
      for (const v of ent.vertices) {
        if (typeof v.x === 'number' && typeof v.y === 'number') {
          allPoints.push({ x: v.x, y: v.y });
        }
      }
    } else if (
      (ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') &&
      Array.isArray(ent.vertices)
    ) {
      for (const v of ent.vertices) {
        if (typeof v.x === 'number' && typeof v.y === 'number') {
          allPoints.push({ x: v.x, y: v.y });
        }
      }
    } else if ((ent.type === 'CIRCLE' || ent.type === 'ARC') && ent.center) {
      const r = Number(ent.radius || 0);
      allPoints.push({ x: ent.center.x - r, y: ent.center.y - r });
      allPoints.push({ x: ent.center.x + r, y: ent.center.y + r });
    } else if (ent.type === 'TEXT' || ent.type === 'MTEXT') {
      const pos = ent.startPoint || ent.position;
      const raw = ent.text || '';
      const cleaned = cleanMtext(String(raw));
      if (pos && typeof pos.x === 'number' && typeof pos.y === 'number' && cleaned) {
        allPoints.push({ x: pos.x, y: pos.y });
        textLabels.push({
          x: pos.x,
          y: pos.y,
          text: cleaned,
          layer,
          height: Number(ent.textHeight || ent.height || 3),
        });
      }
    }
  }

  if (allPoints.length === 0) {
    throw new Error('Could not compute drawing coordinates from this DXF file.');
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of allPoints) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const rawW = Math.max(1, maxX - minX);
  const rawH = Math.max(1, maxY - minY);
  const pad = 38;
  const svgWidth = 960;
  const aspect = rawH / rawW;
  const svgHeight = Math.max(460, Math.min(720, Math.round((svgWidth - pad * 2) * aspect + pad * 2)));

  const scale = Math.min((svgWidth - pad * 2) / rawW, (svgHeight - pad * 2) / rawH);
  const offsetX = (svgWidth - rawW * scale) / 2;
  const offsetY = (svgHeight - rawH * scale) / 2;

  const toSvg = (p: Pt): Pt => ({
    x: Number(((p.x - minX) * scale + offsetX).toFixed(1)),
    y: Number(((maxY - p.y) * scale + offsetY).toFixed(1)),
  });

  const layers = Array.from(layersSet).sort();
  const recommendedPlotLayer =
    layers.find((l) => /plot|lot|site|parcel/i.test(l)) ?? 'ALL';
  const activePlotLayer = options.plotLayer ?? recommendedPlotLayer;

  const features: LayoutFeature[] = [];
  const plots: ImportedPlotDraft[] = [];
  const usedLabelIndices = new Set<number>();
  const totalCanvasArea = (svgWidth - pad * 2) * (svgHeight - pad * 2);

  let plotCounter = 1;

  for (const ent of dxf.entities as any[]) {
    const layer = String(ent.layer || '0');
    const style = layerStyle(layer);

    if (ent.type === 'LINE' && Array.isArray(ent.vertices) && ent.vertices.length >= 2) {
      const a = toSvg(ent.vertices[0]);
      const b = toSvg(ent.vertices[1]);
      features.push({
        type: 'cad_path',
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(b.x - a.x),
        height: Math.abs(b.y - a.y),
        label: '',
        d: `M ${a.x} ${a.y} L ${b.x} ${b.y}`,
        stroke: style.stroke,
        strokeWidth: style.strokeWidth,
        fill: 'none',
        layer,
      });
      continue;
    }

    if (
      (ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') &&
      Array.isArray(ent.vertices) &&
      ent.vertices.length >= 2
    ) {
      const cadVerts: Pt[] = ent.vertices
        .filter((v: any) => typeof v.x === 'number' && typeof v.y === 'number')
        .map((v: any) => ({ x: v.x, y: v.y }));

      if (cadVerts.length < 2) continue;

      const closed = isClosedPolyline(ent, cadVerts);
      // Remove duplicate closing point if present
      const cleanCadVerts =
        closed &&
        cadVerts.length > 3 &&
        Math.hypot(
          cadVerts[0].x - cadVerts[cadVerts.length - 1].x,
          cadVerts[0].y - cadVerts[cadVerts.length - 1].y
        ) < 0.05
          ? cadVerts.slice(0, -1)
          : cadVerts;

      const svgVerts = cleanCadVerts.map(toSvg);
      const svgArea = polygonArea(svgVerts);

      const matchesPlotLayer =
        activePlotLayer === 'ALL'
          ? !/bound|outer|road|street|park|osr|amen|club/i.test(layer)
          : layer === activePlotLayer;

      const isPlotCandidate =
        closed &&
        matchesPlotLayer &&
        svgVerts.length >= 3 &&
        svgArea >= 450 &&
        svgArea <= totalCanvasArea * 0.42;

      if (isPlotCandidate) {
        const xs = svgVerts.map((v) => v.x);
        const ys = svgVerts.map((v) => v.y);
        const bx = Math.min(...xs);
        const by = Math.min(...ys);
        const bw = Math.max(...xs) - bx;
        const bh = Math.max(...ys) - by;

        const cadXs = cleanCadVerts.map((v) => v.x);
        const cadYs = cleanCadVerts.map((v) => v.y);
        const cadW = unitLenToFeet(Math.max(...cadXs) - Math.min(...cadXs), cadUnit);
        const cadH = unitLenToFeet(Math.max(...cadYs) - Math.min(...cadYs), cadUnit);
        const areaSqft = Math.max(
          200,
          Math.round(unitAreaToSqft(polygonArea(cleanCadVerts), cadUnit))
        );

        // Match any CAD text inside this polygon as the plot number
        let matchedPlotNum = '';
        textLabels.forEach((lbl, idx) => {
          if (usedLabelIndices.has(idx)) return;
          if (pointInPolygon({ x: lbl.x, y: lbl.y }, cleanCadVerts)) {
            if (!matchedPlotNum && lbl.text.length <= 16) {
              matchedPlotNum = lbl.text.replace(/^plot\s*#?/i, '').trim();
              usedLabelIndices.add(idx);
            }
          }
        });

        const isCorner = cleanCadVerts.length >= 5;
        const facing: PlotFacing = by < svgHeight / 2 ? 'South' : 'North';
        const pricePerSqft = Math.round(basePrice * (isCorner ? 1.08 : 1));

        plots.push({
          plot_number: matchedPlotNum || `${plotCounter}`,
          block: by < svgHeight / 2 ? 'A' : 'B',
          area_sqft: areaSqft,
          dimensions: `${Math.round(cadW)}' × ${Math.round(cadH)}'`,
          facing,
          is_corner: isCorner,
          road_width_ft: 30,
          price_per_sqft: pricePerSqft,
          svg_x: Number(bx.toFixed(1)),
          svg_y: Number(by.toFixed(1)),
          svg_width: Number(bw.toFixed(1)),
          svg_height: Number(bh.toFixed(1)),
          svg_points: svgVerts.map((v) => `${v.x},${v.y}`).join(' '),
        });
        plotCounter++;
      } else {
        const d =
          svgVerts.map((v, idx) => `${idx === 0 ? 'M' : 'L'} ${v.x} ${v.y}`).join(' ') +
          (closed ? ' Z' : '');
        const xs = svgVerts.map((v) => v.x);
        const ys = svgVerts.map((v) => v.y);
        features.push({
          type: 'cad_path',
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
          label: '',
          d,
          stroke: style.stroke,
          strokeWidth: style.strokeWidth,
          fill: closed ? style.fill : 'none',
          layer,
        });
      }
      continue;
    }

    if (ent.type === 'CIRCLE' && ent.center) {
      const c = toSvg(ent.center);
      const r = Number((Number(ent.radius || 0) * scale).toFixed(1));
      if (r > 0.5) {
        features.push({
          type: 'cad_path',
          x: c.x - r,
          y: c.y - r,
          width: r * 2,
          height: r * 2,
          label: '',
          d: `M ${c.x - r} ${c.y} A ${r} ${r} 0 1 0 ${c.x + r} ${c.y} A ${r} ${r} 0 1 0 ${c.x - r} ${c.y}`,
          stroke: style.stroke,
          strokeWidth: style.strokeWidth,
          fill: style.fill,
          layer,
        });
      }
      continue;
    }

    if (ent.type === 'ARC' && ent.center) {
      const r = Number(ent.radius || 0);
      const startAngle = Number(ent.startAngle || 0);
      const endAngle = Number(ent.endAngle || Math.PI / 2);
      const steps = 16;
      let sweep = endAngle - startAngle;
      if (sweep <= 0) sweep += Math.PI * 2;
      const arcPts: Pt[] = [];
      for (let s = 0; s <= steps; s++) {
        const a = startAngle + (sweep * s) / steps;
        arcPts.push(
          toSvg({
            x: ent.center.x + Math.cos(a) * r,
            y: ent.center.y + Math.sin(a) * r,
          })
        );
      }
      features.push({
        type: 'cad_path',
        x: arcPts[0].x,
        y: arcPts[0].y,
        width: 0,
        height: 0,
        label: '',
        d: arcPts.map((v, idx) => `${idx === 0 ? 'M' : 'L'} ${v.x} ${v.y}`).join(' '),
        stroke: style.stroke,
        strokeWidth: style.strokeWidth,
        fill: 'none',
        layer,
      });
    }
  }

  // Add non-plot CAD labels (e.g., "40 FT MAIN ROAD", "PARK")
  textLabels.forEach((lbl, idx) => {
    if (usedLabelIndices.has(idx)) return;
    const p = toSvg({ x: lbl.x, y: lbl.y });
    features.push({
      type: 'cad_text',
      x: p.x,
      y: p.y,
      width: 0,
      height: 0,
      label: lbl.text,
      fontSize: Math.max(9, Math.min(13, Math.round(lbl.height * scale * 0.9))),
      layer: lbl.layer,
    });
  });

  // Sort plots naturally by plot_number
  plots.sort((a, b) =>
    a.plot_number.localeCompare(b.plot_number, undefined, { numeric: true })
  );

  return {
    svgWidth,
    svgHeight,
    layers,
    recommendedPlotLayer,
    features,
    plots,
    entityCount: dxf.entities.length,
  };
}
