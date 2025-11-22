// =============== DOM & STATE ===============
const previewCanvas = document.getElementById("previewCanvas");
const previewCtx = previewCanvas.getContext("2d");
const canvas = document.getElementById("mainCanvas");
const ctx = canvas.getContext("2d");
const wrapper = document.getElementById("canvasWrapper");
const hint = document.getElementById("canvasEmptyHint");
const cropOverlay = document.getElementById("cropOverlay");
const cropRectEl = cropOverlay.querySelector(".crop-rect");

const fileInput = document.getElementById("fileInput");
const btnExport = document.getElementById("btnExport");
const exportFormatSelect = document.getElementById("exportFormat");
const zoomLabel = document.getElementById("zoomLabel");
const zoomInBtn = document.getElementById("zoomIn");
const zoomOutBtn = document.getElementById("zoomOut");
const docInfo = document.getElementById("docInfo");
const mouseInfo = document.getElementById("mouseInfo");
const panelTabs = document.querySelectorAll(".panel-tab");
const panelBodies = document.querySelectorAll("[data-panel-body]");
const layerListEl = document.getElementById("layerList");
const btnNewDoc = document.getElementById("btnNewDoc");
const btnAddEmptyLayer = document.getElementById("btnAddEmptyLayer");
const btnDuplicateLayer = document.getElementById("btnDuplicateLayer");
const btnDeleteLayer = document.getElementById("btnDeleteLayer");
const btnLayerUp = document.getElementById("btnLayerUp");
const btnLayerDown = document.getElementById("btnLayerDown");
const btnUndo = document.getElementById("btnUndo");
const btnRedo = document.getElementById("btnRedo");
const btnResetAdjust = document.getElementById("btnResetAdjust");
const brightnessSlider = document.getElementById("brightnessSlider");
const contrastSlider = document.getElementById("contrastSlider");
const blurSlider = document.getElementById("blurSlider");
const grayscaleSlider = document.getElementById("grayscaleSlider");
const btnFlipH = document.getElementById("btnFlipH");
const btnFlipV = document.getElementById("btnFlipV");
const btnRotateLeft = document.getElementById("btnRotateLeft");
const btnRotateRight = document.getElementById("btnRotateRight");
const btnCropAdjust = document.getElementById("btnCropAdjust");
const btnRemoveBgAI = document.getElementById("btnRemoveBgAI");
const brushSizeInput = document.getElementById("brushSize");
const colorPrimaryInput = document.getElementById("colorPrimary");
const btnFit = document.getElementById("btnFit");
const btnScaleUp = document.getElementById("btnScaleUp");
const btnScaleDown = document.getElementById("btnScaleDown");
// NEW: scale riêng X/Y
const btnScaleXDown = document.getElementById("btnScaleXDown");
const btnScaleXUp = document.getElementById("btnScaleXUp");
const btnScaleYDown = document.getElementById("btnScaleYDown");
const btnScaleYUp = document.getElementById("btnScaleYUp");

// NEW: Text controls
const textInput = document.getElementById("textInput");
const textSizeInput = document.getElementById("textSize");
const btnApplyText = document.getElementById("btnApplyText");

const toolButtons = document.querySelectorAll(".tool-btn");

let currentTool = "move";

let doc = {
  width: 800,
  height: 600,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  layers: [],
  activeLayerId: null,
  adjustment: {
    brightness: 0,
    contrast: 0,
    grayscale: 0,
    blur: 0,
  },
};

// Lịch sử undo/redo
let history = [];
let historyIndex = -1;

// Brush state
let brushState = {
  size: 20,
};

// Trạng thái chuột
let isMouseDown = false;
let lastMouse = { x: 0, y: 0 };
let panStart = null;
let moveStart = null;
let isCropping = false;
let cropStart = null;
let cropEnd = null;

// Brush drawing
let isDrawing = false;
let lastDocPoint = null;

// Shape drawing (rect/ellipse/circle/triangle)
let shapeStart = null;
const SHAPE_TOOLS = ["rect", "ellipse", "circle", "triangle"];

// =============== UTILITIES ===============
function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function getActiveLayer() {
  return doc.layers.find((l) => l.id === doc.activeLayerId) || null;
}

function hexToRgb(hex) {
  hex = hex.replace("#", "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const num = parseInt(hex, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r, g, b) {
  const toHex = (v) => {
    const s = v.toString(16);
    return s.length === 1 ? "0" + s : s;
  };
  return "#" + toHex(r) + toHex(g) + toHex(b);
}

// NEW: Xóa nền rất sáng (gần trắng) trên 1 canvas
// threshold càng thấp thì xóa càng mạnh (230–245)
// 235 thường là hợp lý cho việc xóa sạch nền trắng
function removeLightBackground(ctx2d, width, height, threshold = 235) {
  const imgData = ctx2d.getImageData(0, 0, width, height);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Pixel rất sáng (gần trắng) → làm trong suốt
    if (r >= threshold && g >= threshold && b >= threshold) {
      data[i + 3] = 0;
    }
  }

  ctx2d.putImageData(imgData, 0, 0);
}

// Giữ cho mainCanvas & previewCanvas luôn cùng kích thước nội bộ
function resizeMainAndPreview() {
  canvas.width = doc.width;
  canvas.height = doc.height;
  if (previewCanvas) {
    previewCanvas.width = doc.width;
    previewCanvas.height = doc.height;
  }
  render();
}

// =============== LAYER CREATION & HISTORY SNAPSHOT ===============
function createLayer(options = {}) {
  const off = document.createElement("canvas");
  off.width = doc.width;
  off.height = doc.height;
  const offCtx = off.getContext("2d");

  const layer = {
    id: "layer-" + Date.now() + "-" + Math.random().toString(16).slice(2),
    name: options.name || `Layer ${doc.layers.length + 1}`,
    canvas: off,
    ctx: offCtx,
    x: 0,
    y: 0,
    opacity: options.opacity != null ? options.opacity : 1,
    blendMode: options.blendMode || "source-over",
    visible: options.visible !== false,
    locked: !!options.locked,
    adjustment: {
      brightness: 0,
      contrast: 0,
      grayscale: 0,
      blur: 0,
    },
    type: options.type || "normal", // "normal" | "text" | "shape"
    text: options.text || null, // { content, size, x, y, fontFamily }
  };

  if (options.image) {
    offCtx.drawImage(options.image, 0, 0, doc.width, doc.height);
  }

  return layer;
}

