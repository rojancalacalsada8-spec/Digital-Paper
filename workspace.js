/**
 * workspace.js
 * Manages workspace objects (static text blocks + draggable/resizable picture, screen, and board objects),
 * z-index layering, duplication, and deletion.
 */

export class WorkspaceManager {
  constructor({ layerEl, renderObjectContent, onObjectResized, onSelectionChange, onChange }) {
    this.layerEl = layerEl;
    this.renderObjectContent = renderObjectContent;
    this.onObjectResized = onObjectResized;
    this.onSelectionChange = onSelectionChange;
    this.onChange = onChange;

    this.objects = [];
    this.selectedId = null;

    this._bindLayerControls();
  }

  loadObjects(objects = []) {
    this.objects = Array.isArray(objects) ? structuredClone(objects) : [];
    this.selectedId = null;
    this.renderAll();
    if (this.onSelectionChange) this.onSelectionChange(null);
  }

  getObjectsData() {
    return structuredClone(this.objects);
  }

  getSelectedObject() {
    return this.objects.find((o) => o.id === this.selectedId) || null;
  }

  addObject({ type, x, y, width, height, data }) {
    const maxZ = this.objects.reduce((max, o) => Math.max(max, o.zIndex || 1), 0);
    const offset = (this.objects.filter((o) => o.type !== 'text').length % 6) * 24;

    const newObj = {
      id: `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      type,
      x: x ?? 64 + offset,
      y: y ?? 48 + offset,
      width: width ?? 360,
      height: height ?? 240,
      zIndex: maxZ + 1,
      data: data || {}
    };

    this.objects.push(newObj);
    this.selectedId = newObj.id;
    this.renderAll();

    if (this.onSelectionChange) this.onSelectionChange(newObj);
    if (this.onChange) this.onChange();
    return newObj;
  }

  selectObject(id) {
    if (this.selectedId === id) return;
    this.selectedId = id;

    this.layerEl.querySelectorAll('.ws-object').forEach((el) => {
      el.classList.toggle('selected', el.dataset.id === id);
    });

    if (this.onSelectionChange) {
      this.onSelectionChange(this.getSelectedObject());
    }
  }

  clearSelection() {
    if (!this.selectedId) return;
    this.selectedId = null;
    this.layerEl.querySelectorAll('.ws-object').forEach((el) => {
      el.classList.remove('selected');
    });
    if (this.onSelectionChange) {
      this.onSelectionChange(null);
    }
  }

  deleteSelected() {
    if (!this.selectedId) return;
    this.objects = this.objects.filter((o) => o.id !== this.selectedId);
    this.selectedId = null;
    this.renderAll();
    if (this.onSelectionChange) this.onSelectionChange(null);
    if (this.onChange) this.onChange();
  }

  duplicateSelected() {
    const current = this.getSelectedObject();
    if (!current) return;

    const maxZ = this.objects.reduce((max, o) => Math.max(max, o.zIndex || 1), 0);
    const copy = {
      ...structuredClone(current),
      id: `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      x: (current.x || 40) + 28,
      y: (current.y || 40) + 28,
      zIndex: maxZ + 1
    };

    this.objects.push(copy);
    this.selectedId = copy.id;
    this.renderAll();
    if (this.onSelectionChange) this.onSelectionChange(copy);
    if (this.onChange) this.onChange();
  }

