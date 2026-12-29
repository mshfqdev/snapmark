(() => {
  'use strict';

  const STORAGE_KEY = 'snapmark_defaults_v2';
  const MAX_PREVIEW_EDGE = 1600;
  const THUMB_MAX_EDGE = 200;

  const FONTS = [
    { id: 'sans', label: 'Sans', family: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif', boldWeight: '700', normalWeight: '400', cssFont: 'Inter' },
  ];

  const COLORS = [
    { hex: '#FFFFFF', name: 'White' },
    { hex: '#141413', name: 'Charcoal' },
    { hex: '#F5C451', name: 'Warm Gold' },
    { hex: '#E5484D', name: 'Crimson' },
    { hex: '#3B82F6', name: 'Sky Blue' },
    { hex: '#64748B', name: 'Slate' },
  ];

  const FACTORY_DEFAULTS = {
    text: '© SnapMark',
    layout: 'tiled',
    position: 'bottom-right',
    spacing: 2.0,
    angle: -35,
    size: 150,
    opacity: 25,
    font: 'sans',
    bold: true,
    shadow: true,
    color: '#FFFFFF',
    autoDownload: false,
  };

  // --- Application State ---
  let savedDefaults = loadSavedDefaults();
  let hasCustomSaved = savedDefaults !== null;
  let settings = cloneSettings(savedDefaults || FACTORY_DEFAULTS);

  /** @type {Array<{id: string, name: string, mimeType: string, width: number, height: number, image: CanvasImageSource, previewUrl: string, isSample: boolean, addedAt: Date, revoke?: () => void}>} */
  let photos = [];
  let activePhotoId = null;
  let isComparing = false;
  let renderPending = false;
  let previewCanvasCache = document.createElement('canvas');

  // Camera state
  let cameraStream = null;
  let facingMode = 'environment';
  let dragDepth = 0;

  // --- DOM Elements ---
  const el = {
    fileInput: document.getElementById('fileInput'),
    cameraFallbackInput: document.getElementById('cameraFallbackInput'),
    dropOverlay: document.getElementById('dropOverlay'),
    headerAddBtn: document.getElementById('headerAddBtn'),
    headerSnapBtn: document.getElementById('headerSnapBtn'),
    stageSurface: document.getElementById('stageSurface'),
    previewCanvas: document.getElementById('previewCanvas'),
    sampleBadge: document.getElementById('sampleBadge'),
    sampleUploadLink: document.getElementById('sampleUploadLink'),
    compareBadge: document.getElementById('compareBadge'),
    emptyState: document.getElementById('emptyState'),
    emptyAddBtn: document.getElementById('emptyAddBtn'),
    emptySnapBtn: document.getElementById('emptySnapBtn'),
    emptySampleBtn: document.getElementById('emptySampleBtn'),
    stageToolbar: document.getElementById('stageToolbar'),
    photoName: document.getElementById('photoName'),
    photoDims: document.getElementById('photoDims'),
    compareBtn: document.getElementById('compareBtn'),
    copyBtn: document.getElementById('copyBtn'),
    downloadCurrentBtn: document.getElementById('downloadCurrentBtn'),
    downloadAllBtn: document.getElementById('downloadAllBtn'),
    downloadAllLabel: document.getElementById('downloadAllLabel'),
    batchSection: document.getElementById('batchSection'),
    batchCountText: document.getElementById('batchCountText'),
    batchStrip: document.getElementById('batchStrip'),
    clearAllBtn: document.getElementById('clearAllBtn'),

    // Controls
    watermarkText: document.getElementById('watermarkText'),
    tokenHint: document.getElementById('tokenHint'),
    layoutSingleBtn: document.getElementById('layoutSingleBtn'),
    layoutTiledBtn: document.getElementById('layoutTiledBtn'),
    singlePositionWrap: document.getElementById('singlePositionWrap'),
    tiledSpacingWrap: document.getElementById('tiledSpacingWrap'),
    spacingRange: document.getElementById('spacingRange'),
    spacingValue: document.getElementById('spacingValue'),
    angleRange: document.getElementById('angleRange'),
    angleValue: document.getElementById('angleValue'),
    sizeRange: document.getElementById('sizeRange'),
    sizeValue: document.getElementById('sizeValue'),
    opacityRange: document.getElementById('opacityRange'),
    opacityValue: document.getElementById('opacityValue'),
    colorRow: document.getElementById('colorRow'),
    colorLabel: document.getElementById('colorLabel'),
    autoDownloadToggle: document.getElementById('autoDownloadToggle'),
    defaultsStatus: document.getElementById('defaultsStatus'),
    defaultsStatusText: document.getElementById('defaultsStatusText'),
    resetDefaultBtn: document.getElementById('resetDefaultBtn'),
    factoryResetBtn: document.getElementById('factoryResetBtn'),
    saveDefaultBtn: document.getElementById('saveDefaultBtn'),
    saveDefaultLabel: document.getElementById('saveDefaultLabel'),

    // Camera modal
    cameraModal: document.getElementById('cameraModal'),
    cameraVideo: document.getElementById('cameraVideo'),
    shutterFlash: document.getElementById('shutterFlash'),
    cameraErrorState: document.getElementById('cameraErrorState'),
    cameraErrorText: document.getElementById('cameraErrorText'),
    cameraFallbackBtn: document.getElementById('cameraFallbackBtn'),
    cameraControls: document.getElementById('cameraControls'),
    closeCameraBtn: document.getElementById('closeCameraBtn'),
    flipCameraBtn: document.getElementById('flipCameraBtn'),
    shutterBtn: document.getElementById('shutterBtn'),
    cameraChooseFileBtn: document.getElementById('cameraChooseFileBtn'),

    toastContainer: document.getElementById('toastContainer'),
  };

  // --- Utilities ---
  function cloneSettings(obj) {
    return {
      text: typeof obj.text === 'string' ? obj.text : FACTORY_DEFAULTS.text,
      layout: obj.layout === 'single' ? 'single' : 'tiled',
      position: typeof obj.position === 'string' ? obj.position : FACTORY_DEFAULTS.position,
      spacing: clamp(Number(obj.spacing) || FACTORY_DEFAULTS.spacing, 1.0, 4.5),
      angle: clamp(Number.isFinite(Number(obj.angle)) ? Number(obj.angle) : FACTORY_DEFAULTS.angle, -180, 180),
      size: clamp(Number(obj.size) || FACTORY_DEFAULTS.size, 15, 200),
      opacity: clamp(Number(obj.opacity) || FACTORY_DEFAULTS.opacity, 5, 100),
      font: 'sans',
      bold: true,
      shadow: true,
      color: typeof obj.color === 'string' && /^#[0-9a-f]{6}$/i.test(obj.color) ? obj.color.toUpperCase() : FACTORY_DEFAULTS.color,
      autoDownload: Boolean(obj.autoDownload),
    };
  }

  function settingsEqual(a, b) {
    const keys = Object.keys(FACTORY_DEFAULTS);
    return keys.every((k) => a[k] === b[k]);
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function loadSavedDefaults() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return cloneSettings(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  function persistDefaults(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  function clearPersistedDefaults() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
  }

  function getFontDef(id) {
    return FONTS.find((f) => f.id === id) || FONTS[0];
  }

  function resolveColorName(hex) {
    const match = COLORS.find((c) => c.hex.toUpperCase() === hex.toUpperCase());
    return match ? match.name : hex.toUpperCase();
  }

  function hexLuminance(hex) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function formatDateToken(date) {
    return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatTimeToken(date) {
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function resolveWatermarkText(rawText, date) {
    const d = date || new Date();
    return rawText
      .replaceAll('{DATE}', formatDateToken(d))
      .replaceAll('{YEAR}', String(d.getFullYear()))
      .replaceAll('{TIME}', formatTimeToken(d));
  }

  function formatOutputFilename(originalName, mimeType) {
    const extMap = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extMap[mimeType] || 'jpg';
    const base = originalName.replace(/\.[^.]+$/, '') || 'photo';
    return `${base}-watermarked.${ext}`;
  }

  function resolveOutputMime(inputMime) {
    if (inputMime === 'image/png' || inputMime === 'image/webp' || inputMime === 'image/jpeg') {
      return inputMime;
    }
    return 'image/jpeg';
  }

  function showToast(message, variant = 'default') {
    const node = document.createElement('div');
    node.className = `toast ${variant}`;
    node.textContent = message;
    el.toastContainer.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity 200ms ease';
      window.setTimeout(() => node.remove(), 220);
    }, 2600);
  }

  function updateRangeFill(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const pct = ((val - min) / (max - min)) * 100;
    input.style.setProperty('--fill', `${pct}%`);
  }

  function getActivePhoto() {
    return photos.find((p) => p.id === activePhotoId) || photos[0] || null;
  }

  function ensureFontLoaded(fontDef, weight) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return document.fonts.load(`${weight} 48px "${fontDef.cssFont}"`).catch(() => {});
  }

  // --- Core Watermark Canvas Renderer ---
  function drawWatermarked(targetCanvas, photo, opts, options = {}) {
    const maxEdge = options.maxEdge || 0;
    const hideWatermark = Boolean(options.hideWatermark);

    let outW = photo.width;
    let outH = photo.height;
    if (maxEdge > 0 && Math.max(outW, outH) > maxEdge) {
      const ratio = maxEdge / Math.max(outW, outH);
      outW = Math.round(outW * ratio);
      outH = Math.round(outH * ratio);
    }

    if (targetCanvas.width !== outW || targetCanvas.height !== outH) {
      targetCanvas.width = outW;
      targetCanvas.height = outH;
    }

    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, outW, outH);
    ctx.drawImage(photo.image, 0, 0, outW, outH);

    if (hideWatermark) return;

    const resolved = resolveWatermarkText(opts.text, photo.addedAt);
    const lines = resolved.split(/\r?\n/).filter((l) => l.length > 0);
    if (lines.length === 0) return;

    const minDim = Math.min(outW, outH);
    const fontDef = getFontDef(opts.font);
    const weight = opts.bold ? fontDef.boldWeight : fontDef.normalWeight;
    const fontSize = Math.max(10, Math.round(minDim * 0.068 * (opts.size / 100)));
    const lineHeight = fontSize * 1.18;

    ctx.save();
    ctx.font = `${weight} ${fontSize}px ${fontDef.family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = clamp(opts.opacity / 100, 0.02, 1);
    ctx.fillStyle = opts.color;

    if (opts.shadow) {
      const isLight = hexLuminance(opts.color) > 0.45;
      ctx.shadowColor = isLight ? 'rgba(0, 0, 0, 0.58)' : 'rgba(255, 255, 255, 0.58)';
      ctx.shadowBlur = Math.max(2, fontSize * 0.14);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(1, fontSize * 0.04);
    }

    let maxLineWidth = 0;
    let maxGlyphHeight = fontSize;
    for (const line of lines) {
      const m = ctx.measureText(line);
      if (m.width > maxLineWidth) maxLineWidth = m.width;
      const ascent = m.actualBoundingBoxAscent || fontSize * 0.78;
      const descent = m.actualBoundingBoxDescent || fontSize * 0.25;
      if (ascent + descent > maxGlyphHeight) {
        maxGlyphHeight = ascent + descent;
      }
    }
    const blockHeight = (lines.length - 1) * lineHeight + maxGlyphHeight;
    const rad = (opts.angle * Math.PI) / 180;

    function drawTextBlock() {
      const startY = -((lines.length - 1) * lineHeight) / 2;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], 0, startY + i * lineHeight);
      }
    }

    if (opts.layout === 'tiled') {
      const diag = Math.hypot(outW, outH);
      const gapX = Math.max(fontSize * 1.5, maxLineWidth + fontSize * (opts.spacing * 0.9));
      const gapY = Math.max(fontSize * 1.8, blockHeight + fontSize * (opts.spacing * 1.05));

      ctx.translate(outW / 2, outH / 2);
      ctx.rotate(rad);

      const cols = Math.ceil(diag / gapX) + 2;
      const rows = Math.ceil(diag / gapY) + 2;
      for (let r = -rows; r <= rows; r++) {
        const stagger = (r % 2 === 0) ? 0 : gapX * 0.5;
        for (let c = -cols; c <= cols; c++) {
          ctx.save();
          ctx.translate(c * gapX + stagger, r * gapY);
          drawTextBlock();
          ctx.restore();
        }
      }
    } else {
      const pad = Math.max(16, minDim * 0.06);
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const bboxW = cos * maxLineWidth + sin * blockHeight + fontSize * 0.16;
      const bboxH = sin * maxLineWidth + cos * blockHeight + fontSize * 0.16;
      const halfW = bboxW / 2;
      const halfH = bboxH / 2;

      let cx = outW / 2;
      let cy = outH / 2;

      if (opts.position.includes('left')) {
        cx = Math.min(outW / 2, pad + halfW);
      } else if (opts.position.includes('right')) {
        cx = Math.max(outW / 2, outW - pad - halfW);
      }

      if (opts.position.includes('top')) {
        cy = Math.min(outH / 2, pad + halfH);
      } else if (opts.position.includes('bottom')) {
        cy = Math.max(outH / 2, outH - pad - halfH);
      }

      ctx.translate(cx, cy);
      ctx.rotate(rad);
      drawTextBlock();
    }

    ctx.restore();
  }

  function renderToBlob(photo, opts) {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      drawWatermarked(canvas, photo, opts, { maxEdge: 0, hideWatermark: false });
      const outMime = resolveOutputMime(photo.mimeType);
      const quality = outMime === 'image/png' ? undefined : 0.92;
      canvas.toBlob(
        (blob) => {
          if (blob) resolve({ blob, mimeType: outMime });
          else reject(new Error('Could not export image'));
        },
        outMime,
        quality
      );
    });
  }

  function renderToPngBlob(photo, opts) {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      drawWatermarked(canvas, photo, opts, { maxEdge: 0, hideWatermark: false });
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not export PNG'))),
        'image/png'
      );
    });
  }

  // --- Preview Scheduling ---
  function scheduleRender() {
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(() => {
      renderPending = false;
      renderStage();
    });
  }

  function renderStage() {
    const active = getActivePhoto();
    if (!active) {
      el.previewCanvas.hidden = true;
      el.sampleBadge.hidden = true;
      el.compareBadge.hidden = true;
      el.emptyState.hidden = false;
      el.stageToolbar.hidden = true;
      return;
    }

    el.emptyState.hidden = true;
    el.previewCanvas.hidden = false;
    el.stageToolbar.hidden = false;
    el.sampleBadge.hidden = !active.isSample || isComparing;
    el.compareBadge.hidden = !isComparing;

    el.photoName.textContent = active.name;
    el.photoDims.textContent = `${active.width} × ${active.height} px`;

    drawWatermarked(el.previewCanvas, active, settings, {
      maxEdge: MAX_PREVIEW_EDGE,
      hideWatermark: isComparing,
    });

    // Keep hidden copy synced if needed
    previewCanvasCache.width = 0;
  }

  // --- Batch UI Rendering ---
  function renderBatchStrip() {
    const userPhotos = photos.filter((p) => !p.isSample);
    const hasBatch = photos.length > 0 && !(photos.length === 1 && photos[0].isSample);

    el.batchSection.hidden = !hasBatch;
    el.downloadAllBtn.hidden = userPhotos.length < 2;
    el.downloadAllLabel.textContent = `Download All (${userPhotos.length} .zip)`;

    if (!hasBatch) return;

    el.batchCountText.textContent =
      userPhotos.length === 1 ? '1 photo ready' : `${userPhotos.length} photos ready`;

    el.batchStrip.innerHTML = '';

    for (const photo of photos) {
      const item = document.createElement('div');
      item.className = `thumb-item${photo.id === activePhotoId ? ' active' : ''}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(photo.id === activePhotoId));
      item.tabIndex = 0;
      item.title = `${photo.name} (${photo.width} × ${photo.height})`;

      const img = document.createElement('img');
      img.src = photo.previewUrl;
      img.alt = photo.name;
      item.appendChild(img);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'thumb-remove';
      removeBtn.setAttribute('aria-label', `Remove ${photo.name}`);
      removeBtn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removePhoto(photo.id);
      });
      item.appendChild(removeBtn);

      item.addEventListener('click', () => {
        activePhotoId = photo.id;
        renderBatchStrip();
        scheduleRender();
      });

      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activePhotoId = photo.id;
          renderBatchStrip();
          scheduleRender();
        }
      });

      el.batchStrip.appendChild(item);
    }

    const addTile = document.createElement('button');
    addTile.type = 'button';
    addTile.className = 'thumb-add';
    addTile.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Add</span>';
    addTile.addEventListener('click', () => el.fileInput.click());
    el.batchStrip.appendChild(addTile);
  }

  // --- Controls Rendering & Sync ---
  function buildDynamicSelectors() {
    // Colour swatches
    el.colorRow.innerHTML = '';
    for (const color of COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.dataset.color = color.hex.toUpperCase();
      btn.style.backgroundColor = color.hex;
      btn.title = color.name;
      btn.setAttribute('aria-label', color.name);
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => {
        settings.color = color.hex.toUpperCase();
        syncControlsUI();
        scheduleRender();
      });
      el.colorRow.appendChild(btn);
    }

    // Custom colour picker
    const customWrap = document.createElement('label');
    customWrap.className = 'custom-color-wrap';
    customWrap.title = 'Custom colour';
    customWrap.id = 'customColorWrap';

    const inner = document.createElement('span');
    inner.className = 'custom-color-inner';
    inner.textContent = '+';

    const picker = document.createElement('input');
    picker.type = 'color';
    picker.id = 'customColorInput';
    picker.className = 'custom-color-input';
    picker.setAttribute('aria-label', 'Pick custom watermark colour');
    picker.value = settings.color;
    picker.addEventListener('input', (e) => {
      settings.color = String(e.target.value).toUpperCase();
      syncControlsUI();
      scheduleRender();
    });

    customWrap.append(inner, picker);
    el.colorRow.appendChild(customWrap);
  }

  function syncControlsUI() {
    el.watermarkText.value = settings.text;
    const usesToken = /\{(DATE|YEAR|TIME)\}/.test(settings.text);
    el.tokenHint.hidden = !usesToken;

    const isTiled = settings.layout === 'tiled';
    el.layoutSingleBtn.classList.toggle('active', !isTiled);
    el.layoutSingleBtn.setAttribute('aria-pressed', String(!isTiled));
    el.layoutTiledBtn.classList.toggle('active', isTiled);
    el.layoutTiledBtn.setAttribute('aria-pressed', String(isTiled));
    el.singlePositionWrap.hidden = isTiled;
    el.tiledSpacingWrap.hidden = !isTiled;

    document.querySelectorAll('.anchor-cell').forEach((cell) => {
      const active = cell.dataset.pos === settings.position;
      cell.classList.toggle('active', active);
      cell.setAttribute('aria-pressed', String(active));
    });

    el.spacingRange.value = String(settings.spacing);
    el.spacingValue.textContent = `${settings.spacing.toFixed(1)}×`;
    updateRangeFill(el.spacingRange);

    el.angleRange.value = String(settings.angle);
    el.angleValue.textContent = `${settings.angle > 0 ? '+' : ''}${settings.angle}°`;
    updateRangeFill(el.angleRange);

    document.querySelectorAll('.orient-btn').forEach((btn) => {
      const active = Number(btn.dataset.angle) === settings.angle;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    el.sizeRange.value = String(settings.size);
    el.sizeValue.textContent = `${settings.size}%`;
    updateRangeFill(el.sizeRange);

    el.opacityRange.value = String(settings.opacity);
    el.opacityValue.textContent = `${settings.opacity}%`;
    updateRangeFill(el.opacityRange);

    const upperHex = settings.color.toUpperCase();
    const isPreset = COLORS.some((c) => c.hex.toUpperCase() === upperHex);
    el.colorRow.querySelectorAll('.swatch-btn').forEach((swatch) => {
      const active = swatch.dataset.color === upperHex;
      swatch.classList.toggle('active', active);
      swatch.setAttribute('aria-pressed', String(active));
    });

    const customWrap = document.getElementById('customColorWrap');
    const customInput = document.getElementById('customColorInput');
    if (customWrap && customInput) {
      customWrap.classList.toggle('active', !isPreset);
      customInput.value = settings.color;
    }
    el.colorLabel.textContent = resolveColorName(settings.color);

    el.autoDownloadToggle.checked = settings.autoDownload;

    // Defaults status
    const baseline = savedDefaults || FACTORY_DEFAULTS;
    const isDirty = !settingsEqual(settings, baseline);

    el.defaultsStatus.classList.toggle('is-saved', hasCustomSaved && !isDirty);
    el.defaultsStatus.classList.toggle('is-dirty', isDirty);

    if (isDirty) {
      el.defaultsStatusText.textContent = 'Unsaved changes';
      el.saveDefaultBtn.classList.remove('saved-state');
      el.saveDefaultLabel.textContent = 'Save as Default Settings';
    } else if (hasCustomSaved) {
      el.defaultsStatusText.textContent = 'Using saved default';
      el.saveDefaultBtn.classList.add('saved-state');
      el.saveDefaultLabel.textContent = 'Default Saved';
    } else {
      el.defaultsStatusText.textContent = 'Standard default';
      el.saveDefaultBtn.classList.remove('saved-state');
      el.saveDefaultLabel.textContent = 'Save as Default Settings';
    }

    el.resetDefaultBtn.disabled = !isDirty;
    el.factoryResetBtn.hidden = !hasCustomSaved;
  }

  // --- Photo Decoding & Loading ---
  function makeThumbnailUrl(imageSource, width, height) {
    const ratio = Math.min(1, THUMB_MAX_EDGE / Math.max(width, height));
    const tw = Math.max(1, Math.round(width * ratio));
    const th = Math.max(1, Math.round(height * ratio));
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    c.getContext('2d').drawImage(imageSource, 0, 0, tw, th);
    return c.toDataURL('image/jpeg', 0.8);
  }

  async function decodeImageBlob(blob) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
        return {
          image: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          revoke: () => bitmap.close && bitmap.close(),
        };
      } catch {
        // Fallback to HTMLImageElement
      }
    }

    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        resolve({
          image: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          revoke: () => URL.revokeObjectURL(url),
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Unsupported or corrupted image file'));
      };
      img.src = url;
    });
  }

  async function loadSamplePhoto() {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const samplePhoto = {
          id: 'sample-cafe',
          name: 'sample-cafe.jpg',
          mimeType: 'image/jpeg',
          width: img.naturalWidth,
          height: img.naturalHeight,
          image: img,
          previewUrl: makeThumbnailUrl(img, img.naturalWidth, img.naturalHeight),
          isSample: true,
          addedAt: new Date(),
        };
        photos = [samplePhoto];
        activePhotoId = samplePhoto.id;
        renderBatchStrip();
        scheduleRender();
        resolve();
      };
      img.onerror = () => {
        renderStage();
        resolve();
      };
      img.src = './sample-photo.jpg';
    });
  }

  async function addImageFiles(fileList, sourceLabel = 'added') {
    const validFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      showToast('Please select image files (JPG, PNG, WebP).', 'error');
      return;
    }

    // Replace built-in sample photo cleanly when first real photo is added
    const sampleIdx = photos.findIndex((p) => p.isSample);
    if (sampleIdx !== -1) {
      const [removed] = photos.splice(sampleIdx, 1);
      if (removed.revoke) removed.revoke();
    }

    const added = [];
    for (const file of validFiles) {
      try {
        const decoded = await decodeImageBlob(file);
        const item = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name || `photo-${Date.now()}.jpg`,
          mimeType: file.type || 'image/jpeg',
          width: decoded.width,
          height: decoded.height,
          image: decoded.image,
          previewUrl: makeThumbnailUrl(decoded.image, decoded.width, decoded.height),
          isSample: false,
          addedAt: new Date(),
          revoke: decoded.revoke,
        };
        photos.push(item);
        added.push(item);
      } catch {
        showToast(`Could not open ${file.name}`, 'error');
      }
    }

    if (added.length === 0) return;

    activePhotoId = added[added.length - 1].id;
    renderBatchStrip();
    const fontDef = getFontDef(settings.font);
    await ensureFontLoaded(fontDef, settings.bold ? fontDef.boldWeight : fontDef.normalWeight);
    renderStage();

    if (settings.autoDownload) {
      if (added.length === 1) {
        await downloadPhoto(added[0], true);
        showToast(`Watermarked & downloaded ${added[0].name}`, 'success');
      } else {
        await downloadZipForPhotos(added);
        showToast(`Watermarked & downloaded ${added.length} photos`, 'success');
      }
    } else if (sourceLabel === 'snapped') {
      showToast('Photo snapped & watermarked', 'success');
    } else {
      showToast(
        added.length === 1
          ? 'Photo watermarked & ready'
          : `${added.length} photos watermarked & ready`,
        'success'
      );
    }
  }

  function removePhoto(id) {
    const idx = photos.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const [removed] = photos.splice(idx, 1);
    if (removed.revoke) removed.revoke();
    if (activePhotoId === id) {
      activePhotoId = photos[Math.min(idx, photos.length - 1)]?.id || null;
    }
    renderBatchStrip();
    scheduleRender();
  }

  function clearAllPhotos() {
    for (const p of photos) {
      if (p.revoke) p.revoke();
    }
    photos = [];
    activePhotoId = null;
    renderBatchStrip();
    scheduleRender();
  }

  // --- Downloads & Clipboard ---
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || '');
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new Error('Failed to encode file'));
      reader.readAsDataURL(blob);
    });
  }

  async function triggerDownloadBlob(blob, filename) {
    if (window.SnapMarkAndroid && typeof window.SnapMarkAndroid.saveFile === 'function') {
      const base64 = await blobToBase64(blob);
      const result = window.SnapMarkAndroid.saveFile(base64, filename, blob.type || 'application/octet-stream');
      if (result && result !== 'ok') {
        showToast(result, 'error');
        return false;
      }
      return true;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }

  async function downloadPhoto(photo, silent = false) {
    if (!photo) return;
    const fontDef = getFontDef(settings.font);
    await ensureFontLoaded(fontDef, settings.bold ? fontDef.boldWeight : fontDef.normalWeight);
    const { blob, mimeType } = await renderToBlob(photo, settings);
    const outName = formatOutputFilename(photo.name, mimeType);
    const saved = await triggerDownloadBlob(blob, outName);
    if (!silent && saved) {
      showToast(
        window.SnapMarkAndroid
          ? `Saved to Pictures/SnapMark/${outName}`
          : `Downloaded ${outName}`,
        'success'
      );
    }
  }

  async function downloadZipForPhotos(list) {
    if (!list || list.length === 0) return;
    const fontDef = getFontDef(settings.font);
    await ensureFontLoaded(fontDef, settings.bold ? fontDef.boldWeight : fontDef.normalWeight);

    const files = [];
    const seen = new Map();
    for (const photo of list) {
      const { blob, mimeType } = await renderToBlob(photo, settings);
      let name = formatOutputFilename(photo.name, mimeType);
      const count = seen.get(name) || 0;
      seen.set(name, count + 1);
      if (count > 0) {
        const dot = name.lastIndexOf('.');
        name = `${name.slice(0, dot)}-${count + 1}${name.slice(dot)}`;
      }
      files.push({ name, blob });
    }

    const zipBlob = await window.SnapMarkZip.createZipBlob(files);
    const stamp = new Date().toISOString().slice(0, 10);
    await triggerDownloadBlob(zipBlob, `snapmark-watermarked-${stamp}.zip`);
  }

  async function copyCurrentPhoto() {
    const active = getActivePhoto();
    if (!active) return;
    if (window.SnapMarkAndroid && typeof window.SnapMarkAndroid.shareFile === 'function') {
      try {
        const fontDef = getFontDef(settings.font);
        await ensureFontLoaded(fontDef, settings.bold ? fontDef.boldWeight : fontDef.normalWeight);
        const { blob, mimeType } = await renderToBlob(active, settings);
        const outName = formatOutputFilename(active.name, mimeType);
        const base64 = await blobToBase64(blob);
        window.SnapMarkAndroid.shareFile(base64, outName, mimeType);
      } catch {
        showToast('Could not share image — try Download instead.', 'error');
      }
      return;
    }

    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      showToast('Clipboard copy is not supported here — use Download instead.', 'error');
      return;
    }
    try {
      const fontDef = getFontDef(settings.font);
      await ensureFontLoaded(fontDef, settings.bold ? fontDef.boldWeight : fontDef.normalWeight);
      const blob = await renderToPngBlob(active, settings);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Copied watermarked image to clipboard', 'success');
    } catch {
      showToast('Could not copy image — try Download instead.', 'error');
    }
  }

  // --- Camera Capture Modal ---
  async function openCameraModal() {
    if (window.SnapMarkAndroid) {
      el.cameraFallbackInput.click();
      return;
    }
    el.cameraModal.hidden = false;
    el.cameraErrorState.hidden = true;
    el.cameraControls.hidden = false;
    await startCameraStream();
  }

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    el.cameraVideo.srcObject = null;
  }

  function closeCameraModal() {
    stopCameraStream();
    el.cameraModal.hidden = true;
  }

  async function startCameraStream() {
    stopCameraStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showCameraFallback('Live camera isn\'t supported in this browser. Use your device camera or choose a photo.');
      return;
    }

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });
      el.cameraVideo.srcObject = cameraStream;
      el.cameraVideo.classList.toggle('mirrored', facingMode === 'user');
      await el.cameraVideo.play();
      el.cameraErrorState.hidden = true;
      el.cameraControls.hidden = false;
    } catch {
      showCameraFallback('Camera permission was denied or no camera was found. You can still snap or choose a photo below.');
    }
  }

  function showCameraFallback(message) {
    el.cameraErrorText.textContent = message;
    el.cameraErrorState.hidden = false;
    el.cameraControls.hidden = true;
  }

  function captureCameraFrame() {
    if (!cameraStream || !el.cameraVideo.videoWidth) return;

    const vw = el.cameraVideo.videoWidth;
    const vh = el.cameraVideo.videoHeight;
    const captureCanvas = document.createElement('canvas');
    captureCanvas.width = vw;
    captureCanvas.height = vh;
    const ctx = captureCanvas.getContext('2d');

    if (facingMode === 'user') {
      ctx.translate(vw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(el.cameraVideo, 0, 0, vw, vh);

    // Visual shutter flash
    el.shutterFlash.classList.add('flash');
    requestAnimationFrame(() => {
      window.setTimeout(() => el.shutterFlash.classList.remove('flash'), 60);
    });

    captureCanvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const now = new Date();
        const ts = [
          now.getFullYear(),
          String(now.getMonth() + 1).padStart(2, '0'),
          String(now.getDate()).padStart(2, '0'),
          '-',
          String(now.getHours()).padStart(2, '0'),
          String(now.getMinutes()).padStart(2, '0'),
          String(now.getSeconds()).padStart(2, '0'),
        ].join('');
        const file = new File([blob], `snap-${ts}.jpg`, { type: 'image/jpeg' });
        closeCameraModal();
        await addImageFiles([file], 'snapped');
      },
      'image/jpeg',
      0.94
    );
  }

  // --- Event Wiring ---
  function bindEvents() {
    // Open pickers
    el.headerAddBtn.addEventListener('click', () => el.fileInput.click());
    el.emptyAddBtn.addEventListener('click', () => el.fileInput.click());
    el.sampleUploadLink.addEventListener('click', () => el.fileInput.click());
    el.emptySampleBtn.addEventListener('click', loadSamplePhoto);

    el.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        addImageFiles(e.target.files, 'added');
      }
      e.target.value = '';
    });

    el.cameraFallbackInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        addImageFiles(e.target.files, 'snapped');
      }
      e.target.value = '';
    });

    // Camera modal
    el.headerSnapBtn.addEventListener('click', openCameraModal);
    el.emptySnapBtn.addEventListener('click', openCameraModal);
    el.closeCameraBtn.addEventListener('click', closeCameraModal);
    el.shutterBtn.addEventListener('click', captureCameraFrame);
    el.flipCameraBtn.addEventListener('click', async () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      await startCameraStream();
    });
    el.cameraFallbackBtn.addEventListener('click', () => {
      closeCameraModal();
      el.cameraFallbackInput.click();
    });
    el.cameraChooseFileBtn.addEventListener('click', () => {
      closeCameraModal();
      el.fileInput.click();
    });
    el.cameraModal.addEventListener('click', (e) => {
      if (e.target === el.cameraModal) closeCameraModal();
    });

    // Drag & drop anywhere on page
    window.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      dragDepth += 1;
      el.dropOverlay.hidden = false;
    });
    window.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
    });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) el.dropOverlay.hidden = true;
    });
    window.addEventListener('drop', (e) => {
      dragDepth = 0;
      el.dropOverlay.hidden = true;
      if (!e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      addImageFiles(e.dataTransfer.files, 'dropped');
    });

    // Paste image from clipboard
    window.addEventListener('paste', (e) => {
      const target = e.target;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const files = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        addImageFiles(files, 'pasted');
      }
    });

    // Compare button (hold or keyboard Space)
    const startCompare = () => {
      if (!getActivePhoto()) return;
      isComparing = true;
      el.compareBtn.classList.add('active');
      renderStage();
    };
    const endCompare = () => {
      if (!isComparing) return;
      isComparing = false;
      el.compareBtn.classList.remove('active');
      renderStage();
    };
    el.compareBtn.addEventListener('pointerdown', startCompare);
    window.addEventListener('pointerup', endCompare);
    window.addEventListener('pointercancel', endCompare);
    el.compareBtn.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        startCompare();
      }
    });
    el.compareBtn.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') endCompare();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !el.cameraModal.hidden) {
        closeCameraModal();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (e.code === 'Space' && !e.repeat && tag !== 'TEXTAREA' && tag !== 'INPUT' && tag !== 'BUTTON' && el.cameraModal.hidden) {
        e.preventDefault();
        startCompare();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') endCompare();
    });

    // Output buttons
    el.copyBtn.addEventListener('click', copyCurrentPhoto);
    el.downloadCurrentBtn.addEventListener('click', () => downloadPhoto(getActivePhoto()));
    el.downloadAllBtn.addEventListener('click', async () => {
      const userPhotos = photos.filter((p) => !p.isSample);
      if (userPhotos.length === 0) return;
      el.downloadAllBtn.disabled = true;
      try {
        await downloadZipForPhotos(userPhotos);
        showToast(`Downloaded ${userPhotos.length} photos as .zip`, 'success');
      } catch {
        showToast('Could not create zip archive.', 'error');
      } finally {
        el.downloadAllBtn.disabled = false;
      }
    });
    el.clearAllBtn.addEventListener('click', clearAllPhotos);

    // Watermark text & token chips
    el.watermarkText.addEventListener('input', (e) => {
      settings.text = e.target.value;
      syncControlsUI();
      scheduleRender();
    });

    document.querySelectorAll('.chip[data-insert]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const token = chip.dataset.insert || '';
        const input = el.watermarkText;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        const prefix = start > 0 && !/\s$/.test(input.value.slice(0, start)) && token !== '© ' ? ' ' : '';
        const nextVal = input.value.slice(0, start) + prefix + token + input.value.slice(end);
        settings.text = nextVal;
        syncControlsUI();
        input.focus();
        const cursor = start + prefix.length + token.length;
        input.setSelectionRange(cursor, cursor);
        scheduleRender();
      });
    });

    // Layout mode
    [el.layoutSingleBtn, el.layoutTiledBtn].forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.layout = btn.dataset.layout === 'tiled' ? 'tiled' : 'single';
        syncControlsUI();
        scheduleRender();
      });
    });

    // Position grid
    document.querySelectorAll('.anchor-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        settings.position = cell.dataset.pos || 'bottom-right';
        syncControlsUI();
        scheduleRender();
      });
    });

    // Spacing
    el.spacingRange.addEventListener('input', (e) => {
      settings.spacing = Number(e.target.value);
      syncControlsUI();
      scheduleRender();
    });

    // Orientation presets & slider
    document.querySelectorAll('.orient-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.angle = Number(btn.dataset.angle);
        syncControlsUI();
        scheduleRender();
      });
    });

    el.angleRange.addEventListener('input', (e) => {
      settings.angle = Number(e.target.value);
      syncControlsUI();
      scheduleRender();
    });

    // Size & opacity
    el.sizeRange.addEventListener('input', (e) => {
      settings.size = Number(e.target.value);
      syncControlsUI();
      scheduleRender();
    });

    el.opacityRange.addEventListener('input', (e) => {
      settings.opacity = Number(e.target.value);
      syncControlsUI();
      scheduleRender();
    });

    // Auto-download toggle
    el.autoDownloadToggle.addEventListener('change', (e) => {
      settings.autoDownload = e.target.checked;
      syncControlsUI();
    });

    // Save / Revert / Factory Reset defaults
    el.saveDefaultBtn.addEventListener('click', () => {
      savedDefaults = cloneSettings(settings);
      hasCustomSaved = true;
      const ok = persistDefaults(savedDefaults);
      syncControlsUI();
      showToast(
        ok ? 'Default settings saved for future photos' : 'Saved for this session',
        'success'
      );
    });

    el.resetDefaultBtn.addEventListener('click', () => {
      settings = cloneSettings(savedDefaults || FACTORY_DEFAULTS);
      syncControlsUI();
      scheduleRender();
      showToast(hasCustomSaved ? 'Reverted to your saved defaults' : 'Reverted to standard default');
    });

    el.factoryResetBtn.addEventListener('click', () => {
      savedDefaults = null;
      hasCustomSaved = false;
      clearPersistedDefaults();
      settings = cloneSettings(FACTORY_DEFAULTS);
      syncControlsUI();
      scheduleRender();
      showToast('Reset to standard default settings');
    });
  }

  // --- Bootstrap ---
  async function init() {
    if (window.SnapMarkAndroid) {
      el.copyBtn.title = 'Share watermarked photo';
      el.copyBtn.setAttribute('aria-label', 'Share watermarked photo');
      const labelSpan = el.copyBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = 'Share';
    }
    buildDynamicSelectors();
    syncControlsUI();
    bindEvents();
    await loadSamplePhoto();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => scheduleRender());
    }
  }

  init();
})();