function addHistoryEntry(label) {
  const snapshot = {
    width: doc.width,
    height: doc.height,
    zoom: doc.zoom,
    offsetX: doc.offsetX,
    offsetY: doc.offsetY,
    adjustment: { ...doc.adjustment },
    layers: doc.layers.map((l) => ({
      id: l.id,
      name: l.name,
      opacity: l.opacity,
      blendMode: l.blendMode,
      visible: l.visible,
      locked: !!l.locked,
      x: l.x,
      y: l.y,
      adjustment: l.adjustment
        ? { ...l.adjustment }
        : { brightness: 0, contrast: 0, grayscale: 0, blur: 0 },
      type: l.type || "normal",
      text: l.text ? { ...l.text } : null,
      dataURL: l.canvas.toDataURL(),
    })),
  };

  history = history.slice(0, historyIndex + 1);
  history.push({ label, snapshot });
  historyIndex = history.length - 1;
  updateUndoRedoUI();
}

function restoreFromSnapshot(snapshot) {
  doc.width = snapshot.width;
  doc.height = snapshot.height;
  doc.zoom = snapshot.zoom;
  doc.offsetX = snapshot.offsetX;
  doc.offsetY = snapshot.offsetY;
  doc.adjustment = { ...snapshot.adjustment };

  resizeMainAndPreview();

  doc.layers = [];
  snapshot.layers.forEach((ls) => {
    const img = new Image();
    img.src = ls.dataURL;
    const off = document.createElement("canvas");
    off.width = doc.width;
    off.height = doc.height;
    const offCtx = off.getContext("2d");

    img.onload = () => {
      offCtx.drawImage(img, 0, 0, doc.width, doc.height);
      render();
    };

    const layer = {
      id: ls.id,
      name: ls.name,
      canvas: off,
      ctx: offCtx,
      x: ls.x,
      y: ls.y,
      opacity: ls.opacity,
      blendMode: ls.blendMode,
      visible: ls.visible,
      locked: !!ls.locked,
      adjustment: ls.adjustment
        ? { ...ls.adjustment }
        : { brightness: 0, contrast: 0, grayscale: 0, blur: 0 },
      type: ls.type || "normal",
      text: ls.text ? { ...ls.text } : null,
    };

    doc.layers.push(layer);
  });

  if (doc.layers.length) {
    doc.activeLayerId = doc.layers[doc.layers.length - 1].id;
  } else {
    doc.activeLayerId = null;
  }

  updateLayerUI();
  updateDocInfo();
  syncTextUIWithActiveLayer();
  render();
}

// =============== RENDER ===============
function applyAdjustmentsToComposite(baseCanvas) {
  const { brightness, contrast, grayscale, blur } = doc.adjustment;
  const needAdjust =
    brightness !== 0 || contrast !== 0 || grayscale !== 0 || blur !== 0;

  if (!needAdjust) return baseCanvas;

  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const c2 = out.getContext("2d");

  const bFactor = clamp(1 + brightness / 100, 0, 3);
  const cFactor = clamp(1 + contrast / 100, 0, 3);
  const g = clamp(grayscale, 0, 100);
  const blurRadius = Math.max(0, blur);

  const filters = [];
  filters.push(`brightness(${bFactor})`);
  filters.push(`contrast(${cFactor})`);
  if (g > 0) filters.push(`grayscale(${g}%)`);
  if (blurRadius > 0) filters.push(`blur(${blurRadius}px)`);

  c2.filter = filters.join(" ");
  c2.drawImage(baseCanvas, 0, 0);
  c2.filter = "none";

  return out;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(doc.offsetX, doc.offsetY);
  ctx.scale(doc.zoom, doc.zoom);

  const composite = document.createElement("canvas");
  composite.width = doc.width;
  composite.height = doc.height;
  const compCtx = composite.getContext("2d");
  compCtx.clearRect(0, 0, composite.width, composite.height);

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    compCtx.save();
    compCtx.globalAlpha = layer.opacity;
    compCtx.globalCompositeOperation = layer.blendMode;

    const adj = layer.adjustment || {
      brightness: 0,
      contrast: 0,
      grayscale: 0,
      blur: 0,
    };

    const bFactor = clamp(1 + (adj.brightness || 0) / 100, 0, 3);
    const cFactor = clamp(1 + (adj.contrast || 0) / 100, 0, 3);
    const g = clamp(adj.grayscale || 0, 0, 100);
    const blurRadius = Math.max(0, adj.blur || 0);

    const filters = [];
    filters.push(`brightness(${bFactor})`);
    filters.push(`contrast(${cFactor})`);
    if (g > 0) filters.push(`grayscale(${g}%)`);
    if (blurRadius > 0) filters.push(`blur(${blurRadius}px)`);

    compCtx.filter = filters.join(" ");
    compCtx.drawImage(layer.canvas, layer.x, layer.y);
    compCtx.filter = "none";

    compCtx.restore();
  }

  ctx.drawImage(composite, 0, 0);

  ctx.restore();

  hint.style.display = doc.layers.length ? "none" : "block";
  updateDocInfo();
}

// =============== UI UPDATE ===============
function updateDocInfo() {
  if (!doc.layers.length) {
    docInfo.textContent = "Không có tài liệu";
  } else {
    docInfo.textContent = `${doc.width} × ${doc.height} px  •  Zoom: ${Math.round(
      doc.zoom * 100
    )}%  •  Layers: ${doc.layers.length}`;
  }
}

function updateLayerUI() {
  layerListEl.innerHTML = "";

  [...doc.layers]
    .slice()
    .reverse()
    .forEach((layer) => {
      const li = document.createElement("li");
      li.className =
        "layer-item" + (layer.id === doc.activeLayerId ? " active" : "");

      const left = document.createElement("div");
      left.className = "layer-left";

      const thumb = document.createElement("div");
      thumb.className = "layer-thumb";
      const thumbCanvas = document.createElement("canvas");
      thumbCanvas.width = 32;
      thumbCanvas.height = 32;
      const tctx = thumbCanvas.getContext("2d");
      tctx.drawImage(layer.canvas, 0, 0, 32, 32);
      thumb.appendChild(thumbCanvas);

      const nameSpan = document.createElement("span");
      nameSpan.className = "layer-name";
      nameSpan.textContent = layer.name;

      left.appendChild(thumb);
      left.appendChild(nameSpan);

      const right = document.createElement("div");
      right.className = "layer-right";

      const lockBtn = document.createElement("button");
      lockBtn.className = "layer-lock" + (layer.locked ? " locked" : "");
      lockBtn.title = layer.locked ? "Unlock layer" : "Lock layer";
      lockBtn.textContent = layer.locked ? "🔒" : "🔓";
      lockBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        layer.locked = !layer.locked;
        updateLayerUI();
      });

      const visBtn = document.createElement("button");
      visBtn.className = "layer-visibility";
      visBtn.textContent = layer.visible ? "👁" : "🚫";
      visBtn.title = "Toggle visibility";
      visBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        updateLayerUI();
        render();
      });

      const opSpan = document.createElement("span");
      opSpan.textContent = Math.round(layer.opacity * 100) + "%";

      right.appendChild(lockBtn);
      right.appendChild(visBtn);
      right.appendChild(opSpan);

      li.appendChild(left);
      li.appendChild(right);

      li.addEventListener("click", () => {
        setActiveLayer(layer.id);
        render();
      });

      layerListEl.appendChild(li);
    });
  syncAdjustUIWithActiveLayer();
  syncTextUIWithActiveLayer();
}

