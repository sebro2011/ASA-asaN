// The production CSP disallows in-browser WASM. Shape locally on NOVA's server,
// with no browser, external font service, HTML interpreter or model involved.
import { readFileSync } from 'node:fs';
let hb: typeof import('harfbuzzjs');
import { PDFDocument, PDFName, PDFHexString, PDFString, type PDFPage } from 'pdf-lib';
import { sourceUrl } from '../../src/lib/forge/sourceUrl';
import type { ReportBlock } from '../../src/lib/forge/passport';

function loadFaces() {
  return ['latin', 'sinhala', 'tamil'].map((file, index) => {
    const bytes = readFileSync('server/forge/fonts/' + file + '.ttf');
    const face = new hb.Face(new hb.Blob(Uint8Array.from(bytes).buffer));
    return {
      font: new hb.Font(face),
      bytes,
      name: ['NotoSans', 'NotoSansSinhala', 'NotoSansTamil'][index],
      key: 'F' + index,
    };
  });
}
let faces: ReturnType<typeof loadFaces>;
const types = new Set(['title', 'section', 'label', 'text', 'link']);
export function validBlocks(blocks: unknown): blocks is ReportBlock[] {
  let length = 0;
  return (
    Array.isArray(blocks) &&
    blocks.length > 0 &&
    blocks.length <= 1500 &&
    blocks.every(
      (b) =>
        b &&
        types.has(b.kind) &&
        typeof b.text === 'string' &&
        b.text.length <= 12000 &&
        (length += b.text.length) <= 100000 &&
        (b.kind !== 'link' || sourceUrl(b.text) === b.text),
    )
  );
}

// Fontsource's Noto subsets have 1000 units per em. Preserve original glyph IDs
// through Identity-H. ActualText carries logical Unicode, including re-ordered
// vowels and conjuncts. ToUnicode additionally supports older text readers.
const hex = (id: number) => id.toString(16).padStart(4, '0');
function embed(doc: PDFDocument, face: (typeof faces)[number]) {
  const ctx = doc.context;
  const file = ctx.register(ctx.flateStream(face.bytes, { Length1: face.bytes.length }));
  const descriptor = ctx.register(
    ctx.obj({
      Type: 'FontDescriptor',
      FontName: face.name,
      Flags: 4,
      FontBBox: [-1000, -600, 2400, 1500],
      ItalicAngle: 0,
      Ascent: 1100,
      Descent: -450,
      CapHeight: 714,
      StemV: 80,
      FontFile2: file,
    }),
  );
  const glyphs = new Map<number, number>();
  for (let cp = 32; cp <= 0x2100; cp++) {
    const gid = face.font.nominalGlyph(cp);
    if (gid) glyphs.set(gid, cp);
  }
  const map = [...glyphs].map(([g, u]) => '<' + hex(g) + '> <' + hex(u) + '>');
  let codes =
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Noto-UCS def /CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
  for (let i = 0; i < map.length; i += 100) {
    const chunk = map.slice(i, i + 100);
    codes += chunk.length + ' beginbfchar\n' + chunk.join('\n') + '\nendbfchar\n';
  }
  const ToUnicode = ctx.register(
    ctx.flateStream(codes + 'endcmap CMapName currentdict /CMap defineresource pop end end'),
  );
  const child = ctx.register(
    ctx.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: face.name,
      FontDescriptor: descriptor,
      CIDToGIDMap: 'Identity',
      CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 },
      W: [0, Array.from({ length: 1500 }, (_, id) => face.font.glyphHAdvance(id))],
    }),
  );
  return ctx.register(
    ctx.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: face.name,
      Encoding: 'Identity-H',
      DescendantFonts: [child],
      ToUnicode,
    }),
  );
}
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
function shape(text: string, size: number) {
  const groups: { face: (typeof faces)[number]; value: string }[] = [];
  for (const { segment } of graphemes.segment(text)) {
    const face = faces[/[\u0d80-\u0dff]/.test(segment) ? 1 : /[\u0b80-\u0bff]/.test(segment) ? 2 : 0];
    if (groups.at(-1)?.face === face) groups.at(-1)!.value += segment;
    else groups.push({ face, value: segment });
  }
  let width = 0;
  const glyphs = groups.flatMap(({ face, value }) => {
    const buffer = new hb.Buffer();
    buffer.addText(value);
    buffer.guessSegmentProperties();
    hb.shape(face.font, buffer);
    return buffer.getGlyphInfosAndPositions().map((g) => {
      const x = width + ((g.xOffset ?? 0) * size) / 1000;
      width += ((g.xAdvance ?? 0) * size) / 1000;
      return {
        x,
        y: ((g.yOffset ?? 0) * size) / 1000,
        font: face.key,
        id: g.codepoint || face.font.nominalGlyph(63) || 0,
      };
    });
  });
  return { text, glyphs, width };
}
const width = 495;
function wrap(text: string, size: number) {
  const lines: string[] = [];
  let line = '',
    used = 0;
  const space = shape(' ', size).width;
  for (const token of text.trim().split(/\s+/)) {
    const advance = shape(token, size).width;
    if (line && used + space + advance > width) {
      lines.push(line);
      line = '';
      used = 0;
    }
    if (advance > width) {
      for (const { segment } of graphemes.segment(token)) {
        const step = shape(segment, size).width;
        if (used + step > width) {
          lines.push(line);
          line = '';
          used = 0;
        }
        line += segment;
        used += step;
      }
    } else {
      used += advance + (line ? space : 0);
      line += (line ? ' ' : '') + token;
    }
  }
  if (line) lines.push(line);
  return lines;
}
const normalize = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replaceAll('≤', '<=')
    .replaceAll('≥', '>=')
    .replaceAll('→', '->')
    .replaceAll('α', 'alpha')
    .replaceAll('≠', '!=')
    .replaceAll('≈', '~')
    .replaceAll('−', '-')
    .replaceAll('ρ', 'rho')
    .replaceAll('σ', 'sigma');
