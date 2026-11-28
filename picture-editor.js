/**
 * picture-editor.js
 * Stage 4: Picture object rendering, image upload/compression,
 * aspect ratio reset, fit mode, opacity, and frame border controls.
 */

export class PictureEditorManager {
  constructor({ controlsContainer, getActivePictureObject, onRequestReplace, onChange }) {
    this.controlsContainer = controlsContainer;
    this.getActivePictureObject = getActivePictureObject;
    this.onRequestReplace = onRequestReplace;
    this.onChange = onChange;

    this.controls = {
      fitMode: document.getElementById('pic-fit-mode'),
      opacity: document.getElementById('pic-opacity'),
      borderToggle: document.getElementById('pic-border-toggle'),
      resetRatio: document.getElementById('pic-reset-ratio'),
      replaceBtn: document.getElementById('pic-replace-btn')
    };

    this._bindToolbarEvents();
  }

  createDefaultPictureData({ src, naturalWidth = 400, naturalHeight = 300, caption = '' }) {
    return {
      src,
      naturalWidth,
      naturalHeight,
      fit: 'contain',
      opacity: 1,
      bordered: false,
      caption
    };
  }

  /**
   * Reads a File object, downscales oversized images to keep IndexedDB fast,
   * and resolves with { src, naturalWidth, naturalHeight }.
   */
  readImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Please select a valid image file.'));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.onload = () => {
        const rawUrl = reader.result;
        const img = new Image();
        img.onerror = () => reject(new Error('Could not decode image.'));
        img.onload = () => {
          const maxDim = 1600;
          let targetW = img.naturalWidth || 400;
          let targetH = img.naturalHeight || 300;

          if (targetW > maxDim || targetH > maxDim) {
            const scale = maxDim / Math.max(targetW, targetH);
            targetW = Math.round(targetW * scale);
            targetH = Math.round(targetH * scale);

            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, targetW, targetH);

            const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            resolve({
              src: canvas.toDataURL(outputType, 0.88),
              naturalWidth: targetW,
              naturalHeight: targetH
            });
          } else {
            resolve({
              src: rawUrl,
              naturalWidth: targetW,
              naturalHeight: targetH
            });
          }
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  renderIntoObject(wsObj, bodyEl) {
    const data = Object.assign(
      this.createDefaultPictureData({ src: '' }),
      wsObj.data || {}
    );
    wsObj.data = data;

    bodyEl.classList.add('picture-object-body');

    const wrapper = document.createElement('div');
    wrapper.className = `picture-wrapper ${data.bordered ? 'has-border' : ''}`;
    wrapper.dataset.objId = wsObj.id;

    const img = document.createElement('img');
    img.className = 'picture-img';
    img.src = data.src;
    img.alt = data.caption || 'Inserted picture';
    img.draggable = false;
    img.style.objectFit = data.fit || 'contain';
    img.style.opacity = String(data.opacity ?? 1);

    wrapper.appendChild(img);
    bodyEl.appendChild(wrapper);
  }

  syncToolbar(wsObj) {
    if (!wsObj || wsObj.type !== 'picture') {
      this.controlsContainer.classList.add('hidden');
      return;
    }

    const data = wsObj.data || {};
    this.controlsContainer.classList.remove('hidden');

    this.controls.fitMode.value = data.fit || 'contain';
    this.controls.opacity.value = Math.round((data.opacity ?? 1) * 100);
    this.controls.borderToggle.classList.toggle('active', Boolean(data.bordered));
  }

  _getWrapperEl(objId) {
    return document.querySelector(`.picture-wrapper[data-obj-id="${objId}"]`);
  }

  _bindToolbarEvents() {
    this.controls.fitMode?.addEventListener('change', (e) => {
      const wsObj = this.getActivePictureObject();
      if (!wsObj) return;
      wsObj.data.fit = e.target.value;
      const img = this._getWrapperEl(wsObj.id)?.querySelector('img');
      if (img) img.style.objectFit = wsObj.data.fit;
      if (this.onChange) this.onChange();
    });

    this.controls.opacity?.addEventListener('input', (e) => {
      const wsObj = this.getActivePictureObject();
      if (!wsObj) return;
      const val = Math.max(0.2, Math.min(1, Number(e.target.value) / 100));
      wsObj.data.opacity = val;
      const img = this._getWrapperEl(wsObj.id)?.querySelector('img');
      if (img) img.style.opacity = String(val);
      if (this.onChange) this.onChange();
    });

    this.controls.borderToggle?.addEventListener('click', () => {
      const wsObj = this.getActivePictureObject();
      if (!wsObj) return;
      wsObj.data.bordered = !wsObj.data.bordered;
      const wrapper = this._getWrapperEl(wsObj.id);
      if (wrapper) wrapper.classList.toggle('has-border', wsObj.data.bordered);
      this.syncToolbar(wsObj);
      if (this.onChange) this.onChange();
    });

    this.controls.resetRatio?.addEventListener('click', () => {
      const wsObj = this.getActivePictureObject();
      if (!wsObj || !wsObj.data?.naturalWidth || !wsObj.data?.naturalHeight) return;
      const ratio = wsObj.data.naturalWidth / wsObj.data.naturalHeight;
      wsObj.height = Math.max(60, Math.round(wsObj.width / ratio));
      const el = document.querySelector(`.ws-object[data-id="${wsObj.id}"]`);
      if (el) el.style.height = `${wsObj.height}px`;
      if (this.onChange) this.onChange();
    });

    this.controls.replaceBtn?.addEventListener('click', () => {
      const wsObj = this.getActivePictureObject();
      if (wsObj && this.onRequestReplace) {
        this.onRequestReplace(wsObj);
      }
    });
  }
}