function syncAdjustUIWithActiveLayer() {
  if (!brightnessSlider || !contrastSlider || !blurSlider || !grayscaleSlider)
    return;

  const active = getActiveLayer();
  if (!active) {
    brightnessSlider.disabled = true;
    contrastSlider.disabled = true;
    blurSlider.disabled = true;
    grayscaleSlider.disabled = true;

    brightnessSlider.value = 0;
    contrastSlider.value = 0;
    blurSlider.value = 0;
    grayscaleSlider.value = 0;
    return;
  }

  brightnessSlider.disabled = false;
  contrastSlider.disabled = false;
  blurSlider.disabled = false;
  grayscaleSlider.disabled = false;

  const adj = active.adjustment || {
    brightness: 0,
    contrast: 0,
    grayscale: 0,
    blur: 0,
  };

  brightnessSlider.value = adj.brightness || 0;
  contrastSlider.value = adj.contrast || 0;
  blurSlider.value = adj.blur || 0;
  grayscaleSlider.value = adj.grayscale || 0;
}

function syncTextUIWithActiveLayer() {
  if (!textInput || !textSizeInput) return;
  const active = getActiveLayer();
  if (active && active.type === "text" && active.text) {
    textInput.value = active.text.content || "";
    textSizeInput.value = active.text.size || 24;
  }
}

function setActiveLayer(id) {
  doc.activeLayerId = id;
  updateLayerUI();
  syncTextUIWithActiveLayer();
}

// =============== UNDO / REDO UI ===============
function updateUndoRedoUI() {
  btnUndo.disabled = historyIndex <= 0;
  btnRedo.disabled = historyIndex >= history.length - 1;
}

btnUndo.addEventListener("click", () => {
  if (historyIndex <= 0) return;
  historyIndex--;
  const snapshot = history[historyIndex].snapshot;
  restoreFromSnapshot(snapshot);
});

btnRedo.addEventListener("click", () => {
  if (historyIndex >= history.length - 1) return;
  historyIndex++;
  const snapshot = history[historyIndex].snapshot;
  restoreFromSnapshot(snapshot);
});

// =============== PANELS & TOOLS UI ===============
panelTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    panelTabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");

    const target = tab.getAttribute("data-panel");
    panelBodies.forEach((body) => {
      if (body.getAttribute("data-panel-body") === target) {
        body.classList.remove("hidden");
      } else {
        body.classList.add("hidden");
      }
    });
  });
});

toolButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    toolButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentTool = btn.getAttribute("data-tool");
  });
});

// =============== NEW DOC ===============
btnNewDoc.addEventListener("click", () => {
  const width = parseInt(prompt("Chiều rộng (px)", "800"), 10);
  const height = parseInt(prompt("Chiều cao (px)", "600"), 10);
  if (!width || !height) return;

  doc.width = width;
  doc.height = height;
  doc.layers = [];
  doc.activeLayerId = null;
  doc.adjustment = { brightness: 0, contrast: 0, grayscale: 0, blur: 0 };

  brightnessSlider.value = 0;
  contrastSlider.value = 0;
  grayscaleSlider.value = 0;
  blurSlider.value = 0;

  if (textInput) textInput.value = "";
  if (textSizeInput) textSizeInput.value = 24;

  history = [];
  historyIndex = -1;
  updateUndoRedoUI();
  updateLayerUI();
  updateDocInfo();
  resizeMainAndPreview();
  addHistoryEntry("New document");
});

// =============== FILE INPUT (ADD IMAGE AS NEW LAYER) ===============
fileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      if (!doc.layers.length) {
        doc.width = img.width;
        doc.height = img.height;
        resizeMainAndPreview();
      }

      const off = document.createElement("canvas");
      off.width = doc.width;
      off.height = doc.height;
      const offCtx = off.getContext("2d");

      const iw = img.width;
      const ih = img.height;
      const arImg = iw / ih;
      const arDoc = doc.width / doc.height;

      let w = doc.width;
      let h = doc.height;

      if (arImg > arDoc) {
        w = doc.width;
        h = w / arImg;
      } else {
        h = doc.height;
        w = h * arImg;
      }

      const dx = (doc.width - w) / 2;
      const dy = (doc.height - h) / 2;
      offCtx.drawImage(img, dx, dy, w, h);

      const newLayer = {
        id: "layer-" + Date.now(),
        name: "Image " + (doc.layers.length + 1),
        canvas: off,
        ctx: offCtx,
        x: 0,
        y: 0,
        opacity: 1,
        blendMode: "source-over",
        visible: true,
        locked: false,
        adjustment: {
          brightness: 0,
          contrast: 0,
          grayscale: 0,
          blur: 0,
        },
        type: "normal",
        text: null,
      };

      doc.layers.push(newLayer);
      doc.activeLayerId = newLayer.id;
      updateLayerUI();
      render();
      addHistoryEntry("Add image as new layer");
    };
    img.src = ev.target.result;
  };

  reader.readAsDataURL(file);
});

// =============== EXPORT PNG / JPG ===============
btnExport.addEventListener("click", () => {
  const fmt = exportFormatSelect.value === "jpeg" ? "jpeg" : "png";
  const mime = fmt === "jpeg" ? "image/jpeg" : "image/png";
  const quality = fmt === "jpeg" ? 0.9 : 1.0;

  const dataUrl = canvas.toDataURL(mime, quality);
  const link = document.createElement("a");
  link.download = fmt === "jpeg" ? "export.jpg" : "export.png";
  link.href = dataUrl;
  link.click();
});

// =============== BRIGHTNESS / CONTRAST / BLUR / GRAYSCALE ===============
function updateAdjustmentFromUI() {
  const active = getActiveLayer();
  if (!active || active.locked) return;

  if (!active.adjustment) {
    active.adjustment = { brightness: 0, contrast: 0, grayscale: 0, blur: 0 };
  }

  active.adjustment.brightness = parseInt(brightnessSlider.value, 10) || 0;
  active.adjustment.contrast = parseInt(contrastSlider.value, 10) || 0;
  active.adjustment.blur = parseInt(blurSlider.value, 10) || 0;
  active.adjustment.grayscale = parseInt(grayscaleSlider.value, 10) || 0;

  render();
}

