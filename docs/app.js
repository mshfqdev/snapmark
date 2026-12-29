(() => {
  'use strict';

  const REPO = 'mshfqdev/snapmark';
  const FALLBACK_API = `https://api.github.com/repos/${REPO}/releases/latest`;

  const el = {
    releaseTagTop: document.getElementById('releaseTagTop'),
    releaseDateTop: document.getElementById('releaseDateTop'),
    liveBadge: document.getElementById('liveBadge'),
    downloadApkBtn: document.getElementById('downloadApkBtn'),
    downloadBtnLabel: document.getElementById('downloadBtnLabel'),
    installDownloadLink: document.getElementById('installDownloadLink'),
    releasePageLink: document.getElementById('releasePageLink'),
    apkSizeInline: document.getElementById('apkSizeInline'),
    statVersion: document.getElementById('statVersion'),
    statSize: document.getElementById('statSize'),
    specVersion: document.getElementById('specVersion'),
    specDate: document.getElementById('specDate'),
    specSize: document.getElementById('specSize'),
    specsSubtitle: document.getElementById('specsSubtitle'),
    apkSha256: document.getElementById('apkSha256'),
    copyHashBtn: document.getElementById('copyHashBtn'),
    notesTag: document.getElementById('notesTag'),
    releaseNotesBody: document.getElementById('releaseNotesBody'),
    footerStamp: document.getElementById('footerStamp'),
    rubberStampVer: document.querySelector('.rubber-stamp strong'),
    toggleSpecimenBtn: document.getElementById('toggleSpecimenBtn'),
    specimenOverlay: document.getElementById('specimenOverlay'),
  };

  function formatKB(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '654 KB';
    if (bytes < 1024 * 1024) {
      return `${Math.round(bytes / 1024)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatLongDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '29 Dec 2026';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatIsoDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '2026-12-29';
    return d.toISOString().slice(0, 10);
  }

  function escapeHtml(text) {
    return text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function renderMarkdownNotes(rawBody) {
    if (!rawBody || !rawBody.trim()) return;
    const lines = rawBody.trim().split(/\r?\n/);
    const htmlParts = [];
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        if (inList) {
          htmlParts.push('</ul>');
          inList = false;
        }
        continue;
      }

      if (/^[-*]\s+/.test(trimmed)) {
        if (!inList) {
          htmlParts.push('<ul>');
          inList = true;
        }
        const item = escapeHtml(trimmed.replace(/^[-*]\s+/, ''))
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/`(.+?)`/g, '<code>$1</code>');
        htmlParts.push(`<li>${item}</li>`);
      } else {
        if (inList) {
          htmlParts.push('</ul>');
          inList = false;
        }
        const para = escapeHtml(trimmed)
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/`(.+?)`/g, '<code>$1</code>');
        htmlParts.push(`<p>${para}</p>`);
      }
    }
    if (inList) htmlParts.push('</ul>');
    el.releaseNotesBody.innerHTML = htmlParts.join('');
  }

  // Specimen watermark toggle
  if (el.toggleSpecimenBtn && el.specimenOverlay) {
    el.toggleSpecimenBtn.addEventListener('click', () => {
      const isVisible = !el.specimenOverlay.classList.contains('is-hidden');
      el.specimenOverlay.classList.toggle('is-hidden', isVisible);
      el.toggleSpecimenBtn.textContent = isVisible ? 'Show mark' : 'Hide mark';
      el.toggleSpecimenBtn.setAttribute('aria-pressed', String(!isVisible));
    });
  }

  // Copy SHA-256 checksum
  if (el.copyHashBtn && el.apkSha256) {
    el.copyHashBtn.addEventListener('click', async () => {
      const text = el.apkSha256.textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        el.copyHashBtn.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(el.apkSha256);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        el.copyHashBtn.textContent = 'Selected';
      }
      window.setTimeout(() => {
        el.copyHashBtn.textContent = 'Copy hash';
      }, 2000);
    });
  }

  // Silently sync latest release info from GitHub Releases API
  async function syncLatestRelease() {
    try {
      const res = await fetch(FALLBACK_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return;
      const release = await res.json();
      const apkAsset = Array.isArray(release.assets)
        ? release.assets.find((a) => a.name && a.name.toLowerCase().endsWith('.apk'))
        : null;

      if (release.tag_name) {
        const tag = release.tag_name;
        el.releaseTagTop.textContent = tag;
        el.statVersion.textContent = tag;
        el.specVersion.textContent = tag;
        el.notesTag.textContent = tag;
        if (el.rubberStampVer) el.rubberStampVer.textContent = tag;
      }

      if (release.published_at) {
        el.releaseDateTop.textContent = formatLongDate(release.published_at);
        el.specDate.textContent = formatIsoDate(release.published_at);
      }

      if (release.html_url) {
        el.releasePageLink.href = release.html_url;
      }

      if (apkAsset) {
        el.downloadApkBtn.href = apkAsset.browser_download_url;
        el.installDownloadLink.href = apkAsset.browser_download_url;
        el.installDownloadLink.textContent = apkAsset.name;
        el.downloadBtnLabel.textContent = `Download ${apkAsset.name}`;

        const humanSize = formatKB(apkAsset.size);
        el.statSize.textContent = humanSize;
        el.apkSizeInline.textContent = humanSize;
        el.specSize.textContent = `${Number(apkAsset.size).toLocaleString('en-US')} bytes`;

        if (typeof apkAsset.digest === 'string' && apkAsset.digest.startsWith('sha256:')) {
          el.apkSha256.textContent = apkAsset.digest.slice('sha256:'.length);
        }
      }

      if (release.body) {
        renderMarkdownNotes(release.body);
      }

      el.specsSubtitle.textContent = 'Live data synced from GitHub Releases.';
      el.footerStamp.textContent = `SYNCED LIVE · ${release.tag_name || 'LATEST'}`;
      el.liveBadge.textContent = 'LIVE RELEASE';
    } catch {
      // Keep pre-filled verified fallback data silently
    }
  }

  syncLatestRelease();
})();
