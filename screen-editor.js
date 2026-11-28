/**
 * screen-editor.js
 * Stage 5: Embedded Screen/Reference widget supporting YouTube embeds,
 * web URLs, address bar navigation, and IndexedDB persistence.
 */

export class ScreenEditorManager {
  constructor({ controlsContainer, getActiveScreenObject, onChange }) {
    this.controlsContainer = controlsContainer;
    this.getActiveScreenObject = getActiveScreenObject;
    this.onChange = onChange;

    this.controls = {
      urlInput: document.getElementById('scr-url-input'),
      loadBtn: document.getElementById('scr-load-btn'),
      openExternalBtn: document.getElementById('scr-open-external')
    };

    this._bindToolbarEvents();
  }

  createDefaultScreenData(url = '') {
    return {
      url: url.trim(),
      title: 'Embedded Screen'
    };
  }

  toEmbedUrl(rawUrl) {
    if (!rawUrl) return '';
    let normalized = rawUrl.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }

    try {
      const parsed = new URL(normalized);
      const host = parsed.hostname.replace(/^www\./, '');

      if (host === 'youtu.be') {
        const videoId = parsed.pathname.split('/').filter(Boolean)[0];
        if (videoId) return `https://www.youtube.com/embed/${videoId}`;
      }

      if (host === 'youtube.com' || host === 'm.youtube.com') {
        if (parsed.pathname === '/watch' && parsed.searchParams.get('v')) {
          return `https://www.youtube.com/embed/${parsed.searchParams.get('v')}`;
        }
        if (parsed.pathname.startsWith('/shorts/')) {
          const id = parsed.pathname.split('/')[2];
          if (id) return `https://www.youtube.com/embed/${id}`;
        }
        if (parsed.pathname.startsWith('/embed/')) {
          return parsed.toString();
        }
      }

      return parsed.toString();
    } catch {
      return '';
    }
  }

  renderIntoObject(wsObj, bodyEl) {
    const data = Object.assign(this.createDefaultScreenData(''), wsObj.data || {});
    wsObj.data = data;

    bodyEl.classList.add('screen-object-body');

    const container = document.createElement('div');
    container.className = 'screen-wrapper';
    container.dataset.objId = wsObj.id;

    const bar = document.createElement('div');
    bar.className = 'screen-address-bar';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'screen-url-field';
    input.placeholder = 'Paste YouTube or https:// URL...';
    input.value = data.url || '';

    const goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'screen-mini-btn';
    goBtn.textContent = 'Go';

    const popBtn = document.createElement('button');
    popBtn.type = 'button';
    popBtn.className = 'screen-mini-btn';
    popBtn.title = 'Open in new browser tab';
    popBtn.textContent = '↗';

    const applyUrl = (nextUrl) => {
      data.url = nextUrl.trim();
      input.value = data.url;
      if (this.getActiveScreenObject()?.id === wsObj.id) {
        this.syncToolbar(wsObj);
      }
      renderViewport();
      if (this.onChange) this.onChange();
    };

    goBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyUrl(input.value);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyUrl(input.value);
      }
    });

    input.addEventListener('pointerdown', (e) => e.stopPropagation());

    popBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetUrl = this.toEmbedUrl(data.url);
      if (targetUrl) {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      }
    });

    bar.appendChild(input);
    bar.appendChild(goBtn);
    bar.appendChild(popBtn);

    const viewport = document.createElement('div');
    viewport.className = 'screen-viewport';

    const renderViewport = () => {
      viewport.innerHTML = '';
      const embedSrc = this.toEmbedUrl(data.url);

      if (!embedSrc) {
        viewport.innerHTML = `
          <div class="screen-placeholder">
            <strong>Screen Frame</strong>
            <span>Enter a YouTube link or webpage URL above to embed it here.</span>
          </div>
        `;
        return;
      }

      const iframe = document.createElement('iframe');
      iframe.className = 'screen-iframe';
      iframe.src = embedSrc;
      iframe.loading = 'lazy';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      viewport.appendChild(iframe);
    };

    renderViewport();
    container.appendChild(bar);
    container.appendChild(viewport);
    bodyEl.appendChild(container);
  }

  syncToolbar(wsObj) {
    if (!wsObj || wsObj.type !== 'screen') {
      this.controlsContainer.classList.add('hidden');
      return;
    }

    this.controlsContainer.classList.remove('hidden');
    this.controls.urlInput.value = wsObj.data?.url || '';
  }

  _bindToolbarEvents() {
    const commitFromToolbar = () => {
      const wsObj = this.getActiveScreenObject();
      if (!wsObj) return;
      wsObj.data.url = (this.controls.urlInput.value || '').trim();
      const bodyEl = document.querySelector(`.ws-object[data-id="${wsObj.id}"] .ws-object-body`);
      if (bodyEl) {
        bodyEl.innerHTML = '';
        this.renderIntoObject(wsObj, bodyEl);
      }
      if (this.onChange) this.onChange();
    };

    this.controls.loadBtn?.addEventListener('click', commitFromToolbar);
    this.controls.urlInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitFromToolbar();
      }
    });

    this.controls.openExternalBtn?.addEventListener('click', () => {
      const wsObj = this.getActiveScreenObject();
      const embedUrl = this.toEmbedUrl(wsObj?.data?.url || '');
      if (embedUrl) {
        window.open(embedUrl, '_blank', 'noopener,noreferrer');
      }
    });
  }
}