brightnessSlider.addEventListener("input", updateAdjustmentFromUI);
contrastSlider.addEventListener("input", updateAdjustmentFromUI);
blurSlider.addEventListener("input", updateAdjustmentFromUI);
grayscaleSlider.addEventListener("input", updateAdjustmentFromUI);

btnResetAdjust.addEventListener("click", () => {
  const active = getActiveLayer();
  if (!active || active.locked) return;

  active.adjustment = { brightness: 0, contrast: 0, grayscale: 0, blur: 0 };

  brightnessSlider.value = 0;
  contrastSlider.value = 0;
  grayscaleSlider.value = 0;
  blurSlider.value = 0;

  render();
  addHistoryEntry("Reset adjustments");
});

// =============== LAYER OPERATIONS ===============
btnAddEmptyLayer.addEventListener("click", () => {
  const layer = createLayer({ name: "Empty " + (doc.layers.length + 1) });
  doc.layers.push(layer);
  doc.activeLayerId = layer.id;
  updateLayerUI();
  render();
  addHistoryEntry("Add empty layer");
});

btnDuplicateLayer.addEventListener("click", () => {
  duplicateActiveLayer();
});

btnDeleteLayer.addEventListener("click", () => {
  deleteActiveLayer();
});

btnLayerUp.addEventListener("click", () => {
  moveActiveLayer(1);
});

btnLayerDown.addEventListener("click", () => {
  moveActiveLayer(-1);
});

function duplicateActiveLayer() {
  const active = getActiveLayer();
  if (!active) return;
  const img = new Image();
  img.onload = () => {
    const layer = createLayer({
      name: active.name + " copy",
      image: img,
      type: active.type,
      text: active.text ? { ...active.text } : null,
    });
    layer.opacity = active.opacity;
    layer.blendMode = active.blendMode;
    layer.visible = active.visible;
    layer.adjustment = active.adjustment
      ? { ...active.adjustment }
      : { brightness: 0, contrast: 0, grayscale: 0, blur: 0 };
    doc.layers.push(layer);
    doc.activeLayerId = layer.id;
    updateLayerUI();
    render();
    addHistoryEntry("Duplicate layer");
  };
  img.src = active.canvas.toDataURL();
}

function deleteActiveLayer() {
  const active = getActiveLayer();
  if (!active) return;
  const idx = doc.layers.indexOf(active);
  if (idx === -1) return;

  doc.layers.splice(idx, 1);
  if (doc.layers.length) {
    doc.activeLayerId = doc.layers[doc.layers.length - 1].id;
  } else {
    doc.activeLayerId = null;
  }
  updateLayerUI();
  render();
  addHistoryEntry("Delete layer");
}

function moveActiveLayer(direction) {
  const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
  if (idx === -1) return;

  const newIndex = idx + direction;
  if (newIndex < 0 || newIndex >= doc.layers.length) return;

  const [layer] = doc.layers.splice(idx, 1);
  doc.layers.splice(newIndex, 0, layer);

  updateLayerUI();
  render();
  addHistoryEntry("Reorder layers");
}

// =============== ZOOM & FIT ===============
function setZoom(z) {
  doc.zoom = clamp(z, 0.1, 4);
  zoomLabel.textContent = Math.round(doc.zoom * 100) + "%";
  render();
}

zoomInBtn.addEventListener("click", () => {
  setZoom(doc.zoom * 1.1);
});

zoomOutBtn.addEventListener("click", () => {
  setZoom(doc.zoom / 1.1);
});

btnFit.addEventListener("click", () => {
  fitToScreen();
});

function fitToScreen() {
  const rect = wrapper.getBoundingClientRect();
  const zoomX = (rect.width - 40) / doc.width;
  const zoomY = (rect.height - 40) / doc.height;
  setZoom(Math.min(zoomX, zoomY, 1.5));
  doc.offsetX = 0;
  doc.offsetY = 0;
  render();
}

// =============== CROP ===============
function updateCropRect() {
  if (!cropStart || !cropEnd) return;

  const x1 = Math.min(cropStart.x, cropEnd.x);
  const y1 = Math.min(cropStart.y, cropEnd.y);
  const x2 = Math.max(cropStart.x, cropEnd.x);
  const y2 = Math.max(cropStart.y, cropEnd.y);

  const topLeft = docToScreen({ x: x1, y: y1 });
  const bottomRight = docToScreen({ x: x2, y: y2 });

  const wrapperRect = wrapper.getBoundingClientRect();

  const rx = topLeft.x - wrapperRect.left;
  const ry = topLeft.y - wrapperRect.top;
  const rw = bottomRight.x - topLeft.x;
  const rh = bottomRight.y - topLeft.y;

  cropRectEl.style.left = rx + "px";
  cropRectEl.style.top = ry + "px";
  cropRectEl.style.width = rw + "px";
  cropRectEl.style.height = rh + "px";
}

function applyCrop() {
  if (!cropStart || !cropEnd) {
    isCropping = false;
    cropOverlay.classList.add("hidden");
    return;
  }

  const x1 = Math.min(cropStart.x, cropEnd.x);
  const y1 = Math.min(cropStart.y, cropEnd.y);
  const x2 = Math.max(cropStart.x, cropEnd.x);
  const y2 = Math.max(cropStart.y, cropEnd.y);

  const cw = Math.max(10, x2 - x1);
  const ch = Math.max(10, y2 - y1);

  doc.width = Math.round(cw);
  doc.height = Math.round(ch);
  resizeMainAndPreview();

  doc.layers.forEach((layer) => {
    const newCanvas = document.createElement("canvas");
    newCanvas.width = doc.width;
    newCanvas.height = doc.height;
    const nctx = newCanvas.getContext("2d");
    nctx.drawImage(layer.canvas, x1, y1, cw, ch, 0, 0, cw, ch);
    layer.canvas = newCanvas;
    layer.ctx = nctx;
    layer.x = 0;
    layer.y = 0;
  });

  cropOverlay.classList.add("hidden");
  isCropping = false;
  cropStart = null;
  cropEnd = null;

  render();
  addHistoryEntry("Crop");
}