export async function renderPassport(blocks: ReportBlock[]) {
  if (!validBlocks(blocks)) throw Error('INVALID_REPORT');
  hb ??= await import('harfbuzzjs');
  faces ??= loadFaces();
  const doc = await PDFDocument.create();
  doc.setTitle('NOVA Evidence Passport');
  const fonts = Object.fromEntries(faces.map((face) => [face.key, embed(doc, face)]));
  const ctx = doc.context;
  let page: PDFPage,
    commands: string[],
    baseline = 0;
  function draw(text: string, size: number, left: number, y: number, color: string) {
    const line = shape(text, size);
    commands.push('/Span << /ActualText ' + PDFHexString.fromText(text).toString() + ' >> BDC', color + ' rg BT');
    let current = '';
    for (const g of line.glyphs) {
      if (g.font !== current) {
        commands.push('/' + g.font + ' ' + size + ' Tf');
        current = g.font;
      }
      commands.push(
        '1 0 0 1 ' + (left + g.x).toFixed(2) + ' ' + (y + g.y).toFixed(2) + ' Tm <' + hex(g.id) + '> Tj',
      );
    }
    commands.push('ET EMC');
    return line.width;
  }
  function finish() {
    page.node.addContentStream(ctx.register(ctx.flateStream(commands.join('\n'))));
  }
  function newPage() {
    if (page) finish();
    page = doc.addPage([595, 842]);
    page.node.set(PDFName.of('Resources'), ctx.obj({ Font: fonts }));
    commands = ['0.04 0.18 0.3 rg 0 792 595 50 re f', '0.07 0.67 0.66 rg 48 810 4 14 re f'];
    draw('NOVA   /   HYPOTHESIS FORGE', 10, 62, 813, '1 1 1');
    draw('COSMORA     /     ' + doc.getPageCount(), 9, 451, 27, '0.14 0.32 0.43');
    baseline = 759;
  }
  newPage();
  for (const block of blocks) {
    const { kind } = block;
    const size = { title: 20, section: 14, label: 11, text: 10, link: 9 }[kind];
    const color = {
      title: '0.04 0.18 0.3',
      section: '0 0.36 0.38',
      label: '0.08 0.25 0.45',
      text: '0.1 0.16 0.23',
      link: '0.02 0.31 0.56',
    }[kind];
    const lines = wrap(normalize(block.text), size);
    if (kind === 'section') baseline -= 10;
    if ((kind === 'section' || kind === 'label') && baseline < 90) newPage();
    for (const text of lines) {
      if (baseline < 57) newPage();
      const length = draw(text, size, 48, baseline, color);
      if (kind === 'link')
        page!.node.addAnnot(
          ctx.register(
            ctx.obj({
              Type: 'Annot',
              Subtype: 'Link',
              Rect: [48, baseline - 4, 48 + length, baseline + 12],
              Border: [0, 0, 0],
              A: { S: 'URI', URI: PDFString.of(block.text.replaceAll('(', '%28').replaceAll(')', '%29')) },
            }),
          ),
        );
      baseline -= size * 1.78;
    }
    baseline += kind === 'link' ? -2 : -5;
  }
  finish();
  return doc.save();
}
