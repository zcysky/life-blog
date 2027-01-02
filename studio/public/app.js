/* life-blog Studio — Client Application */

(() => {
  'use strict';

  // ────────────────────────── State ──────────────────────────

  const state = {
    site: { name: "sky's life blog", url: 'https://life.shiroha.info' },
    github: null,
    sidebarTab: 'blog', // 'blog' | 'talk' | 'images' | 'albums' | 'wallpapers'
    viewMode: 'split', // 'write' | 'split' | 'preview' | 'astro'
    posts: { blog: [], talk: [] },
    categories: ['旅行', '日常', '照片', '游戏', '杂记'],
    tags: [],
    images: [],
    imageScope: 'doc', // 'doc' | 'all'
    assetDir: '',
    assetDirs: [],
    albums: [],
    wallpapers: [],
    currentDoc: null, // { type, relPath, astroUrl, frontmatter, body }
    dirty: false,
    saving: false,
    latexOpen: false,
    latexCat: 'common',
    astro: { running: false, port: 4321, currentPath: 'current' },
    git: { files: [], branch: 'main', ahead: 0, behind: 0 },
    targetAlbumForUpload: null,
    targetWallpaperTheme: null,
    syncScrollLock: false,
    renderTimer: null,
  };

  // ────────────────────────── LaTeX Templates ──────────────────────────

  const LATEX_TEMPLATES = {
    common: [
      { label: '分数', preview: '\\frac{a}{b}', snippet: '\\frac{«a»}{b}' },
      { label: '上下标', preview: 'x_i^n', snippet: '«x»_{i}^{n}' },
      { label: '平方根', preview: '\\sqrt{x}', snippet: '\\sqrt{«x»}' },
      { label: 'n次根', preview: '\\sqrt[n]{x}', snippet: '\\sqrt[«n»]{x}' },
      { label: '求和', preview: '\\sum_{i=1}^{n}', snippet: '\\sum_{«i=1»}^{n} ' },
      { label: '连乘', preview: '\\prod_{i=1}^{n}', snippet: '\\prod_{«i=1»}^{n} ' },
      { label: '积分', preview: '\\int_a^b f(x)\\,dx', snippet: '\\int_{«a»}^{b} f(x)\\,dx' },
      { label: '极限', preview: '\\lim_{x\\to\\infty}', snippet: '\\lim_{«x \\to \\infty»} ' },
      { label: '偏导', preview: '\\frac{\\partial f}{\\partial x}', snippet: '\\frac{\\partial «f»}{\\partial x}' },
      { label: '自适应括号', preview: '\\left(\\frac{a}{b}\\right)', snippet: '\\left( «x» \\right)' },
      { label: '中文文本', preview: '\\text{说明}', snippet: '\\text{«文字»}' },
      { label: '黑板粗体', preview: '\\mathbb{R}', snippet: '\\mathbb{«R»}' },
      { label: '花体字母', preview: '\\mathcal{O}(n)', snippet: '\\mathcal{«O»}' },
      { label: '组合数', preview: '\\binom{n}{k}', snippet: '\\binom{«n»}{k}' },
    ],
    env: [
      {
        label: '多行对齐',
        preview: '\\begin{aligned}a &= b+c\\\\ &= d\\end{aligned}',
        snippet: '\\begin{aligned}\n  «a» &= b + c \\\\\n    &= d\n\\end{aligned}',
        block: true,
      },
      {
        label: '分段函数',
        preview: 'f(x)=\\begin{cases}1&x>0\\\\0&x\\le0\\end{cases}',
        snippet: 'f(x) = \\begin{cases}\n  «1», & x > 0 \\\\\n  0, & x \\le 0\n\\end{cases}',
        block: true,
      },
      {
        label: '圆括号矩阵',
        preview: '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',
        snippet: '\\begin{pmatrix}\n  «a» & b \\\\\n  c & d\n\\end{pmatrix}',
        block: true,
      },
      {
        label: '方括号矩阵',
        preview: '\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}',
        snippet: '\\begin{bmatrix}\n  «1» & 0 \\\\\n  0 & 1\n\\end{bmatrix}',
        block: true,
      },
      {
        label: '行列式',
        preview: '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}',
        snippet: '\\begin{vmatrix}\n  «a» & b \\\\\n  c & d\n\\end{vmatrix}',
        block: true,
      },
      {
        label: '带编号公式',
        preview: 'E = mc^2 \\tag{1}',
        snippet: '«E = mc^2» \\tag{1}',
        block: true,
      },
      {
        label: '框选重点',
        preview: '\\boxed{E=mc^2}',
        snippet: '\\boxed{«E = mc^2»}',
        block: true,
      },
    ],
    pl: [
      {
        label: '类型推导规则',
        preview: '\\dfrac{\\Gamma \\vdash e : \\tau}{\\Gamma \\vdash e\' : \\tau\'}',
        snippet: '\\dfrac{«\\Gamma \\vdash e_1 : \\tau_1 \\quad \\Gamma \\vdash e_2 : \\tau_2»}{\\Gamma \\vdash e : \\tau}',
        block: true,
      },
      { label: '推导出 ⊢', preview: '\\Gamma \\vdash e : \\tau', snippet: '\\Gamma \\vdash «e» : \\tau' },
      { label: '满足 ⊨', preview: '\\sigma \\models \\varphi', snippet: '«\\sigma» \\models \\varphi' },
      { label: '语义括号', preview: '\\llbracket e \\rrbracket', snippet: '\\llbracket «e» \\rrbracket' },
      { label: 'Lambda', preview: '\\lambda x.\\, e', snippet: '\\lambda «x».\\, e' },
      { label: '替换', preview: 'e[v/x]', snippet: '«e»[v / x]' },
      { label: '小步归约', preview: 'e \\longrightarrow e\'', snippet: '«e» \\longrightarrow e\'' },
      { label: '大步求值', preview: 'e \\Downarrow v', snippet: '«e» \\Downarrow v' },
      { label: '全称 / 存在', preview: '\\forall x.\\, \\exists y', snippet: '\\forall «x».\\, ' },
      { label: '蕴含 ⇒', preview: 'P \\Rightarrow Q', snippet: '«P» \\Rightarrow Q' },
      { label: '偏序 ⊑', preview: 'a \\sqsubseteq b', snippet: '«a» \\sqsubseteq b' },
      { label: '上/下确界', preview: 'a \\sqcup b', snippet: '«a» \\sqcup b' },
      { label: '底 / 顶元', preview: '\\bot,\\, \\top', snippet: '\\bot' },
      { label: '集合构造', preview: '\\{x \\in S \\mid P(x)\\}', snippet: '\\{ «x \\in S» \\mid P(x) \\}' },
    ],
    symbols: [
      { label: 'alpha / beta', preview: '\\alpha, \\beta', snippet: '\\alpha' },
      { label: 'gamma / delta', preview: '\\gamma, \\delta', snippet: '\\gamma' },
      { label: 'theta / sigma', preview: '\\theta, \\sigma', snippet: '\\sigma' },
      { label: 'omega / pi', preview: '\\omega, \\pi', snippet: '\\pi' },
      { label: '箭头 →', preview: '\\to', snippet: '\\to ' },
      { label: '映射 ↦', preview: '\\mapsto', snippet: '\\mapsto ' },
      { label: '小于等于', preview: '\\le', snippet: '\\le ' },
      { label: '大于等于', preview: '\\ge', snippet: '\\ge ' },
      { label: '不等于', preview: '\\neq', snippet: '\\neq ' },
      { label: '约等于', preview: '\\approx', snippet: '\\approx ' },
      { label: '恒等于', preview: '\\equiv', snippet: '\\equiv ' },
      { label: '属于 ∈', preview: '\\in', snippet: '\\in ' },
      { label: '子集 ⊆', preview: '\\subseteq', snippet: '\\subseteq ' },
      { label: '并 / 交', preview: '\\cup, \\cap', snippet: '\\cup ' },
      { label: '点乘 / 叉乘', preview: '\\cdot, \\times', snippet: '\\cdot ' },
      { label: '无穷 ∞', preview: '\\infty', snippet: '\\infty' },
    ],
  };

  // ────────────────────────── DOM Elements ──────────────────────────

  const $ = (id) => document.getElementById(id);

  const els = {
    brandName: $('brand-name'),
    crumbPath: $('crumb-path'),
    savePill: $('save-pill'),
    gitBadge: $('git-badge'),
    headerAstroDot: $('header-astro-dot'),
    sidebarAstroDot: $('sidebar-astro-dot'),
    sidebarAstroText: $('sidebar-astro-text'),
    btnToggleAstro: $('btn-toggle-astro'),
    linkLiveSite: $('link-live-site'),
    linkGithubRepo: $('link-github-repo'),

    sidebar: $('sidebar'),
    btnToggleSidebar: $('btn-toggle-sidebar'),
    panelDocs: $('panel-docs'),
    panelImages: $('panel-images'),
    panelAlbums: $('panel-albums'),
    panelWallpapers: $('panel-wallpapers'),
    docSearch: $('doc-search'),
    docList: $('doc-list'),
    btnNewDoc: $('btn-new-doc'),
    btnNewDocLabel: $('btn-new-doc-label'),

    imageGrid: $('image-grid'),
    assetDirInput: $('asset-dir-input'),
    assetDirSuggestions: $('asset-dir-suggestions'),
    btnResetAssetDir: $('btn-reset-asset-dir'),
    imgScopeDoc: $('img-scope-doc'),
    imgScopeAll: $('img-scope-all'),
    scopeDocCount: $('scope-doc-count'),
    scopeAllCount: $('scope-all-count'),
    imgPreuploadDropzone: $('img-preupload-dropzone'),
    newAlbumName: $('new-album-name'),
    btnCreateAlbum: $('btn-create-album'),
    albumList: $('album-list'),
    wallpaperList: $('wallpaper-list'),

    mainArea: $('main-area'),
    editorColumn: $('editor-column'),
    previewColumn: $('preview-column'),
    astroColumn: $('astro-column'),
    splitResizer: $('split-resizer'),

    fmBlog: $('fm-blog'),
    fmBlogFields: $('fm-blog-fields'),
    fmTitle: $('fm-title'),
    fmFilenameLabel: $('fm-filename-label'),
    fmDescription: $('fm-description'),
    fmPubDate: $('fm-pubDate'),
    fmCategory: $('fm-category'),
    categorySuggestions: $('category-suggestions'),
    tagChips: $('tag-chips'),
    fmTagInput: $('fm-tag-input'),
    tagSuggestions: $('tag-suggestions'),
    btnToggleFm: $('btn-toggle-fm'),
    btnRenameFile: $('btn-rename-file'),
    btnDeleteDoc: $('btn-delete-doc'),

    fmTalk: $('fm-talk'),
    fmTalkUpdate: $('fm-talk-update'),
    fmTalkDesc: $('fm-talk-desc'),
    fmTalkFilename: $('fm-talk-filename'),
    btnTalkNow: $('btn-talk-now'),
    btnRenameTalk: $('btn-rename-talk'),
    btnDeleteTalk: $('btn-delete-talk'),

    btnInsertImage: $('btn-insert-image'),
    btnOpenGallery: $('btn-open-gallery'),
    toolbarDocImgCount: $('toolbar-doc-img-count'),
    btnAssetDirBadge: $('btn-asset-dir-badge'),
    toolbarAssetDir: $('toolbar-asset-dir'),
    chkOptimizeImg: $('chk-optimize-img'),
    btnLatexPalette: $('btn-latex-palette'),
    latexPalette: $('latex-palette'),
    latexTabs: $('latex-tabs'),
    latexGrid: $('latex-grid'),
    btnCloseLatex: $('btn-close-latex'),
    editorStats: $('editor-stats'),

    editorStage: $('editor-stage'),
    mdEditor: $('md-editor'),
    dropOverlay: $('drop-overlay'),

    previewScroll: $('preview-scroll'),
    previewMeta: $('preview-meta'),
    previewContent: $('preview-content'),
    previewTocWrap: $('preview-toc-wrap'),
    previewTocList: $('preview-toc-list'),
    mathErrorBadge: $('math-error-badge'),
    chkSyncScroll: $('chk-sync-scroll'),
    btnJumpAstro: $('btn-jump-astro'),

    astroStage: $('astro-stage'),
    astroPlaceholder: $('astro-placeholder'),
    astroPlaceholderTitle: $('astro-placeholder-title'),
    astroPlaceholderDesc: $('astro-placeholder-desc'),
    btnStartAstroNow: $('btn-start-astro-now'),
    astroIframe: $('astro-iframe'),
    btnAstroReload: $('btn-astro-reload'),
    btnAstroOpenTab: $('btn-astro-open-tab'),

    btnTheme: $('btn-theme'),
    btnQuickTalk: $('btn-quick-talk'),
    btnExportLong: $('btn-export-long'),
    btnPreviewExportLong: $('btn-preview-export-long'),
    btnSave: $('btn-save'),
    btnPublishOpen: $('btn-publish-open'),

    fileInputImages: $('file-input-images'),
    fileInputPreupload: $('file-input-preupload'),
    fileInputAlbum: $('file-input-album'),
    fileInputWallpaper: $('file-input-wallpaper'),
    fileInputQt: $('file-input-qt'),

    // New Doc Modal
    modalNewDoc: $('modal-new-doc'),
    modalNewTitle: $('modal-new-title'),
    formNewDoc: $('form-new-doc'),
    newBlogFields: $('new-blog-fields'),
    newTalkFields: $('new-talk-fields'),
    newTitle: $('new-title'),
    newFilename: $('new-filename'),
    newDescription: $('new-description'),
    newCategory: $('new-category'),
    newTemplate: $('new-template'),
    newTalkFilename: $('new-talk-filename'),
    newTalkUpdate: $('new-talk-update'),
    newTalkBody: $('new-talk-body'),

    // Publish Modal
    modalPublish: $('modal-publish'),
    publishRepoInfo: $('publish-repo-info'),
    gitBranch: $('git-branch'),
    gitSyncPill: $('git-sync-pill'),
    gitFileCount: $('git-file-count'),
    gitFilesList: $('git-files-list'),
    gitDiffBox: $('git-diff-box'),
    chkSelectAllFiles: $('chk-select-all-files'),
    commitMessage: $('commit-message'),
    chkBuildBeforePush: $('chk-build-before-push'),
    publishResult: $('publish-result'),
    recentCommitsList: $('recent-commits-list'),
    btnGitRefresh: $('btn-git-refresh'),
    btnGitPull: $('btn-git-pull'),
    btnTestBuild: $('btn-test-build'),
    btnDoPublish: $('btn-do-publish'),
    btnDoPublishText: $('btn-do-publish-text'),

    // Rename Modal
    modalRename: $('modal-rename'),
    formRename: $('form-rename'),
    renameInput: $('rename-input'),

    // Quick Talk Publisher Modal
    modalQuickTalk: $('modal-quick-talk'),
    qtTextarea: $('qt-textarea'),
    qtImgStrip: $('qt-img-strip'),
    btnQtAddImg: $('btn-qt-add-img'),
    qtCharCount: $('qt-char-count'),
    qtUpdate: $('qt-update'),
    btnQtNow: $('btn-qt-now'),
    qtDesc: $('qt-desc'),
    qtResult: $('qt-result'),
    btnQtSave: $('btn-qt-save'),
    btnQtSaveText: $('btn-qt-save-text'),
    btnQtPublish: $('btn-qt-publish'),
    btnQtPublishText: $('btn-qt-publish-text'),

    // Export Long Image Modal
    modalExportLong: $('modal-export-long'),
    exportTheme: $('export-theme'),
    exportWidth: $('export-width'),
    exportScale: $('export-scale'),
    exportFormat: $('export-format'),
    exportShowFooter: $('export-show-footer'),
    exportDimInfo: $('export-dim-info'),
    exportPosterRoot: $('export-poster-root'),
    exportPosterMeta: $('export-poster-meta'),
    exportPosterBody: $('export-poster-body'),
    exportPosterFooter: $('export-poster-footer'),
    btnCopyLongImg: $('btn-copy-long-img'),
    btnCopyLongText: $('btn-copy-long-text'),
    btnDownloadLongImg: $('btn-download-long-img'),
    btnDownloadLongText: $('btn-download-long-text'),

    // Lightbox & Toasts
    imgLightbox: $('img-lightbox'),
    lightboxImg: $('lightbox-img'),
    lightboxCaption: $('lightbox-caption'),
    lightboxClose: $('lightbox-close'),
    toastStack: $('toast-stack'),
  };

  // ────────────────────────── Utilities ──────────────────────────

  async function api(url, options = {}) {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  function toast(message, type = 'info', duration = 3200) {
    const el = document.createElement('div');
    el.className = `toast ${type === 'ok' ? 'is-ok' : type === 'err' ? 'is-err' : ''}`;
    el.textContent = message;
    els.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'all 0.18s ease';
      setTimeout(() => el.remove(), 200);
    }, duration);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function nowTalkStr() {
    const d = new Date();
    return `${todayStr()}-${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function timeHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openModal(el) {
    el.classList.remove('hidden');
  }

  function closeModal(el) {
    el.classList.add('hidden');
  }

  function setSaveState(kind, label) {
    els.savePill.className = `save-pill is-${kind}`;
    els.savePill.textContent = label;
  }

  function markDirty() {
    if (!state.currentDoc) return;
    if (!state.dirty) {
      state.dirty = true;
      setSaveState('dirty', '未保存');
    }
  }

  function countStats(text) {
    const cleaned = String(text || '').replace(/```[\s\S]*?```/g, '');
    const cjk = (cleaned.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) || []).length;
    const latin = (cleaned.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
    const imgs = (String(text || '').match(/!\[[^\]]*\]\([^)]+\)/g) || []).length;
    const blockMaths = (cleaned.match(/\$\$[\s\S]+?\$\$/g) || []).length;
    const inlineMaths = (cleaned.replace(/\$\$[\s\S]+?\$\$/g, '').match(/(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)(?<!\\)\$/g) || []).length;
    return { words: cjk + latin, imgs, maths: blockMaths + inlineMaths };
  }

  // ────────────────────────── Math-Safe Markdown Renderer ──────────────────────────

  function renderMarkdownWithKatex(mdText) {
    let src = String(mdText || '').replace(/\r\n/g, '\n');
    const codeSlots = [];
    const mathSlots = [];
    let mathErrorCount = 0;

    // 1. Protect fenced code blocks
    src = src.replace(/```[\s\S]*?```/g, (m) => {
      const idx = codeSlots.length;
      codeSlots.push(m);
      return `@@CODE_SLOT_${idx}@@`;
    });

    // 2. Protect inline code spans
    src = src.replace(/(`+)([^`\n]+?)\1/g, (m) => {
      const idx = codeSlots.length;
      codeSlots.push(m);
      return `@@CODE_SLOT_${idx}@@`;
    });

    function renderFormula(expr, displayMode) {
      const trimmed = expr.trim();
      if (!trimmed) return '';
      try {
        return window.katex.renderToString(trimmed, {
          displayMode,
          throwOnError: true,
          strict: false,
          trust: true,
        });
      } catch (err) {
        mathErrorCount++;
        const msg = escapeHtml(err.message || '公式语法错误');
        return `<span class="math-err-box ${displayMode ? 'math-err-block' : ''}" title="${msg}">LaTeX 语法错误: ${msg}</span>`;
      }
    }

    // 3. Extract display math $$...$$ and \[...\]
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      const idx = mathSlots.length;
      mathSlots.push({ html: renderFormula(expr, true), block: true });
      return `\n\n@@MATH_BLOCK_${idx}@@\n\n`;
    });

    src = src.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => {
      const idx = mathSlots.length;
      mathSlots.push({ html: renderFormula(expr, true), block: true });
      return `\n\n@@MATH_BLOCK_${idx}@@\n\n`;
    });

    // 4. Extract inline math $...$ (avoiding escaped \$ and currency spaces) and \(...\)
    src = src.replace(/(^|[^\\])\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/g, (m, pre, expr) => {
      const idx = mathSlots.length;
      mathSlots.push({ html: renderFormula(expr, false), block: false });
      return `${pre}@@MATH_INLINE_${idx}@@`;
    });

    src = src.replace(/\\\(([^)\n]+?)\\\)/g, (_, expr) => {
      const idx = mathSlots.length;
      mathSlots.push({ html: renderFormula(expr, false), block: false });
      return `@@MATH_INLINE_${idx}@@`;
    });

    // 5. Restore code blocks & inline code for Marked to parse properly
    src = src.replace(/@@CODE_SLOT_(\d+)@@/g, (_, idx) => codeSlots[Number(idx)] ?? '');

    // 6. Parse Markdown via Marked (GFM)
    let html = window.marked.parse(src, { gfm: true, breaks: false });

    // 7. Restore KaTeX HTML (unwrapping <p> around block math)
    html = html.replace(/<p>\s*@@MATH_BLOCK_(\d+)@@\s*<\/p>/g, (_, idx) => mathSlots[Number(idx)]?.html ?? '');
    html = html.replace(/@@MATH_BLOCK_(\d+)@@/g, (_, idx) => mathSlots[Number(idx)]?.html ?? '');
    html = html.replace(/@@MATH_INLINE_(\d+)@@/g, (_, idx) => mathSlots[Number(idx)]?.html ?? '');

    return { html, mathErrorCount };
  }

  function encodePathSegments(relPath) {
    return String(relPath || '')
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
  }

  function resolvePreviewImageSrc(rawSrc) {
    if (!rawSrc || /^(https?:|data:|blob:|\/images\/|\/project-assets\/|\/project-public\/)/i.test(rawSrc)) {
      return rawSrc;
    }
    let decoded = rawSrc;
    try {
      decoded = decodeURIComponent(rawSrc);
    } catch {
      decoded = rawSrc;
    }
    if (decoded.startsWith('/')) {
      return `/project-public/${encodePathSegments(decoded.slice(1))}`;
    }
    // Resolve relative paths like ../../assets/blog/仙台旅行/img.webp from src/content/<type>/<relPath>
    if (state.currentDoc) {
      const docDirParts = ['src', 'content', state.currentDoc.type, ...state.currentDoc.relPath.split('/').slice(0, -1)];
      const segments = [...docDirParts];
      for (const part of decoded.split('/')) {
        if (!part || part === '.') continue;
        if (part === '..') segments.pop();
        else segments.push(part);
      }
      const resolved = segments.join('/');
      if (resolved.startsWith('src/assets/')) {
        return `/project-assets/${encodePathSegments(resolved.slice('src/assets/'.length))}`;
      }
      if (resolved.startsWith('public/')) {
        return `/project-public/${encodePathSegments(resolved.slice('public/'.length))}`;
      }
    }
    return rawSrc;
  }

  function renderPreviewNow() {
    if (!state.currentDoc) {
      els.previewMeta.innerHTML = '';
      els.previewContent.innerHTML = '<p class="empty-state">从左侧选择或新建一篇文档开始写作。</p>';
      els.previewTocWrap.classList.add('hidden');
      return;
    }

    const fm = state.currentDoc.frontmatter;
    if (state.currentDoc.type === 'blog') {
      const catHtml = fm.category ? `<span class="preview-cat">${escapeHtml(fm.category)}</span>` : '';
      const tagsHtml = Array.isArray(fm.tags) && fm.tags.length
        ? fm.tags.map((t) => `<span class="preview-tag">#${escapeHtml(t)}</span>`).join('')
        : '';
      els.previewMeta.innerHTML = `
        ${catHtml}
        <h1 class="preview-title">${escapeHtml(fm.title || '无标题文章')}</h1>
        ${fm.description ? `<p class="preview-desc">${escapeHtml(fm.description)}</p>` : ''}
        <div class="preview-date-row">
          <time class="mono">${escapeHtml(fm.pubDate || '')}</time>
          ${tagsHtml}
        </div>
      `;
    } else {
      els.previewMeta.innerHTML = `
        <span class="preview-cat">简单小句子</span>
        <div class="preview-date-row">
          <time class="mono">${escapeHtml(fm.update || '')}</time>
          ${fm.description ? `<span>${escapeHtml(fm.description)}</span>` : ''}
        </div>
      `;
    }

    const body = els.mdEditor.value;
    const { html, mathErrorCount } = renderMarkdownWithKatex(body);
    els.previewContent.innerHTML = html;

    // Math error badge
    if (mathErrorCount > 0) {
      els.mathErrorBadge.textContent = `${mathErrorCount} 处公式语法错误`;
      els.mathErrorBadge.classList.remove('hidden');
    } else {
      els.mathErrorBadge.classList.add('hidden');
    }

    // Rewrite relative image paths & attach lightbox click
    els.previewContent.querySelectorAll('img').forEach((img) => {
      const orig = img.getAttribute('src');
      const resolved = resolvePreviewImageSrc(orig);
      if (resolved !== orig) img.setAttribute('src', resolved);
      img.addEventListener('click', () => openLightbox(img.src, img.alt));
    });

    // Build TOC matching life-blog ([...id].astro scans h1, h2)
    const headings = Array.from(els.previewContent.querySelectorAll('h1, h2'));
    els.previewTocList.innerHTML = '';
    if (state.currentDoc.type === 'blog' && headings.length > 0) {
      headings.forEach((h, i) => {
        const id = `preview-h-${i}`;
        h.id = id;
        const a = document.createElement('a');
        a.href = `#${id}`;
        a.className = 'toc-link';
        a.textContent = h.textContent || '';
        a.addEventListener('click', (e) => {
          e.preventDefault();
          h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        els.previewTocList.appendChild(a);
      });
      els.previewTocWrap.classList.remove('hidden');
    } else {
      els.previewTocWrap.classList.add('hidden');
    }

    // Stats
    const st = countStats(body);
    const parts = [`${st.words} 字`];
    if (st.maths) parts.push(`${st.maths} 公式`);
    if (st.imgs) parts.push(`${st.imgs} 图`);
    els.editorStats.textContent = parts.join(' · ');

    // Keep gallery "已引用" status badges synced while typing
    if (state.sidebarTab === 'images' && state.images.length) {
      renderImagesGrid();
    }
  }

  function schedulePreview() {
    clearTimeout(state.renderTimer);
    state.renderTimer = setTimeout(renderPreviewNow, 45);
  }

  // ────────────────────────── Editor Text Manipulation ──────────────────────────

  function isCursorInsideMath(text, pos) {
    const before = text.slice(0, pos);
    // Count unescaped $$ blocks before cursor
    const blockMatches = before.match(/(?<!\\)\$\$/g) || [];
    if (blockMatches.length % 2 === 1) return 'block';

    // After last $$, count unescaped single $ on the current line
    const lastBlockIdx = before.lastIndexOf('$$');
    const tail = lastBlockIdx >= 0 ? before.slice(lastBlockIdx + 2) : before;
    const currentLine = tail.split('\n').pop() || '';
    const inlineMatches = currentLine.match(/(?<!\\)\$/g) || [];
    if (inlineMatches.length % 2 === 1) return 'inline';
    return null;
  }

  function replaceSelection(insertion, selectStartOffset = null, selectEndOffset = null) {
    const ta = els.mdEditor;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    ta.focus();
    ta.setRangeText(insertion, start, end, 'end');
    if (selectStartOffset !== null && selectEndOffset !== null) {
      ta.setSelectionRange(start + selectStartOffset, start + selectEndOffset);
    }
    state.currentDoc.body = ta.value;
    markDirty();
    schedulePreview();
  }

  function wrapSelection(prefix, suffix, placeholder = '') {
    const ta = els.mdEditor;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end) || placeholder;
    const text = `${prefix}${selected}${suffix}`;
    replaceSelection(text, prefix.length, prefix.length + selected.length);
  }

  function insertLatexTemplate(tpl) {
    if (!state.currentDoc) return;
    const ta = els.mdEditor;
    const pos = ta.selectionStart;
    const selected = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    const mathCtx = isCursorInsideMath(ta.value, pos);

    // Resolve placeholder «...»
    let raw = tpl.snippet;
    let selStart = null;
    let selEnd = null;
    const phMatch = raw.match(/«([\s\S]*?)»/);
    if (phMatch) {
      const inner = selected || phMatch[1];
      const idx = raw.indexOf(phMatch[0]);
      raw = raw.slice(0, idx) + inner + raw.slice(idx + phMatch[0].length);
      selStart = idx;
      selEnd = idx + inner.length;
    }

    let finalText = raw;
    let offset = 0;

    if (!mathCtx) {
      if (tpl.block) {
        const needsLeadingNewline = pos > 0 && ta.value[pos - 1] !== '\n';
        const pre = `${needsLeadingNewline ? '\n\n' : '\n'}$$\n`;
        const post = `\n$$\n`;
        finalText = `${pre}${raw}${post}`;
        offset = pre.length;
      } else {
        finalText = `$${raw}$`;
        offset = 1;
      }
    }

    if (selStart !== null && selEnd !== null) {
      replaceSelection(finalText, offset + selStart, offset + selEnd);
    } else {
      replaceSelection(finalText);
    }
  }

  function runToolbarAction(action) {
    if (!state.currentDoc) return;
    const ta = els.mdEditor;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end);

    switch (action) {
      case 'h2':
        wrapSelection('\n## ', '\n', '章节标题');
        break;
      case 'h3':
        wrapSelection('\n### ', '\n', '小节标题');
        break;
      case 'bold':
        wrapSelection('**', '**', '加粗文字');
        break;
      case 'italic':
        wrapSelection('*', '*', '斜体文字');
        break;
      case 'quote': {
        const text = (selected || '引用内容')
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n');
        replaceSelection(text);
        break;
      }
      case 'code': {
        const text = `\n\`\`\`ts\n${selected || '// code here'}\n\`\`\`\n`;
        replaceSelection(text, 7, 7 + (selected || '// code here').length);
        break;
      }
      case 'link': {
        const label = selected || '链接文字';
        const text = `[${label}](https://)`;
        replaceSelection(text, label.length + 3, label.length + 11);
        break;
      }
      case 'table': {
        const tbl = `\n| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n| 内容 | 内容 | 内容 |\n`;
        replaceSelection(tbl);
        break;
      }
      case 'math-inline': {
        if (isCursorInsideMath(ta.value, start)) {
          toast('光标已经在数学公式环境内', 'info', 1800);
          return;
        }
        wrapSelection('$', '$', 'E = mc^2');
        break;
      }
      case 'math-block': {
        const inner = selected || '\\int_{0}^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}';
        const pre = start > 0 && ta.value[start - 1] !== '\n' ? '\n\n$$\n' : '$$\n';
        const post = '\n$$\n';
        replaceSelection(`${pre}${inner}${post}`, pre.length, pre.length + inner.length);
        break;
      }
    }
  }

  // ────────────────────────── LaTeX Palette UI ──────────────────────────

  function renderLatexPalette() {
    const items = LATEX_TEMPLATES[state.latexCat] || [];
    els.latexGrid.innerHTML = '';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'latex-item';
      btn.title = item.snippet.replace(/[«»]/g, '');
      let rendered = '';
      try {
        rendered = window.katex.renderToString(item.preview, {
          displayMode: false,
          throwOnError: false,
          strict: false,
        });
      } catch {
        rendered = escapeHtml(item.label);
      }
      btn.innerHTML = `
        <span class="latex-item-render">${rendered}</span>
        <span class="latex-item-label">${escapeHtml(item.label)}</span>
      `;
      btn.addEventListener('click', () => insertLatexTemplate(item));
      els.latexGrid.appendChild(btn);
    }
  }

  function toggleLatexPalette(force) {
    state.latexOpen = typeof force === 'boolean' ? force : !state.latexOpen;
    els.latexPalette.classList.toggle('hidden', !state.latexOpen);
    els.btnLatexPalette.classList.toggle('is-active', state.latexOpen);
    els.btnLatexPalette.setAttribute('aria-expanded', String(state.latexOpen));
    if (state.latexOpen && !els.latexGrid.childElementCount) {
      renderLatexPalette();
    }
  }

  // ────────────────────────── Image Upload & Library (Per-Article Assets) ──────────────────────────

  function getDefaultAssetDir(doc) {
    if (!doc) return 'blog/misc';
    const type = doc.type === 'talk' ? 'talk' : 'blog';
    const stem = String(doc.relPath || '')
      .replace(/\.(md|mdx)$/i, '')
      .replace(/\\/g, '/')
      .split('/')
      .map((s) => s.trim().replace(/\s+/g, '-').replace(/[\\:*?"<>|]/g, ''))
      .filter((s) => s && s !== '.' && s !== '..')
      .join('/');
    return `${type}/${stem || 'misc'}`;
  }

  function detectAssetDirFromBody(doc) {
    if (!doc?.body) return '';
    // Match ![...](../../assets/<dir>/<file>) or <../../assets/<dir>/<file>>
    const m = doc.body.match(/!\[[^\]]*\]\((?:<)?(?:\.\.\/)+assets\/([^)>]+)\/[^/)\s>]+(?:>)?\)/);
    if (!m) return '';
    const dir = m[1].trim().replace(/^\/+|\/+$/g, '');
    if (!dir || dir.startsWith('wallpaper') || dir.startsWith('album')) return '';
    return dir;
  }

  function assetDirStorageKey(doc) {
    return doc ? `studio-asset-dir:${doc.type}:${doc.relPath}` : '';
  }

  function syncAssetDirUi() {
    const dir = state.assetDir || getDefaultAssetDir(state.currentDoc);
    if (els.assetDirInput && els.assetDirInput.value !== dir) {
      els.assetDirInput.value = dir;
    }
    if (els.toolbarAssetDir) {
      els.toolbarAssetDir.textContent = dir;
      els.btnAssetDirBadge.title = `本文资源目录: src/assets/${dir}/（点击修改或先上传图片）`;
    }
  }

  function initAssetDirForCurrentDoc() {
    const doc = state.currentDoc;
    if (!doc) {
      state.assetDir = 'blog/misc';
      syncAssetDirUi();
      return;
    }
    const saved = localStorage.getItem(assetDirStorageKey(doc));
    const detected = detectAssetDirFromBody(doc);
    state.assetDir = saved || detected || getDefaultAssetDir(doc);
    syncAssetDirUi();
  }

  async function setCurrentAssetDir(rawDir, persist = true) {
    const fallback = getDefaultAssetDir(state.currentDoc);
    const cleaned = String(rawDir || '')
      .trim()
      .replace(/\\/g, '/')
      .replace(/^src\/assets\//i, '')
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .map((s) => s.trim().replace(/\s+/g, '-').replace(/[\\:*?"<>|]/g, ''))
      .filter((s) => s && s !== '.' && s !== '..')
      .join('/');

    if (cleaned && cleaned.split('/')[0].toLowerCase() === 'wallpaper') {
      toast('不能使用壁纸目录 wallpaper 作为文章配图目录', 'err');
      syncAssetDirUi();
      return;
    }

    state.assetDir = cleaned || fallback;
    if (persist && state.currentDoc) {
      if (state.assetDir === fallback) {
        localStorage.removeItem(assetDirStorageKey(state.currentDoc));
      } else {
        localStorage.setItem(assetDirStorageKey(state.currentDoc), state.assetDir);
      }
    }
    syncAssetDirUi();
    await loadImages();
  }

  function setImageScope(scope) {
    state.imageScope = scope === 'all' ? 'all' : 'doc';
    els.imgScopeDoc.classList.toggle('is-active', state.imageScope === 'doc');
    els.imgScopeDoc.setAttribute('aria-selected', String(state.imageScope === 'doc'));
    els.imgScopeAll.classList.toggle('is-active', state.imageScope === 'all');
    els.imgScopeAll.setAttribute('aria-selected', String(state.imageScope === 'all'));
    renderImagesGrid();
  }

  function insertImageMarkdownAtCursor(md, altText = '', selectAlt = false) {
    if (!state.currentDoc) return;
    const ta = els.mdEditor;
    const start = ta.selectionStart;
    const needPre = start > 0 && ta.value[start - 1] !== '\n';
    const prefix = needPre ? '\n\n' : '';
    const full = `${prefix}${md}\n`;
    if (selectAlt && altText) {
      const altStart = prefix.length + 2; // after `![`
      replaceSelection(full, altStart, altStart + altText.length);
    } else {
      replaceSelection(full);
    }
  }

  async function uploadAndInsertImages(files, insertIntoEditor = true) {
    const imgFiles = Array.from(files || []).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(f.name),
    );
    if (!imgFiles.length) {
      toast('未检测到图片文件', 'err');
      return;
    }

    const optimize = els.chkOptimizeImg.checked;
    const docType = state.currentDoc?.type || 'blog';
    const docPath = state.currentDoc?.relPath || '';
    const assetDir = state.assetDir || getDefaultAssetDir(state.currentDoc);
    const uploaded = [];

    for (const file of imgFiles) {
      try {
        const res = await api('/api/images/upload', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'application/octet-stream',
            'x-filename': encodeURIComponent(file.name || 'image.png'),
            'x-optimize': optimize ? '1' : '0',
            'x-doc-type': docType,
            'x-doc-path': encodeURIComponent(docPath),
            'x-asset-dir': encodeURIComponent(assetDir),
          },
          body: file,
        });

        uploaded.push(res);

        const ratioText = res.optimized && res.originalSize > res.size
          ? ` · ${formatBytes(res.originalSize)} → ${formatBytes(res.size)} (-${Math.round((1 - res.size / res.originalSize) * 100)}%)`
          : ` · ${formatBytes(res.size)}`;

        if (insertIntoEditor) {
          toast(`已存入 src/assets/${res.assetDir}/ 并插入${ratioText}`, 'ok');
        } else {
          toast(`已上传至 src/assets/${res.assetDir}/${ratioText}（点击缩略图引用）`, 'ok');
        }
      } catch (err) {
        toast(`上传失败: ${err.message}`, 'err', 4500);
      }
    }

    if (insertIntoEditor && uploaded.length && state.currentDoc) {
      if (uploaded.length === 1) {
        insertImageMarkdownAtCursor(uploaded[0].markdown, uploaded[0].alt, true);
      } else {
        const ta = els.mdEditor;
        const start = ta.selectionStart;
        const needPre = start > 0 && ta.value[start - 1] !== '\n';
        const block = uploaded.map((u) => u.markdown).join('\n\n');
        replaceSelection(`${needPre ? '\n\n' : ''}${block}\n`);
      }
    }

    await Promise.all([loadImages(), refreshGitBadge()]);
  }

  async function loadImages() {
    try {
      const params = new URLSearchParams({
        docType: state.currentDoc?.type || 'blog',
        docRelPath: state.currentDoc?.relPath || '',
        assetDir: state.assetDir || getDefaultAssetDir(state.currentDoc),
      });
      const data = await api(`/api/images?${params.toString()}`);
      state.images = data.images || [];
      state.assetDirs = data.assetDirs || [];
      if (els.assetDirSuggestions) {
        const opts = [...new Set([state.assetDir, ...state.assetDirs].filter(Boolean))];
        els.assetDirSuggestions.innerHTML = opts.map((d) => `<option value="${escapeHtml(d)}"></option>`).join('');
      }
      renderImagesGrid();
    } catch {
      // ignore
    }
  }

  function isImageReferencedInBody(img, bodyText) {
    if (!bodyText) return false;
    const cleanPath = String(img.markdownPath || '').replace(/^<|>$/g, '');
    if (cleanPath && bodyText.includes(cleanPath)) return true;
    if (img.relPath && bodyText.includes(img.relPath)) return true;
    try {
      if (cleanPath && bodyText.includes(encodeURI(cleanPath))) return true;
    } catch {
      // ignore
    }
    return false;
  }

  function renderImagesGrid() {
    const docImages = state.images.filter((img) => img.inCurrentAssetDir);
    const allImages = state.images;

    if (els.scopeDocCount) els.scopeDocCount.textContent = String(docImages.length);
    if (els.scopeAllCount) els.scopeAllCount.textContent = String(allImages.length);
    if (els.toolbarDocImgCount) {
      els.toolbarDocImgCount.textContent = String(docImages.length);
      els.toolbarDocImgCount.classList.toggle('hidden', docImages.length === 0);
    }

    const visible = state.imageScope === 'doc' ? docImages : allImages;
    const bodyText = els.mdEditor?.value || '';

    els.imageGrid.innerHTML = '';
    if (!visible.length) {
      els.imageGrid.innerHTML = state.imageScope === 'doc'
        ? `<div class="empty-state" style="grid-column:1/-1"><code>src/assets/${escapeHtml(state.assetDir)}/</code> 暂无图片。<br/>可在上方预上传，或在编辑区直接 <strong>Ctrl+V</strong> 粘贴截图。</div>`
        : '<div class="empty-state" style="grid-column:1/-1">项目暂无图片资源。</div>';
      return;
    }

    for (const img of visible) {
      const referenced = isImageReferencedInBody(img, bodyText);
      const tile = document.createElement('div');
      tile.className = 'img-tile';
      tile.innerHTML = `
        <img class="img-tile-thumb" src="${escapeHtml(img.url)}" alt="${escapeHtml(img.name)}" loading="lazy" title="点击插入引用：${escapeHtml(img.markdown)}" />
        ${referenced ? '<span class="img-ref-badge">已引用</span>' : ''}
        ${state.imageScope === 'all' && img.assetDir ? `<span class="img-dir-pill" title="${escapeHtml(img.repoPath)}">${escapeHtml(img.assetDir)}</span>` : ''}
        <div class="img-tile-actions">
          <button type="button" class="img-mini-btn btn-insert-md" title="插入到光标处">插入</button>
          <button type="button" class="img-mini-btn btn-copy-md" title="复制 Markdown">MD</button>
          ${img.deletable ? '<button type="button" class="img-mini-btn danger btn-del-img" title="删除文件">✕</button>' : ''}
        </div>
        <div class="img-tile-foot">
          <span class="img-tile-name" title="${escapeHtml(img.repoPath)}">${escapeHtml(img.name)}</span>
          <span>${formatBytes(img.size)}</span>
        </div>
      `;

      const doInsert = () => {
        if (!state.currentDoc) {
          openLightbox(img.url, img.name);
          return;
        }
        const alt = img.name.replace(/\.[^.]+$/, '');
        insertImageMarkdownAtCursor(img.markdown, alt, false);
        toast(`已引用 ${img.name}`, 'ok', 1800);
        renderImagesGrid();
      };

      tile.querySelector('.img-tile-thumb').addEventListener('click', doInsert);
      tile.querySelector('.btn-insert-md').addEventListener('click', (e) => {
        e.stopPropagation();
        doInsert();
      });

      tile.querySelector('.btn-copy-md').addEventListener('click', async (e) => {
        e.stopPropagation();
        await navigator.clipboard.writeText(img.markdown);
        toast('已复制 Markdown 引用命令', 'ok', 1800);
      });

      const delBtn = tile.querySelector('.btn-del-img');
      if (delBtn) {
        delBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (!confirm(`确定删除 ${img.repoPath} 吗？`)) return;
          try {
            await api(
              `/api/images?source=${encodeURIComponent(img.source || 'assets')}&relPath=${encodeURIComponent(img.relPath)}`,
              { method: 'DELETE' },
            );
            toast('图片已删除', 'ok');
            await Promise.all([loadImages(), refreshGitBadge()]);
          } catch (err) {
            toast(err.message, 'err');
          }
        });
      }

      els.imageGrid.appendChild(tile);
    }
  }

  // ────────────────────────── Photo Albums ──────────────────────────

  async function uploadFilesToAlbum(albumName, files) {
    const imageFiles = Array.from(files || []).filter((f) => f && f.type && f.type.startsWith('image/'));
    if (!albumName || !imageFiles.length) return;
    let okCount = 0;
    for (const file of imageFiles) {
      const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
      const fileName = file.name && file.name !== 'image.png'
        ? file.name
        : `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
      try {
        await api('/api/albums/upload', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'application/octet-stream',
            'x-album': encodeURIComponent(albumName),
            'x-filename': encodeURIComponent(fileName),
          },
          body: file,
        });
        okCount++;
      } catch (err) {
        toast(`上传 ${fileName} 失败: ${err.message}`, 'err');
      }
    }
    if (okCount > 0) {
      toast(`已向相册「${albumName}」添加 ${okCount} 张照片`, 'ok');
      await Promise.all([loadAlbums(), refreshGitBadge()]);
    }
  }

  async function pasteClipboardToAlbum(albumName) {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      toast('请先选中该相册，然后直接按 Ctrl+V 粘贴图片', 'info', 3000);
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      const files = [];
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const ext = (imgType.split('/')[1] || 'png').replace('jpeg', 'jpg');
          files.push(new File([blob], `paste-${Date.now()}.${ext}`, { type: imgType }));
        }
      }
      if (!files.length) {
        toast('剪贴板里没有图片', 'err');
        return;
      }
      await uploadFilesToAlbum(albumName, files);
    } catch (err) {
      toast(`读取剪贴板失败，可直接按 Ctrl+V 粘贴 (${err.message})`, 'err', 3500);
    }
  }

  async function loadAlbums() {
    try {
      const data = await api('/api/albums');
      state.albums = data.albums || [];
      if (!state.albums.some((a) => a.name === state.targetAlbumForUpload)) {
        state.targetAlbumForUpload = state.albums[0]?.name || null;
      }
      renderAlbumsList();
    } catch {
      // ignore
    }
  }

  function renderAlbumsList() {
    els.albumList.innerHTML = '';
    if (!state.albums.length) {
      els.albumList.innerHTML = '<div class="empty-state">暂无相册，可在上方输入名字创建。</div>';
      return;
    }

    for (const album of state.albums) {
      const isSelected = state.targetAlbumForUpload === album.name;
      const card = document.createElement('div');
      card.className = `album-card${isSelected ? ' is-selected' : ''}`;
      card.innerHTML = `
        <div class="album-card-head">
          <div style="min-width: 0;">
            <div class="album-card-title">
              ${escapeHtml(album.name)}
              ${isSelected ? '<span class="album-paste-badge">Ctrl+V</span>' : ''}
            </div>
            <div class="album-card-count">${album.count} 张照片</div>
          </div>
          <div class="album-card-actions">
            <button type="button" class="pill-btn btn-paste-album" title="从剪贴板粘贴照片到此相册">粘贴</button>
            <button type="button" class="pill-btn btn-upload-album" title="选择本地照片上传">+ 传图</button>
            <button type="button" class="icon-btn-sm danger btn-del-album" title="删除整个相册" aria-label="删除相册 ${escapeHtml(album.name)}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
              </svg>
            </button>
          </div>
        </div>
        <div class="album-thumbs"></div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('button, img')) return;
        if (state.targetAlbumForUpload !== album.name) {
          state.targetAlbumForUpload = album.name;
          renderAlbumsList();
        }
      });

      card.addEventListener('dragover', (e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          card.classList.add('is-dragover');
        }
      });
      card.addEventListener('dragleave', () => card.classList.remove('is-dragover'));
      card.addEventListener('drop', (e) => {
        card.classList.remove('is-dragover');
        const files = e.dataTransfer?.files;
        if (files && files.length) {
          e.preventDefault();
          state.targetAlbumForUpload = album.name;
          uploadFilesToAlbum(album.name, files);
        }
      });

      card.querySelector('.btn-paste-album').addEventListener('click', () => {
        state.targetAlbumForUpload = album.name;
        pasteClipboardToAlbum(album.name);
      });

      card.querySelector('.btn-upload-album').addEventListener('click', () => {
        state.targetAlbumForUpload = album.name;
        els.fileInputAlbum.click();
      });

      card.querySelector('.btn-del-album').addEventListener('click', async () => {
        if (!confirm(`确定删除整个相册「${album.name}」及其中的 ${album.count} 张照片吗？`)) return;
        try {
          await api(`/api/albums?album=${encodeURIComponent(album.name)}`, { method: 'DELETE' });
          toast(`已删除相册「${album.name}」`, 'ok');
          await Promise.all([loadAlbums(), refreshGitBadge()]);
        } catch (err) {
          toast(`删除相册失败: ${err.message}`, 'err');
        }
      });

      const thumbs = card.querySelector('.album-thumbs');
      if (!album.photos.length) {
        thumbs.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1; padding: 10px 0;">空相册，点「粘贴」/「+ 传图」或拖入照片</div>';
      } else {
        for (const photo of album.photos) {
          const wrap = document.createElement('div');
          wrap.className = 'album-thumb-wrap';
          wrap.innerHTML = `
            <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.name)}" loading="lazy" />
            <button type="button" class="album-thumb-del" title="删除照片">✕</button>
          `;
          wrap.querySelector('img').addEventListener('click', () => openLightbox(photo.url, `${album.name} / ${photo.name}`));
          wrap.querySelector('.album-thumb-del').addEventListener('click', async () => {
            if (!confirm(`确定删除相册「${album.name}」中的 ${photo.name} 吗？`)) return;
            try {
              await api(`/api/albums/photo?album=${encodeURIComponent(album.name)}&file=${encodeURIComponent(photo.name)}`, { method: 'DELETE' });
              toast('已删除照片', 'ok');
              await Promise.all([loadAlbums(), refreshGitBadge()]);
            } catch (err) {
              toast(err.message, 'err');
            }
          });
          thumbs.appendChild(wrap);
        }
      }

      els.albumList.appendChild(card);
    }
  }

  // ────────────────────────── Wallpapers ──────────────────────────

  async function loadWallpapers() {
    try {
      const data = await api('/api/wallpapers');
      state.wallpapers = data.groups || [];
      renderWallpapersList();
    } catch (err) {
      toast(`加载壁纸失败: ${err.message}`, 'err');
    }
  }

  function renderWallpapersList() {
    els.wallpaperList.innerHTML = '';
    if (!state.wallpapers.length) {
      els.wallpaperList.innerHTML = '<div class="empty-state">暂无壁纸目录。</div>';
      return;
    }

    for (const group of state.wallpapers) {
      const card = document.createElement('div');
      card.className = 'album-card';
      card.innerHTML = `
        <div class="album-card-head">
          <div>
            <div class="album-card-title">${escapeHtml(group.label)}</div>
            <div class="album-card-count">${group.count} 张壁纸</div>
          </div>
          <button type="button" class="pill-btn btn-upload-wallpaper">+ 添加壁纸</button>
        </div>
        <div class="album-thumbs"></div>
      `;

      card.querySelector('.btn-upload-wallpaper').addEventListener('click', () => {
        state.targetWallpaperTheme = group.theme;
        els.fileInputWallpaper.click();
      });

      const thumbs = card.querySelector('.album-thumbs');
      if (!group.wallpapers.length) {
        thumbs.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1; padding: 12px 0;">暂无壁纸，点击右上角添加</div>';
      } else {
        for (const wp of group.wallpapers) {
          const wrap = document.createElement('div');
          wrap.className = 'album-thumb-wrap';
          wrap.innerHTML = `
            <img src="${escapeHtml(wp.url)}" alt="${escapeHtml(wp.name)}" loading="lazy" />
            ${wp.isDefault ? '<span class="wallpaper-default-badge">默认</span>' : ''}
            <button type="button" class="album-thumb-del" title="删除壁纸">✕</button>
          `;
          wrap.querySelector('img').addEventListener('click', () => openLightbox(wp.url, `${group.label} / ${wp.name}`));
          wrap.querySelector('.album-thumb-del').addEventListener('click', async () => {
            if (!confirm(`确定删除${group.label}中的「${wp.name}」吗？`)) return;
            try {
              await api(`/api/wallpapers?theme=${encodeURIComponent(group.theme)}&file=${encodeURIComponent(wp.name)}`, { method: 'DELETE' });
              toast('已删除壁纸', 'ok');
              await Promise.all([loadWallpapers(), refreshGitBadge()]);
            } catch (err) {
              toast(err.message, 'err');
            }
          });
          thumbs.appendChild(wrap);
        }
      }

      els.wallpaperList.appendChild(card);
    }
  }

  // ────────────────────────── Posts & Talks CRUD ──────────────────────────

  async function loadPosts(type) {
    const data = await api(`/api/posts?type=${type}`);
    state.posts[type] = data.posts || [];
    if (type === 'blog') {
      const mergedCats = [...new Set([...state.categories, ...(data.categories || [])])];
      state.categories = mergedCats;
      state.tags = data.tags || [];
      renderAutocompleteLists();
    }
    if (state.sidebarTab === type) {
      renderDocList();
    }
  }

  function renderAutocompleteLists() {
    els.categorySuggestions.innerHTML = state.categories
      .map((c) => `<option value="${escapeHtml(c)}"></option>`)
      .join('');
    els.tagSuggestions.innerHTML = state.tags
      .map((t) => `<option value="${escapeHtml(t)}"></option>`)
      .join('');
  }

  function renderDocList() {
    const type = state.sidebarTab === 'talk' ? 'talk' : 'blog';
    const q = els.docSearch.value.trim().toLowerCase();
    const list = (state.posts[type] || []).filter((p) => {
      if (!q) return true;
      const hay = [
        p.frontmatter.title,
        p.frontmatter.description,
        p.frontmatter.category,
        ...(p.frontmatter.tags || []),
        p.excerpt,
        p.relPath,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    els.docList.innerHTML = '';
    if (!list.length) {
      els.docList.innerHTML = `<div class="empty-state">${q ? '没有匹配的文档' : '暂无内容，点右上角「新建」开始写作'}</div>`;
      return;
    }

    for (const item of list) {
      const row = document.createElement('div');
      row.className = 'doc-item';
      row.setAttribute('role', 'option');
      row.tabIndex = 0;
      const isCurrent = state.currentDoc && state.currentDoc.type === type && state.currentDoc.relPath === item.relPath;
      if (isCurrent) row.classList.add('is-active');

      const title = type === 'blog' ? (item.frontmatter.title || item.relPath) : (item.excerpt || item.relPath);
      const dateStr = type === 'blog' ? (item.frontmatter.pubDate || '') : (item.frontmatter.update || '');
      const catBadge = item.frontmatter.category ? `<span class="doc-cat-tag">${escapeHtml(item.frontmatter.category)}</span>` : '';

      row.innerHTML = `
        <div class="doc-item-head">
          <div class="doc-item-title">${escapeHtml(title)}</div>
          <button type="button" class="doc-item-del" title="删除${type === 'talk' ? '句子' : '文章'}" aria-label="删除 ${escapeHtml(title)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </button>
        </div>
        ${type === 'blog' && item.frontmatter.description ? `<div class="doc-item-excerpt">${escapeHtml(item.frontmatter.description)}</div>` : ''}
        <div class="doc-item-meta">
          <span class="mono">${escapeHtml(dateStr)}</span>
          ${catBadge}
          <span>${item.wordCount} 字</span>
        </div>
      `;

      row.addEventListener('click', () => openDocument(type, item.relPath));
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDocument(type, item.relPath);
        }
      });
      row.querySelector('.doc-item-del').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteDocument(type, item.relPath);
      });
      els.docList.appendChild(row);
    }
  }

  async function openDocument(type, relPath, skipDirtyCheck = false) {
    if (!skipDirtyCheck && state.dirty) {
      const ok = confirm('当前文档有未保存修改，确定放弃修改并切换文档吗？');
      if (!ok) return;
    }

    try {
      const doc = await api(`/api/post?type=${encodeURIComponent(type)}&relPath=${encodeURIComponent(relPath)}`);
      state.currentDoc = {
        type: doc.type,
        relPath: doc.relPath,
        astroUrl: doc.astroUrl,
        frontmatter: {
          ...doc.frontmatter,
          tags: Array.isArray(doc.frontmatter.tags) ? [...doc.frontmatter.tags] : [],
        },
        body: doc.body || '',
      };
      state.dirty = false;
      populateEditorFromCurrentDoc();
      initAssetDirForCurrentDoc();
      renderDocList();
      renderPreviewNow();
      setSaveState('saved', '已加载');
      loadImages();

      if (state.viewMode === 'astro' && state.astro.running && state.astro.currentPath === 'current') {
        loadAstroIframe('current');
      }
    } catch (err) {
      toast(`打开文档失败: ${err.message}`, 'err');
    }
  }

  function renderTagChips() {
    els.tagChips.innerHTML = '';
    const tags = state.currentDoc?.frontmatter?.tags || [];
    tags.forEach((tag, idx) => {
      const chip = document.createElement('span');
      chip.className = 'tag-chip';
      chip.innerHTML = `#${escapeHtml(tag)} <button type="button" aria-label="移除标签 ${escapeHtml(tag)}">×</button>`;
      chip.querySelector('button').addEventListener('click', () => {
        state.currentDoc.frontmatter.tags.splice(idx, 1);
        renderTagChips();
        markDirty();
        schedulePreview();
      });
      els.tagChips.appendChild(chip);
    });
  }

  function populateEditorFromCurrentDoc() {
    const doc = state.currentDoc;
    if (!doc) return;

    els.crumbPath.textContent = `src/content/${doc.type}/${doc.relPath}`;
    els.mdEditor.value = doc.body;

    if (doc.type === 'blog') {
      els.fmBlog.classList.remove('hidden');
      els.fmTalk.classList.add('hidden');
      els.fmTitle.value = doc.frontmatter.title || '';
      els.fmDescription.value = doc.frontmatter.description || '';
      els.fmPubDate.value = doc.frontmatter.pubDate || todayStr();
      els.fmCategory.value = doc.frontmatter.category || '';
      els.fmFilenameLabel.textContent = doc.relPath;
      renderTagChips();
    } else {
      els.fmBlog.classList.add('hidden');
      els.fmTalk.classList.remove('hidden');
      els.fmTalkUpdate.value = doc.frontmatter.update || nowTalkStr();
      els.fmTalkDesc.value = doc.frontmatter.description || '';
      els.fmTalkFilename.textContent = doc.relPath;
    }
  }

  async function saveCurrentDocument(silent = false) {
    if (!state.currentDoc || state.saving) return true;

    const doc = state.currentDoc;
    if (doc.type === 'blog') {
      doc.frontmatter.title = els.fmTitle.value.trim();
      doc.frontmatter.description = els.fmDescription.value.trim() || doc.frontmatter.title;
      doc.frontmatter.pubDate = els.fmPubDate.value.trim() || todayStr();
      doc.frontmatter.category = els.fmCategory.value.trim();
      if (!doc.frontmatter.title) {
        toast('请先填写文章标题', 'err');
        els.fmTitle.focus();
        return false;
      }
      if (!els.fmDescription.value.trim()) {
        els.fmDescription.value = doc.frontmatter.description;
      }
    } else {
      doc.frontmatter.update = els.fmTalkUpdate.value.trim() || nowTalkStr();
      doc.frontmatter.description = els.fmTalkDesc.value.trim();
    }
    doc.body = els.mdEditor.value;

    state.saving = true;
    setSaveState('saving', '保存中…');

    try {
      const saved = await api('/api/post', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: doc.type,
          relPath: doc.relPath,
          frontmatter: doc.frontmatter,
          body: doc.body,
        }),
      });
      state.currentDoc.astroUrl = saved.astroUrl;
      state.dirty = false;
      setSaveState('saved', `已保存 ${timeHHMM()}`);
      if (!silent) toast('已保存到本地文件', 'ok', 1800);
      await Promise.all([loadPosts(doc.type), refreshGitBadge()]);
      return true;
    } catch (err) {
      setSaveState('dirty', '保存失败');
      toast(`保存失败: ${err.message}`, 'err', 4000);
      return false;
    } finally {
      state.saving = false;
    }
  }

  async function deleteDocument(type, relPath) {
    if (!confirm(`确定永久删除 src/content/${type}/${relPath} 吗？`)) return;
    const isCurrent = state.currentDoc && state.currentDoc.type === type && state.currentDoc.relPath === relPath;
    try {
      await api(`/api/post?type=${encodeURIComponent(type)}&relPath=${encodeURIComponent(relPath)}`, {
        method: 'DELETE',
      });
      toast(`已删除 ${relPath}`, 'ok');
      if (isCurrent) {
        state.currentDoc = null;
        state.dirty = false;
      }
      await Promise.all([loadPosts(type), refreshGitBadge()]);
      if (isCurrent) {
        const nextList = state.posts[type];
        if (nextList.length) {
          await openDocument(type, nextList[0].relPath, true);
        } else {
          els.crumbPath.textContent = '未选择文档';
          els.mdEditor.value = '';
          renderPreviewNow();
        }
      }
    } catch (err) {
      toast(`删除失败: ${err.message}`, 'err');
    }
  }

  async function deleteCurrentDocument() {
    if (!state.currentDoc) return;
    await deleteDocument(state.currentDoc.type, state.currentDoc.relPath);
  }

  // ────────────────────────── View Mode & Astro Real Preview ──────────────────────────

  function getAstroBaseUrl() {
    const host = window.location.hostname || 'localhost';
    return `http://${host}:${state.astro.port}`;
  }

  function updateAstroIndicators() {
    const online = state.astro.running;
    els.headerAstroDot.classList.toggle('is-online', online);
    els.sidebarAstroDot.classList.toggle('is-online', online);
    els.sidebarAstroText.textContent = online ? `Astro :${state.astro.port} 运行中` : 'Astro 实景待命';
    els.btnToggleAstro.textContent = online ? '停止' : '启动';
  }

  async function refreshAstroStatus() {
    try {
      const data = await api('/api/preview/status');
      state.astro.running = Boolean(data.running);
      state.astro.port = data.port || 4321;
      updateAstroIndicators();
    } catch {
      // ignore
    }
  }

  function resolveAstroPath(pathKey) {
    if (pathKey === 'current') {
      if (state.currentDoc?.astroUrl) return state.currentDoc.astroUrl;
      return '/blog';
    }
    return pathKey;
  }

  function loadAstroIframe(pathKey = state.astro.currentPath) {
    state.astro.currentPath = pathKey;
    const route = resolveAstroPath(pathKey);
    const fullUrl = `${getAstroBaseUrl()}${route}`;
    els.astroPlaceholder.classList.add('hidden');
    els.astroIframe.classList.remove('hidden');
    els.astroIframe.src = fullUrl;
    els.btnAstroOpenTab.href = fullUrl;

    document.querySelectorAll('.astro-nav-pills .pill-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.astroPath === pathKey);
    });
  }

  async function ensureAstroStartedAndShow() {
    if (state.dirty) {
      await saveCurrentDocument(true);
    }
    await refreshAstroStatus();
    if (state.astro.running) {
      loadAstroIframe('current');
      return;
    }

    els.astroIframe.classList.add('hidden');
    els.astroPlaceholder.classList.remove('hidden');
    els.astroPlaceholderTitle.textContent = '正在启动 Astro 实景预览…';
    els.astroPlaceholderDesc.textContent = '首次启动通常需要 2–4 秒，启动后修改保存将自动热更新。';
    els.btnStartAstroNow.disabled = true;
    els.btnStartAstroNow.textContent = '启动中…';

    try {
      const res = await api('/api/preview/start', { method: 'POST' });
      state.astro.running = Boolean(res.running);
      state.astro.port = res.port || 4321;
      updateAstroIndicators();
      loadAstroIframe('current');
      toast('Astro 实景预览已就绪', 'ok', 2200);
    } catch (err) {
      els.astroPlaceholderTitle.textContent = '启动 Astro 预览失败';
      els.astroPlaceholderDesc.textContent = err.message;
      toast(`Astro 预览启动失败: ${err.message}`, 'err', 5000);
    } finally {
      els.btnStartAstroNow.disabled = false;
      els.btnStartAstroNow.textContent = '启动实景预览';
    }
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    els.mainArea.dataset.mode = mode;
    els.astroColumn.classList.toggle('hidden', mode !== 'astro');

    document.querySelectorAll('.mode-btn').forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (mode === 'astro') {
      ensureAstroStartedAndShow();
    } else if (mode === 'split' || mode === 'preview') {
      renderPreviewNow();
    }
  }

  // ────────────────────────── Git & GitHub Publish ──────────────────────────

  async function refreshGitBadge() {
    try {
      const g = await api('/api/git/status');
      state.git = g;
      if (g.github) {
        state.github = g.github;
        els.linkGithubRepo.href = g.github.url;
      }
      const total = (g.files?.length || 0) + (g.ahead || 0);
      if (total > 0) {
        els.gitBadge.textContent = String(total);
        els.gitBadge.classList.remove('hidden');
      } else {
        els.gitBadge.classList.add('hidden');
      }
      return g;
    } catch {
      return null;
    }
  }

  function renderPublishModal(g) {
    els.gitBranch.textContent = g.branch || 'main';
    if (g.github) {
      els.publishRepoInfo.textContent = `仓库 ${g.github.owner}/${g.github.repo} · 推送到 ${g.branch} 后自动触发 GitHub Pages 部署`;
    }

    const syncParts = [];
    if (g.ahead > 0) syncParts.push(`领先远程 ${g.ahead} 个提交`);
    if (g.behind > 0) syncParts.push(`落后远程 ${g.behind} 个提交`);
    els.gitSyncPill.textContent = syncParts.length ? syncParts.join(' · ') : '与远程同步';

    const files = g.files || [];
    els.gitFileCount.textContent = String(files.length);
    els.gitFilesList.innerHTML = '';
    els.gitDiffBox.classList.add('hidden');

    if (!files.length) {
      els.gitFilesList.innerHTML = `<div class="empty-state" style="padding:18px">${
        g.ahead > 0 ? `工作区无新改动，但有 ${g.ahead} 个本地提交等待推送。` : '工作区干净，暂无未提交的更改。'
      }</div>`;
    } else {
      for (const f of files) {
        const row = document.createElement('div');
        row.className = 'git-file-row';
        const isAdd = f.status === '??' || f.status.includes('A');
        const isDel = f.status.includes('D');
        const badgeCls = isAdd ? 'is-add' : isDel ? 'is-del' : 'is-mod';
        const badgeText = isAdd ? '新增' : isDel ? '删除' : '修改';
        row.innerHTML = `
          <input type="checkbox" class="git-file-chk" value="${escapeHtml(f.path)}" checked />
          <span class="git-status-tag ${badgeCls}">${badgeText}</span>
          <span class="git-file-path" title="点击查看差异">${escapeHtml(f.path)}</span>
        `;
        row.querySelector('.git-file-path').addEventListener('click', async () => {
          els.gitDiffBox.classList.remove('hidden');
          els.gitDiffBox.textContent = '加载差异中…';
          try {
            const d = await api(`/api/git/diff?file=${encodeURIComponent(f.path)}`);
            els.gitDiffBox.textContent = d.diff;
          } catch (err) {
            els.gitDiffBox.textContent = `无法读取差异: ${err.message}`;
          }
        });
        els.gitFilesList.appendChild(row);
      }
    }

    els.chkSelectAllFiles.checked = true;
    els.commitMessage.value = g.suggestedMessage || '';

    els.recentCommitsList.innerHTML = (g.recentCommits || [])
      .map(
        (c) => `
        <li>
          <span class="commit-hash">${escapeHtml(c.hash)}</span>
          <span>${escapeHtml(c.subject)}</span>
          <span class="commit-time">${escapeHtml(c.time)}</span>
        </li>
      `,
      )
      .join('');
  }

  async function openPublishModal() {
    if (state.dirty) {
      const saved = await saveCurrentDocument(true);
      if (!saved) return;
    }
    els.publishResult.classList.add('hidden');
    openModal(els.modalPublish);
    const g = await refreshGitBadge();
    if (g) renderPublishModal(g);
  }

  async function executePublish() {
    const selectedFiles = Array.from(document.querySelectorAll('.git-file-chk:checked')).map((el) => el.value);
    const message = els.commitMessage.value.trim();
    const runBuildCheck = els.chkBuildBeforePush.checked;

    if ((state.git.files?.length || 0) > 0 && selectedFiles.length === 0 && (state.git.ahead || 0) === 0) {
      toast('请至少勾选一个要发布的文件', 'err');
      return;
    }
    if ((state.git.files?.length || 0) > 0 && !message) {
      toast('请填写 Commit 提交说明', 'err');
      els.commitMessage.focus();
      return;
    }

    els.btnDoPublish.disabled = true;
    els.btnDoPublishText.textContent = runBuildCheck ? '构建检查并推送中…' : '正在提交并推送…';
    els.publishResult.classList.add('hidden');

    try {
      const res = await api('/api/git/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          files: selectedFiles.length === (state.git.files?.length || 0) ? null : selectedFiles,
          runBuildCheck,
        }),
      });

      els.publishResult.className = 'publish-result is-ok';
      if (res.noop) {
        els.publishResult.innerHTML = `<strong>✓ ${escapeHtml(res.message)}</strong>`;
      } else {
        const actionsLink = res.github?.actionsUrl
          ? `<a href="${escapeHtml(res.github.actionsUrl)}" target="_blank" rel="noreferrer">查看 GitHub Actions 部署进度 ↗</a>`
          : '';
        const siteLink = res.siteUrl
          ? `<a href="${escapeHtml(res.siteUrl)}" target="_blank" rel="noreferrer">访问线上博客 ↗</a>`
          : '';
        els.publishResult.innerHTML = `
          <strong>✓ 已推送到 GitHub (${escapeHtml(res.branch)} @ ${escapeHtml(res.commitHash)})</strong>
          <div>GitHub Pages 将在 1–2 分钟内完成自动构建上线。</div>
          <div class="publish-result-links">${actionsLink}${siteLink}</div>
        `;
      }
      els.publishResult.classList.remove('hidden');
      toast('发布到 GitHub 成功！', 'ok', 3600);
      const updated = await refreshGitBadge();
      if (updated) renderPublishModal(updated);
    } catch (err) {
      els.publishResult.className = 'publish-result is-err';
      els.publishResult.innerHTML = `<strong>发布失败</strong><pre>${escapeHtml(err.message)}</pre>`;
      els.publishResult.classList.remove('hidden');
      toast('发布失败，请查看详情', 'err', 4000);
    } finally {
      els.btnDoPublish.disabled = false;
      els.btnDoPublishText.textContent = '提交并推送到 GitHub';
    }
  }

  // ────────────────────────── Lightbox ──────────────────────────

  function openLightbox(src, caption = '') {
    els.lightboxImg.src = src;
    els.lightboxImg.alt = caption;
    els.lightboxCaption.textContent = caption;
    els.imgLightbox.classList.remove('hidden');
  }

  function closeLightbox() {
    els.imgLightbox.classList.add('hidden');
    els.lightboxImg.src = '';
  }

  // ────────────────────────── Quick Talk Publisher ──────────────────────────

  const qtState = {
    draftRelPath: '',
    uploadedImages: [], // [{ url, relPath, repoPath, markdown, name }]
    busy: false,
    uploading: false,
  };

  function ensureQuickTalkRelPath() {
    if (qtState.draftRelPath) return qtState.draftRelPath;
    const updateStr = els.qtUpdate.value.trim() || nowTalkStr();
    const baseSlug = updateStr.replace(/[:\s]+/g, '-').replace(/[^\w\u4e00-\u9fff-]/g, '') || `talk-${Date.now()}`;
    const existingNames = new Set((state.posts.talk || []).map((p) => p.relPath));
    let relPath = `${baseSlug}.md`;
    let suffix = 2;
    while (existingNames.has(relPath)) {
      relPath = `${baseSlug}-${suffix++}.md`;
    }
    qtState.draftRelPath = relPath;
    return relPath;
  }

  function resetQuickTalkComposer() {
    qtState.draftRelPath = '';
    qtState.uploadedImages = [];
    els.qtTextarea.value = '';
    els.qtDesc.value = '';
    els.qtUpdate.value = nowTalkStr();
    els.qtResult.classList.add('hidden');
    els.qtResult.innerHTML = '';
    renderQtAttachments();
    updateQtCharCount();
  }

  function updateQtCharCount() {
    const st = countStats(els.qtTextarea.value);
    const parts = [`${st.words} 字`];
    if (st.imgs) parts.push(`${st.imgs} 图`);
    els.qtCharCount.textContent = parts.join(' · ');
  }

  function insertTextIntoQtTextarea(insertion) {
    const ta = els.qtTextarea;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    const needLeadNewline = before.length > 0 && !before.endsWith('\n');
    const needTrailNewline = after.length > 0 && !after.startsWith('\n');
    const full = `${needLeadNewline ? '\n' : ''}${insertion}${needTrailNewline ? '\n' : ''}`;
    ta.focus();
    ta.setRangeText(full, start, end, 'end');
    updateQtCharCount();
  }

  function renderQtAttachments() {
    els.qtImgStrip.innerHTML = '';
    if (!qtState.uploadedImages.length) {
      els.qtImgStrip.classList.add('hidden');
      return;
    }
    els.qtImgStrip.classList.remove('hidden');
    qtState.uploadedImages.forEach((img, idx) => {
      const item = document.createElement('div');
      item.className = 'qt-img-item';
      item.innerHTML = `
        <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.name || 'image')}" title="${escapeHtml(img.repoPath)}" />
        <button type="button" class="qt-img-remove" title="删除此图片文件并移除链接">✕</button>
      `;
      item.querySelector('img').addEventListener('click', () => openLightbox(img.url, img.repoPath));
      item.querySelector('.qt-img-remove').addEventListener('click', async () => {
        try {
          await api(`/api/images?source=assets&relPath=${encodeURIComponent(img.relPath)}`, { method: 'DELETE' });
          // Remove corresponding markdown link from textarea
          if (img.markdown) {
            els.qtTextarea.value = els.qtTextarea.value
              .replace(img.markdown, '')
              .replace(/\n{3,}/g, '\n\n')
              .trim();
          }
          qtState.uploadedImages.splice(idx, 1);
          renderQtAttachments();
          updateQtCharCount();
          refreshGitBadge();
          toast('已删除配图', 'ok', 1800);
        } catch (err) {
          toast(`删除配图失败: ${err.message}`, 'err');
        }
      });
      els.qtImgStrip.appendChild(item);
    });
  }

  async function uploadAndInsertQtImages(files) {
    const imageFiles = Array.from(files || []).filter((f) => f && f.type && f.type.startsWith('image/'));
    if (!imageFiles.length) return;

    const relPath = ensureQuickTalkRelPath();
    const assetDir = `talk/${relPath.replace(/\.(md|mdx)$/i, '')}`;

    qtState.uploading = true;
    els.btnQtAddImg.disabled = true;

    try {
      const mdLines = [];
      for (const file of imageFiles) {
        const up = await api('/api/images/upload', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'image/png',
            'x-filename': encodeURIComponent(file.name || `paste-${Date.now()}.png`),
            'x-optimize': els.chkOptimizeImg.checked ? '1' : '0',
            'x-doc-type': 'talk',
            'x-doc-path': encodeURIComponent(relPath),
            'x-asset-dir': encodeURIComponent(assetDir),
          },
          body: file,
        });
        qtState.uploadedImages.push({
          url: up.url,
          relPath: up.relPath,
          repoPath: up.repoPath,
          markdown: up.markdown,
          name: up.fileName,
        });
        if (up.markdown) mdLines.push(up.markdown);
      }

      if (mdLines.length) {
        insertTextIntoQtTextarea(mdLines.join('\n\n'));
        renderQtAttachments();
        refreshGitBadge();
        toast(`已存入 src/assets/${assetDir}/ 并插入链接`, 'ok', 2400);
      }
    } catch (err) {
      toast(`图片上传失败: ${err.message}`, 'err', 4000);
    } finally {
      qtState.uploading = false;
      els.btnQtAddImg.disabled = false;
    }
  }

  function openQuickTalkModal() {
    if (!qtState.draftRelPath) {
      els.qtUpdate.value = nowTalkStr();
    }
    els.qtResult.classList.add('hidden');
    openModal(els.modalQuickTalk);
    renderQtAttachments();
    updateQtCharCount();
    setTimeout(() => els.qtTextarea.focus(), 40);
  }

  async function submitQuickTalk(andPublish) {
    if (qtState.busy || qtState.uploading) return;
    const text = els.qtTextarea.value.trim();
    if (!text) {
      toast('先写点内容或粘贴一张图吧', 'err');
      els.qtTextarea.focus();
      return;
    }

    qtState.busy = true;
    els.btnQtSave.disabled = true;
    els.btnQtPublish.disabled = true;
    els.btnQtSaveText.textContent = andPublish ? '保存到本地' : '保存中…';
    els.btnQtPublishText.textContent = andPublish ? '发布推送中…' : '一键发布到 GitHub';
    els.qtResult.classList.add('hidden');

    try {
      const updateStr = els.qtUpdate.value.trim() || nowTalkStr();
      const desc = els.qtDesc.value.trim();
      const relPath = ensureQuickTalkRelPath();
      const uploadedRepoPaths = qtState.uploadedImages.map((img) => img.repoPath).filter(Boolean);

      const created = await api('/api/post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'talk',
          relPath,
          frontmatter: {
            update: updateStr,
            ...(desc ? { description: desc } : {}),
          },
          body: text,
        }),
      });

      const createdRepoPath = `src/content/talk/${created.relPath}`;

      if (andPublish) {
        const plainExcerpt = text
          .replace(/!\[.*?\]\(.*?\)/g, '')
          .replace(/[#*`>\[\]()]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 28);
        const commitMsg = `talk: ${plainExcerpt || updateStr}`;
        await api('/api/git/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: commitMsg,
            files: [createdRepoPath, ...uploadedRepoPaths],
            runBuildCheck: false,
          }),
        });
        toast('小句子已保存并推送到 GitHub ✨', 'ok', 3500);
      } else {
        toast(`已保存小句子：${created.relPath}`, 'ok', 2800);
      }

      resetQuickTalkComposer();
      closeModal(els.modalQuickTalk);
      await Promise.all([loadPosts('talk'), refreshGitBadge()]);
      setSidebarTab('talk');
      await openDocument('talk', created.relPath, true);
    } catch (err) {
      els.qtResult.className = 'publish-result is-err';
      els.qtResult.innerHTML = `<strong>${andPublish ? '发布失败' : '保存失败'}</strong><pre>${escapeHtml(err.message)}</pre>`;
      els.qtResult.classList.remove('hidden');
      toast(err.message, 'err', 4500);
    } finally {
      qtState.busy = false;
      els.btnQtSave.disabled = false;
      els.btnQtPublish.disabled = false;
      els.btnQtSaveText.textContent = '保存到本地';
      els.btnQtPublishText.textContent = '一键发布到 GitHub';
    }
  }

  // ────────────────────────── Mobile Long Image Export ──────────────────────────

  function updateExportPosterDimensions() {
    const poster = els.exportPosterRoot;
    const width = Math.round(poster.offsetWidth || Number(els.exportWidth.value) || 390);
    const height = Math.round(poster.offsetHeight || 0);
    const reqScale = Number(els.exportScale.value) || 2;
    const maxPx = 16000;
    const effectiveScale = height * reqScale > maxPx ? Math.max(1, Math.floor((maxPx / height) * 10) / 10) : reqScale;
    const outW = Math.round(width * effectiveScale);
    const outH = Math.round(height * effectiveScale);
    const clampedHint = effectiveScale < reqScale ? `（超长自动适配 ${effectiveScale}×）` : '';
    els.exportDimInfo.textContent = `${outW} × ${outH} px${clampedHint}`;
  }

  function renderExportPoster() {
    if (!state.currentDoc) return;

    const theme = els.exportTheme.value || 'paper';
    const width = Number(els.exportWidth.value) || 390;
    const showFooter = els.exportShowFooter.checked;

    els.exportPosterRoot.className = `export-poster is-${theme}`;
    els.exportPosterRoot.style.width = `${width}px`;

    const isBlog = state.currentDoc.type === 'blog';
    const fm = state.currentDoc.frontmatter || {};
    const title = isBlog ? (els.fmTitle.value.trim() || fm.title || '无标题文章') : '';
    const desc = isBlog ? (els.fmDescription.value.trim() || fm.description || '') : (els.fmTalkDesc.value.trim() || fm.description || '');
    const dateStr = isBlog ? (els.fmPubDate.value.trim() || fm.pubDate || '') : (els.fmTalkUpdate.value.trim() || fm.update || '');
    const cat = isBlog ? (els.fmCategory.value.trim() || fm.category || '') : '简单小句子';
    const tags = isBlog && Array.isArray(fm.tags) ? fm.tags : [];

    if (isBlog) {
      const tagsHtml = tags.length
        ? `<div class="ep-tags">${tags.map((t) => `<span class="ep-tag">#${escapeHtml(t)}</span>`).join('')}</div>`
        : '';
      els.exportPosterMeta.innerHTML = `
        <div class="ep-kicker-row">
          ${cat ? `<span class="ep-cat">${escapeHtml(cat)}</span>` : '<span></span>'}
          ${dateStr ? `<time class="ep-date">${escapeHtml(dateStr)}</time>` : ''}
        </div>
        <h1 class="ep-title">${escapeHtml(title)}</h1>
        ${desc ? `<p class="ep-desc">${escapeHtml(desc)}</p>` : ''}
        ${tagsHtml}
      `;
    } else {
      els.exportPosterMeta.innerHTML = `
        <div class="ep-kicker-row">
          <span class="ep-cat">简单小句子</span>
          ${dateStr ? `<time class="ep-date">${escapeHtml(dateStr)}</time>` : ''}
        </div>
        ${desc ? `<p class="ep-desc">${escapeHtml(desc)}</p>` : ''}
      `;
    }

    const body = els.mdEditor.value || '';
    const { html } = renderMarkdownWithKatex(body);
    els.exportPosterBody.innerHTML = html;

    const imgs = Array.from(els.exportPosterBody.querySelectorAll('img'));
    imgs.forEach((img) => {
      const orig = img.getAttribute('src');
      const resolved = resolvePreviewImageSrc(orig);
      if (resolved !== orig) img.setAttribute('src', resolved);
      img.loading = 'eager';
      img.decoding = 'sync';
      img.addEventListener('load', updateExportPosterDimensions, { once: true });
      img.addEventListener('error', updateExportPosterDimensions, { once: true });
    });

    if (showFooter) {
      const st = countStats(body);
      const siteName = state.site?.name || "sky's life blog";
      const siteUrl = (state.site?.url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
      els.exportPosterFooter.classList.remove('hidden');
      els.exportPosterFooter.innerHTML = `
        <div class="ep-foot-brand">
          <span class="ep-foot-name">✦ ${escapeHtml(siteName)}</span>
          ${siteUrl ? `<span class="ep-foot-url">${escapeHtml(siteUrl)}</span>` : ''}
        </div>
        <span class="ep-foot-meta">${st.words} 字</span>
      `;
    } else {
      els.exportPosterFooter.classList.add('hidden');
      els.exportPosterFooter.innerHTML = '';
    }

    requestAnimationFrame(() => updateExportPosterDimensions());
  }

  function openExportLongModal() {
    if (!state.currentDoc) {
      toast('请先打开一篇文档', 'err');
      return;
    }
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (!els.modalExportLong.dataset.userPickedTheme) {
      els.exportTheme.value = isDark ? 'dark' : 'paper';
    }
    openModal(els.modalExportLong);
    renderExportPoster();
  }

  async function captureLongImageBlob(forceFormat = null) {
    if (!window.modernScreenshot || typeof window.modernScreenshot.domToBlob !== 'function') {
      throw new Error('长图导出组件未加载，请刷新页面重试');
    }
    const poster = els.exportPosterRoot;
    const imgs = Array.from(poster.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.addEventListener('load', resolve, { once: true });
                img.addEventListener('error', resolve, { once: true });
                setTimeout(resolve, 6000);
              }),
      ),
    );
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const height = Math.round(poster.offsetHeight || 1);
    const reqScale = Number(els.exportScale.value) || 2;
    const maxPx = 16000;
    const scale = height * reqScale > maxPx ? Math.max(1, Math.floor((maxPx / height) * 10) / 10) : reqScale;
    const fmt = forceFormat || els.exportFormat.value || 'png';
    const mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';

    const blob = await window.modernScreenshot.domToBlob(poster, {
      scale,
      type: mime,
      quality: fmt === 'jpeg' ? 0.92 : 1,
      timeout: 30000,
    });
    if (!blob) throw new Error('生成长图失败，请降低清晰度或改用 JPG 格式重试');
    return { blob, fmt, scale };
  }

  async function handleExportLongImage(action) {
    if (!state.currentDoc) return;
    const isCopy = action === 'copy';
    const btn = isCopy ? els.btnCopyLongImg : els.btnDownloadLongImg;
    const label = isCopy ? els.btnCopyLongText : els.btnDownloadLongText;
    const origText = label.textContent;

    els.btnCopyLongImg.disabled = true;
    els.btnDownloadLongImg.disabled = true;
    label.textContent = isCopy ? '生成中…' : '导出中…';

    try {
      // Clipboard API requires image/png
      const { blob, fmt } = await captureLongImageBlob(isCopy ? 'png' : null);

      if (isCopy) {
        if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
          throw new Error('当前浏览器不支持直接复制图片，请点击「下载长图」');
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast('长图已复制到剪贴板，可直接粘贴发微信 / QQ', 'ok', 3200);
      } else {
        const rawTitle =
          state.currentDoc.type === 'blog'
            ? els.fmTitle.value.trim() || state.currentDoc.frontmatter?.title || state.currentDoc.relPath
            : state.currentDoc.relPath.replace(/\.(md|mdx)$/i, '');
        const safeName = String(rawTitle || 'blog')
          .replace(/[\\/:*?"<>|]+/g, '-')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 60);
        const ext = fmt === 'jpeg' ? 'jpg' : 'png';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeName}-长图.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        const sizeKB = Math.round(blob.size / 1024);
        toast(`已导出长图（${sizeKB > 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`}）`, 'ok', 3000);
      }
    } catch (err) {
      toast(`导出失败: ${err.message}`, 'err', 4500);
    } finally {
      els.btnCopyLongImg.disabled = false;
      els.btnDownloadLongImg.disabled = false;
      label.textContent = origText;
    }
  }

  // ────────────────────────── Sidebar Tabs ──────────────────────────

  function setSidebarTab(tab) {
    state.sidebarTab = tab;
    document.querySelectorAll('.stab').forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });

    const isDocs = tab === 'blog' || tab === 'talk';
    els.panelDocs.classList.toggle('hidden', !isDocs);
    els.panelImages.classList.toggle('hidden', tab !== 'images');
    els.panelAlbums.classList.toggle('hidden', tab !== 'albums');
    els.panelWallpapers.classList.toggle('hidden', tab !== 'wallpapers');

    if (isDocs) {
      els.btnNewDocLabel.textContent = tab === 'talk' ? '新句子' : '新文章';
      renderDocList();
    } else if (tab === 'images') {
      loadImages();
    } else if (tab === 'albums') {
      loadAlbums();
    } else if (tab === 'wallpapers') {
      loadWallpapers();
    }
  }

  // ────────────────────────── Split Pane Resizer ──────────────────────────

  function initSplitResizer() {
    let dragging = false;

    els.splitResizer.addEventListener('mousedown', (e) => {
      dragging = true;
      els.splitResizer.classList.add('is-dragging');
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const rect = els.mainArea.getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const pct = Math.min(75, Math.max(25, (offsetX / rect.width) * 100));
      els.editorColumn.style.flex = `0 0 ${pct}%`;
      els.previewColumn.style.flex = `1 1 ${100 - pct}%`;
    });

    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      els.splitResizer.classList.remove('is-dragging');
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    });
  }

  // ────────────────────────── Event Wiring ──────────────────────────

  function bindEvents() {
    // Sidebar toggle & tabs
    els.btnToggleSidebar.addEventListener('click', () => {
      els.sidebar.classList.toggle('is-collapsed');
    });

    document.querySelectorAll('.stab').forEach((btn) => {
      btn.addEventListener('click', () => setSidebarTab(btn.dataset.tab));
    });

    els.docSearch.addEventListener('input', renderDocList);

    // View mode switcher
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => setViewMode(btn.dataset.mode));
    });

    els.btnJumpAstro.addEventListener('click', () => setViewMode('astro'));

    // Theme toggle
    els.btnTheme.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('studio-theme', next);
    });

    // Save & Publish
    els.btnSave.addEventListener('click', () => saveCurrentDocument(false));
    els.btnPublishOpen.addEventListener('click', openPublishModal);

    // Frontmatter inputs
    [els.fmTitle, els.fmDescription, els.fmPubDate, els.fmCategory].forEach((input) => {
      input.addEventListener('input', () => {
        if (!state.currentDoc || state.currentDoc.type !== 'blog') return;
        state.currentDoc.frontmatter.title = els.fmTitle.value;
        state.currentDoc.frontmatter.description = els.fmDescription.value;
        state.currentDoc.frontmatter.pubDate = els.fmPubDate.value;
        state.currentDoc.frontmatter.category = els.fmCategory.value;
        markDirty();
        schedulePreview();
      });
    });

    els.fmTagInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = els.fmTagInput.value.trim().replace(/^#/, '');
        if (!val || !state.currentDoc) return;
        const tags = (state.currentDoc.frontmatter.tags ||= []);
        if (!tags.includes(val)) {
          tags.push(val);
          renderTagChips();
          markDirty();
          schedulePreview();
        }
        els.fmTagInput.value = '';
      } else if (e.key === 'Backspace' && !els.fmTagInput.value && state.currentDoc?.frontmatter?.tags?.length) {
        state.currentDoc.frontmatter.tags.pop();
        renderTagChips();
        markDirty();
        schedulePreview();
      }
    });

    els.btnToggleFm.addEventListener('click', () => {
      els.fmBlogFields.classList.toggle('is-collapsed');
      const collapsed = els.fmBlogFields.classList.contains('is-collapsed');
      els.btnToggleFm.style.transform = collapsed ? 'rotate(180deg)' : '';
    });

    // Talk frontmatter inputs
    [els.fmTalkUpdate, els.fmTalkDesc].forEach((input) => {
      input.addEventListener('input', () => {
        if (!state.currentDoc || state.currentDoc.type !== 'talk') return;
        state.currentDoc.frontmatter.update = els.fmTalkUpdate.value;
        state.currentDoc.frontmatter.description = els.fmTalkDesc.value;
        markDirty();
        schedulePreview();
      });
    });

    els.btnTalkNow.addEventListener('click', () => {
      els.fmTalkUpdate.value = nowTalkStr();
      els.fmTalkUpdate.dispatchEvent(new Event('input'));
    });

    // Rename & Delete
    const openRename = () => {
      if (!state.currentDoc) return;
      els.renameInput.value = state.currentDoc.relPath;
      openModal(els.modalRename);
      setTimeout(() => els.renameInput.focus(), 40);
    };
    els.btnRenameFile.addEventListener('click', openRename);
    els.btnRenameTalk.addEventListener('click', openRename);
    els.btnDeleteDoc.addEventListener('click', deleteCurrentDocument);
    els.btnDeleteTalk.addEventListener('click', deleteCurrentDocument);

    els.formRename.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.currentDoc) return;
      const newRelPath = els.renameInput.value.trim();
      if (!newRelPath || newRelPath === state.currentDoc.relPath) {
        closeModal(els.modalRename);
        return;
      }
      try {
        const res = await api('/api/post', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: state.currentDoc.type,
            relPath: state.currentDoc.relPath,
            newRelPath,
            frontmatter: state.currentDoc.frontmatter,
            body: els.mdEditor.value,
          }),
        });
        state.currentDoc.relPath = res.relPath;
        state.currentDoc.astroUrl = res.astroUrl;
        state.dirty = false;
        populateEditorFromCurrentDoc();
        initAssetDirForCurrentDoc();
        closeModal(els.modalRename);
        toast(`已重命名为 ${res.relPath}`, 'ok');
        await Promise.all([loadPosts(state.currentDoc.type), loadImages(), refreshGitBadge()]);
      } catch (err) {
        toast(`重命名失败: ${err.message}`, 'err');
      }
    });

    // Toolbar actions
    document.querySelectorAll('.tb-btn[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => runToolbarAction(btn.dataset.action));
    });

    // Direct upload & insert button in toolbar
    els.btnInsertImage.addEventListener('click', () => els.fileInputImages.click());
    els.fileInputImages.addEventListener('change', async () => {
      if (els.fileInputImages.files?.length) {
        await uploadAndInsertImages(els.fileInputImages.files, true);
        els.fileInputImages.value = '';
      }
    });

    // Open gallery / focus per-article asset folder
    els.btnOpenGallery.addEventListener('click', () => {
      els.sidebar.classList.remove('is-collapsed');
      setSidebarTab('images');
      setImageScope('doc');
    });

    els.btnAssetDirBadge.addEventListener('click', () => {
      els.sidebar.classList.remove('is-collapsed');
      setSidebarTab('images');
      setImageScope('doc');
      setTimeout(() => {
        els.assetDirInput.focus();
        els.assetDirInput.select();
      }, 60);
    });

    // Per-article asset folder editing
    const commitAssetDir = () => setCurrentAssetDir(els.assetDirInput.value, true);
    els.assetDirInput.addEventListener('change', commitAssetDir);
    els.assetDirInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitAssetDir();
        els.assetDirInput.blur();
      }
    });
    els.btnResetAssetDir.addEventListener('click', () => {
      setCurrentAssetDir(getDefaultAssetDir(state.currentDoc), true);
      toast('已恢复为本文默认资源目录', 'info', 1800);
    });

    // Image gallery scope tabs (本文资源 / 全部图库)
    els.imgScopeDoc.addEventListener('click', () => setImageScope('doc'));
    els.imgScopeAll.addEventListener('click', () => setImageScope('all'));

    // Pre-upload dropzone (upload into article asset dir WITHOUT inserting into text yet)
    els.imgPreuploadDropzone.addEventListener('click', () => els.fileInputPreupload.click());
    els.imgPreuploadDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInputPreupload.click();
      }
    });
    els.fileInputPreupload.addEventListener('change', async () => {
      if (els.fileInputPreupload.files?.length) {
        await uploadAndInsertImages(els.fileInputPreupload.files, false);
        els.fileInputPreupload.value = '';
      }
    });
    els.imgPreuploadDropzone.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        els.imgPreuploadDropzone.classList.add('is-dragover');
      }
    });
    els.imgPreuploadDropzone.addEventListener('dragleave', () => {
      els.imgPreuploadDropzone.classList.remove('is-dragover');
    });
    els.imgPreuploadDropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      els.imgPreuploadDropzone.classList.remove('is-dragover');
      if (e.dataTransfer?.files?.length) {
        await uploadAndInsertImages(e.dataTransfer.files, false);
      }
    });

    // Album creation & photo upload
    els.btnCreateAlbum.addEventListener('click', async () => {
      const name = els.newAlbumName.value.trim();
      if (!name) return;
      try {
        await api('/api/albums', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        els.newAlbumName.value = '';
        toast(`已创建相册「${name}」`, 'ok');
        await loadAlbums();
      } catch (err) {
        toast(err.message, 'err');
      }
    });

    els.fileInputAlbum.addEventListener('change', async () => {
      const album = state.targetAlbumForUpload;
      const files = Array.from(els.fileInputAlbum.files || []);
      els.fileInputAlbum.value = '';
      await uploadFilesToAlbum(album, files);
    });

    // Global Ctrl+V paste into selected album when on Albums sidebar tab
    window.addEventListener('paste', (e) => {
      if (state.sidebarTab !== 'albums') return;
      const active = document.activeElement;
      if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT' || active.isContentEditable)) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const files = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (!files.length) return;
      const targetAlbum = state.targetAlbumForUpload || state.albums[0]?.name;
      if (!targetAlbum) {
        toast('请先在上方创建一个相册再粘贴照片', 'err');
        return;
      }
      e.preventDefault();
      uploadFilesToAlbum(targetAlbum, files);
    });

    // Wallpaper upload
    els.fileInputWallpaper.addEventListener('change', async () => {
      const theme = state.targetWallpaperTheme;
      const files = Array.from(els.fileInputWallpaper.files || []);
      els.fileInputWallpaper.value = '';
      if (!theme || !files.length) return;
      let okCount = 0;
      for (const file of files) {
        try {
          await api('/api/wallpapers/upload', {
            method: 'POST',
            headers: {
              'Content-Type': file.type || 'application/octet-stream',
              'x-theme': theme,
              'x-filename': encodeURIComponent(file.name),
            },
            body: file,
          });
          okCount++;
        } catch (err) {
          toast(`上传 ${file.name} 失败: ${err.message}`, 'err');
        }
      }
      if (okCount > 0) {
        const label = theme === 'dark' ? '深色壁纸' : '浅色壁纸';
        toast(`已添加 ${okCount} 张${label}`, 'ok');
        await Promise.all([loadWallpapers(), refreshGitBadge()]);
      }
    });

    // LaTeX palette controls
    els.btnLatexPalette.addEventListener('click', () => toggleLatexPalette());
    els.btnCloseLatex.addEventListener('click', () => toggleLatexPalette(false));
    els.latexTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.ltab');
      if (!tab) return;
      state.latexCat = tab.dataset.cat;
      els.latexTabs.querySelectorAll('.ltab').forEach((b) => b.classList.toggle('is-active', b === tab));
      renderLatexPalette();
    });

    // Editor typing, shortcuts, paste image, drag & drop image
    els.mdEditor.addEventListener('input', () => {
      if (!state.currentDoc) return;
      state.currentDoc.body = els.mdEditor.value;
      markDirty();
      schedulePreview();
    });

    els.mdEditor.addEventListener('keydown', (e) => {
      // Tab inserts 2 spaces
      if (e.key === 'Tab') {
        e.preventDefault();
        replaceSelection('  ');
        return;
      }
      // Wrapping selected text with $
      if (e.key === '$' && els.mdEditor.selectionStart !== els.mdEditor.selectionEnd) {
        e.preventDefault();
        wrapSelection('$', '$');
        return;
      }
      // Smart Enter continuation for lists
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        const pos = els.mdEditor.selectionStart;
        const lineStart = els.mdEditor.value.lastIndexOf('\n', pos - 1) + 1;
        const line = els.mdEditor.value.slice(lineStart, pos);
        const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (listMatch) {
          e.preventDefault();
          if (!listMatch[3].trim()) {
            // Empty list item -> exit list
            els.mdEditor.setRangeText('\n', lineStart, pos, 'end');
          } else {
            const nextMarker = /^\d+\.$/.test(listMatch[2]) ? `${parseInt(listMatch[2], 10) + 1}.` : listMatch[2];
            replaceSelection(`\n${listMatch[1]}${nextMarker} `);
          }
          state.currentDoc.body = els.mdEditor.value;
          markDirty();
          schedulePreview();
        }
      }
    });

    // Ctrl+V / Cmd+V Typora-style instant screenshot / image paste
    function extractClipboardImages(clipboardData) {
      const files = [];
      const seen = new Set();
      const add = (f) => {
        if (!f) return;
        const isImg = (f.type && f.type.startsWith('image/')) || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(f.name || '');
        if (!isImg) return;
        const sig = `${f.name}:${f.size}:${f.type}`;
        if (seen.has(sig)) return;
        seen.add(sig);
        files.push(f);
      };
      for (const it of Array.from(clipboardData?.items || [])) {
        if (it.kind === 'file') add(it.getAsFile());
      }
      for (const f of Array.from(clipboardData?.files || [])) {
        add(f);
      }
      return files;
    }

    document.addEventListener('paste', async (e) => {
      const imgFiles = extractClipboardImages(e.clipboardData);
      if (!imgFiles.length) return;

      const active = document.activeElement;
      const inModal = active?.closest('.modal-backdrop');
      if (inModal) return;

      // Pasting while focused inside the gallery pre-uploads to the article asset folder without inserting
      const inGallery = active?.closest('#panel-images') && active !== els.assetDirInput;
      const inOtherInput =
        active &&
        active !== els.mdEditor &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable);

      if (inOtherInput && !inGallery) return;

      e.preventDefault();
      await uploadAndInsertImages(imgFiles, !inGallery);
    });

    // Drag & Drop image upload
    let dragDepth = 0;
    els.editorStage.addEventListener('dragenter', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        dragDepth++;
        els.dropOverlay.classList.remove('hidden');
      }
    });
    els.editorStage.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
      }
    });
    els.editorStage.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.dropOverlay.classList.add('hidden');
    });
    els.editorStage.addEventListener('drop', async (e) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragDepth = 0;
      els.dropOverlay.classList.add('hidden');
      await uploadAndInsertImages(e.dataTransfer.files, true);
    });

    // Proportional Scroll Sync
    els.mdEditor.addEventListener('scroll', () => {
      if (!els.chkSyncScroll.checked || state.syncScrollLock) return;
      const maxEd = els.mdEditor.scrollHeight - els.mdEditor.clientHeight;
      const maxPv = els.previewScroll.scrollHeight - els.previewScroll.clientHeight;
      if (maxEd <= 0 || maxPv <= 0) return;
      state.syncScrollLock = true;
      els.previewScroll.scrollTop = (els.mdEditor.scrollTop / maxEd) * maxPv;
      requestAnimationFrame(() => {
        state.syncScrollLock = false;
      });
    });

    // New Document Modal
    els.btnNewDoc.addEventListener('click', () => {
      const isTalk = state.sidebarTab === 'talk';
      els.modalNewTitle.textContent = isTalk ? '新建简单小句子' : '新建博客文章';
      els.newBlogFields.classList.toggle('hidden', isTalk);
      els.newTalkFields.classList.toggle('hidden', !isTalk);
      els.newTitle.required = !isTalk;

      if (isTalk) {
        els.newTalkUpdate.value = nowTalkStr();
        els.newTalkFilename.value = `${todayStr()}-${String(new Date().getHours()).padStart(2, '0')}${String(new Date().getMinutes()).padStart(2, '0')}.md`;
        els.newTalkBody.value = '';
      } else {
        els.newTitle.value = '';
        els.newFilename.value = '';
        els.newDescription.value = '';
        els.newCategory.value = '';
        els.newTemplate.value = 'blank';
      }

      openModal(els.modalNewDoc);
      setTimeout(() => (isTalk ? els.newTalkBody : els.newTitle).focus(), 40);
    });

    els.formNewDoc.addEventListener('submit', async (e) => {
      e.preventDefault();
      const isTalk = state.sidebarTab === 'talk';

      try {
        let created;
        if (isTalk) {
          created = await api('/api/post', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'talk',
              relPath: els.newTalkFilename.value.trim() || `${nowTalkStr().replace(/:/g, '')}.md`,
              frontmatter: {
                update: els.newTalkUpdate.value.trim() || nowTalkStr(),
              },
              body: els.newTalkBody.value.trim() || '记录此刻的想法…',
            }),
          });
        } else {
          const title = els.newTitle.value.trim();
          const tpl = els.newTemplate.value;
          let starterBody = '';
          if (tpl === 'life') {
            starterBody = `## 引言\n\n写下这次经历的契机与第一印象…\n\n## 照片与片段\n\n> 直接 **Ctrl+V** 粘贴截图或拖拽照片到这里即可自动压缩插图。\n\n## 后记\n\n一些零碎的感想。\n`;
          } else if (tpl === 'math') {
            starterBody = `## 问题背景\n\n这里可以用行内公式 $f(x) = \\sum_{i=1}^n a_i x^i$ 描述直觉。\n\n## 核心推导\n\n$$\n\\dfrac{\\Gamma \\vdash e_1 : \\tau_1 \\to \\tau_2 \\quad \\Gamma \\vdash e_2 : \\tau_1}{\\Gamma \\vdash e_1\\,e_2 : \\tau_2}\n$$\n\n## 小结\n\n总结与延伸思考。\n`;
          }
          created = await api('/api/post', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'blog',
              relPath: els.newFilename.value.trim() || title,
              frontmatter: {
                title,
                description: els.newDescription.value.trim() || title,
                pubDate: todayStr(),
                category: els.newCategory.value.trim(),
                tags: [],
              },
              body: starterBody,
            }),
          });
        }

        closeModal(els.modalNewDoc);
        const targetType = isTalk ? 'talk' : 'blog';
        await Promise.all([loadPosts(targetType), refreshGitBadge()]);
        await openDocument(targetType, created.relPath, true);
        toast(`已创建 ${created.relPath}`, 'ok');
        els.mdEditor.focus();
      } catch (err) {
        toast(`创建失败: ${err.message}`, 'err', 4000);
      }
    });

    // Astro Preview Controls
    els.btnStartAstroNow.addEventListener('click', ensureAstroStartedAndShow);
    els.btnToggleAstro.addEventListener('click', async () => {
      if (state.astro.running) {
        try {
          await api('/api/preview/stop', { method: 'POST' });
          state.astro.running = false;
          updateAstroIndicators();
          toast('已停止 Astro 实景预览服务', 'info');
        } catch (err) {
          toast(err.message, 'err');
        }
      } else {
        setViewMode('astro');
      }
    });

    document.querySelectorAll('.astro-nav-pills .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.astro.running) loadAstroIframe(btn.dataset.astroPath);
      });
    });

    document.querySelectorAll('.vp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        els.astroStage.dataset.vp = btn.dataset.vp;
        document.querySelectorAll('.vp-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    els.btnAstroReload.addEventListener('click', async () => {
      if (state.dirty) await saveCurrentDocument(true);
      if (state.astro.running) {
        const cur = els.astroIframe.src;
        els.astroIframe.src = 'about:blank';
        setTimeout(() => {
          els.astroIframe.src = cur || `${getAstroBaseUrl()}${resolveAstroPath('current')}`;
        }, 40);
      } else {
        ensureAstroStartedAndShow();
      }
    });

    // Publish Modal Controls
    els.btnGitRefresh.addEventListener('click', async () => {
      const g = await refreshGitBadge();
      if (g) renderPublishModal(g);
    });

    els.chkSelectAllFiles.addEventListener('change', () => {
      const checked = els.chkSelectAllFiles.checked;
      document.querySelectorAll('.git-file-chk').forEach((el) => {
        el.checked = checked;
      });
    });

    document.querySelectorAll('.prefix-chips .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prefix = btn.dataset.prefix;
        const cur = els.commitMessage.value.replace(/^[a-z]+:\s*/i, '');
        els.commitMessage.value = `${prefix}${cur}`;
        els.commitMessage.focus();
      });
    });

    els.btnGitPull.addEventListener('click', async () => {
      els.btnGitPull.disabled = true;
      els.btnGitPull.textContent = '拉取中…';
      try {
        await api('/api/git/pull', { method: 'POST' });
        toast('已从远程拉取最新内容', 'ok');
        await Promise.all([loadPosts('blog'), loadPosts('talk')]);
        const g = await refreshGitBadge();
        if (g) renderPublishModal(g);
      } catch (err) {
        toast(`拉取失败: ${err.message}`, 'err', 4500);
      } finally {
        els.btnGitPull.disabled = false;
        els.btnGitPull.textContent = '拉取远程';
      }
    });

    els.btnTestBuild.addEventListener('click', async () => {
      els.btnTestBuild.disabled = true;
      els.btnTestBuild.textContent = '构建中…';
      els.publishResult.classList.add('hidden');
      try {
        const res = await api('/api/build', { method: 'POST' });
        els.publishResult.className = 'publish-result is-ok';
        els.publishResult.innerHTML = `<strong>✓ Astro 生产构建通过 (${(res.durationMs / 1000).toFixed(2)}s)</strong><div>所有页面、公式与图片均构建正常，可以放心发布。</div>`;
        els.publishResult.classList.remove('hidden');
      } catch (err) {
        els.publishResult.className = 'publish-result is-err';
        els.publishResult.innerHTML = `<strong>构建检查未通过</strong><pre>${escapeHtml(err.message)}</pre>`;
        els.publishResult.classList.remove('hidden');
      } finally {
        els.btnTestBuild.disabled = false;
        els.btnTestBuild.textContent = '测试构建';
      }
    });

    els.btnDoPublish.addEventListener('click', executePublish);

    // Quick Talk Publisher Controls
    els.btnQuickTalk.addEventListener('click', openQuickTalkModal);
    els.qtTextarea.addEventListener('input', updateQtCharCount);
    els.qtTextarea.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        uploadAndInsertQtImages(files);
      }
    });
    els.qtTextarea.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    });
    els.qtTextarea.addEventListener('drop', (e) => {
      const files = e.dataTransfer?.files;
      if (files && files.length) {
        e.preventDefault();
        uploadAndInsertQtImages(files);
      }
    });
    els.qtTextarea.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitQuickTalk(false);
      }
    });
    els.btnQtAddImg.addEventListener('click', () => els.fileInputQt.click());
    els.fileInputQt.addEventListener('change', () => {
      uploadAndInsertQtImages(els.fileInputQt.files);
      els.fileInputQt.value = '';
    });
    els.btnQtNow.addEventListener('click', () => {
      els.qtUpdate.value = nowTalkStr();
    });
    els.btnQtSave.addEventListener('click', () => submitQuickTalk(false));
    els.btnQtPublish.addEventListener('click', () => submitQuickTalk(true));

    // Export Mobile Long Image Controls
    els.btnExportLong.addEventListener('click', openExportLongModal);
    els.btnPreviewExportLong.addEventListener('click', openExportLongModal);
    els.exportTheme.addEventListener('change', () => {
      els.modalExportLong.dataset.userPickedTheme = '1';
      renderExportPoster();
    });
    els.exportWidth.addEventListener('change', renderExportPoster);
    els.exportScale.addEventListener('change', updateExportPosterDimensions);
    els.exportShowFooter.addEventListener('change', renderExportPoster);
    els.btnCopyLongImg.addEventListener('click', () => handleExportLongImage('copy'));
    els.btnDownloadLongImg.addEventListener('click', () => handleExportLongImage('download'));

    // Modal close buttons & backdrop click
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => closeModal($(btn.dataset.close)));
    });
    [els.modalNewDoc, els.modalPublish, els.modalRename, els.modalExportLong, els.modalQuickTalk].forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) closeModal(m);
      });
    });

    // Lightbox close
    els.lightboxClose.addEventListener('click', closeLightbox);
    els.imgLightbox.addEventListener('click', (e) => {
      if (e.target === els.imgLightbox) closeLightbox();
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === 'Escape') {
        if (!els.imgLightbox.classList.contains('hidden')) closeLightbox();
        else if (!els.modalQuickTalk.classList.contains('hidden')) closeModal(els.modalQuickTalk);
        else if (!els.modalExportLong.classList.contains('hidden')) closeModal(els.modalExportLong);
        else if (!els.modalPublish.classList.contains('hidden')) closeModal(els.modalPublish);
        else if (!els.modalNewDoc.classList.contains('hidden')) closeModal(els.modalNewDoc);
        else if (!els.modalRename.classList.contains('hidden')) closeModal(els.modalRename);
        else if (state.latexOpen) toggleLatexPalette(false);
        return;
      }

      if (!mod) return;
      const k = e.key.toLowerCase();

      if (k === 's') {
        e.preventDefault();
        saveCurrentDocument(false);
      } else if (k === 'l') {
        e.preventDefault();
        toggleLatexPalette();
      } else if (k === 'm' && e.shiftKey) {
        e.preventDefault();
        runToolbarAction('math-block');
      } else if (k === 'm') {
        e.preventDefault();
        runToolbarAction('math-inline');
      } else if (k === 'p' && e.shiftKey) {
        e.preventDefault();
        openPublishModal();
      } else if (k === 'b' && document.activeElement === els.mdEditor) {
        e.preventDefault();
        runToolbarAction('bold');
      } else if (k === 'i' && document.activeElement === els.mdEditor) {
        e.preventDefault();
        runToolbarAction('italic');
      } else if (k === 'k' && document.activeElement === els.mdEditor) {
        e.preventDefault();
        runToolbarAction('link');
      } else if (e.key === '\\') {
        e.preventDefault();
        els.sidebar.classList.toggle('is-collapsed');
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (state.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // ────────────────────────── Boot ──────────────────────────

  async function init() {
    initSplitResizer();
    bindEvents();

    try {
      const info = await api('/api/info');
      if (info.site) {
        state.site = info.site;
        els.brandName.textContent = `${info.site.name} Studio`;
        if (info.site.url) els.linkLiveSite.href = info.site.url;
      }
      if (info.preview) {
        state.astro.running = Boolean(info.preview.running);
        state.astro.port = info.preview.port || 4321;
        updateAstroIndicators();
      }
      if (info.git?.github) {
        state.github = info.git.github;
        els.linkGithubRepo.href = info.git.github.url;
      }
    } catch (err) {
      toast(`初始化连接失败: ${err.message}`, 'err', 5000);
    }

    await Promise.all([loadPosts('blog'), loadPosts('talk'), refreshGitBadge()]);

    if (state.posts.blog.length > 0) {
      await openDocument('blog', state.posts.blog[0].relPath, true);
    } else if (state.posts.talk.length > 0) {
      setSidebarTab('talk');
      await openDocument('talk', state.posts.talk[0].relPath, true);
    } else {
      renderPreviewNow();
    }
  }

  init();
})();