// =============== COORD CONVERSIONS ===============
function clientToWrapper(clientX, clientY) {
  const rect = wrapper.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

function clientToDoc(clientX, clientY) {
  const canvasRect = canvas.getBoundingClientRect();
  const cx = clientX - canvasRect.left;
  const cy = clientY - canvasRect.top;
  const x = (cx - doc.offsetX) / doc.zoom;
  const y = (cy - doc.offsetY) / doc.zoom;
  return { x, y };
}

function docToScreen(p) {
  const canvasRect = canvas.getBoundingClientRect();
  const sx = canvasRect.left + doc.offsetX + p.x * doc.zoom;
  const sy = canvasRect.top + doc.offsetY + p.y * doc.zoom;
  return { x: sx, y: sy };
}

function getTopLayerAtDocPoint(x, y) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];
    if (!layer.visible) continue;

    const lw = layer.canvas.width;
    const lh = layer.canvas.height;

    if (
      x >= layer.x &&
      x <= layer.x + lw &&
      y >= layer.y &&
      y <= layer.y + lh
    ) {
      return layer;
    }
  }
  return null;
}

// =============== BRUSH & ERASER ===============
brushSizeInput.addEventListener("input", () => {
  brushState.size = parseInt(brushSizeInput.value, 10);
});

function startBrushStroke(clientX, clientY) {
  const active = getActiveLayer();
  if (!active || active.locked) return;
  isDrawing = true;
  lastDocPoint = clientToDoc(clientX, clientY);
  const c = active.ctx;
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = brushState.size;
  if (currentTool === "brush") {
    c.globalCompositeOperation = "source-over";
    c.strokeStyle = colorPrimaryInput.value;
  } else {
    c.globalCompositeOperation = "destination-out";
    c.strokeStyle = "rgba(0,0,0,1)";
  }
  c.beginPath();
  c.moveTo(lastDocPoint.x, lastDocPoint.y);
}

function continueBrushStroke(clientX, clientY) {
  if (!isDrawing) return;
  const active = getActiveLayer();
  if (!active) return;
  const c = active.ctx;
  const p = clientToDoc(clientX, clientY);
  c.lineTo(p.x, p.y);
  c.stroke();
  lastDocPoint = p;
  render();
}

function stopBrushStroke() {
  if (isDrawing) {
    isDrawing = false;
  }
}

// =============== TEXT TOOL ===============
// Vẽ lại text trên layer theo metadata + màu
function drawTextOnLayer(layer, color) {
  if (!layer || !layer.text) return;
  const { content, size, x, y, fontFamily } = layer.text;
  const c = layer.ctx;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  c.fillStyle = color || colorPrimaryInput.value;
  c.font = `${size}px ${fontFamily || "Arial"}`;
  c.textBaseline = "top";
  c.fillText(content, x, y);
  c.restore();
}

function handleTextTool(clientX, clientY) {
  const text = textInput ? textInput.value.trim() : "";
  if (!text) return;

  const fontSize =
    (textSizeInput && parseInt(textSizeInput.value, 10)) || 24;

  const p = clientToDoc(clientX, clientY);

  // mỗi lần thêm chữ → layer mới
  const layer = createLayer({
    name: "Text " + (doc.layers.length + 1),
    type: "text",
    text: {
      content: text,
      size: fontSize,
      x: p.x,
      y: p.y,
      fontFamily: "Arial",
    },
  });

  drawTextOnLayer(layer, colorPrimaryInput.value);

  doc.layers.push(layer);
  doc.activeLayerId = layer.id;
  updateLayerUI();
  render();
  addHistoryEntry("Add text");
}

// Nút áp dụng cho layer Text: đổi nội dung, size, màu
btnApplyText.addEventListener("click", () => {
  const active = getActiveLayer();
  if (!active || active.locked) return;
  if (active.type !== "text") return;

  if (!active.text) {
    active.text = {
      content: "",
      size: 24,
      x: 0,
      y: 0,
      fontFamily: "Arial",
    };
  }

  const newContent = textInput.value.trim();
  if (newContent) {
    active.text.content = newContent;
  }

  const newSizeVal = parseInt(textSizeInput.value, 10);
  if (!isNaN(newSizeVal) && newSizeVal > 0) {
    active.text.size = newSizeVal;
  }

  drawTextOnLayer(active, colorPrimaryInput.value);
  render();
  addHistoryEntry("Update text layer");
});

// =============== BUCKET FILL (FILL TOOL) ===============
function bucketFillAtDocPoint(docX, docY) {
  const layer = getActiveLayer();
  if (!layer || layer.locked) return;

  const lx = Math.floor(docX - layer.x);
  const ly = Math.floor(docY - layer.y);
  if (lx < 0 || ly < 0 || lx >= layer.canvas.width || ly >= layer.canvas.height)
    return;

  const ctxL = layer.ctx;
  const w = layer.canvas.width;
  const h = layer.canvas.height;

  const imgData = ctxL.getImageData(0, 0, w, h);
  const data = imgData.data;

  const idx = (ly * w + lx) * 4;
  const targetR = data[idx];
  const targetG = data[idx + 1];
  const targetB = data[idx + 2];
  const targetA = data[idx + 3];

  const fillRGB = hexToRgb(colorPrimaryInput.value);
  const fillR = fillRGB.r;
  const fillG = fillRGB.g;
  const fillB = fillRGB.b;
  const fillA = 255;

  // Nếu màu fill trùng màu target thì thôi
  if (
    targetR === fillR &&
    targetG === fillG &&
    targetB === fillB &&
    targetA === fillA
  ) {
    return;
  }

  const tolerance = 0; // có thể tăng sau này nếu muốn

  function colorsMatch(i) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    return (
      Math.abs(r - targetR) <= tolerance &&
      Math.abs(g - targetG) <= tolerance &&
      Math.abs(b - targetB) <= tolerance &&
      Math.abs(a - targetA) <= tolerance
    );
  }

  const stack = [[lx, ly]];
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= w || y >= h) continue;

    const i = (y * w + x) * 4;
    if (!colorsMatch(i)) continue;

    // tô màu
    data[i] = fillR;
    data[i + 1] = fillG;
    data[i + 2] = fillB;
    data[i + 3] = fillA;

    stack.push([x + 1, y]);
    stack.push([x - 1, y]);
    stack.push([x, y + 1]);
    stack.push([x, y - 1]);
  }

  ctxL.putImageData(imgData, 0, 0);
  render();
  addHistoryEntry("Bucket fill");
}

// =============== COLOR PICKER TOOL ===============
function pickColorAtDocPoint(docX, docY) {
  const layer = getActiveLayer();
  if (!layer) return;

  const lx = Math.floor(docX - layer.x);
  const ly = Math.floor(docY - layer.y);
  if (lx < 0 || ly < 0 || lx >= layer.canvas.width || ly >= layer.canvas.height)
    return;

  const imgData = layer.ctx.getImageData(lx, ly, 1, 1);
  const d = imgData.data;
  const r = d[0];
  const g = d[1];
  const b = d[2];
  colorPrimaryInput.value = rgbToHex(r, g, b);
}

