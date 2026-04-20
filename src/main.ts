import "./style.css";

const MEME_FONT = 'Impact, "Arial Black", sans-serif';

const imageInput = document.querySelector<HTMLInputElement>("#imageInput")!;
const templateInput = document.querySelector<HTMLInputElement>("#templateInput")!;
const templatesEl = document.querySelector<HTMLDivElement>("#templates")!;
const textLayersList = document.querySelector<HTMLDivElement>("#textLayersList")!;
const addTextLayerBtn = document.querySelector<HTMLButtonElement>("#addTextLayerBtn")!;
const fontSizeInput = document.querySelector<HTMLInputElement>("#fontSize")!;
const fontSizeLabel = document.querySelector<HTMLSpanElement>("#fontSizeLabel")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#downloadBtn")!;
const canvas = document.querySelector<HTMLCanvasElement>("#memeCanvas")!;
const hint = document.querySelector<HTMLParagraphElement>("#hint")!;

const canvasCtx = canvas.getContext("2d");
if (!canvasCtx) {
  throw new Error("Canvas 2D context not available");
}
const ctx: CanvasRenderingContext2D = canvasCtx;

type TextLayer = {
  id: string;
  text: string;
  /** Horizontal anchor, 0–1 (left to right). */
  nx: number;
  /** Vertical anchor, 0–1 (top to bottom). */
  ny: number;
  color: string;
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

let template: HTMLImageElement | null = null;
let selectedTemplateSrc: string | null = null;

type TemplateItem = { id: string; name: string; src: string; kind: "builtin" | "user" };

const BUILTIN_TEMPLATES: TemplateItem[] = [
  { name: "30b1gx", src: "/30b1gx.jpg" },
  { name: "images", src: "/images.jpg" },
  { name: "Monkey-Puppet", src: "/Monkey-Puppet.jpg" },
  { name: "Note Passing", src: "/note-passing-meme-template-full-0713a787.webp" },
  { name: "Running Away Balloon", src: "/Running-Away-Balloon.jpg" },
  { name: "Two Buttons", src: "/two-buttons-meme-template-regular-1f8906aa.webp" },
].map((t) => ({ id: t.src, kind: "builtin" as const, ...t }));

let userTemplates: TemplateItem[] = [];

let layers: TextLayer[] = [
  { id: crypto.randomUUID(), text: "", nx: 0.5, ny: 0.5, color: "#ffffff" },
];

let selectedLayerId: string | null = null;

let drag: { layerId: string; grabDx: number; grabDy: number } | null = null;

function wrapParagraph(ctx: CanvasRenderingContext2D, paragraph: string, maxWidth: number): string[] {
  const normalized = paragraph.replace(/\s+/g, " ").trim();
  if (!normalized) return [""];

  const words = normalized.split(/\s+/);
  const lines: string[] = [];
  let line = words[0] ?? "";

  for (let i = 1; i < words.length; i++) {
    const word = words[i]!;
    const test = `${line} ${word}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  lines.push(line);
  return lines;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i] ?? "";
    out.push(...wrapParagraph(ctx, p, maxWidth));
  }
  return out;
}

function drawOutlinedLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  centerX: number,
  centerY: number,
  lineHeight: number,
  fontSize: number,
  fillColor: string,
): void {
  if (lines.length === 0) return;

  const outline = Math.max(2, fontSize * 0.08);
  const totalH = lines.length * lineHeight;
  const startY = centerY - totalH / 2;

  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = outline * 2;
  ctx.strokeStyle = "#000";
  ctx.fillStyle = fillColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  for (let i = 0; i < lines.length; i++) {
    const y = startY + i * lineHeight;
    const line = lines[i]!;
    ctx.strokeText(line, centerX, y);
    ctx.fillText(line, centerX, y);
  }
}

function getFontSize(): number {
  return Number(fontSizeInput.value) || 48;
}

function getCanvasCoords(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

function hitTestLayer(
  px: number,
  py: number,
  layer: TextLayer,
  cw: number,
  ch: number,
  fontSize: number,
  lineHeight: number,
  maxTextWidth: number,
): boolean {
  const cx = layer.nx * cw;
  const cy = layer.ny * ch;
  const lines = wrapText(ctx, layer.text, maxTextWidth);
  const pad = Math.max(8, fontSize * 0.2);

  if (lines.length === 0) {
    const s = fontSize * 1.5;
    return px >= cx - s && px <= cx + s && py >= cy - s * 0.5 && py <= cy + s * 0.5;
  }

  let maxW = 0;
  for (const line of lines) {
    maxW = Math.max(maxW, ctx.measureText(line).width);
  }
  const blockW = Math.min(maxW, maxTextWidth);
  const blockH = lines.length * lineHeight;
  const left = cx - blockW / 2 - pad;
  const right = cx + blockW / 2 + pad;
  const top = cy - blockH / 2 - pad;
  const bottom = cy + blockH / 2 + pad;
  return px >= left && px <= right && py >= top && py <= bottom;
}

function pickLayerAt(px: number, py: number, cw: number, ch: number): TextLayer | null {
  const fontSize = getFontSize();
  const margin = Math.max(16, fontSize * 0.45);
  const lineHeight = fontSize * 1.12;
  const maxTextWidth = cw - margin * 2;

  ctx.font = `${fontSize}px ${MEME_FONT}`;

  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]!;
    if (hitTestLayer(px, py, layer, cw, ch, fontSize, lineHeight, maxTextWidth)) {
      return layer;
    }
  }
  return null;
}

function defaultPositionForNewLayer(): { nx: number; ny: number } {
  const n = layers.length;
  return {
    nx: 0.5,
    ny: clamp(0.28 + (n % 6) * 0.09, 0.12, 0.88),
  };
}

function updateSelectionHighlight(): void {
  for (const el of textLayersList.querySelectorAll<HTMLDivElement>(".layer")) {
    const id = el.dataset.layerId;
    el.classList.toggle("layer--selected", id !== undefined && id === selectedLayerId);
  }
}

function renderTextLayersList(): void {
  textLayersList.replaceChildren();

  for (const layer of layers) {
    const row = document.createElement("div");
    row.className = "layer";
    if (layer.id === selectedLayerId) row.classList.add("layer--selected");
    row.dataset.layerId = layer.id;

    const toolbar = document.createElement("div");
    toolbar.className = "layer__toolbar";

    const label = document.createElement("span");
    label.className = "layer__label";
    label.textContent = "Text";

    const colorWrap = document.createElement("div");
    colorWrap.className = "layer__color";

    const colorLabel = document.createElement("span");
    colorLabel.className = "layer__label";
    colorLabel.textContent = "Color";

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.value = layer.color.length === 7 ? layer.color : "#ffffff";
    colorInput.addEventListener("input", () => {
      layer.color = colorInput.value;
      drawMeme();
    });

    colorWrap.append(colorLabel, colorInput);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "layer__remove";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      layers = layers.filter((l) => l.id !== layer.id);
      if (selectedLayerId === layer.id) selectedLayerId = null;
      renderTextLayersList();
      drawMeme();
    });

    toolbar.append(label, colorWrap, removeBtn);

    const textarea = document.createElement("textarea");
    textarea.rows = 2;
    textarea.placeholder = "Your meme text";
    textarea.value = layer.text;
    textarea.addEventListener("input", () => {
      layer.text = textarea.value;
      drawMeme();
    });
    textarea.addEventListener("focus", () => {
      selectedLayerId = layer.id;
      updateSelectionHighlight();
    });

    row.append(toolbar, textarea);
    row.addEventListener("pointerdown", () => {
      selectedLayerId = layer.id;
      updateSelectionHighlight();
    });

    textLayersList.append(row);
  }
}

function drawMeme(): void {
  const fontSize = getFontSize();
  const margin = Math.max(16, fontSize * 0.45);
  const lineHeight = fontSize * 1.12;

  if (!template || !template.complete || template.naturalWidth === 0) {
    canvas.width = 640;
    canvas.height = 360;
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#d4873a";
    ctx.font = "18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Select a template image to preview your meme.", canvas.width / 2, canvas.height / 2);
    downloadBtn.disabled = true;
    return;
  }

  const w = template.naturalWidth;
  const h = template.naturalHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  ctx.drawImage(template, 0, 0);

  ctx.font = `${fontSize}px ${MEME_FONT}`;
  const maxTextWidth = canvas.width - margin * 2;

  for (const layer of layers) {
    const lines = wrapText(ctx, layer.text, maxTextWidth);
    const cx = layer.nx * canvas.width;
    const cy = layer.ny * canvas.height;
    drawOutlinedLines(ctx, lines, cx, cy, lineHeight, fontSize, layer.color);
  }

  downloadBtn.disabled = false;
}

function loadImageFromFile(file: File): void {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    template = img;
    hint.hidden = true;
    drawMeme();
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    template = null;
    hint.hidden = false;
    hint.textContent = "Could not load that image. Try another file.";
    drawMeme();
  };
  img.src = url;
}

function loadImageFromUrl(src: string): void {
  const img = new Image();
  img.onload = () => {
    template = img;
    hint.hidden = true;
    drawMeme();
  };
  img.onerror = () => {
    template = null;
    hint.hidden = false;
    hint.textContent = "Could not load that template. Check the Assets folder.";
    drawMeme();
  };
  img.src = src;
}

function renderTemplates(): void {
  templatesEl.replaceChildren();
  const all = [...BUILTIN_TEMPLATES, ...userTemplates];
  for (const t of all) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "templateBtn";
    if (selectedTemplateSrc === t.src) btn.classList.add("templateBtn--selected");

    const img = document.createElement("img");
    img.src = t.src;
    img.alt = t.name;
    img.loading = "lazy";
    img.decoding = "async";

    btn.append(img);
    btn.addEventListener("click", () => {
      selectedTemplateSrc = t.src;
      renderTemplates();
      loadImageFromUrl(t.src);
      imageInput.value = "";
    });
    templatesEl.append(btn);
  }
}

function syncFontSizeLabel(): void {
  fontSizeLabel.textContent = fontSizeInput.value;
}

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) {
    template = null;
    hint.hidden = false;
    hint.textContent = "Select a template or upload an image.";
    drawMeme();
    return;
  }
  selectedTemplateSrc = null;
  renderTemplates();
  loadImageFromFile(file);
});

templateInput.addEventListener("change", () => {
  const files = templateInput.files ? Array.from(templateInput.files) : [];
  if (files.length === 0) return;

  const added: TemplateItem[] = files.map((f) => {
    const src = URL.createObjectURL(f);
    return { id: `user:${src}`, name: f.name, src, kind: "user" };
  });

  userTemplates = [...added, ...userTemplates];
  selectedTemplateSrc = added[0]!.src;
  renderTemplates();
  loadImageFromUrl(added[0]!.src);

  templateInput.value = "";
});

fontSizeInput.addEventListener("input", () => {
  syncFontSizeLabel();
  drawMeme();
});

addTextLayerBtn.addEventListener("click", () => {
  const pos = defaultPositionForNewLayer();
  layers.push({
    id: crypto.randomUUID(),
    text: "",
    nx: pos.nx,
    ny: pos.ny,
    color: "#ffffff",
  });
  selectedLayerId = layers[layers.length - 1]!.id;
  renderTextLayersList();
  drawMeme();
});

canvas.addEventListener("pointerdown", (e) => {
  if (!template) return;
  const { x, y } = getCanvasCoords(e.clientX, e.clientY);
  const layer = pickLayerAt(x, y, canvas.width, canvas.height);
  if (!layer) {
    selectedLayerId = null;
    updateSelectionHighlight();
    return;
  }
  selectedLayerId = layer.id;
  updateSelectionHighlight();

  const lx = layer.nx * canvas.width;
  const ly = layer.ny * canvas.height;
  drag = {
    layerId: layer.id,
    grabDx: x - lx,
    grabDy: y - ly,
  };
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", (e) => {
  if (!template) {
    canvas.style.cursor = "default";
    return;
  }
  if (drag) {
    const { layerId, grabDx, grabDy } = drag;
    const layer = layers.find((l) => l.id === layerId);
    if (!layer) return;
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    const nx = (x - grabDx) / canvas.width;
    const ny = (y - grabDy) / canvas.height;
    layer.nx = clamp(nx, 0, 1);
    layer.ny = clamp(ny, 0, 1);
    canvas.style.cursor = "grabbing";
    drawMeme();
    return;
  }
  const { x, y } = getCanvasCoords(e.clientX, e.clientY);
  const hit = pickLayerAt(x, y, canvas.width, canvas.height);
  canvas.style.cursor = hit ? "grab" : "default";
});

function endDrag(e: PointerEvent): void {
  if (!drag) return;
  try {
    canvas.releasePointerCapture(e.pointerId);
  } catch {
    /* already released */
  }
  drag = null;
  if (template) {
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    const hit = pickLayerAt(x, y, canvas.width, canvas.height);
    canvas.style.cursor = hit ? "grab" : "default";
  } else {
    canvas.style.cursor = "default";
  }
}

canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

downloadBtn.addEventListener("click", () => {
  if (!template) return;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meme.png";
    a.click();
    URL.revokeObjectURL(url);
  }, "image/png");
});

syncFontSizeLabel();
renderTextLayersList();
renderTemplates();
drawMeme();
