/**
 * text-editor.js
 * Selection-aware word/text formatting controller with clean removal/toggling.
 */

export class TextEditorManager {
  constructor({ controlsContainer, getActiveTextObject, onChange }) {
    this.controlsContainer = controlsContainer;
    this.getActiveTextObject = getActiveTextObject;
    this.onChange = onChange;

    this.controls = {
      blockType: document.getElementById('fmt-block-type'),
      fontFamily: document.getElementById('fmt-font-family'),
      fontSize: document.getElementById('fmt-font-size'),
      bold: document.getElementById('fmt-bold'),
      italic: document.getElementById('fmt-italic'),
      underline: document.getElementById('fmt-underline'),
      clear: document.getElementById('fmt-clear'),
      color: document.getElementById('fmt-color'),
      listMode: document.getElementById('fmt-list-mode'),
      alignButtons: document.querySelectorAll('.fmt-align-btn')
    };

    this.savedRanges = new Map();
    this._bindSelectionTracking();
    this._bindToolbarEvents();
  }

  createDefaultTextData() {
    return {
      html: '',
      blockType: 'p',
      fontFamily: 'Open Sans',
      fontSize: '16px',
      color: '#1e3a4c',
      align: 'left',
      listMode: 'none',
      bold: false,
      italic: false,
      underline: false
    };
  }

  renderIntoObject(wsObj, bodyEl, autoFocus = false) {
    const data = Object.assign(this.createDefaultTextData(), wsObj.data || {});
    wsObj.data = data;

    const contentEl = document.createElement('div');
    contentEl.className = 'text-block-content';
    contentEl.contentEditable = 'true';
    contentEl.dataset.objId = wsObj.id;
    contentEl.innerHTML = data.html || '';

    this._applyBoxStyles(contentEl, data);

    const syncHtml = () => {
      data.html = contentEl.innerHTML;
      this._saveCurrentRangeForElement(contentEl);
      if (this.onChange) this.onChange();
    };

    contentEl.addEventListener('input', syncHtml);
    contentEl.addEventListener('mouseup', () => {
      this._saveCurrentRangeForElement(contentEl);
      this._syncToolbarFromSelection(contentEl, data);
    });
    contentEl.addEventListener('keyup', () => {
      this._saveCurrentRangeForElement(contentEl);
      this._syncToolbarFromSelection(contentEl, data);
    });

    bodyEl.appendChild(contentEl);

    if (autoFocus) {
      requestAnimationFrame(() => contentEl.focus());
    }
  }