// =============== SHAPE TOOLS ===============
// Rectangle
function drawRectShape(docX1, docY1, docX2, docY2) {
  const x1 = Math.min(docX1, docX2);
  const y1 = Math.min(docY1, docY2);
  const x2 = Math.max(docX1, docX2);
  const y2 = Math.max(docY1, docY2);
  const w = x2 - x1;
  const h = y2 - y1;
  if (w === 0 || h === 0) return;

  const layer = createLayer({
    name: "Shape " + (doc.layers.length + 1),
    type: "shape",
  });
  doc.layers.push(layer);
  doc.activeLayerId = layer.id;
  updateLayerUI();

  const c = layer.ctx;
  c.save();
  c.fillStyle = colorPrimaryInput.value;
  c.fillRect(x1, y1, w, h);
  c.restore();

  render();
  addHistoryEntry("Draw rectangle");
}

// Ellipse
function drawEllipseShape(docX1, docY1, docX2, docY2) {
  const x1 = Math.min(docX1, docX2);
  const y1 = Math.min(docY1, docY2);
  const x2 = Math.max(docX1, docX2);
  const y2 = Math.max(docY1, docY2);
  const rx = (x2 - x1) / 2;
  const ry = (y2 - y1) / 2;
  if (rx === 0 || ry === 0) return;

  const cx = x1 + rx;
  const cy = y1 + ry;

  const layer = createLayer({
    name: "Ellipse " + (doc.layers.length + 1),
    type: "shape",
  });
  doc.layers.push(layer);
  doc.activeLayerId = layer.id;
  updateLayerUI();

  const c = layer.ctx;
  c.save();
  c.fillStyle = colorPrimaryInput.value;
  c.beginPath();
  c.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  render();
  addHistoryEntry("Draw ellipse");
}

// Circle
function drawCircleShape(docX1, docY1, docX2, docY2) {
  const cx = (docX1 + docX2) / 2;
  const cy = (docY1 + docY2) / 2;
  const rx = Math.abs(docX2 - docX1) / 2;
  const ry = Math.abs(docY2 - docY1) / 2;
  const r = Math.max(rx, ry);
  if (r === 0) return;

  const layer = createLayer({
    name: "Circle " + (doc.layers.length + 1),
    type: "shape",
  });
  doc.layers.push(layer);
  doc.activeLayerId = layer.id;
  updateLayerUI();

  const c = layer.ctx;
  c.save();
  c.fillStyle = colorPrimaryInput.value;
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fill();
  c.restore();

  render();
  addHistoryEntry("Draw circle");
}

// Triangle (tam giác cân)
function drawTriangleShape(docX1, docY1, docX2, docY2) {
  const xLeft = Math.min(docX1, docX2);
  const xRight = Math.max(docX1, docX2);
  const yTop = Math.min(docY1, docY2);
  const yBottom = Math.max(docY1, docY2);

  const topX = (xLeft + xRight) / 2;
  const topY = yTop;

  const layer = createLayer({
    name: "Triangle " + (doc.layers.length + 1),
    type: "shape",
  });
  doc.layers.push(layer);
  doc.activeLayerId = layer.id;
  updateLayerUI();

  const c = layer.ctx;
  c.save();
  c.fillStyle = colorPrimaryInput.value;
  c.beginPath();
  c.moveTo(topX, topY);
  c.lineTo(xLeft, yBottom);
  c.lineTo(xRight, yBottom);
  c.closePath();
  c.fill();
  c.restore();

  render();
  addHistoryEntry("Draw triangle");
}

// =============== FLIP & ROTATE (PER LAYER) ===============
function flipActiveLayer(horizontal) {
  const layer = getActiveLayer();
  if (!layer || layer.locked) return;

  const w = layer.canvas.width;
  const h = layer.canvas.height;
  const src = layer.canvas;

  const newCanvas = document.createElement("canvas");
  newCanvas.width = w;
  newCanvas.height = h;
  const nctx = newCanvas.getContext("2d");

  nctx.save();
  if (horizontal) {
    nctx.translate(w, 0);
    nctx.scale(-1, 1);
  } else {
    nctx.translate(0, h);
    nctx.scale(1, -1);
  }
  nctx.drawImage(src, 0, 0);
  nctx.restore();

  layer.canvas = newCanvas;
  layer.ctx = nctx;

  render();
  addHistoryEntry(
    horizontal ? "Flip horizontal (Layer)" : "Flip vertical (Layer)"
  );
}

btnFlipH.addEventListener("click", () => flipActiveLayer(true));
btnFlipV.addEventListener("click", () => flipActiveLayer(false));

function rotateActiveLayer(clockwise = true) {
  const layer = getActiveLayer();
  if (!layer || layer.locked) return;

  const w = layer.canvas.width;
  const h = layer.canvas.height;
  const src = layer.canvas;

  const newCanvas = document.createElement("canvas");
  newCanvas.width = w;
  newCanvas.height = h;
  const nctx = newCanvas.getContext("2d");

  nctx.save();
  // xoay quanh tâm layer, giữ nguyên kích thước canvas layer
  nctx.translate(w / 2, h / 2);
  nctx.rotate(clockwise ? Math.PI / 2 : -Math.PI / 2);
  nctx.drawImage(src, -w / 2, -h / 2);
  nctx.restore();

  layer.canvas = newCanvas;
  layer.ctx = nctx;

  render();
  addHistoryEntry(clockwise ? "Rotate 90 CW (Layer)" : "Rotate 90 CCW (Layer)");
}

btnRotateRight.addEventListener("click", () => rotateActiveLayer(true));
btnRotateLeft.addEventListener("click", () => rotateActiveLayer(false));

// Nút Crop trong Adjust: bật tool Crop
btnCropAdjust.addEventListener("click", () => {
  currentTool = "crop";
  toolButtons.forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-tool") === "crop");
  });
});

