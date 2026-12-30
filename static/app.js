(() => {
  const ASPECTS = {
    "9:16": { w: 1080, h: 1920 },
    "3:4": { w: 1080, h: 1440 },
    "1:1": { w: 1080, h: 1080 },
  };

  const DEFAULT_POLICY_RULES = [
    { pattern: /\b(chuyển khoản|chuyen khoan|ck)\b/gi, replace: "xác nhận đơn" },
    { pattern: /\b(stk|số tài khoản|so tai khoan|tài khoản ngân hàng)\b/gi, replace: "thông tin đơn" },
    { pattern: /\b(đặt cọc|dat coc|cọc trước|coc truoc|cọc)\b/gi, replace: "giữ đơn" },
    { pattern: /\b(zalo|zl|da lô|dalo)\b/gi, replace: "tin nhắn shop" },
    { pattern: /\b(facebook|fb|phở bò|messenger|mess)\b/gi, replace: "kênh chính thức" },
    { pattern: /\b(shopee|lazada|tiki|sendo)\b/gi, replace: "giỏ hàng" },
    { pattern: /\b(inbox|ib|nhắn riêng)\b/gi, replace: "liên hệ góc màn hình" },
    { pattern: /\b(sđt|sdt|số điện thoại|so dien thoai|hotline)\b/gi, replace: "thông tin hỗ trợ" },
    { pattern: /\b(link bio|vào bio)\b/gi, replace: "phần trưng bày" },
    { pattern: /\b(100%|cam kết 100%|hoàn tiền 100%)\b/gi, replace: "chất lượng đảm bảo" },
    { pattern: /\b(tốt nhất|số 1|duy nhất|rẻ nhất|đỉnh nhất)\b/gi, replace: "rất được ưa chuộng" },
    { pattern: /\b(dứt điểm|vĩnh viễn|chữa khỏi|trị dứt|thần kỳ)\b/gi, replace: "hỗ trợ cải thiện rõ rệt" },
    { pattern: /\b(giảm cân cấp tốc|giảm béo cấp tốc)\b/gi, replace: "hỗ trợ giữ dáng lành mạnh" },
    { pattern: /\b(trắng bật tông|trắng cấp tốc)\b/gi, replace: "hỗ trợ sáng mịn da" },
    { pattern: /\b(miễn phí|free 100%)\b/gi, replace: "ưu đãi đặc biệt" },
    { pattern: /\b0\d{9}\b/g, replace: "[đã ẩn SĐT]" },
    { pattern: /\b\d{9,16}\b/g, replace: "[đã ẩn mã số]" },
  ];

  const state = {
    template: "direct",
    aspect: "original",
    themeColor: "#111827",
    image: null,
    logo: null,
    badgeText: "",
    titleText: "",
    subText: "",
    fontSize: 54,
    brightness: 100,
    contrast: 100,
    saturate: 100,
    rotation: 0,
    imgZoom: 100,
    maskStyle: "blur",
    masks: [],
    selectedMaskId: null,
    customRules: JSON.parse(localStorage.getItem("tt_custom_rules") || "[]"),
    ttsProvider: "local_f5",
    localVoices: [],
  };

  // DOM
  const canvas = document.getElementById("previewCanvas");
  const ctx = canvas.getContext("2d");
  const dropzone = document.getElementById("dropzone");
  const imageInput = document.getElementById("imageInput");
  const logoInput = document.getElementById("logoInput");
  const badgeTextEl = document.getElementById("badgeText");
  const titleTextEl = document.getElementById("titleText");
  const subTextEl = document.getElementById("subText");
  const fontSizeRange = document.getElementById("fontSizeRange");
  const fontSizeVal = document.getElementById("fontSizeVal");
  const brightnessRange = document.getElementById("brightnessRange");
  const brightnessVal = document.getElementById("brightnessVal");
  const contrastRange = document.getElementById("contrastRange");
  const contrastVal = document.getElementById("contrastVal");
  const saturateRange = document.getElementById("saturateRange");
  const saturateVal = document.getElementById("saturateVal");
  const imgZoomRange = document.getElementById("imgZoomRange");
  const imgZoomVal = document.getElementById("imgZoomVal");
  const maskListEl = document.getElementById("maskList");
  const policyBadgeEl = document.getElementById("policyBadge");
  const policyIssuesEl = document.getElementById("policyIssues");
  const btnAutoFix = document.getElementById("btnAutoFix");
  const btnClearMasks = document.getElementById("btnClearMasks");
  const fileNameInput = document.getElementById("fileNameInput");
  const stageInfo = document.getElementById("stageInfo");
  const toastEl = document.getElementById("toast");
  const inputFolderList = document.getElementById("inputFolderList");

  let dragState = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // Top Tab Navigation (default: audio, persisted in localStorage)
  function switchTab(tabName) {
    const valid = ["audio", "sing", "qr", "image"].includes(tabName) ? tabName : "audio";
    document.querySelectorAll(".nav-tab").forEach((t) =>
      t.classList.toggle("active", t.dataset.tab === valid)
    );
    document.getElementById("tabImage").classList.toggle("hidden", valid !== "image");
    document.getElementById("tabAudio").classList.toggle("hidden", valid !== "audio");
    document.getElementById("tabSing").classList.toggle("hidden", valid !== "sing");
    document.getElementById("tabQr").classList.toggle("hidden", valid !== "qr");
    document.getElementById("imageActions").classList.toggle("hidden", valid !== "image");
    document.getElementById("audioActions").classList.toggle("hidden", valid === "image");
    localStorage.setItem("tt_active_tab", valid);
  }

  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  function loadSavedForm() {
    try {
      const saved = JSON.parse(localStorage.getItem("tt_saved_form") || "null");
      if (!saved) return;
      state.template = saved.template || state.template;
      state.aspect = saved.aspect || state.aspect;
      state.themeColor = saved.themeColor || state.themeColor;
      state.badgeText = saved.badgeText ?? state.badgeText;
      state.titleText = saved.titleText ?? state.titleText;
      state.subText = saved.subText ?? state.subText;
      state.fontSize = saved.fontSize || state.fontSize;
      state.maskStyle = saved.maskStyle || state.maskStyle;

      badgeTextEl.value = state.badgeText;
      titleTextEl.value = state.titleText;
      subTextEl.value = state.subText;
      fontSizeRange.value = state.fontSize;
      fontSizeVal.textContent = String(state.fontSize);

      document.querySelectorAll("#templateGrid .seg-btn").forEach((b) =>
        b.classList.toggle("active", b.dataset.template === state.template)
      );
      document.querySelectorAll("#aspectSeg .seg-btn").forEach((b) =>
        b.classList.toggle("active", b.dataset.aspect === state.aspect)
      );
      document.querySelectorAll("#maskStyleSeg .seg-btn").forEach((b) =>
        b.classList.toggle("active", b.dataset.maskStyle === state.maskStyle)
      );
      document.querySelectorAll(".swatch").forEach((s) =>
        s.classList.toggle("active", s.dataset.color === state.themeColor)
      );
    } catch (_) {}
  }

  function getAllPolicyRules() {
    const custom = state.customRules
      .filter((r) => r.bad && r.bad.trim())
      .map((r) => ({
        pattern: new RegExp(r.bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
        replace: r.good || "[đã sửa]",
      }));
    return [...DEFAULT_POLICY_RULES, ...custom];
  }

  function scanPolicy() {
    const combined = `${state.badgeText}\n${state.titleText}\n${state.subText}`;
    const found = [];
    const seen = new Set();

    for (const rule of getAllPolicyRules()) {
      const matches = combined.match(rule.pattern);
      if (matches) {
        for (const m of matches) {
          const key = m.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            found.push({ word: m, replace: rule.replace });
          }
        }
      }
    }

    if (found.length === 0) {
      policyBadgeEl.textContent = "An toàn";
      policyBadgeEl.className = "dot-pill ok";
      policyIssuesEl.innerHTML = "";
      btnAutoFix.classList.add("hidden");
    } else {
      policyBadgeEl.textContent = `${found.length} rủi ro`;
      policyBadgeEl.className = "dot-pill warn";
      policyIssuesEl.innerHTML = found
        .map((item) => `<span class="issue-tag" data-tip="Đổi thành: ${escapeHtml(item.replace)}">${escapeHtml(item.word)}</span>`)
        .join("");
      btnAutoFix.classList.remove("hidden");
    }
  }

  function autoFixText() {
    const rules = getAllPolicyRules();
    const apply = (str) => rules.reduce((acc, r) => acc.replace(r.pattern, r.replace), str);
    state.badgeText = apply(state.badgeText);
    state.titleText = apply(state.titleText);
    state.subText = apply(state.subText);
    badgeTextEl.value = state.badgeText;
    titleTextEl.value = state.titleText;
    subTextEl.value = state.subText;
    scanPolicy();
    render();
    showToast("Đã sửa các từ nhạy cảm");
  }

  function wrapLines(context, text, maxWidth) {
    const lines = [];
    for (const para of text.split("\n")) {
      const words = para.trim().split(/\s+/);
      let line = "";
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (context.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function drawRoundedRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawImageFit(context, img, boxX, boxY, boxW, boxH, mode = "cover", zoomPct = 100) {
    const rot = ((state.rotation % 360) + 360) % 360;
    const swapped = rot === 90 || rot === 270;
    const srcW = swapped ? img.height : img.width;
    const srcH = swapped ? img.width : img.height;

    const scaleBase =
      mode === "contain"
        ? Math.min(boxW / srcW, boxH / srcH)
        : Math.max(boxW / srcW, boxH / srcH);
    const scale = scaleBase * (zoomPct / 100);
    const dw = img.width * scale;
    const dh = img.height * scale;

    context.save();
    context.filter = `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturate}%)`;
    context.translate(boxX + boxW / 2, boxY + boxH / 2);
    if (rot !== 0) context.rotate((rot * Math.PI) / 180);
    context.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    context.restore();
  }

  function applyMasks(showHandles = true) {
    if (state.masks.length === 0) return;
    const snap = document.createElement("canvas");
    snap.width = canvas.width;
    snap.height = canvas.height;
    snap.getContext("2d").drawImage(canvas, 0, 0);

    for (const m of state.masks) {
      const x = Math.round(m.x);
      const y = Math.round(m.y);
      const w = Math.max(30, Math.round(m.w));
      const h = Math.max(20, Math.round(m.h));

      ctx.save();
      drawRoundedRect(ctx, x, y, w, h, 14);
      ctx.clip();

      if (state.maskStyle === "blur") {
        ctx.filter = "blur(18px)";
        ctx.drawImage(snap, x - 24, y - 24, w + 48, h + 48, x - 24, y - 24, w + 48, h + 48);
        ctx.filter = "none";
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.fillRect(x, y, w, h);
      } else if (state.maskStyle === "mosaic") {
        const block = 16;
        const small = document.createElement("canvas");
        small.width = Math.max(2, Math.floor(w / block));
        small.height = Math.max(2, Math.floor(h / block));
        const sctx = small.getContext("2d");
        sctx.imageSmoothingEnabled = false;
        sctx.drawImage(snap, x, y, w, h, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
        ctx.imageSmoothingEnabled = true;
      } else {
        ctx.fillStyle = state.themeColor;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#ffffff";
        ctx.font = "600 24px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🔒 Đã ẩn", x + w / 2, y + h / 2);
      }
      ctx.restore();

      if (showHandles) {
        const isSel = m.id === state.selectedMaskId;
        ctx.save();
        ctx.strokeStyle = isSel ? "#f59e0b" : "rgba(245,158,11,0.7)";
        ctx.lineWidth = isSel ? 5 : 3;
        ctx.setLineDash([12, 8]);
        drawRoundedRect(ctx, x, y, w, h, 14);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(x + w, y + h, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function getTargetDimensions() {
    if (state.aspect === "original" && state.image) {
      const rot = ((state.rotation % 360) + 360) % 360;
      const swapped = rot === 90 || rot === 270;
      let w = swapped ? state.image.height : state.image.width;
      let h = swapped ? state.image.width : state.image.height;
      const maxDim = 1920;
      if (Math.max(w, h) > maxDim) {
        const s = maxDim / Math.max(w, h);
        w = Math.round(w * s);
        h = Math.round(h * s);
      }
      return { w, h };
    }
    return ASPECTS[state.aspect] || ASPECTS["9:16"];
  }

  function renderDirectTemplate(W, H) {
    ctx.fillStyle = "#09090b";
    ctx.fillRect(0, 0, W, H);
    if (state.image) {
      drawImageFit(ctx, state.image, 0, 0, W, H, state.aspect === "original" ? "contain" : "cover", state.imgZoom);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.font = "600 32px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Tải ảnh lên để chỉnh sửa trực tiếp", W / 2, H / 2);
    }

    // Optional text overlays only when user actually enters text
    if (state.badgeText.trim()) {
      ctx.font = "700 26px 'Segoe UI', sans-serif";
      const bw = ctx.measureText(state.badgeText.trim()).width + 48;
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      drawRoundedRect(ctx, (W - bw) / 2, 48, bw, 52, 999);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.badgeText.trim(), W / 2, 74);
    }

    if (state.titleText.trim()) {
      ctx.font = `800 ${state.fontSize}px 'Segoe UI', sans-serif`;
      const lines = wrapLines(ctx, state.titleText, W - 120).slice(0, 3);
      const lineH = state.fontSize * 1.24;
      const boxH = lines.length * lineH + 36;
      const boxY = state.badgeText.trim() ? 120 : 48;
      ctx.fillStyle = "rgba(0,0,0,0.58)";
      drawRoundedRect(ctx, 44, boxY, W - 88, boxH, 20);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      lines.forEach((l, i) => ctx.fillText(l, W / 2, boxY + 18 + i * lineH));
    }

    if (state.subText.trim()) {
      ctx.font = "600 32px 'Segoe UI', sans-serif";
      const lines = wrapLines(ctx, state.subText, W - 120).slice(0, 2);
      const boxH = lines.length * 44 + 34;
      const boxY = H - boxH - 44;
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      drawRoundedRect(ctx, 44, boxY, W - 88, boxH, 18);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      lines.forEach((l, i) => ctx.fillText(l, W / 2, boxY + 18 + i * 44));
    }
  }

  function render(forExport = false) {
    const dim = getTargetDimensions();
    if (canvas.width !== dim.w || canvas.height !== dim.h) {
      canvas.width = dim.w;
      canvas.height = dim.h;
    }
    const W = canvas.width;
    const H = canvas.height;
    stageInfo.textContent = `${W} × ${H}`;
    btnClearMasks.classList.toggle("hidden", state.masks.length === 0);

    ctx.clearRect(0, 0, W, H);
    if (state.template === "direct") renderDirectTemplate(W, H);
    else if (state.template === "customer") renderCustomerTemplate(W, H);
    else if (state.template === "bill") renderBillTemplate(W, H);
    else renderMinimalTemplate(W, H);

    applyMasks(!forExport);

    if (state.logo) {
      const lw = Math.min(180, state.logo.width);
      const lh = lw * (state.logo.height / state.logo.width);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 12;
      ctx.drawImage(state.logo, W - lw - 44, 44, lw, lh);
      ctx.restore();
    }
  }

  function renderCustomerTemplate(W, H) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, state.themeColor);
    grad.addColorStop(1, "#0b0f19");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const pad = 48;
    const top = 270;
    const ph = H - 560;
    const pw = W - pad * 2;

    ctx.save();
    drawRoundedRect(ctx, pad, top, pw, ph, 36);
    ctx.clip();
    if (state.image) {
      drawImageFit(ctx, state.image, pad, top, pw, ph, "cover", state.imgZoom);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(pad, top, pw, ph);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.font = "600 32px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Chưa có ảnh", W / 2, top + ph / 2);
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, pad, top, pw, ph, 36);
    ctx.stroke();

    if (state.badgeText.trim()) {
      ctx.font = "700 28px 'Segoe UI', sans-serif";
      const bw = ctx.measureText(state.badgeText.trim()).width + 56;
      const bx = (W - bw) / 2;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      drawRoundedRect(ctx, bx, 74, bw, 56, 999);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.badgeText.trim(), W / 2, 103);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${state.fontSize}px 'Segoe UI', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    wrapLines(ctx, state.titleText, W - 120)
      .slice(0, 2)
      .forEach((line, i) => ctx.fillText(line, W / 2, 152 + i * state.fontSize * 1.24));

    if (state.subText.trim()) {
      const boxY = H - 230;
      ctx.fillStyle = "rgba(255,255,255,0.11)";
      drawRoundedRect(ctx, 64, boxY, W - 128, 150, 26);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 34px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const subLines = wrapLines(ctx, state.subText, W - 190).slice(0, 2);
      const sy = boxY + 75 - ((subLines.length - 1) * 44) / 2;
      subLines.forEach((l, i) => ctx.fillText(l, W / 2, sy + i * 44));
    }
  }

  function renderBillTemplate(W, H) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, state.themeColor);
    grad.addColorStop(0.55, "#1e293b");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    if (state.badgeText.trim()) {
      ctx.font = "700 28px 'Segoe UI', sans-serif";
      const bw = ctx.measureText(state.badgeText.trim()).width + 60;
      ctx.fillStyle = "#10b981";
      drawRoundedRect(ctx, (W - bw) / 2, 68, bw, 54, 999);
      ctx.fill();
      ctx.fillStyle = "#042f2e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.badgeText.trim(), W / 2, 96);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${state.fontSize}px 'Segoe UI', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    wrapLines(ctx, state.titleText, W - 120)
      .slice(0, 3)
      .forEach((line, i) => ctx.fillText(line, W / 2, 148 + i * state.fontSize * 1.22));

    const cw = Math.round(W * 0.76);
    const ch = Math.round(H * 0.57);
    const cx = Math.round((W - cw) / 2);
    const cy = Math.round(H * 0.25);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.48)";
    ctx.shadowBlur = 45;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, cx, cy, cw, ch, 40);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, cx + 16, cy + 16, cw - 32, ch - 32, 28);
    ctx.clip();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(cx + 16, cy + 16, cw - 32, ch - 32);
    if (state.image) {
      drawImageFit(ctx, state.image, cx + 16, cy + 16, cw - 32, ch - 32, "contain", state.imgZoom);
    } else {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 32px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Chưa có ảnh Bill", W / 2, cy + ch / 2);
    }
    ctx.restore();

    if (state.subText.trim()) {
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "600 34px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      wrapLines(ctx, state.subText, W - 140)
        .slice(0, 2)
        .forEach((l, i) => ctx.fillText(l, W / 2, cy + ch + 52 + i * 48));
    }
  }

  function renderMinimalTemplate(W, H) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, W, H);

    const headerH = 290;
    ctx.fillStyle = state.themeColor;
    ctx.fillRect(0, 0, W, headerH);

    if (state.badgeText.trim()) {
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "700 26px 'Segoe UI', sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(state.badgeText.trim().toUpperCase(), 64, 54);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${state.fontSize}px 'Segoe UI', sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    wrapLines(ctx, state.titleText, W - 128)
      .slice(0, 2)
      .forEach((line, i) => ctx.fillText(line, 64, 108 + i * state.fontSize * 1.2));

    const imgTop = headerH + 44;
    const imgH = H - headerH - 250;
    ctx.save();
    drawRoundedRect(ctx, 56, imgTop, W - 112, imgH, 28);
    ctx.clip();
    if (state.image) {
      drawImageFit(ctx, state.image, 56, imgTop, W - 112, imgH, "cover", state.imgZoom);
    } else {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(56, imgTop, W - 112, imgH);
      ctx.fillStyle = "#64748b";
      ctx.font = "600 32px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Chưa có ảnh", W / 2, imgTop + imgH / 2);
    }
    ctx.restore();

    ctx.fillStyle = "#0f172a";
    ctx.font = "600 34px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    wrapLines(ctx, state.subText, W - 120)
      .slice(0, 2)
      .forEach((l, i) => ctx.fillText(l, W / 2, H - 120 + i * 44));
  }

  function renderMaskList() {
    maskListEl.innerHTML = state.masks
      .map(
        (m, idx) => `
        <span class="chip ${m.id === state.selectedMaskId ? "selected" : ""}" data-id="${m.id}">
          ${escapeHtml(m.label || `Ô #${idx + 1}`)}
          <button data-del="${m.id}">×</button>
        </span>`
      )
      .join("");
    maskListEl.querySelectorAll(".chip").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.dataset.del) {
          state.masks = state.masks.filter((m) => m.id !== e.target.dataset.del);
          if (state.selectedMaskId === e.target.dataset.del) state.selectedMaskId = null;
        } else {
          state.selectedMaskId = el.dataset.id;
        }
        renderMaskList();
        render();
      });
    });
  }

  function addMask(x, y, w, h, label) {
    const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    state.masks.push({ id, x, y, w, h, label });
    state.selectedMaskId = id;
    renderMaskList();
    render();
  }

  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) * canvas.width) / rect.width,
      y: ((evt.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    const pt = getCanvasCoords(e);
    for (let i = state.masks.length - 1; i >= 0; i--) {
      const m = state.masks[i];
      if (Math.hypot(pt.x - (m.x + m.w), pt.y - (m.y + m.h)) <= 26) {
        state.selectedMaskId = m.id;
        dragState = { mode: "resize", maskId: m.id, startX: pt.x, startY: pt.y, orig: { ...m } };
        canvas.setPointerCapture(e.pointerId);
        renderMaskList();
        render();
        return;
      }
      if (pt.x >= m.x && pt.x <= m.x + m.w && pt.y >= m.y && pt.y <= m.y + m.h) {
        state.selectedMaskId = m.id;
        dragState = { mode: "move", maskId: m.id, startX: pt.x, startY: pt.y, orig: { ...m } };
        canvas.setPointerCapture(e.pointerId);
        renderMaskList();
        render();
        return;
      }
    }
    state.selectedMaskId = null;
    renderMaskList();
    render();
  });

  canvas.addEventListener("pointermove", (e) => {
    const pt = getCanvasCoords(e);
    if (!dragState) {
      let cursor = "default";
      for (let i = state.masks.length - 1; i >= 0; i--) {
        const m = state.masks[i];
        if (Math.hypot(pt.x - (m.x + m.w), pt.y - (m.y + m.h)) <= 26) {
          cursor = "nwse-resize";
          break;
        }
        if (pt.x >= m.x && pt.x <= m.x + m.w && pt.y >= m.y && pt.y <= m.y + m.h) {
          cursor = "move";
          break;
        }
      }
      canvas.style.cursor = cursor;
      return;
    }
    const m = state.masks.find((x) => x.id === dragState.maskId);
    if (!m) return;
    if (dragState.mode === "move") {
      m.x = dragState.orig.x + (pt.x - dragState.startX);
      m.y = dragState.orig.y + (pt.y - dragState.startY);
    } else {
      m.w = Math.max(40, dragState.orig.w + (pt.x - dragState.startX));
      m.h = Math.max(26, dragState.orig.h + (pt.y - dragState.startY));
    }
    render();
  });

  canvas.addEventListener("pointerup", () => {
    dragState = null;
  });

  function loadImageFromFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        state.image = img;
        render();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  imageInput.addEventListener("change", (e) => e.target.files[0] && loadImageFromFile(e.target.files[0]));
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files[0]) loadImageFromFile(e.dataTransfer.files[0]);
  });

  logoInput.addEventListener("change", (e) => {
    if (!e.target.files[0]) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        state.logo = img;
        render();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(e.target.files[0]);
  });

  document.querySelectorAll("#templateGrid .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#templateGrid .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.template = b.dataset.template;
      render();
    })
  );

  document.querySelectorAll("#aspectSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#aspectSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.aspect = b.dataset.aspect;
      render();
    })
  );

  document.querySelectorAll("#maskStyleSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#maskStyleSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.maskStyle = b.dataset.maskStyle;
      render();
    })
  );

  document.querySelectorAll(".swatch").forEach((sw) =>
    sw.addEventListener("click", () => {
      document.querySelectorAll(".swatch").forEach((s) => s.classList.remove("active"));
      sw.classList.add("active");
      state.themeColor = sw.dataset.color;
      render();
    })
  );

  badgeTextEl.addEventListener("input", () => {
    state.badgeText = badgeTextEl.value;
    localStorage.setItem("tt_img_badge", state.badgeText);
    scanPolicy();
    render();
  });
  titleTextEl.addEventListener("input", () => {
    state.titleText = titleTextEl.value;
    localStorage.setItem("tt_img_title", state.titleText);
    scanPolicy();
    render();
  });
  subTextEl.addEventListener("input", () => {
    state.subText = subTextEl.value;
    localStorage.setItem("tt_img_sub", state.subText);
    scanPolicy();
    render();
  });
  fileNameInput.addEventListener("input", () => {
    localStorage.setItem("tt_img_filename", fileNameInput.value);
  });

  fontSizeRange.addEventListener("input", () => {
    state.fontSize = Number(fontSizeRange.value);
    fontSizeVal.textContent = String(state.fontSize);
    render();
  });
  brightnessRange.addEventListener("input", () => {
    state.brightness = Number(brightnessRange.value);
    brightnessVal.textContent = `${state.brightness}%`;
    render();
  });
  contrastRange.addEventListener("input", () => {
    state.contrast = Number(contrastRange.value);
    contrastVal.textContent = `${state.contrast}%`;
    render();
  });
  saturateRange.addEventListener("input", () => {
    state.saturate = Number(saturateRange.value);
    saturateVal.textContent = `${state.saturate}%`;
    render();
  });
  imgZoomRange.addEventListener("input", () => {
    state.imgZoom = Number(imgZoomRange.value);
    imgZoomVal.textContent = `${state.imgZoom}%`;
    render();
  });

  document.getElementById("btnRotateImg").addEventListener("click", () => {
    state.rotation = (state.rotation + 90) % 360;
    render();
  });

  document.getElementById("btnResetAdjust").addEventListener("click", () => {
    state.brightness = 100;
    state.contrast = 100;
    state.saturate = 100;
    state.rotation = 0;
    state.imgZoom = 100;
    brightnessRange.value = "100";
    contrastRange.value = "100";
    saturateRange.value = "100";
    imgZoomRange.value = "100";
    brightnessVal.textContent = "100%";
    contrastVal.textContent = "100%";
    saturateVal.textContent = "100%";
    imgZoomVal.textContent = "100%";
    render();
  });

  // Preview Lightbox Modal
  const previewModal = document.getElementById("previewModal");
  const previewModalImg = document.getElementById("previewModalImg");
  const previewModalInfo = document.getElementById("previewModalInfo");

  document.getElementById("btnPreviewImg").addEventListener("click", () => {
    render(true);
    previewModalImg.src = canvas.toDataURL("image/png");
    previewModalInfo.textContent = `Xem trước ảnh xuất • ${canvas.width} × ${canvas.height}`;
    render(false);
    previewModal.classList.remove("hidden");
  });

  document.getElementById("btnClosePreview").addEventListener("click", () => {
    previewModal.classList.add("hidden");
  });
  previewModal.addEventListener("click", (e) => {
    if (e.target === previewModal) previewModal.classList.add("hidden");
  });
  document.getElementById("btnModalDownload").addEventListener("click", () => {
    document.getElementById("btnDownload").click();
  });
  document.getElementById("btnModalSave").addEventListener("click", () => {
    document.getElementById("btnSaveServer").click();
  });

  document.getElementById("btnAddMask").addEventListener("click", () => {
    addMask(canvas.width * 0.28, canvas.height * 0.48, 420, 72, `Ô #${state.masks.length + 1}`);
  });

  document.getElementById("btnQuickBillMasks").addEventListener("click", () => {
    state.template = "bill";
    document.querySelectorAll("#templateGrid .seg-btn").forEach((b) =>
      b.classList.toggle("active", b.dataset.template === "bill")
    );
    state.masks = [];
    addMask(canvas.width * 0.26, canvas.height * 0.44, 480, 62, "Tên");
    addMask(canvas.width * 0.26, canvas.height * 0.52, 480, 62, "STK");
    addMask(canvas.width * 0.26, canvas.height * 0.6, 480, 62, "Mã GD");
  });

  btnClearMasks.addEventListener("click", () => {
    state.masks = [];
    state.selectedMaskId = null;
    renderMaskList();
    render();
  });

  btnAutoFix.addEventListener("click", autoFixText);

  function renderCustomRules() {
    const list = document.getElementById("customRuleList");
    list.innerHTML = state.customRules
      .map(
        (r, i) => `
        <span class="chip">
          ${escapeHtml(r.bad)} → ${escapeHtml(r.good)}
          <button data-rm-rule="${i}">×</button>
        </span>`
      )
      .join("");
    list.querySelectorAll("[data-rm-rule]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.customRules.splice(Number(btn.dataset.rmRule), 1);
        localStorage.setItem("tt_custom_rules", JSON.stringify(state.customRules));
        renderCustomRules();
        scanPolicy();
      })
    );
  }

  document.getElementById("btnAddCustomRule").addEventListener("click", () => {
    const bad = document.getElementById("customBadWord").value.trim();
    const good = document.getElementById("customGoodWord").value.trim();
    if (!bad) return;
    state.customRules.push({ bad, good: good || "[đã sửa]" });
    localStorage.setItem("tt_custom_rules", JSON.stringify(state.customRules));
    document.getElementById("customBadWord").value = "";
    document.getElementById("customGoodWord").value = "";
    renderCustomRules();
    scanPolicy();
  });

  document.getElementById("btnLoadInputDir").addEventListener("click", async () => {
    try {
      const res = await fetch("/api/input-files");
      const data = await res.json();
      inputFolderList.classList.remove("hidden");
      if (!data.files || data.files.length === 0) {
        inputFolderList.innerHTML = `<span class="muted-tag">Thư mục input đang trống</span>`;
        return;
      }
      inputFolderList.innerHTML = data.files
        .map((f) => `<span class="chip" data-file="${escapeHtml(f)}">${escapeHtml(f)}</span>`)
        .join("");
      inputFolderList.querySelectorAll("[data-file]").forEach((el) =>
        el.addEventListener("click", () => {
          const img = new Image();
          img.onload = () => {
            state.image = img;
            fileNameInput.value = el.dataset.file.replace(/\.[^.]+$/, "");
            render();
          };
          img.src = `/input-file/${encodeURIComponent(el.dataset.file)}`;
        })
      );
    } catch (_) {
      showToast("Lỗi đọc thư mục input");
    }
  });

  document.getElementById("btnSaveForm").addEventListener("click", () => {
    localStorage.setItem(
      "tt_saved_form",
      JSON.stringify({
        template: state.template,
        aspect: state.aspect,
        themeColor: state.themeColor,
        badgeText: state.badgeText,
        titleText: state.titleText,
        subText: state.subText,
        fontSize: state.fontSize,
        maskStyle: state.maskStyle,
      })
    );
    showToast("Đã lưu mẫu");
  });

  document.getElementById("btnDownload").addEventListener("click", () => {
    render(true);
    const url = canvas.toDataURL("image/png");
    render(false);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(fileNameInput.value || "tiktok_form").trim()}.png`;
    a.click();
  });

  document.getElementById("btnSaveServer").addEventListener("click", async () => {
    render(true);
    const imageData = canvas.toDataURL("image/png");
    render(false);
    try {
      const res = await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageData, filename: fileNameInput.value || "tiktok_form" }),
      });
      const data = await res.json();
      showToast(data.ok ? `Đã lưu: ${data.filename}` : `Lỗi: ${data.error}`);
    } catch (_) {
      showToast("Không kết nối được server");
    }
  });

  // ===== AUDIO / ADAM AI & GOOGLE TTS =====
  const ttsTextEl = document.getElementById("ttsText");
  const videoTargetSelect = document.getElementById("videoTargetSelect");
  const charCountEl = document.getElementById("charCount");
  const btnGenAudio = document.getElementById("btnGenAudio");
  const audioResultBox = document.getElementById("audioResultBox");
  const audioPlayer = document.getElementById("audioPlayer");
  const audioDownloadLink = document.getElementById("audioDownloadLink");
  const localSpeedEl = document.getElementById("localSpeed");
  const localSpeedValEl = document.getElementById("localSpeedVal");
  const localPitchEl = document.getElementById("localPitch");
  const localPitchValEl = document.getElementById("localPitchVal");
  const chkSaveHistory = document.getElementById("chkSaveHistory");
  const historyListEl = document.getElementById("historyList");
  const historyCountEl = document.getElementById("historyCount");
  const btnHistoryDownloadSel = document.getElementById("btnHistoryDownloadSel");
  const btnHistoryDownloadLabel = document.getElementById("btnHistoryDownloadLabel");
  const btnHistorySaveFolder = document.getElementById("btnHistorySaveFolder");
  const btnHistoryDeleteSel = document.getElementById("btnHistoryDeleteSel");
  const editingBanner = document.getElementById("editingBanner");
  const editingBannerLabel = document.getElementById("editingBannerLabel");
  const btnCancelEdit = document.getElementById("btnCancelEdit");

  let editingItemId = null;

  function setEditingItem(item) {
    if (!item) {
      editingItemId = null;
      editingBanner.classList.add("hidden");
      btnGenAudio.innerHTML = `<i data-lucide="play" class="w-4 h-4 fill-current"></i><span>Tạo giọng nói</span>`;
      if (window.lucide) lucide.createIcons();
      return;
    }
    editingItemId = item.id;
    // Switch back to text mode if currently in Split Frames view
    if (!framesView.classList.contains("hidden")) {
      framesView.classList.add("hidden");
      ttsTextEl.classList.remove("hidden");
      emotionTagBar.classList.remove("hidden");
      btnBackToText.classList.add("hidden");
      btnSplitFrames.classList.remove("hidden");
    }
    // Fill left & right panels
    ttsTextEl.value = item.fullText || item.preview || "";
    localStorage.setItem("tt_tts_text", ttsTextEl.value);
    charCountEl.textContent = `${ttsTextEl.value.length} ký tự`;

    state.voiceMode = item.voiceMode || "adam";
    document.querySelectorAll("#voiceModeSeg .seg-btn").forEach((x) =>
      x.classList.toggle("active", x.dataset.voiceMode === state.voiceMode)
    );

    const spd = Math.round((item.speed != null ? Number(item.speed) : 1.0) * 100);
    localSpeedEl.value = String(spd);
    localSpeedValEl.textContent = `${(spd / 100).toFixed(2)}x`;

    const pit = Math.round((item.pitch != null ? Number(item.pitch) : 0.0) * 10);
    localPitchEl.value = String(pit);
    const pv = pit / 10;
    localPitchValEl.textContent = `${pv > 0 ? "+" : ""}${pv.toFixed(1)}`;

    const targetVal = `${item.dateLabel || getSessionDateLabel()}|${item.videoGroup || "Video 1"}`;
    if ([...videoTargetSelect.options].some((o) => o.value === targetVal)) {
      videoTargetSelect.value = targetVal;
    }

    editingBannerLabel.textContent = `Đang sửa: ${item.displayName}`;
    editingBanner.classList.remove("hidden");
    btnGenAudio.innerHTML = `<i data-lucide="save" class="w-4 h-4"></i><span>Cập nhật frame</span>`;
    if (window.lucide) lucide.createIcons();
    ttsTextEl.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  btnCancelEdit.addEventListener("click", () => setEditingItem(null));

  function refreshVideoTargetOptions() {
    const prev = videoTargetSelect.value;
    const seen = new Set();
    const opts = [`<option value="">+ Thêm mới (tự đặt tên Video)</option>`];
    for (const it of historyItems) {
      const dLabel = it.dateLabel || getSessionDateLabel();
      const vGroup = it.videoGroup || "Video 1";
      const val = `${dLabel}|${vGroup}`;
      if (!seen.has(val)) {
        seen.add(val);
        opts.push(`<option value="${escapeHtml(val)}">${escapeHtml(dLabel)} — ${escapeHtml(vGroup)}</option>`);
      }
    }
    videoTargetSelect.innerHTML = opts.join("");
    if (prev && seen.has(prev)) videoTargetSelect.value = prev;
  }

  function getSelectedTargetVideo() {
    const val = videoTargetSelect.value;
    if (val && val.includes("|")) {
      const [dateLabel, videoGroup] = val.split("|");
      return { dateLabel, videoGroup };
    }
    return { dateLabel: getSessionDateLabel(), videoGroup: computeNextVideoGroup() };
  }

  let historyItems = [];
  const selectedHistoryIds = new Set();

  // ===== FRAME SPLITTER MODE =====
  const btnSplitFrames = document.getElementById("btnSplitFrames");
  const btnBackToText = document.getElementById("btnBackToText");
  const btnGenAllFrames = document.getElementById("btnGenAllFrames");
  const framesView = document.getElementById("framesView");
  const framesContainer = document.getElementById("framesContainer");
  const framesSummary = document.getElementById("framesSummary");
  const emotionTagBar = document.getElementById("emotionTagBar");

  let framesData = []; // [{ text, url, filename, status }]
  let activeVideoGroup = null;

  function getSessionDateLabel() {
    const now = new Date();
    if (now.getHours() >= 18) now.setDate(now.getDate() + 1);
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  function computeNextVideoGroup() {
    const todayLabel = getSessionDateLabel();
    const existing = new Set(
      historyItems
        .filter((it) => (it.dateLabel || "") === todayLabel)
        .map((it) => it.videoGroup || "")
    );
    let n = 1;
    while (existing.has(`Video ${n}`)) n++;
    return `Video ${n}`;
  }

  const EMOTION_VI_LABELS = {
    SHOUTING: "Hét lớn",
    YELLING: "Hét lớn",
    EXCITED: "Hào hứng",
    STORYTELLING: "Kể chuyện",
    CURIOUS: "Tò mò",
    SURPRISED: "Ngạc nhiên",
    HAPPY: "Vui vẻ",
    ENCOURAGING: "Khích lệ",
    FRIENDLY: "Thân thiện",
    CONFIDENT: "Tự tin",
    PLAYFUL: "Tinh nghịch",
    EMPHATIC: "Nhấn mạnh",
    ENERGETIC: "Năng lượng",
    URGENT: "Gấp gáp",
    SERIOUS: "Nghiêm túc",
    CALM: "Bình tĩnh",
    WARM: "Ấm áp",
    WHISPER: "Thì thầm",
    SOFT: "Nhẹ nhàng",
  };

  function extractEmotionTag(str) {
    const m = str.trim().match(/^\[([A-Za-z_]+)\]/);
    if (!m) return null;
    const key = m[1].toUpperCase();
    return EMOTION_VI_LABELS[key] || m[1];
  }

  function syncFramesBackToText() {
    if (framesData.length === 0) return;
    ttsTextEl.value = framesData.map((f) => f.text.trim()).filter(Boolean).join("\n\n");
    localStorage.setItem("tt_tts_text", ttsTextEl.value);
    charCountEl.textContent = `${ttsTextEl.value.length} ký tự`;
  }

  function renderFramesUI() {
    framesSummary.textContent = `${framesData.length} Frame`;
    framesContainer.innerHTML = framesData
      .map((f, idx) => {
        const tag = extractEmotionTag(f.text);
        const badge = tag
          ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-400/15 text-cyan-300 border border-cyan-400/25">${escapeHtml(tag)}</span>`
          : "";
        const audioControls = f.url
          ? `<button type="button" class="frame-play w-7 h-7 rounded-full bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-zinc-950 grid place-items-center transition-colors" data-idx="${idx}" title="Nghe Frame ${idx + 1}">
               <i data-lucide="volume-2" class="w-3.5 h-3.5"></i>
             </button>
             <a href="${escapeHtml(f.url)}" download="${escapeHtml(f.filename)}" class="text-[11px] font-semibold px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-zinc-950 transition-colors">MP3</a>`
          : "";
        const genLabel = f.status === "loading" ? "Đang tạo..." : "Tạo";
        return `
        <div class="rounded-xl bg-zinc-950/90 border border-white/[0.08] p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-[10.5px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-white/10 text-white">Frame ${idx + 1}</span>
              ${badge}
            </div>
            <div class="flex items-center gap-1.5">
              ${audioControls}
              <button type="button" class="frame-add-below p-1.5 rounded-lg text-zinc-400 hover:text-cyan-300 hover:bg-cyan-500/10" data-idx="${idx}" title="Chèn thêm Frame ngay bên dưới">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" class="frame-remove p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10" data-idx="${idx}" title="Xóa Frame này">
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" class="frame-gen btn-secondary py-1 px-2.5 text-[11px]" data-idx="${idx}" ${f.status === "loading" ? "disabled" : ""}>
                <i data-lucide="play" class="w-3 h-3 fill-current"></i>
                <span>${genLabel}</span>
              </button>
            </div>
          </div>
          <textarea class="frame-text field text-[13px] leading-relaxed p-2.5 resize-none" rows="2" data-idx="${idx}">${escapeHtml(f.text)}</textarea>
        </div>`;
      })
      .join("");

    if (window.lucide) lucide.createIcons();

    framesContainer.querySelectorAll(".frame-text").forEach((ta) => {
      ta.addEventListener("input", () => {
        const idx = Number(ta.dataset.idx);
        framesData[idx].text = ta.value;
        syncFramesBackToText();
      });
    });

    framesContainer.querySelectorAll(".frame-gen").forEach((btn) => {
      btn.addEventListener("click", () => generateSingleFrame(Number(btn.dataset.idx)));
    });

    framesContainer.querySelectorAll(".frame-add-below").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        framesData.splice(idx + 1, 0, { text: "", url: null, filename: null, status: "idle" });
        syncFramesBackToText();
        renderFramesUI();
        const nextTa = framesContainer.querySelector(`.frame-text[data-idx="${idx + 1}"]`);
        if (nextTa) nextTa.focus();
      });
    });

    framesContainer.querySelectorAll(".frame-remove").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        if (framesData.length <= 1) return;
        framesData.splice(idx, 1);
        syncFramesBackToText();
        renderFramesUI();
      });
    });

    framesContainer.querySelectorAll(".frame-play").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = framesData[Number(btn.dataset.idx)];
        if (!f || !f.url) return;
        audioPlayer.src = `${f.url}?t=${Date.now()}`;
        audioDownloadLink.href = f.url;
        audioDownloadLink.download = f.filename;
        audioResultBox.classList.remove("hidden");
        audioPlayer.play().catch(() => {});
      });
    });
  }

  function makeFrameFileName(idx, text) {
    // Strip leading emotion tags like [Excited], [SHOUTING] and clean punctuation
    const withoutTags = (text || "").replace(/^\s*(?:\[[A-Za-z_]+\]\s*)+/, "").trim();
    const words = withoutTags
      .split(/\s+/)
      .map((w) => w.replace(/^[.,!?;:"'()\[\]…–—-]+|[.,!?;:"'()\[\]…–—-]+$/g, ""))
      .filter(Boolean)
      .slice(0, 2);
    const shortPart = words.join(" ") || `frame_${idx + 1}`;
    return `${idx + 1}_${shortPart}`;
  }

  let activeVideoDateLabel = null;

  async function generateSingleFrame(idx) {
    const f = framesData[idx];
    if (!f || !f.text.trim()) return;
    if (!activeVideoGroup) {
      const target = getSelectedTargetVideo();
      activeVideoGroup = target.videoGroup;
      activeVideoDateLabel = target.dateLabel;
    }
    f.status = "loading";
    renderFramesUI();
    try {
      const fname = makeFrameFileName(idx, f.text);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voiceMode: state.voiceMode,
          text: f.text.trim(),
          filename: fname,
          videoGroup: activeVideoGroup,
          dateLabel: activeVideoDateLabel,
          speed: Number(localSpeedEl.value) / 100,
          pitch: Number(localPitchEl.value) / 10,
          saveHistory: chkSaveHistory.checked,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        f.status = "error";
        showToast(`Frame ${idx + 1} lỗi: ${data.error}`);
      } else {
        f.status = "done";
        f.url = data.url;
        f.filename = data.filename;
        audioPlayer.src = `${data.url}?t=${Date.now()}`;
        audioDownloadLink.href = data.url;
        audioDownloadLink.download = data.filename;
        audioResultBox.classList.remove("hidden");
        if (data.savedToHistory) await loadHistory();
      }
    } catch (_) {
      f.status = "error";
      showToast(`Lỗi kết nối khi tạo Frame ${idx + 1}`);
    }
    renderFramesUI();
  }

  btnSplitFrames.addEventListener("click", () => {
    const raw = ttsTextEl.value.trim();
    if (!raw) {
      showToast("Nhập kịch bản trước khi tách Frame");
      return;
    }
    const parts = raw
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const target = getSelectedTargetVideo();
    activeVideoGroup = target.videoGroup;
    activeVideoDateLabel = target.dateLabel;
    framesData = parts.map((text) => ({ text, url: null, filename: null, status: "idle" }));
    ttsTextEl.classList.add("hidden");
    emotionTagBar.classList.add("hidden");
    framesView.classList.remove("hidden");
    btnSplitFrames.classList.add("hidden");
    btnBackToText.classList.remove("hidden");
    renderFramesUI();
    showToast(`Đã tách ${framesData.length} Frame (${activeVideoGroup})`);
  });

  btnBackToText.addEventListener("click", () => {
    syncFramesBackToText();
    framesView.classList.add("hidden");
    ttsTextEl.classList.remove("hidden");
    emotionTagBar.classList.remove("hidden");
    btnBackToText.classList.add("hidden");
    btnSplitFrames.classList.remove("hidden");
  });

  btnGenAllFrames.addEventListener("click", async () => {
    if (framesData.length === 0) return;
    const target = getSelectedTargetVideo();
    activeVideoGroup = target.videoGroup;
    activeVideoDateLabel = target.dateLabel;
    btnGenAllFrames.disabled = true;
    for (let i = 0; i < framesData.length; i++) {
      btnGenAllFrames.textContent = `Đang tạo ${i + 1}/${framesData.length}...`;
      await generateSingleFrame(i);
    }
    btnGenAllFrames.disabled = false;
    btnGenAllFrames.innerHTML = `<i data-lucide="play" class="w-3.5 h-3.5 fill-current"></i><span>Tạo tất cả Frame</span>`;
    if (window.lucide) lucide.createIcons();
    showToast(`Hoàn tất ${framesData.length} Frame → ${activeVideoGroup}!`);
  });

  state.voiceMode = localStorage.getItem("tt_tts_voiceMode") || "adam";
  const savedHistPref = localStorage.getItem("tt_save_history");
  if (savedHistPref !== null) chkSaveHistory.checked = savedHistPref === "1";
  chkSaveHistory.addEventListener("change", () => {
    localStorage.setItem("tt_save_history", chkSaveHistory.checked ? "1" : "0");
  });

  function updateHistoryBulkBar() {
    const count = selectedHistoryIds.size;
    btnHistoryDownloadSel.classList.toggle("hidden", count === 0);
    btnHistorySaveFolder.classList.toggle("hidden", count === 0);
    btnHistoryDeleteSel.classList.toggle("hidden", count === 0);
    btnHistoryDownloadLabel.textContent = count > 1 ? `Tải ${count} file (ZIP)` : `Tải MP3 đã chọn`;
  }

  // Custom Confirm Delete Modal
  const confirmModal = document.getElementById("confirmModal");
  const confirmTitleEl = document.getElementById("confirmTitle");
  const confirmMsgEl = document.getElementById("confirmMsg");
  const btnConfirmCancel = document.getElementById("btnConfirmCancel");
  const btnConfirmOk = document.getElementById("btnConfirmOk");
  let confirmResolve = null;

  function askConfirm(title, message) {
    confirmTitleEl.textContent = title;
    confirmMsgEl.textContent = message;
    confirmModal.classList.remove("hidden");
    return new Promise((resolve) => {
      confirmResolve = resolve;
    });
  }

  function closeConfirm(result) {
    confirmModal.classList.add("hidden");
    if (confirmResolve) {
      const fn = confirmResolve;
      confirmResolve = null;
      fn(result);
    }
  }

  btnConfirmCancel.addEventListener("click", () => closeConfirm(false));
  btnConfirmOk.addEventListener("click", () => closeConfirm(true));
  confirmModal.addEventListener("click", (e) => {
    if (e.target === confirmModal) closeConfirm(false);
  });

  // Insert Frame into History Video Modal
  const insertFrameModal = document.getElementById("insertFrameModal");
  const insertModalTitle = document.getElementById("insertModalTitle");
  const insertModalSub = document.getElementById("insertModalSub");
  const insertFrameText = document.getElementById("insertFrameText");
  const btnInsertSubmit = document.getElementById("btnInsertSubmit");
  let insertTarget = null;

  function openInsertModal(afterId, videoName, afterName) {
    insertTarget = { afterId, videoName };
    insertModalTitle.textContent = `Chèn giọng vào ${videoName}`;
    insertModalSub.textContent = `Sẽ chèn ngay sau "${afterName}" và tự đánh lại số thứ tự.`;
    insertFrameText.value = "";
    insertFrameModal.classList.remove("hidden");
    setTimeout(() => insertFrameText.focus(), 50);
  }

  function closeInsertModal() {
    insertFrameModal.classList.add("hidden");
    insertTarget = null;
  }

  document.getElementById("btnInsertCancel").addEventListener("click", closeInsertModal);
  document.getElementById("btnInsertCancelX").addEventListener("click", closeInsertModal);
  insertFrameModal.addEventListener("click", (e) => {
    if (e.target === insertFrameModal) closeInsertModal();
  });

  document.querySelectorAll(".insert-emo").forEach((chip) => {
    chip.addEventListener("click", () => {
      const tag = chip.dataset.tag + " ";
      insertFrameText.value = tag + insertFrameText.value.replace(/^\s*(?:\[[A-Za-z_]+\]\s*)+/, "");
      insertFrameText.focus();
    });
  });

  btnInsertSubmit.addEventListener("click", async () => {
    if (!insertTarget) return;
    const text = insertFrameText.value.trim();
    if (!text) {
      showToast("Nhập nội dung cần chèn trước");
      return;
    }
    btnInsertSubmit.disabled = true;
    btnInsertSubmit.textContent = "Đang tạo...";
    try {
      const fname = makeFrameFileName(0, text);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voiceMode: state.voiceMode,
          text,
          filename: fname,
          videoGroup: insertTarget.videoName,
          insertAfterId: insertTarget.afterId,
          speed: Number(localSpeedEl.value) / 100,
          pitch: Number(localPitchEl.value) / 10,
          saveHistory: true,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(`Lỗi: ${data.error}`);
      } else {
        closeInsertModal();
        await loadHistory();
        audioPlayer.src = `${data.url}?t=${Date.now()}`;
        audioDownloadLink.href = data.url;
        audioDownloadLink.download = data.filename;
        audioResultBox.classList.remove("hidden");
        audioPlayer.play().catch(() => {});
        showToast(`Đã chèn: ${data.filename}`);
      }
    } catch (_) {
      showToast("Lỗi kết nối khi chèn frame");
    } finally {
      btnInsertSubmit.disabled = false;
      btnInsertSubmit.innerHTML = `<i data-lucide="plus" class="w-3.5 h-3.5"></i><span>Tạo &amp; Chèn</span>`;
      if (window.lucide) lucide.createIcons();
    }
  });

  const collapsedTreeKeys = new Set();

  function renderHistoryList() {
    historyCountEl.textContent = `(${historyItems.length})`;
    if (historyItems.length === 0) {
      historyListEl.innerHTML = `<div class="py-5 text-center text-xs text-zinc-500">Chưa có giọng đọc nào trong lịch sử.</div>`;
      selectedHistoryIds.clear();
      updateHistoryBulkBar();
      return;
    }

    // Group items: Level 1 = Date (dd/mm/yyyy), Level 2 = Video folder (Video 1, Video 2...), Level 3 = Frames
    const dateMap = new Map();
    for (const it of historyItems) {
      const dLabel = it.dateLabel || getSessionDateLabel();
      const vGroup = it.videoGroup || "Video 1";
      if (!dateMap.has(dLabel)) dateMap.set(dLabel, new Map());
      const vMap = dateMap.get(dLabel);
      if (!vMap.has(vGroup)) vMap.set(vGroup, []);
      vMap.get(vGroup).push(it);
    }

    let html = "";
    for (const [dateLabel, videoMap] of dateMap.entries()) {
      const dateKey = `d:${dateLabel}`;
      const dateCollapsed = collapsedTreeKeys.has(dateKey) ? "collapsed" : "";
      const allDateIds = [];
      for (const arr of videoMap.values()) arr.forEach((x) => allDateIds.push(x.id));
      const dateAllChecked = allDateIds.length > 0 && allDateIds.every((id) => selectedHistoryIds.has(id));

      let videosHtml = "";
      for (const [videoName, itemsInVideo] of videoMap.entries()) {
        const vidKey = `v:${dateLabel}|${videoName}`;
        const vidCollapsed = collapsedTreeKeys.has(vidKey) ? "collapsed" : "";
        const ordered = [...itemsInVideo].reverse();
        const vidIds = ordered.map((x) => x.id);
        const vidAllChecked = vidIds.length > 0 && vidIds.every((id) => selectedHistoryIds.has(id));

        const framesHtml = ordered
          .map((it, rowIdx) => {
            const checked = selectedHistoryIds.has(it.id) ? "checked" : "";
            const badge = it.voiceMode === "google" ? "Google" : "Adam";
            const editedBadge = it.edited
              ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 shrink-0">Đã sửa</span>`
              : "";
            const zebra = rowIdx % 2 === 0 ? "bg-white/[0.03]" : "bg-transparent";
            return `
            <div class="pl-3 pr-2 py-2 flex items-center gap-2.5 ${zebra} hover:bg-white/[0.06] rounded-lg transition-colors">
              <input type="checkbox" class="hist-chk w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer shrink-0" data-id="${escapeHtml(it.id)}" ${checked} />
              <button type="button" class="hist-play w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white grid place-items-center shrink-0" data-url="${escapeHtml(it.url)}" data-name="${escapeHtml(it.displayName)}" title="Nghe thử">
                <i data-lucide="play" class="w-3 h-3 fill-current"></i>
              </button>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-medium text-zinc-100 truncate">${escapeHtml(it.displayName)}</span>
                  <span class="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-400 shrink-0">${badge}</span>
                  ${editedBadge}
                </div>
                <p class="text-[11px] text-zinc-500 truncate">${escapeHtml(it.preview || "")}</p>
              </div>
              <button type="button" class="hist-edit p-1.5 rounded-lg text-zinc-400 hover:text-amber-300 hover:bg-amber-500/10 shrink-0" data-id="${escapeHtml(it.id)}" title="Chỉnh sửa frame này">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" class="hist-insert p-1.5 rounded-lg text-zinc-400 hover:text-cyan-300 hover:bg-cyan-500/10 shrink-0" data-id="${escapeHtml(it.id)}" data-video="${escapeHtml(videoName)}" data-name="${escapeHtml(it.displayName)}" title="Chèn thêm giọng đọc ngay sau dòng này">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              </button>
              <a href="${escapeHtml(it.url)}" download="${escapeHtml(it.displayName)}" class="inline-flex items-center gap-1 py-1 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-zinc-950 text-[11px] font-semibold transition-colors shrink-0">
                <i data-lucide="download" class="w-3 h-3"></i>
                <span>Tải MP3</span>
              </a>
              <button type="button" class="hist-del p-1 text-zinc-500 hover:text-rose-400 shrink-0" data-id="${escapeHtml(it.id)}" data-name="${escapeHtml(it.displayName)}" title="Xóa file">
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
              </button>
            </div>`;
          })
          .join("");

        videosHtml += `
        <div class="tree-node ${vidCollapsed} rounded-xl bg-zinc-950/70 border border-white/[0.07] overflow-hidden" data-tree-key="${escapeHtml(vidKey)}">
          <div class="tree-header px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-white/[0.03]">
            <div class="flex items-center gap-2.5 min-w-0">
              <i data-lucide="chevron-down" class="tree-chevron w-3.5 h-3.5 text-zinc-400 shrink-0"></i>
              <input type="checkbox" class="grp-chk w-4 h-4 rounded accent-emerald-500 cursor-pointer shrink-0" data-ids="${escapeHtml(vidIds.join(","))}" ${vidAllChecked ? "checked" : ""} />
              <i data-lucide="folder" class="w-4 h-4 text-cyan-400 shrink-0"></i>
              <span class="text-xs font-semibold text-white truncate">${escapeHtml(videoName)}</span>
              <span class="text-[11px] text-zinc-500 shrink-0">(${ordered.length} frame)</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" class="grp-dl text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20" data-ids="${escapeHtml(vidIds.join(","))}" data-name="${escapeHtml(videoName)}">
                <i data-lucide="download" class="w-3 h-3"></i>
                <span>Tải folder</span>
              </button>
              <button type="button" class="grp-del p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10" data-ids="${escapeHtml(vidIds.join(","))}" data-name="${escapeHtml(videoName)}" title="Xóa ${escapeHtml(videoName)}">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
          <div class="tree-body">
            <div class="tree-body-inner">
              <div class="ml-6 pl-3 mr-2 mb-2 border-l border-white/10 space-y-0.5">${framesHtml}</div>
            </div>
          </div>
        </div>`;
      }

      html += `
      <div class="tree-node ${dateCollapsed} rounded-xl bg-studio-bg/60 border border-white/[0.07] p-2.5" data-tree-key="${escapeHtml(dateKey)}">
        <div class="tree-header px-2 py-1.5 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-white/[0.02] rounded-lg">
          <div class="flex items-center gap-2.5">
            <i data-lucide="chevron-down" class="tree-chevron w-3.5 h-3.5 text-zinc-400"></i>
            <input type="checkbox" class="grp-chk w-4 h-4 rounded accent-emerald-500 cursor-pointer" data-ids="${escapeHtml(allDateIds.join(","))}" ${dateAllChecked ? "checked" : ""} />
            <i data-lucide="calendar" class="w-4 h-4 text-amber-400"></i>
            <span class="text-xs font-bold text-white">Ngày ${escapeHtml(dateLabel)}</span>
            <span class="text-[11px] text-zinc-500">(${videoMap.size} video • ${allDateIds.length} file)</span>
          </div>
        </div>
        <div class="tree-body">
          <div class="tree-body-inner">
            <div class="ml-5 pl-3 pt-2 border-l border-white/10 space-y-2">${videosHtml}</div>
          </div>
        </div>
      </div>`;
    }

    historyListEl.innerHTML = html;
    if (window.lucide) lucide.createIcons();

    // Smooth toggle expand/collapse on header click
    historyListEl.querySelectorAll(".tree-header").forEach((hdr) => {
      hdr.addEventListener("click", () => {
        const node = hdr.closest(".tree-node");
        if (!node) return;
        const key = node.dataset.treeKey;
        const isCollapsed = node.classList.toggle("collapsed");
        if (isCollapsed) collapsedTreeKeys.add(key);
        else collapsedTreeKeys.delete(key);
      });
    });

    historyListEl.querySelectorAll(".grp-chk").forEach((chk) => {
      chk.addEventListener("click", (e) => e.stopPropagation());
      chk.addEventListener("change", () => {
        const ids = (chk.dataset.ids || "").split(",").filter(Boolean);
        ids.forEach((id) => {
          if (chk.checked) selectedHistoryIds.add(id);
          else selectedHistoryIds.delete(id);
        });
        renderHistoryList();
      });
    });

    historyListEl.querySelectorAll(".grp-del").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const ids = (btn.dataset.ids || "").split(",").filter(Boolean);
        const name = btn.dataset.name || "Video";
        const ok = await askConfirm(
          `Xóa ${name}?`,
          `Toàn bộ ${ids.length} file âm thanh bên trong "${name}" sẽ bị xóa vĩnh viễn khỏi lịch sử.`
        );
        if (!ok) return;
        ids.forEach((id) => selectedHistoryIds.delete(id));
        const res = await fetch("/api/history/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        const data = await res.json();
        if (data.ok) {
          historyItems = data.items || [];
          renderHistoryList();
          showToast(`Đã xóa ${name}`);
        }
      });
    });

    historyListEl.querySelectorAll(".grp-dl").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const ids = (btn.dataset.ids || "").split(",").filter(Boolean);
        if (ids.length === 1) {
          const it = historyItems.find((x) => x.id === ids[0]);
          if (it) {
            const a = document.createElement("a");
            a.href = it.url;
            a.download = it.displayName;
            a.click();
          }
          return;
        }
        const res = await fetch("/api/history/download-zip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        if (!res.ok) return showToast("Lỗi tải folder");
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${(btn.dataset.name || "video").replace(/\s+/g, "_")}.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      });
    });

    historyListEl.querySelectorAll(".hist-chk").forEach((el) => {
      el.addEventListener("change", () => {
        if (el.checked) selectedHistoryIds.add(el.dataset.id);
        else selectedHistoryIds.delete(el.dataset.id);
        renderHistoryList();
      });
    });

    historyListEl.querySelectorAll(".hist-play").forEach((btn) => {
      btn.addEventListener("click", () => {
        audioPlayer.src = `${btn.dataset.url}?t=${Date.now()}`;
        audioDownloadLink.href = btn.dataset.url;
        audioDownloadLink.download = btn.dataset.name;
        audioResultBox.classList.remove("hidden");
        audioPlayer.play().catch(() => {});
      });
    });

    historyListEl.querySelectorAll(".hist-edit").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = historyItems.find((x) => x.id === btn.dataset.id);
        if (item) setEditingItem(item);
      });
    });

    historyListEl.querySelectorAll(".hist-insert").forEach((btn) => {
      btn.addEventListener("click", () => {
        openInsertModal(btn.dataset.id, btn.dataset.video, btn.dataset.name);
      });
    });

    historyListEl.querySelectorAll(".hist-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const name = btn.dataset.name || "file này";
        const ok = await askConfirm("Xóa file âm thanh?", `Bạn có chắc chắn muốn xóa "${name}" khỏi lịch sử?`);
        if (!ok) return;
        selectedHistoryIds.delete(id);
        const res = await fetch("/api/history/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [id] }),
        });
        const data = await res.json();
        if (data.ok) {
          historyItems = data.items || [];
          renderHistoryList();
        }
      });
    });

    updateHistoryBulkBar();
  }

  async function loadHistory() {
    try {
      const res = await fetch("/api/history");
      const data = await res.json();
      historyItems = data.items || [];
      refreshVideoTargetOptions();
      renderHistoryList();
    } catch (_) {}
  }

  btnHistoryDeleteSel.addEventListener("click", async () => {
    const ids = Array.from(selectedHistoryIds);
    if (!ids.length) return;
    const ok = await askConfirm(
      `Xóa ${ids.length} file đã chọn?`,
      `Toàn bộ ${ids.length} file âm thanh đang tích chọn sẽ bị xóa khỏi lịch sử.`
    );
    if (!ok) return;
    const res = await fetch("/api/history/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    const data = await res.json();
    if (data.ok) {
      selectedHistoryIds.clear();
      historyItems = data.items || [];
      renderHistoryList();
      showToast(`Đã xóa ${ids.length} mục lịch sử`);
    }
  });

  btnHistorySaveFolder.addEventListener("click", async () => {
    const ids = Array.from(selectedHistoryIds);
    if (!ids.length) return;
    const res = await fetch("/api/history/save-to-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    const data = await res.json();
    if (data.ok) {
      showToast(`Đã lưu ${data.files.length} file vào fileSave/${data.folder}`);
    } else {
      showToast(`Lỗi: ${data.error}`);
    }
  });

  btnHistoryDownloadSel.addEventListener("click", async () => {
    const ids = Array.from(selectedHistoryIds);
    if (!ids.length) return;
    if (ids.length === 1) {
      const it = historyItems.find((x) => x.id === ids[0]);
      if (it) {
        const a = document.createElement("a");
        a.href = it.url;
        a.download = it.displayName;
        a.click();
      }
      return;
    }
    try {
      const res = await fetch("/api/history/download-zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) {
        showToast("Lỗi nén file tải xuống");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audio_${ids.length}_files.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (_) {
      showToast("Không tải được file ZIP");
    }
  });

  // Restore persisted inputs from localStorage
  function restoreDraftInputs() {
    const savedText = localStorage.getItem("tt_tts_text");
    if (savedText !== null) ttsTextEl.value = savedText;
    const savedSpeed = localStorage.getItem("tt_tts_speed");
    if (savedSpeed !== null) localSpeedEl.value = savedSpeed;
    const savedPitch = localStorage.getItem("tt_tts_pitch");
    if (savedPitch !== null) localPitchEl.value = savedPitch;

    const savedBadge = localStorage.getItem("tt_img_badge");
    if (savedBadge !== null) { state.badgeText = savedBadge; badgeTextEl.value = savedBadge; }
    const savedTitle = localStorage.getItem("tt_img_title");
    if (savedTitle !== null) { state.titleText = savedTitle; titleTextEl.value = savedTitle; }
    const savedSub = localStorage.getItem("tt_img_sub");
    if (savedSub !== null) { state.subText = savedSub; subTextEl.value = savedSub; }
    const savedImgFile = localStorage.getItem("tt_img_filename");
    if (savedImgFile !== null) fileNameInput.value = savedImgFile;

    charCountEl.textContent = `${ttsTextEl.value.length} ký tự`;
    localSpeedValEl.textContent = `${(Number(localSpeedEl.value) / 100).toFixed(2)}x`;
    const pv = Number(localPitchEl.value) / 10;
    localPitchValEl.textContent = `${pv > 0 ? "+" : ""}${pv.toFixed(1)}`;
    document.querySelectorAll("#voiceModeSeg .seg-btn").forEach((x) =>
      x.classList.toggle("active", x.dataset.voiceMode === state.voiceMode)
    );
  }

  ttsTextEl.addEventListener("input", () => {
    localStorage.setItem("tt_tts_text", ttsTextEl.value);
    charCountEl.textContent = `${ttsTextEl.value.length} ký tự`;
  });

  // Insert emotion tag at cursor
  document.querySelectorAll(".emo-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const tag = chip.dataset.tag + " ";
      const start = ttsTextEl.selectionStart ?? ttsTextEl.value.length;
      const end = ttsTextEl.selectionEnd ?? ttsTextEl.value.length;
      const before = ttsTextEl.value.slice(0, start);
      const after = ttsTextEl.value.slice(end);
      const prefix = before && !before.endsWith("\n") && !before.endsWith(" ") ? "\n" : "";
      ttsTextEl.value = before + prefix + tag + after;
      const pos = (before + prefix + tag).length;
      ttsTextEl.focus();
      ttsTextEl.setSelectionRange(pos, pos);
      ttsTextEl.dispatchEvent(new Event("input"));
    });
  });

  document.querySelectorAll("#voiceModeSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#voiceModeSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.voiceMode = b.dataset.voiceMode;
      localStorage.setItem("tt_tts_voiceMode", state.voiceMode);
    })
  );

  localSpeedEl.addEventListener("input", () => {
    localStorage.setItem("tt_tts_speed", localSpeedEl.value);
    localSpeedValEl.textContent = `${(Number(localSpeedEl.value) / 100).toFixed(2)}x`;
  });

  localPitchEl.addEventListener("input", () => {
    localStorage.setItem("tt_tts_pitch", localPitchEl.value);
    const v = Number(localPitchEl.value) / 10;
    localPitchValEl.textContent = `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
  });

  // Prominent - / + stepper buttons
  document.querySelectorAll(".step-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.stepTarget);
      if (!target) return;
      const step = Number(btn.dataset.step);
      const min = Number(target.min);
      const max = Number(target.max);
      const next = Math.max(min, Math.min(max, Number(target.value) + step));
      target.value = String(next);
      target.dispatchEvent(new Event("input"));
    });
  });

  btnGenAudio.addEventListener("click", async () => {
    const text = ttsTextEl.value.trim();
    if (!text) {
      showToast("Nhập nội dung cần đọc trước");
      return;
    }
    btnGenAudio.disabled = true;
    btnGenAudio.textContent = editingItemId ? "Đang cập nhật..." : "Đang tạo...";
    try {
      const target = getSelectedTargetVideo();
      const fname = makeFrameFileName(0, text);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voiceMode: state.voiceMode,
          text,
          filename: fname,
          videoGroup: target.videoGroup,
          dateLabel: target.dateLabel,
          editId: editingItemId || "",
          speed: Number(localSpeedEl.value) / 100,
          pitch: Number(localPitchEl.value) / 10,
          saveHistory: chkSaveHistory.checked,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(`Lỗi: ${data.error}`);
      } else {
        audioPlayer.src = `${data.url}?t=${Date.now()}`;
        audioDownloadLink.href = data.url;
        audioDownloadLink.download = data.filename;
        audioResultBox.classList.remove("hidden");
        audioPlayer.play().catch(() => {});
        if (data.edited) {
          setEditingItem(null);
          await loadHistory();
          showToast(`Đã cập nhật & ghi đè: ${data.filename}`);
        } else if (data.savedToHistory) {
          await loadHistory();
          showToast(`Đã tạo & lưu vào ${target.videoGroup}: ${data.filename}`);
        } else {
          showToast(`Đã tạo bản nghe thử: ${data.filename}`);
        }
      }
    } catch (_) {
      showToast("Không kết nối được server TTS");
    } finally {
      btnGenAudio.disabled = false;
      if (editingItemId) {
        btnGenAudio.innerHTML = `<i data-lucide="save" class="w-4 h-4"></i><span>Cập nhật frame</span>`;
      } else {
        btnGenAudio.innerHTML = `<i data-lucide="play" class="w-4 h-4 fill-current"></i><span>Tạo giọng nói</span>`;
      }
      if (window.lucide) lucide.createIcons();
    }
  });

  // ===== PAYOS QR & VA GENERATOR =====
  const BANK_BINS = {
    "970422": "MB Bank",
    "970415": "VietinBank",
    "970418": "BIDV",
    "970436": "Vietcombank",
    "970407": "Techcombank",
    "970416": "ACB",
    "970432": "VPBank",
    "970423": "TPBank",
    "970403": "Sacombank",
    "970452": "KienlongBank",
    "970448": "OCB",
    "970426": "MSB",
    "970441": "VIB",
    "970405": "Agribank",
  };

  const qrAmountEl = document.getElementById("qrAmount");
  const qrDescEl = document.getElementById("qrDesc");
  const payosClientIdEl = document.getElementById("payosClientId");
  const payosApiKeyEl = document.getElementById("payosApiKey");
  const payosChecksumKeyEl = document.getElementById("payosChecksumKey");
  const payosKeyStateEl = document.getElementById("payosKeyState");
  const payosKeyDetails = document.getElementById("payosKeyDetails");
  const btnCreateQr = document.getElementById("btnCreateQr");
  const qrEmptyState = document.getElementById("qrEmptyState");
  const qrResultPanel = document.getElementById("qrResultPanel");
  const qrImageEl = document.getElementById("qrImage");
  const qrOrderCodeEl = document.getElementById("qrOrderCode");
  const qrStatusPill = document.getElementById("qrStatusPill");
  const qrBankNameEl = document.getElementById("qrBankName");
  const qrAccountNumEl = document.getElementById("qrAccountNum");
  const qrAccountNameEl = document.getElementById("qrAccountName");
  const qrAmountDisplayEl = document.getElementById("qrAmountDisplay");

  let lastQrData = null;
  let serverPayosReady = false;

  function updatePayosKeyState() {
    const localOk = payosClientIdEl.value.trim() && payosApiKeyEl.value.trim() && payosChecksumKeyEl.value.trim();
    const ok = Boolean(localOk || serverPayosReady);
    payosKeyStateEl.textContent = ok ? "Đã cấu hình" : "Chưa nhập";
    payosKeyStateEl.className = ok ? "text-[11px] text-emerald-400" : "text-[11px] text-amber-400";
    if (!ok) payosKeyDetails.open = true;
    else payosKeyDetails.open = false;
  }

  async function initPayosInputs() {
    payosClientIdEl.value = localStorage.getItem("tt_payos_cid") || "";
    payosApiKeyEl.value = localStorage.getItem("tt_payos_key") || "";
    payosChecksumKeyEl.value = localStorage.getItem("tt_payos_chk") || "";
    const savedAmt = localStorage.getItem("tt_qr_amt");
    if (savedAmt) qrAmountEl.value = savedAmt;
    const savedDesc = localStorage.getItem("tt_qr_desc");
    if (savedDesc !== null) qrDescEl.value = savedDesc;
    try {
      const r = await fetch("/api/payos/config-status");
      const d = await r.json();
      serverPayosReady = Boolean(d.configured);
    } catch (_) {}
    updatePayosKeyState();
  }

  [
    [payosClientIdEl, "tt_payos_cid"],
    [payosApiKeyEl, "tt_payos_key"],
    [payosChecksumKeyEl, "tt_payos_chk"],
    [qrAmountEl, "tt_qr_amt"],
    [qrDescEl, "tt_qr_desc"],
  ].forEach(([el, key]) => {
    el.addEventListener("input", () => {
      localStorage.setItem(key, el.value);
      updatePayosKeyState();
    });
  });

  document.querySelectorAll(".qr-amt").forEach((b) =>
    b.addEventListener("click", () => {
      qrAmountEl.value = b.dataset.amt;
      localStorage.setItem("tt_qr_amt", qrAmountEl.value);
    })
  );

  function setQrStatusUI(status) {
    if (status === "PAID") {
      qrStatusPill.textContent = "Đã thanh toán ✅";
      qrStatusPill.className = "dot-pill ok";
    } else if (status === "CANCELLED") {
      qrStatusPill.textContent = "Đã hủy";
      qrStatusPill.className = "dot-pill warn";
    } else {
      qrStatusPill.textContent = "Đang chờ thanh toán";
      qrStatusPill.className = "dot-pill warn";
    }
  }

  btnCreateQr.addEventListener("click", async () => {
    const clientId = payosClientIdEl.value.trim();
    const apiKey = payosApiKeyEl.value.trim();
    const checksumKey = payosChecksumKeyEl.value.trim();
    if (!serverPayosReady && (!clientId || !apiKey || !checksumKey)) {
      payosKeyDetails.open = true;
      showToast("Nhập đủ Client ID, API Key, Checksum Key của PayOS trước");
      return;
    }
    const amount = Number(qrAmountEl.value || 0);
    if (amount < 2000) {
      showToast("Số tiền tối thiểu là 2.000đ");
      return;
    }
    btnCreateQr.disabled = true;
    btnCreateQr.textContent = "Đang tạo QR...";
    try {
      const res = await fetch("/api/payos/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          apiKey,
          checksumKey,
          amount,
          description: qrDescEl.value.trim() || "Thanh toan",
        }),
      });
      const out = await res.json();
      if (!out.ok) {
        showToast(`Lỗi: ${out.error}`);
        return;
      }
      const d = out.data;
      lastQrData = d;
      qrEmptyState.classList.add("hidden");
      qrResultPanel.classList.remove("hidden");
      qrOrderCodeEl.textContent = String(d.orderCode || "—");
      qrBankNameEl.textContent = BANK_BINS[d.bin] ? `${BANK_BINS[d.bin]} (${d.bin})` : d.bin || "—";
      qrAccountNumEl.textContent = d.accountNumber || "—";
      qrAccountNameEl.textContent = d.accountName || "—";
      qrAmountDisplayEl.textContent = `${Number(d.amount || amount).toLocaleString("vi-VN")} đ`;
      setQrStatusUI(d.status || "PENDING");

      if (d.qrImage) {
        qrImageEl.src = d.qrImage;
      }
      showToast("Đã tạo mã QR & tài khoản VA!");
    } catch (_) {
      showToast("Lỗi kết nối PayOS");
    } finally {
      btnCreateQr.disabled = false;
      btnCreateQr.innerHTML = `<i data-lucide="qr-code" class="w-4 h-4"></i><span>Tạo mã QR &amp; VA</span>`;
      if (window.lucide) lucide.createIcons();
    }
  });

  document.getElementById("btnCopyVa").addEventListener("click", () => {
    if (!lastQrData || !lastQrData.accountNumber) return;
    navigator.clipboard.writeText(lastQrData.accountNumber).then(() => showToast(`Đã copy STK VA: ${lastQrData.accountNumber}`));
  });

  document.getElementById("btnCheckQrStatus").addEventListener("click", async () => {
    if (!lastQrData || !lastQrData.orderCode) return;
    try {
      const res = await fetch("/api/payos/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: payosClientIdEl.value.trim(),
          apiKey: payosApiKeyEl.value.trim(),
          orderCode: lastQrData.orderCode,
        }),
      });
      const out = await res.json();
      if (out.ok && out.data) {
        setQrStatusUI(out.data.status);
        showToast(out.data.status === "PAID" ? "✅ Khách đã thanh toán!" : `Trạng thái: ${out.data.status}`);
      } else {
        showToast(`Lỗi: ${out.error || "Không kiểm tra được"}`);
      }
    } catch (_) {
      showToast("Lỗi kiểm tra trạng thái");
    }
  });

  document.getElementById("btnDownloadQr").addEventListener("click", () => {
    if (!lastQrData || !lastQrData.qrImage) return;
    const a = document.createElement("a");
    a.href = lastQrData.qrImage;
    a.download = `QR_${lastQrData.orderCode || "payos"}.png`;
    a.click();
  });

  // ===== AI SINGING / TEXT-TO-SONG & COVER (ACE-STEP + DEMUCS + SEED-VC) =====
  const singText2SongPanel = document.getElementById("singText2SongPanel");
  const singCoverPanel = document.getElementById("singCoverPanel");
  const songLyricsEl = document.getElementById("songLyrics");
  const songStylePromptEl = document.getElementById("songStylePrompt");
  const btnGenSongFromText = document.getElementById("btnGenSongFromText");
  const t2sResultBox = document.getElementById("t2sResultBox");
  const t2sPlayer = document.getElementById("t2sPlayer");
  const t2sDownload = document.getElementById("t2sDownload");
  const t2sRefAudioInput = document.getElementById("t2sRefAudioInput");
  const t2sRefAudioLabel = document.getElementById("t2sRefAudioLabel");
  const btnClearT2sRef = document.getElementById("btnClearT2sRef");
  const t2sRefStrengthRow = document.getElementById("t2sRefStrengthRow");
  const t2sRefStrengthEl = document.getElementById("t2sRefStrength");
  const t2sRefStrengthValEl = document.getElementById("t2sRefStrengthVal");
  const songDurationBox = document.getElementById("songDurationBox");
  const songStyleBox = document.getElementById("songStyleBox");
  const songAutoDurNote = document.getElementById("songAutoDurNote");
  const chkSingSaveHistory = document.getElementById("chkSingSaveHistory");
  const singHistoryListEl = document.getElementById("singHistoryList");
  const singHistoryCountEl = document.getElementById("singHistoryCount");
  const btnSingHistDeleteSel = document.getElementById("btnSingHistDeleteSel");
  const btnSingHistSaveFolder = document.getElementById("btnSingHistSaveFolder");
  const btnSingHistDownloadSel = document.getElementById("btnSingHistDownloadSel");
  const btnSingHistDownloadLabel = document.getElementById("btnSingHistDownloadLabel");

  let songDurationSec = 30;
  let songVoiceMode = "adam";
  let t2sRefAudioFile = null;
  let singHistoryItems = [];
  const selectedSingIds = new Set();
  const collapsedSingDates = new Set();

  t2sRefAudioInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      t2sRefAudioFile = e.target.files[0];
      t2sRefAudioLabel.textContent = t2sRefAudioFile.name;
      btnClearT2sRef.classList.remove("hidden");
      t2sRefStrengthRow.classList.remove("hidden");
      songDurationBox.classList.add("hidden");
      if (songStyleBox) songStyleBox.classList.add("hidden");
      songAutoDurNote.classList.remove("hidden");
      // Default to AI gốc when using a reference song so melody & lyrics stay cleanest
      songVoiceMode = "original";
      document.querySelectorAll("#songVoiceSeg .seg-btn").forEach((x) =>
        x.classList.toggle("active", x.dataset.songVoice === "original")
      );
    }
  });

  btnClearT2sRef.addEventListener("click", () => {
    t2sRefAudioFile = null;
    t2sRefAudioInput.value = "";
    t2sRefAudioLabel.textContent = "Chọn MP3 / MP4 nhạc gốc (tùy chọn)";
    btnClearT2sRef.classList.add("hidden");
    t2sRefStrengthRow.classList.add("hidden");
    songDurationBox.classList.remove("hidden");
    if (songStyleBox) songStyleBox.classList.remove("hidden");
    songAutoDurNote.classList.add("hidden");
  });

  document.querySelectorAll("#songVoiceSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#songVoiceSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      songVoiceMode = b.dataset.songVoice;
    })
  );

  function updateSingBulkBar() {
    const c = selectedSingIds.size;
    btnSingHistDeleteSel.classList.toggle("hidden", c === 0);
    btnSingHistSaveFolder.classList.toggle("hidden", c === 0);
    btnSingHistDownloadSel.classList.toggle("hidden", c === 0);
    btnSingHistDownloadLabel.textContent = c > 1 ? `Tải ${c} bài (ZIP)` : `Tải MP3 đã chọn`;
  }

  function renderSingHistory() {
    singHistoryCountEl.textContent = `(${singHistoryItems.length})`;
    if (singHistoryItems.length === 0) {
      singHistoryListEl.innerHTML = `<div class="py-5 text-center text-xs text-zinc-500">Chưa có bài hát nào trong lịch sử.</div>`;
      selectedSingIds.clear();
      updateSingBulkBar();
      return;
    }

    const byDate = new Map();
    for (const it of singHistoryItems) {
      const d = it.dateLabel || getSessionDateLabel();
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d).push(it);
    }

    let html = "";
    for (const [dLabel, arr] of byDate.entries()) {
      const key = `sd:${dLabel}`;
      const collapsed = collapsedSingDates.has(key) ? "collapsed" : "";
      const ids = arr.map((x) => x.id);
      const allChecked = ids.length > 0 && ids.every((id) => selectedSingIds.has(id));

      const rows = arr
        .map((it, idx) => {
          const chk = selectedSingIds.has(it.id) ? "checked" : "";
          const zebra = idx % 2 === 0 ? "bg-white/[0.03]" : "bg-transparent";
          return `
          <div class="pl-3 pr-2 py-2 flex items-center gap-2.5 ${zebra} hover:bg-white/[0.06] rounded-lg transition-colors">
            <input type="checkbox" class="sing-chk w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer shrink-0" data-id="${escapeHtml(it.id)}" ${chk} />
            <button type="button" class="sing-play w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white grid place-items-center shrink-0" data-url="${escapeHtml(it.url)}" data-name="${escapeHtml(it.displayName)}" title="Nghe thử">
              <i data-lucide="play" class="w-3 h-3 fill-current"></i>
            </button>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="text-xs font-medium text-zinc-100 truncate">${escapeHtml(it.displayName)}</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-400 shrink-0">${escapeHtml(it.voiceLabel || "AI")}</span>
              </div>
              <p class="text-[11px] text-zinc-500 truncate">${escapeHtml(it.preview || "")}</p>
            </div>
            <a href="${escapeHtml(it.url)}" download="${escapeHtml(it.displayName)}" class="inline-flex items-center gap-1 py-1 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-zinc-950 text-[11px] font-semibold transition-colors shrink-0">
              <i data-lucide="download" class="w-3 h-3"></i>
              <span>Tải MP3</span>
            </a>
            <button type="button" class="sing-del p-1 text-zinc-500 hover:text-rose-400 shrink-0" data-id="${escapeHtml(it.id)}" data-name="${escapeHtml(it.displayName)}" title="Xóa bài">
              <i data-lucide="x" class="w-3.5 h-3.5"></i>
            </button>
          </div>`;
        })
        .join("");

      html += `
      <div class="tree-node ${collapsed} rounded-xl bg-studio-bg/60 border border-white/[0.07] p-2.5" data-sing-key="${escapeHtml(key)}">
        <div class="tree-header sing-tree-hdr px-2 py-1.5 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-white/[0.02] rounded-lg">
          <div class="flex items-center gap-2.5">
            <i data-lucide="chevron-down" class="tree-chevron w-3.5 h-3.5 text-zinc-400"></i>
            <input type="checkbox" class="sing-grp-chk w-4 h-4 rounded accent-emerald-500 cursor-pointer" data-ids="${escapeHtml(ids.join(","))}" ${allChecked ? "checked" : ""} />
            <i data-lucide="calendar" class="w-4 h-4 text-amber-400"></i>
            <span class="text-xs font-bold text-white">Ngày ${escapeHtml(dLabel)}</span>
            <span class="text-[11px] text-zinc-500">(${arr.length} bài)</span>
          </div>
        </div>
        <div class="tree-body">
          <div class="tree-body-inner">
            <div class="ml-5 pl-3 pt-1.5 border-l border-white/10 space-y-0.5">${rows}</div>
          </div>
        </div>
      </div>`;
    }

    singHistoryListEl.innerHTML = html;
    if (window.lucide) lucide.createIcons();

    singHistoryListEl.querySelectorAll(".sing-tree-hdr").forEach((hdr) => {
      hdr.addEventListener("click", () => {
        const node = hdr.closest(".tree-node");
        if (!node) return;
        const k = node.dataset.singKey;
        if (node.classList.toggle("collapsed")) collapsedSingDates.add(k);
        else collapsedSingDates.delete(k);
      });
    });

    singHistoryListEl.querySelectorAll(".sing-grp-chk").forEach((chk) => {
      chk.addEventListener("click", (e) => e.stopPropagation());
      chk.addEventListener("change", () => {
        (chk.dataset.ids || "").split(",").filter(Boolean).forEach((id) => {
          if (chk.checked) selectedSingIds.add(id);
          else selectedSingIds.delete(id);
        });
        renderSingHistory();
      });
    });

    singHistoryListEl.querySelectorAll(".sing-chk").forEach((chk) => {
      chk.addEventListener("change", () => {
        if (chk.checked) selectedSingIds.add(chk.dataset.id);
        else selectedSingIds.delete(chk.dataset.id);
        renderSingHistory();
      });
    });

    singHistoryListEl.querySelectorAll(".sing-play").forEach((btn) => {
      btn.addEventListener("click", () => {
        t2sPlayer.src = `${btn.dataset.url}?t=${Date.now()}`;
        t2sDownload.href = btn.dataset.url;
        t2sDownload.download = btn.dataset.name;
        t2sResultBox.classList.remove("hidden");
        t2sPlayer.play().catch(() => {});
      });
    });

    singHistoryListEl.querySelectorAll(".sing-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ok = await askConfirm("Xóa bài hát?", `Bạn có chắc chắn muốn xóa "${btn.dataset.name}" khỏi lịch sử?`);
        if (!ok) return;
        selectedSingIds.delete(btn.dataset.id);
        const res = await fetch("/api/sing/history/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [btn.dataset.id] }),
        });
        const d = await res.json();
        if (d.ok) {
          singHistoryItems = d.items || [];
          renderSingHistory();
        }
      });
    });

    updateSingBulkBar();
  }

  async function loadSingHistory() {
    try {
      const res = await fetch("/api/sing/history");
      const d = await res.json();
      singHistoryItems = d.items || [];
      renderSingHistory();
    } catch (_) {}
  }

  btnSingHistDeleteSel.addEventListener("click", async () => {
    const ids = Array.from(selectedSingIds);
    if (!ids.length) return;
    const ok = await askConfirm(`Xóa ${ids.length} bài hát?`, `Toàn bộ ${ids.length} bài hát đã chọn sẽ bị xóa khỏi lịch sử.`);
    if (!ok) return;
    const res = await fetch("/api/sing/history/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    const d = await res.json();
    if (d.ok) {
      selectedSingIds.clear();
      singHistoryItems = d.items || [];
      renderSingHistory();
    }
  });

  btnSingHistSaveFolder.addEventListener("click", async () => {
    const ids = Array.from(selectedSingIds);
    if (!ids.length) return;
    const res = await fetch("/api/sing/history/save-to-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    const d = await res.json();
    if (d.ok) showToast(`Đã lưu ${d.files.length} bài vào fileSave/${d.folder}`);
    else showToast(`Lỗi: ${d.error}`);
  });

  btnSingHistDownloadSel.addEventListener("click", async () => {
    const ids = Array.from(selectedSingIds);
    if (!ids.length) return;
    if (ids.length === 1) {
      const it = singHistoryItems.find((x) => x.id === ids[0]);
      if (it) {
        const a = document.createElement("a");
        a.href = it.url;
        a.download = it.displayName;
        a.click();
      }
      return;
    }
    const res = await fetch("/api/sing/history/download-zip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    if (!res.ok) return showToast("Lỗi nén ZIP");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `songs_${ids.length}_files.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });

  t2sRefStrengthEl.addEventListener("input", () => {
    t2sRefStrengthValEl.textContent = `${t2sRefStrengthEl.value}%`;
  });

  // Restore saved lyrics
  const savedLyrics = localStorage.getItem("tt_song_lyrics");
  if (savedLyrics !== null) songLyricsEl.value = savedLyrics;
  songLyricsEl.addEventListener("input", () => localStorage.setItem("tt_song_lyrics", songLyricsEl.value));
  const t2sSrcLyricsEl = document.getElementById("t2sSrcLyrics");
  if (t2sSrcLyricsEl) {
    const savedSrcLyrics = localStorage.getItem("tt_song_src_lyrics");
    if (savedSrcLyrics !== null) t2sSrcLyricsEl.value = savedSrcLyrics;
    t2sSrcLyricsEl.addEventListener("input", () => localStorage.setItem("tt_song_src_lyrics", t2sSrcLyricsEl.value));
  }

  document.querySelectorAll("#singModeSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#singModeSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      const isT2S = b.dataset.singMode === "text2song";
      singText2SongPanel.classList.toggle("hidden", !isT2S);
      singCoverPanel.classList.toggle("hidden", isT2S);
    })
  );

  document.querySelectorAll(".song-tag").forEach((b) =>
    b.addEventListener("click", () => {
      const tag = b.dataset.tag + "\n";
      const pos = songLyricsEl.selectionStart ?? songLyricsEl.value.length;
      const before = songLyricsEl.value.slice(0, pos);
      const after = songLyricsEl.value.slice(pos);
      const pre = before && !before.endsWith("\n") ? "\n\n" : "";
      songLyricsEl.value = before + pre + tag + after;
      songLyricsEl.focus();
      songLyricsEl.dispatchEvent(new Event("input"));
    })
  );

  document.querySelectorAll(".style-preset").forEach((b) =>
    b.addEventListener("click", () => {
      songStylePromptEl.value = b.dataset.style;
    })
  );

  document.querySelectorAll("#songDurationSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#songDurationSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      songDurationSec = Number(b.dataset.dur || 30);
    })
  );

  btnGenSongFromText.addEventListener("click", async () => {
    const lyrics = songLyricsEl.value.trim();
    if (!lyrics) {
      showToast("Nhập lời bài hát trước");
      return;
    }
    btnGenSongFromText.disabled = true;
    btnGenSongFromText.textContent =
      songVoiceMode === "original"
        ? "Đang sáng tác bài hát (GPU)..."
        : `Đang tạo & đổi giọng ${songVoiceMode === "google" ? "Chị Google" : "Adam"}...`;
    try {
      const body = {
        lyrics,
        stylePrompt: songStylePromptEl.value.trim(),
        duration: songDurationSec,
        voiceMode: songVoiceMode,
        saveHistory: chkSingSaveHistory.checked,
        refStrength: Number(t2sRefStrengthEl.value) / 100,
        outputName: document.getElementById("t2sOutputName").value.trim() || "bai_hat_ai",
      };
      if (t2sRefAudioFile) {
        body.refAudioData = await readFileAsDataUrl(t2sRefAudioFile);
        body.refAudioName = t2sRefAudioFile.name;
        body.srcLyrics = (t2sSrcLyricsEl?.value || "").trim();
      }
      const res = await fetch("/api/sing/text-to-song", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(`Lỗi: ${data.error}`);
      } else {
        t2sPlayer.src = `${data.url}?t=${Date.now()}`;
        t2sDownload.href = data.url;
        t2sDownload.download = data.filename;
        t2sResultBox.classList.remove("hidden");
        t2sPlayer.play().catch(() => {});
        if (data.savedToHistory) await loadSingHistory();
        showToast(`Đã tạo bài hát: ${data.filename}`);
      }
    } catch (_) {
      showToast("Lỗi kết nối server tạo bài hát");
    } finally {
      btnGenSongFromText.disabled = false;
      btnGenSongFromText.innerHTML = `<i data-lucide="sparkles" class="w-4 h-4"></i><span>Tạo bài hát (RTX GPU)</span>`;
      if (window.lucide) lucide.createIcons();
    }
  });

  const singSongInput = document.getElementById("singSongInput");
  const singSongLabel = document.getElementById("singSongLabel");
  const btnSeparateSong = document.getElementById("btnSeparateSong");
  const singStemsBox = document.getElementById("singStemsBox");
  const singBeatPlayer = document.getElementById("singBeatPlayer");
  const singVocalPlayer = document.getElementById("singVocalPlayer");
  const singBeatDownload = document.getElementById("singBeatDownload");
  const singVocalDownload = document.getElementById("singVocalDownload");
  const singCustomVocalBox = document.getElementById("singCustomVocalBox");
  const singCustomVocalInput = document.getElementById("singCustomVocalInput");
  const singCustomVocalLabel = document.getElementById("singCustomVocalLabel");
  const singPitchEl = document.getElementById("singPitch");
  const singPitchValEl = document.getElementById("singPitchVal");
  const singVocalDbEl = document.getElementById("singVocalDb");
  const singVocalDbValEl = document.getElementById("singVocalDbVal");
  const singBeatDbEl = document.getElementById("singBeatDb");
  const singBeatDbValEl = document.getElementById("singBeatDbVal");
  const btnConvertSing = document.getElementById("btnConvertSing");
  const singResultBox = document.getElementById("singResultBox");
  const singResultPlayer = document.getElementById("singResultPlayer");
  const singResultDownload = document.getElementById("singResultDownload");

  let singSongFile = null;
  let singCustomVocalFile = null;
  let singJobId = null;
  let singVocalSource = "separated";
  let coverTargetVoice = "adam";

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  singSongInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      singSongFile = e.target.files[0];
      singSongLabel.textContent = singSongFile.name;
      document.getElementById("singOutputName").value = `${singSongFile.name.replace(/\.[^.]+$/, "")}_adam`;
    }
  });

  singCustomVocalInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      singCustomVocalFile = e.target.files[0];
      singCustomVocalLabel.textContent = singCustomVocalFile.name;
    }
  });

  document.querySelectorAll("#singSourceSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#singSourceSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      singVocalSource = b.dataset.singSrc;
      singCustomVocalBox.classList.toggle("hidden", singVocalSource !== "custom");
    })
  );

  document.querySelectorAll("#coverVoiceSeg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#coverVoiceSeg .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      coverTargetVoice = b.dataset.coverVoice;
    })
  );

  singPitchEl.addEventListener("input", () => {
    const v = Number(singPitchEl.value);
    singPitchValEl.textContent = `${v > 0 ? "+" : ""}${v}`;
  });
  singVocalDbEl.addEventListener("input", () => {
    const v = Number(singVocalDbEl.value);
    singVocalDbValEl.textContent = `${v > 0 ? "+" : ""}${v} dB`;
  });
  singBeatDbEl.addEventListener("input", () => {
    const v = Number(singBeatDbEl.value);
    singBeatDbValEl.textContent = `${v > 0 ? "+" : ""}${v} dB`;
  });

  btnSeparateSong.addEventListener("click", async () => {
    if (!singSongFile) {
      showToast("Chọn file MP3/WAV bài hát gốc trước");
      return;
    }
    btnSeparateSong.disabled = true;
    btnSeparateSong.textContent = "Đang tách Beat (GPU)...";
    try {
      const audioData = await readFileAsDataUrl(singSongFile);
      const res = await fetch("/api/sing/separate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: singSongFile.name, audioData }),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(`Lỗi tách beat: ${data.error}`);
      } else {
        singJobId = data.jobId;
        singBeatPlayer.src = `${data.beatUrl}?t=${Date.now()}`;
        singVocalPlayer.src = `${data.vocalUrl}?t=${Date.now()}`;
        singBeatDownload.href = data.beatUrl;
        singBeatDownload.download = `${data.songName}_beat.mp3`;
        singVocalDownload.href = data.vocalUrl;
        singVocalDownload.download = `${data.songName}_vocal.mp3`;
        singStemsBox.classList.remove("hidden");
        showToast("Đã tách xong Beat & Giọng ca sĩ!");
      }
    } catch (_) {
      showToast("Lỗi kết nối khi tách beat");
    } finally {
      btnSeparateSong.disabled = false;
      btnSeparateSong.innerHTML = `<i data-lucide="scissors" class="w-4 h-4 text-cyan-400"></i><span>Tách Beat &amp; Giọng</span>`;
      if (window.lucide) lucide.createIcons();
    }
  });

  btnConvertSing.addEventListener("click", async () => {
    if (singVocalSource === "separated" && !singJobId) {
      showToast("Hãy tách Beat ở Bước 1 trước, hoặc chuyển sang tải file hát nháp");
      return;
    }
    if (singVocalSource === "custom" && !singCustomVocalFile) {
      showToast("Hãy chọn file hát nháp lời chế của bạn trước");
      return;
    }
    btnConvertSing.disabled = true;
    btnConvertSing.textContent = `Đang đổi sang giọng ${coverTargetVoice === "google" ? "Chị Google" : "Adam"} (GPU)...`;
    try {
      const body = {
        jobId: singJobId || "",
        vocalSource: singVocalSource,
        voiceMode: coverTargetVoice,
        pitchShift: Number(singPitchEl.value),
        autoF0: document.getElementById("singAutoF0").checked,
        mixBeat: document.getElementById("singMixBeat").checked,
        vocalDb: Number(singVocalDbEl.value),
        beatDb: Number(singBeatDbEl.value),
        reverb: document.getElementById("singReverb").checked,
        outputName: document.getElementById("singOutputName").value.trim() || "ai_cover",
      };
      if (singVocalSource === "custom") {
        body.customVocalData = await readFileAsDataUrl(singCustomVocalFile);
        body.customVocalName = singCustomVocalFile.name;
      }
      const res = await fetch("/api/sing/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(`Lỗi đổi giọng hát: ${data.error}`);
      } else {
        singResultPlayer.src = `${data.url}?t=${Date.now()}`;
        singResultDownload.href = data.url;
        singResultDownload.download = data.filename;
        singResultBox.classList.remove("hidden");
        singResultPlayer.play().catch(() => {});
        await loadSingHistory();
        showToast(`Hoàn tất: ${data.filename}`);
      }
    } catch (_) {
      showToast("Lỗi kết nối khi đổi giọng hát");
    } finally {
      btnConvertSing.disabled = false;
      btnConvertSing.innerHTML = `<i data-lucide="sparkles" class="w-4 h-4"></i><span>Tạo bài hát Cover</span>`;
      if (window.lucide) lucide.createIcons();
    }
  });

  // Init
  loadSavedForm();
  restoreDraftInputs();
  initPayosInputs();
  loadHistory();
  loadSingHistory();
  renderCustomRules();
  renderMaskList();
  scanPolicy();
  render();
  switchTab(localStorage.getItem("tt_active_tab") || "audio");

  // Lightweight live-reload when static files change
  let lastStaticVer = null;
  setInterval(async () => {
    try {
      const r = await fetch("/api/static-version");
      const d = await r.json();
      if (lastStaticVer === null) lastStaticVer = d.v;
      else if (d.v && d.v !== lastStaticVer) location.reload();
    } catch (_) {}
  }, 1500);
})();