  syncToolbar(wsObj) {
    if (!wsObj || wsObj.type !== 'text') {
      this.controlsContainer.classList.add('hidden');
      return;
    }

    const data = Object.assign(this.createDefaultTextData(), wsObj.data || {});
    this.controlsContainer.classList.remove('hidden');

    this.controls.listMode.value = data.listMode || 'none';
    this.controls.alignButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.align === (data.align || 'left'));
    });

    const contentEl = this._getContentEl(wsObj.id);
    if (contentEl) {
      this._syncToolbarFromSelection(contentEl, data);
    }
  }

  _getContentEl(objId) {
    return document.querySelector(`.text-block-content[data-obj-id="${objId}"]`);
  }

  _bindSelectionTracking() {
    document.addEventListener('selectionchange', () => {
      const wsObj = this.getActiveTextObject();
      if (!wsObj) return;
      const contentEl = this._getContentEl(wsObj.id);
      if (!contentEl) return;
      this._saveCurrentRangeForElement(contentEl);
    });
  }

  _saveCurrentRangeForElement(contentEl) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (contentEl.contains(range.commonAncestorContainer)) {
      this.savedRanges.set(contentEl.dataset.objId, range.cloneRange());
    }
  }

  _restoreRangeForElement(contentEl) {
    const saved = this.savedRanges.get(contentEl.dataset.objId);
    const sel = window.getSelection();
    if (!sel) return null;

    if (saved && contentEl.contains(saved.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(saved.cloneRange());
      return sel.getRangeAt(0);
    }

    if (sel.rangeCount > 0 && contentEl.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      return sel.getRangeAt(0);
    }

    return null;
  }

  _getEnclosingFmtSpan(node, contentEl) {
    const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    const span = el?.closest?.('span[data-fmt-span]') || null;
    return span && contentEl.contains(span) ? span : null;
  }

  _isSpanBold(span) {
    return span?.dataset?.bold === 'true' || span?.style?.fontWeight === '700';
  }

  _isSpanItalic(span) {
    return span?.dataset?.italic === 'true' || span?.style?.fontStyle === 'italic';
  }

  _isSpanUnderline(span) {
    return (
      span?.dataset?.underline === 'true' ||
      (span?.style?.textDecoration || '').includes('underline')
    );
  }

  _syncToolbarFromSelection(contentEl, fallbackData) {
    const range = this._restoreRangeForElement(contentEl);
    const span = range ? this._getEnclosingFmtSpan(range.startContainer, contentEl) : null;

    this.controls.blockType.value = span?.dataset?.heading || 'p';
    this.controls.fontFamily.value =
      span?.dataset?.fontFamily || fallbackData.fontFamily || 'Open Sans';
    this.controls.fontSize.value = span?.dataset?.fontSize || fallbackData.fontSize || '16px';
    this.controls.color.value = span?.dataset?.color || fallbackData.color || '#1e3a4c';

    this.controls.bold.classList.toggle('active', this._isSpanBold(span));
    this.controls.italic.classList.toggle('active', this._isSpanItalic(span));
    this.controls.underline.classList.toggle('active', this._isSpanUnderline(span));
  }

  _applyBoxStyles(contentEl, data) {
    contentEl.className = 'text-block-content';
    contentEl.style.fontFamily = `'${data.fontFamily || 'Open Sans'}', sans-serif`;
    contentEl.style.fontSize = data.fontSize || '16px';
    contentEl.style.color = data.color || '#1e3a4c';
    contentEl.style.textAlign = data.align || 'left';
  }

  _cleanOrUnwrapSpan(span) {
    if (!span || !span.parentNode) return;

    const hasHeading = span.dataset.heading && span.dataset.heading !== 'p';
    const hasFontFamily = Boolean(span.dataset.fontFamily);
    const hasFontSize = Boolean(span.dataset.fontSize);
    const hasColor = Boolean(span.dataset.color);
    const hasBold = span.dataset.bold === 'true';
    const hasItalic = span.dataset.italic === 'true';
    const hasUnderline = span.dataset.underline === 'true';

    const anyStyleActive =
      hasHeading ||
      hasFontFamily ||
      hasFontSize ||
      hasColor ||
      hasBold ||
      hasItalic ||
      hasUnderline;

    if (!anyStyleActive) {
      const parent = span.parentNode;
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
    }
  }

  _clearAllFormattingOnSelection(contentEl) {
    const range = this._restoreRangeForElement(contentEl);
    if (!range || range.collapsed) return;

    const startSpan = this._getEnclosingFmtSpan(range.startContainer, contentEl);
    const extracted = range.extractContents();
    const wrapper = document.createElement('span');
    wrapper.appendChild(extracted);

    wrapper.querySelectorAll('span[data-fmt-span]').forEach((span) => {
      const parent = span.parentNode;
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
    });

    const plainText = wrapper.textContent || '';
    if (plainText) {
      range.insertNode(document.createTextNode(plainText));
    }

    if (startSpan && startSpan.isConnected && !startSpan.textContent) {
      startSpan.remove();
    }

    this._normalizeContent(contentEl);
  }

  _applyToSelection(contentEl, { isActiveCheck, applyStyle, removeStyle }) {
    const range = this._restoreRangeForElement(contentEl);
    if (!range || range.collapsed) return false;

    const startSpan = this._getEnclosingFmtSpan(range.startContainer, contentEl);
    const endSpan = this._getEnclosingFmtSpan(range.endContainer, contentEl);

    if (startSpan && startSpan === endSpan && isActiveCheck && isActiveCheck(startSpan)) {
      const fullText = startSpan.textContent || '';
      const selText = range.toString();

      if (selText === fullText) {
        removeStyle(startSpan);
        this._cleanOrUnwrapSpan(startSpan);
        this._normalizeContent(contentEl);
        return true;
      }

      const extracted = range.extractContents();
      const tempWrapper = document.createElement('span');
      tempWrapper.appendChild(extracted);
      tempWrapper.querySelectorAll('span[data-fmt-span]').forEach((childSpan) => {
        removeStyle(childSpan);
        this._cleanOrUnwrapSpan(childSpan);
      });

      const fragment = document.createDocumentFragment();
      while (tempWrapper.firstChild) {
        fragment.appendChild(tempWrapper.firstChild);
      }
      range.insertNode(fragment);
      this._cleanOrUnwrapSpan(startSpan);
      this._normalizeContent(contentEl);
      return true;
    }

    const extracted = range.extractContents();
    const span = document.createElement('span');
    span.dataset.fmtSpan = 'true';
    span.appendChild(extracted);

    span.querySelectorAll('span[data-fmt-span]').forEach((inner) => {
      removeStyle(inner);
      this._cleanOrUnwrapSpan(inner);
    });

    applyStyle(span);
    this._cleanOrUnwrapSpan(span);

    range.insertNode(span);
    this._normalizeContent(contentEl);

    if (span.isConnected) {
      const newRange = document.createRange();
      newRange.selectNodeContents(span);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(newRange);
      }
      this.savedRanges.set(contentEl.dataset.objId, newRange.cloneRange());
    }

    return true;
  }

  _normalizeContent(contentEl) {
    contentEl.querySelectorAll('span[data-fmt-span]').forEach((span) => {
      if (!span.textContent && span.children.length === 0) {
        span.remove();
      }
    });
    contentEl.normalize();
  }

  _applyListModeToContent(contentEl, data) {
    const rawText = contentEl.innerText || '';
    const lines = rawText
      .split('\n')
      .map((line) => line.trim())
      .filter((line, idx) => line.length > 0 || idx === 0);

    if (data.listMode === 'none') {
      contentEl.innerHTML = lines.map((l) => this._escapeHtml(l)).join('<br>');
    } else if (data.listMode === 'number') {
      const items = (lines.length ? lines : [''])
        .map((l) => `<li>${this._escapeHtml(l)}</li>`)
        .join('');
      contentEl.innerHTML = `<ol>${items}</ol>`;
    } else {
      const cls =
        data.listMode === 'dash'
          ? ' class="custom-dash-list"'
          : data.listMode === 'gt'
          ? ' class="custom-gt-list"'
          : '';
      const items = (lines.length ? lines : [''])
        .map((l) => `<li>${this._escapeHtml(l)}</li>`)
        .join('');
      contentEl.innerHTML = `<ul${cls}>${items}</ul>`;
    }

    data.html = contentEl.innerHTML;
  }

  _escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  _bindToolbarEvents() {
    const headingSpecs = {
      h1: { size: '32px', weight: '700' },
      h2: { size: '26px', weight: '700' },
      h3: { size: '22px', weight: '700' },
      h4: { size: '19px', weight: '600' },
      h5: { size: '17px', weight: '600' },
      h6: { size: '15px', weight: '700' }
    };

    const runOnSelection = (config, rebuildList = false) => {
      const wsObj = this.getActiveTextObject();
      if (!wsObj || wsObj.type !== 'text') return;
      const contentEl = this._getContentEl(wsObj.id);
      if (!contentEl) return;

      if (rebuildList) {
        this._applyListModeToContent(contentEl, wsObj.data);
      } else {
        this._applyToSelection(contentEl, config);
      }

      wsObj.data.html = contentEl.innerHTML;
      this.syncToolbar(wsObj);
      if (this.onChange) this.onChange();
    };

    this.controls.blockType.addEventListener('change', (e) => {
      const level = e.target.value;
      const spec = headingSpecs[level];

      runOnSelection({
        isActiveCheck: (span) =>
          level === 'p' ? Boolean(span.dataset.heading) : span.dataset.heading === level,
        applyStyle: (span) => {
          if (level === 'p') {
            delete span.dataset.heading;
            delete span.dataset.fontSize;
            span.style.fontSize = '';
            if (span.dataset.autoHeadingBold === 'true') {
              delete span.dataset.bold;
              delete span.dataset.autoHeadingBold;
              span.style.fontWeight = '';
            }
          } else {
            span.dataset.heading = level;
            span.dataset.fontSize = spec.size;
            span.style.fontSize = spec.size;
            if (span.dataset.bold !== 'true') {
              span.dataset.bold = 'true';
              span.dataset.autoHeadingBold = 'true';
              span.style.fontWeight = spec.weight;
            }
          }
        },
        removeStyle: (span) => {
          delete span.dataset.heading;
          delete span.dataset.fontSize;
          span.style.fontSize = '';
          if (span.dataset.autoHeadingBold === 'true') {
            delete span.dataset.bold;
            delete span.dataset.autoHeadingBold;
            span.style.fontWeight = '';
          }
        }
      });
    });

    this.controls.fontFamily.addEventListener('change', (e) => {
      const family = e.target.value;
      runOnSelection({
        applyStyle: (span) => {
          if (family === 'Open Sans') {
            delete span.dataset.fontFamily;
            span.style.fontFamily = '';
          } else {
            span.dataset.fontFamily = family;
            span.style.fontFamily = `'${family}', sans-serif`;
          }
        },
        removeStyle: (span) => {
          delete span.dataset.fontFamily;
          span.style.fontFamily = '';
        }
      });
    });

    this.controls.fontSize.addEventListener('change', (e) => {
      const size = e.target.value;
      runOnSelection({
        applyStyle: (span) => {
          span.dataset.fontSize = size;
          span.style.fontSize = size;
        },
        removeStyle: (span) => {
          delete span.dataset.fontSize;
          span.style.fontSize = '';
        }
      });
    });

    this.controls.bold.addEventListener('click', () => {
      runOnSelection({
        isActiveCheck: (span) => this._isSpanBold(span),
        applyStyle: (span) => {
          span.dataset.bold = 'true';
          span.style.fontWeight = '700';
        },
        removeStyle: (span) => {
          delete span.dataset.bold;
          delete span.dataset.autoHeadingBold;
          span.style.fontWeight = '';
        }
      });
    });

    this.controls.italic.addEventListener('click', () => {
      runOnSelection({
        isActiveCheck: (span) => this._isSpanItalic(span),
        applyStyle: (span) => {
          span.dataset.italic = 'true';
          span.style.fontStyle = 'italic';
        },
        removeStyle: (span) => {
          delete span.dataset.italic;
          span.style.fontStyle = '';
        }
      });
    });

    this.controls.underline.addEventListener('click', () => {
      runOnSelection({
        isActiveCheck: (span) => this._isSpanUnderline(span),
        applyStyle: (span) => {
          span.dataset.underline = 'true';
          span.style.textDecoration = 'underline';
        },
        removeStyle: (span) => {
          delete span.dataset.underline;
          span.style.textDecoration = '';
        }
      });
    });

    this.controls.clear?.addEventListener('click', () => {
      const wsObj = this.getActiveTextObject();
      if (!wsObj || wsObj.type !== 'text') return;
      const contentEl = this._getContentEl(wsObj.id);
      if (!contentEl) return;

      this._clearAllFormattingOnSelection(contentEl);
      wsObj.data.html = contentEl.innerHTML;
      this.syncToolbar(wsObj);
      if (this.onChange) this.onChange();
    });

    this.controls.color.addEventListener('input', (e) => {
      const hex = e.target.value;
      runOnSelection({
        applyStyle: (span) => {
          span.dataset.color = hex;
          span.style.color = hex;
        },
        removeStyle: (span) => {
          delete span.dataset.color;
          span.style.color = '';
        }
      });
    });

    this.controls.listMode.addEventListener('change', (e) => {
      const wsObj = this.getActiveTextObject();
      if (!wsObj || wsObj.type !== 'text') return;
      wsObj.data.listMode = e.target.value;
      runOnSelection({}, true);
    });

    this.controls.alignButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const wsObj = this.getActiveTextObject();
        if (!wsObj || wsObj.type !== 'text') return;
        const contentEl = this._getContentEl(wsObj.id);
        wsObj.data.align = btn.dataset.align;
        if (contentEl) {
          contentEl.style.textAlign = wsObj.data.align;
          wsObj.data.html = contentEl.innerHTML;
        }
        this.syncToolbar(wsObj);
        if (this.onChange) this.onChange();
      });
    });
  }
}