// =============== AI REMOVE BACKGROUND BUTTON ===============
// Nút AI: Xóa nền dựa trên server AI + xóa trắng trên frontend
if (btnRemoveBgAI) {
  btnRemoveBgAI.addEventListener("click", async () => {
    const active = getActiveLayer();
    if (!active) {
      alert("Vui lòng chọn một layer để dùng AI.");
      return;
    }
    if (active.locked) {
      alert("Layer đang bị khóa, hãy mở khóa rồi thử lại.");
      return;
    }

    const originalLabel = btnRemoveBgAI.textContent;
    btnRemoveBgAI.disabled = true;
    btnRemoveBgAI.textContent = "Đang xử lý AI...";

    try {
      // Lấy dữ liệu PNG (có alpha) từ layer đang chọn
      const dataUrl = active.canvas.toDataURL("image/png");

      // Gửi lên server AI
      const response = await fetch("http://localhost:3001/api/remove-bg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });

      if (!response.ok) {
        throw new Error("AI API error: " + response.status);
      }

      const result = await response.json();
      if (!result.image) {
        throw new Error("Phản hồi AI không hợp lệ (thiếu field image).");
      }

      // Tạo Image từ kết quả AI
      const img = new Image();
      img.onload = () => {
        const newCanvas = document.createElement("canvas");
        newCanvas.width = img.width;
        newCanvas.height = img.height;
        const newCtx = newCanvas.getContext("2d");
        newCtx.clearRect(0, 0, newCanvas.width, newCanvas.height);
        newCtx.drawImage(img, 0, 0);

        // Xóa nền sáng (gần trắng) ngay trên frontend
        // Giảm 235 -> 230 nếu muốn xóa mạnh hơn; tăng lên 240–245 nếu bị mất chi tiết sáng
        removeLightBackground(newCtx, newCanvas.width, newCanvas.height, 235);

        // Gán lại vào layer đang active
        active.canvas = newCanvas;
        active.ctx = newCtx;

        render();
        addHistoryEntry("AI remove background");
      };
      img.src = result.image;
    } catch (error) {
      console.error(error);
      alert("Có lỗi khi gọi AI. Kiểm tra lại server AI hoặc kết nối mạng.");
    } finally {
      btnRemoveBgAI.disabled = false;
      btnRemoveBgAI.textContent = originalLabel;
    }
  });
}

// =============== SCALE ACTIVE LAYER (UNIFORM & X/Y) ===============
function scaleActiveLayer(factor) {
  const active = getActiveLayer();
  if (!active || active.locked) return;

  const w = active.canvas.width;
  const h = active.canvas.height;

  const newCanvas = document.createElement("canvas");
  newCanvas.width = w;
  newCanvas.height = h;
  const nctx = newCanvas.getContext("2d");

  const scaledW = w * factor;
  const scaledH = h * factor;
  const dx = (w - scaledW) / 2;
  const dy = (h - scaledH) / 2;

  nctx.clearRect(0, 0, w, h);
  nctx.drawImage(active.canvas, dx, dy, scaledW, scaledH);

  active.canvas = newCanvas;
  active.ctx = nctx;

  render();
  addHistoryEntry("Scale layer");
}

// scale riêng theo trục
function scaleActiveLayerAxis(factorX, factorY) {
  const active = getActiveLayer();
  if (!active || active.locked) return;

  const w = active.canvas.width;
  const h = active.canvas.height;

  const newCanvas = document.createElement("canvas");
  newCanvas.width = w;
  newCanvas.height = h;
  const nctx = newCanvas.getContext("2d");

  const scaledW = w * factorX;
  const scaledH = h * factorY;
  const dx = (w - scaledW) / 2;
  const dy = (h - scaledH) / 2;

  nctx.clearRect(0, 0, w, h);
  nctx.drawImage(active.canvas, dx, dy, scaledW, scaledH);

  active.canvas = newCanvas;
  active.ctx = nctx;

  render();
  addHistoryEntry("Scale layer X/Y");
}

btnScaleUp.addEventListener("click", () => {
  scaleActiveLayer(1.1);
});

btnScaleDown.addEventListener("click", () => {
  scaleActiveLayer(0.9);
});

// nút scale ngang
btnScaleXUp.addEventListener("click", () => {
  scaleActiveLayerAxis(1.1, 1.0);
});

btnScaleXDown.addEventListener("click", () => {
  scaleActiveLayerAxis(0.9, 1.0);
});

// nút scale dọc
btnScaleYUp.addEventListener("click", () => {
  scaleActiveLayerAxis(1.0, 1.1);
});

btnScaleYDown.addEventListener("click", () => {
  scaleActiveLayerAxis(1.0, 0.9);
});

// =============== MOUSE EVENTS ===============
wrapper.addEventListener("mousedown", (e) => {
  if (!doc.layers.length && currentTool !== "text" && !SHAPE_TOOLS.includes(currentTool))
    return;
  isMouseDown = true;

  const wPos = clientToWrapper(e.clientX, e.clientY);
  lastMouse = { ...wPos };

  if (currentTool === "move") {
    const docPos = clientToDoc(e.clientX, e.clientY);

    // Ưu tiên layer đang active nếu con trỏ nằm trong nó & không bị khóa
    let targetLayer = null;
    const active = getActiveLayer();
    if (active && !active.locked) {
      const lw = active.canvas.width;
      const lh = active.canvas.height;
      if (
        docPos.x >= active.x &&
        docPos.x <= active.x + lw &&
        docPos.y >= active.y &&
        docPos.y <= active.y + lh
      ) {
        targetLayer = active;
      }
    }

    // Nếu không trúng active thì lấy layer trên cùng tại vị trí click
    if (!targetLayer) {
      targetLayer = getTopLayerAtDocPoint(docPos.x, docPos.y);
    }

    // Không có layer hoặc layer bị khóa tại vị trí click → không cho move
    if (!targetLayer || targetLayer.locked) {
      isMouseDown = false;
      moveStart = null;
      return;
    }

    // Chọn layer đó làm active
    setActiveLayer(targetLayer.id);

    moveStart = {
      layerId: targetLayer.id,
      layerX: targetLayer.x,
      layerY: targetLayer.y,
      x: wPos.x,
      y: wPos.y,
    };
  } else if (currentTool === "hand") {
    panStart = { ox: doc.offsetX, oy: doc.offsetY, x: wPos.x, y: wPos.y };
  } else if (currentTool === "crop") {
    isCropping = true;
    cropStart = clientToDoc(e.clientX, e.clientY);
    cropEnd = { ...cropStart };
    cropOverlay.classList.remove("hidden");
    updateCropRect();
  } else if (currentTool === "brush" || currentTool === "eraser") {
    startBrushStroke(e.clientX, e.clientY);
  } else if (currentTool === "text") {
    handleTextTool(e.clientX, e.clientY);
    isMouseDown = false;
  } else if (currentTool === "fill") {
    const p = clientToDoc(e.clientX, e.clientY);
    bucketFillAtDocPoint(p.x, p.y);
    isMouseDown = false;
  } else if (currentTool === "picker") {
    const p = clientToDoc(e.clientX, e.clientY);
    pickColorAtDocPoint(p.x, p.y);
    isMouseDown = false;
  } else if (SHAPE_TOOLS.includes(currentTool)) {
    shapeStart = clientToDoc(e.clientX, e.clientY);
  }
});

wrapper.addEventListener("mousemove", (e) => {
  const wPos = clientToWrapper(e.clientX, e.clientY);
  mouseInfo.textContent = `x: ${Math.round(wPos.x)}, y: ${Math.round(wPos.y)}`;

  if (!isMouseDown) return;

  if (currentTool === "move" && moveStart) {
    const layer = doc.layers.find((l) => l.id === moveStart.layerId);
    if (!layer || layer.locked) return;

    const dx = wPos.x - moveStart.x;
    const dy = wPos.y - moveStart.y;
    layer.x = moveStart.layerX + dx / doc.zoom;
    layer.y = moveStart.layerY + dy / doc.zoom;
    render();
  } else if (currentTool === "hand" && panStart) {
    const dx = wPos.x - panStart.x;
    const dy = wPos.y - panStart.y;
    doc.offsetX = panStart.ox + dx;
    doc.offsetY = panStart.oy + dy;
    render();
  } else if (currentTool === "crop" && isCropping) {
    cropEnd = clientToDoc(e.clientX, e.clientY);
    updateCropRect();
  } else if (currentTool === "brush" || currentTool === "eraser") {
    continueBrushStroke(e.clientX, e.clientY);
  } else if (SHAPE_TOOLS.includes(currentTool) && shapeStart) {
    const end = clientToDoc(e.clientX, e.clientY);

    // Xóa preview cũ
    previewCtx.setTransform(1, 0, 0, 1, 0, 0);
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);

    const sx1 = doc.offsetX + shapeStart.x * doc.zoom;
    const sy1 = doc.offsetY + shapeStart.y * doc.zoom;
    const sx2 = doc.offsetX + end.x * doc.zoom;
    const sy2 = doc.offsetY + end.y * doc.zoom;

    const x = Math.min(sx1, sx2);
    const y = Math.min(sy1, sy2);
    const w = Math.abs(sx2 - sx1);
    const h = Math.abs(sy2 - sy1);

    previewCtx.save();
    previewCtx.strokeStyle = colorPrimaryInput.value;
    previewCtx.lineWidth = 2;
    previewCtx.setLineDash([6, 4]);

    if (currentTool === "rect") {
      previewCtx.strokeRect(x, y, w, h);
    } else if (currentTool === "ellipse") {
      const cx = x + w / 2;
      const cy = y + h / 2;
      previewCtx.beginPath();
      previewCtx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      previewCtx.stroke();
    } else if (currentTool === "circle") {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.max(w, h) / 2;
      previewCtx.beginPath();
      previewCtx.arc(cx, cy, r, 0, Math.PI * 2);
      previewCtx.stroke();
    } else if (currentTool === "triangle") {
      const xLeft = x;
      const xRight = x + w;
      const yTop = y;
      const yBottom = y + h;
      const topX = (xLeft + xRight) / 2;
      const topY = yTop;

      previewCtx.beginPath();
      previewCtx.moveTo(topX, topY);
      previewCtx.lineTo(xLeft, yBottom);
      previewCtx.lineTo(xRight, yBottom);
      previewCtx.closePath();
      previewCtx.stroke();
    }

    previewCtx.restore();
  }

  lastMouse = { ...wPos };
});