  changeLayer(direction) {
    const current = this.getSelectedObject();
    if (!current) return;

    const sorted = [...this.objects].sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1));
    const idx = sorted.findIndex((o) => o.id === current.id);
    if (idx === -1) return;

    sorted.splice(idx, 1);

    if (direction === 'front') {
      sorted.push(current);
    } else if (direction === 'back') {
      sorted.unshift(current);
    } else if (direction === 'forward') {
      sorted.splice(Math.min(sorted.length, idx + 1), 0, current);
    } else if (direction === 'backward') {
      sorted.splice(Math.max(0, idx - 1), 0, current);
    }

    sorted.forEach((item, i) => {
      item.zIndex = i + 1;
    });

    this.renderAll();
    if (this.onChange) this.onChange();
  }

  renderAll() {
    this.layerEl.innerHTML = '';

    const sorted = [...this.objects].sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1));

    sorted.forEach((obj) => {
      const isTextObj = obj.type === 'text';
      const el = document.createElement('div');
      el.className = `ws-object ${obj.id === this.selectedId ? 'selected' : ''}`;
      el.dataset.id = obj.id;
      el.dataset.type = obj.type;
      el.style.zIndex = obj.zIndex || 1;

      if (!isTextObj) {
        el.style.left = `${obj.x}px`;
        el.style.top = `${obj.y}px`;
        el.style.width = `${obj.width}px`;
        el.style.height = `${obj.height}px`;

        const dragBar = document.createElement('div');
        dragBar.className = 'ws-object-dragbar';
        dragBar.title = 'Drag to move object';
        dragBar.innerHTML = `
          <span class="ws-drag-dots">⋮⋮ ${obj.type.toUpperCase()}</span>
          <span class="ws-drag-dots">⋮⋮</span>
        `;
        this._attachDragBehavior(dragBar, el, obj);
        el.appendChild(dragBar);
      }

      const bodyEl = document.createElement('div');
      bodyEl.className = 'ws-object-body';
      if (isTextObj) {
        bodyEl.style.height = '100%';
      }

      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (this.selectedId !== obj.id) {
          this.selectObject(obj.id);
        }
      });

      el.appendChild(bodyEl);

      if (!isTextObj) {
        const dirs = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
        dirs.forEach((dir) => {
          const handle = document.createElement('div');
          handle.className = 'resize-handle';
          handle.dataset.dir = dir;
          this._attachResizeBehavior(handle, el, obj, dir);
          el.appendChild(handle);
        });
      }

      this.layerEl.appendChild(el);

      if (this.renderObjectContent) {
        this.renderObjectContent(obj, bodyEl);
      }
    });
  }

  _attachDragBehavior(dragHandle, el, obj) {
    dragHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.selectObject(obj.id);

      const startX = e.clientX;
      const startY = e.clientY;
      const origX = obj.x;
      const origY = obj.y;

      dragHandle.setPointerCapture(e.pointerId);

      const onMove = (moveEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        obj.x = Math.max(0, Math.round(origX + dx));
        obj.y = Math.max(0, Math.round(origY + dy));
        el.style.left = `${obj.x}px`;
        el.style.top = `${obj.y}px`;
      };

      const onUp = () => {
        dragHandle.removeEventListener('pointermove', onMove);
        dragHandle.removeEventListener('pointerup', onUp);
        if (this.onChange) this.onChange();
      };

      dragHandle.addEventListener('pointermove', onMove);
      dragHandle.addEventListener('pointerup', onUp);
    });
  }

  _attachResizeBehavior(handle, el, obj, dir) {
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.selectObject(obj.id);

      const startX = e.clientX;
      const startY = e.clientY;
      const origX = obj.x;
      const origY = obj.y;
      const origW = obj.width;
      const origH = obj.height;
      const aspectRatio = origW / Math.max(1, origH);
      const minSize = 90;

      handle.setPointerCapture(e.pointerId);

      const onMove = (moveEvent) => {
        let dx = moveEvent.clientX - startX;
        let dy = moveEvent.clientY - startY;

        let newX = origX;
        let newY = origY;
        let newW = origW;
        let newH = origH;

        if (dir.includes('e')) newW = Math.max(minSize, origW + dx);
        if (dir.includes('s')) newH = Math.max(minSize, origH + dy);
        if (dir.includes('w')) {
          const possibleW = origW - dx;
          if (possibleW >= minSize) {
            newW = possibleW;
            newX = origX + dx;
          }
        }
        if (dir.includes('n')) {
          const possibleH = origH - dy;
          if (possibleH >= minSize) {
            newH = possibleH;
            newY = origY + dy;
          }
        }

        if (moveEvent.shiftKey && dir.length === 2) {
          newH = Math.round(newW / aspectRatio);
        }

        obj.x = Math.max(0, Math.round(newX));
        obj.y = Math.max(0, Math.round(newY));
        obj.width = Math.round(newW);
        obj.height = Math.round(newH);

        el.style.left = `${obj.x}px`;
        el.style.top = `${obj.y}px`;
        el.style.width = `${obj.width}px`;
        el.style.height = `${obj.height}px`;

        if (this.onObjectResized) this.onObjectResized(obj);
      };

      const onUp = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        if (this.onChange) this.onChange();
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
    });
  }

  _bindLayerControls() {
    document.getElementById('obj-bring-front')?.addEventListener('click', () => this.changeLayer('front'));
    document.getElementById('obj-move-forward')?.addEventListener('click', () => this.changeLayer('forward'));
    document.getElementById('obj-move-backward')?.addEventListener('click', () => this.changeLayer('backward'));
    document.getElementById('obj-send-back')?.addEventListener('click', () => this.changeLayer('back'));
    document.getElementById('obj-duplicate')?.addEventListener('click', () => this.duplicateSelected());
    document.getElementById('obj-delete')?.addEventListener('click', () => this.deleteSelected());
  }
}