wrapper.addEventListener("mouseup", (e) => {
  if (!isMouseDown) return;

  if (currentTool === "crop" && isCropping) {
    applyCrop();
  } else if (currentTool === "move" && moveStart) {
    addHistoryEntry("Move layer");
  } else if (currentTool === "brush" || currentTool === "eraser") {
    addHistoryEntry(currentTool === "brush" ? "Brush stroke" : "Erase stroke");
  } else if (SHAPE_TOOLS.includes(currentTool) && shapeStart) {
    const endP = clientToDoc(e.clientX, e.clientY);

    previewCtx.setTransform(1, 0, 0, 1, 0, 0);
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);

    if (currentTool === "rect") {
      drawRectShape(shapeStart.x, shapeStart.y, endP.x, endP.y);
    } else if (currentTool === "ellipse") {
      drawEllipseShape(shapeStart.x, shapeStart.y, endP.x, endP.y);
    } else if (currentTool === "circle") {
      drawCircleShape(shapeStart.x, shapeStart.y, endP.x, endP.y);
    } else if (currentTool === "triangle") {
      drawTriangleShape(shapeStart.x, shapeStart.y, endP.x, endP.y);
    }

    shapeStart = null;
  }

  stopBrushStroke();
  isMouseDown = false;
  moveStart = null;
  panStart = null;
});

wrapper.addEventListener("mouseleave", () => {
  if (!isMouseDown) return;
  stopBrushStroke();
  isMouseDown = false;
  moveStart = null;
  panStart = null;

  // Nếu đang vẽ shape thì clear preview khi rời wrapper
  if (SHAPE_TOOLS.includes(currentTool) && shapeStart) {
    previewCtx.setTransform(1, 0, 0, 1, 0, 0);
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    shapeStart = null;
  }

  if (isCropping) {
    applyCrop();
  }
});

// =============== DRAG & DROP IMAGE ===============
wrapper.addEventListener("dragover", (e) => {
  e.preventDefault();
});

wrapper.addEventListener("drop", (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      if (doc.layers.length === 0) {
        doc.width = img.width;
        doc.height = img.height;
        resizeMainAndPreview();
      }

      const off = document.createElement("canvas");
      off.width = doc.width;
      off.height = doc.height;
      const offCtx = off.getContext("2d");

      const iw = img.width;
      const ih = img.height;
      const arImg = iw / ih;
      const arDoc = doc.width / doc.height;

      let w = doc.width;
      let h = doc.height;

      if (arImg > arDoc) {
        w = doc.width;
        h = w / arImg;
      } else {
        h = doc.height;
        w = h * arImg;
      }

      const dx = (doc.width - w) / 2;
      const dy = (doc.height - h) / 2;
      offCtx.drawImage(img, dx, dy, w, h);

      const newLayer = {
        id: "layer-" + Date.now(),
        name: "Image " + (doc.layers.length + 1),
        canvas: off,
        ctx: offCtx,
        x: 0,
        y: 0,
        opacity: 1,
        blendMode: "source-over",
        visible: true,
        locked: false,
        adjustment: {
          brightness: 0,
          contrast: 0,
          grayscale: 0,
          blur: 0,
        },
        type: "normal",
        text: null,
      };

      doc.layers.push(newLayer);
      doc.activeLayerId = newLayer.id;
      updateLayerUI();
      render();
      addHistoryEntry("Drop image as layer");
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

// =============== INIT ===============
function init() {
  // preview canvas nằm chồng lên mainCanvas
  previewCanvas.style.position = "absolute";
  previewCanvas.style.left = "0";
  previewCanvas.style.top = "0";
  previewCanvas.style.pointerEvents = "none";

  resizeMainAndPreview();
  updateDocInfo();
  updateLayerUI();
  updateUndoRedoUI();
  syncAdjustUIWithActiveLayer();
  syncTextUIWithActiveLayer();
  render();
}

init();
