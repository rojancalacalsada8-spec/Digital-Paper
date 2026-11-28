/**
 * board-editor.js
 * Stage 6: Interactive freehand drawing board object with pen, highlighter,
 * eraser, stroke width, color, grid toggle, undo, clear, and persistence.
 */

export class BoardEditorManager {
  constructor({ controlsContainer, getActiveBoardObject, onChange }) {
    this.controlsContainer = controlsContainer;
    this.getActiveBoardObject = getActiveBoardObject;
    this.onChange = onChange;

    this.controls = {
      mode: document.getElementById('brd-mode'),
      color: document.getElementById('brd-color'),
      size: document.getElementById('brd-size'),
      gridToggle: document.getElementById('brd-grid'),
      undoBtn: document.getElementById('brd-undo'),
      clearBtn: document.getElementById('brd-clear')
    };

    this.redrawMap = new Map();
    this._bindToolbarEvents();
  }

  createDefaultBoardData() {
    return {
      strokes: [],
      mode: 'pen',
      color: '#1e3a4c',
      size: 3,
      showGrid: true
    };
  }

  renderIntoObject(wsObj, bodyEl) {
    const data = Object.assign(this.createDefaultBoardData(), wsObj.data || {});
    data.strokes = Array.isArray(data.strokes) ? data.strokes : [];
    wsObj.data = data;

    bodyEl.classList.add('board-object-body');

    const wrapper = document.createElement('div');
    wrapper.className = `board-wrapper ${data.showGrid ? 'has-grid' : ''}`;
    wrapper.dataset.objId = wsObj.id;

    const canvas = document.createElement('canvas');
    canvas.className = 'board-canvas';
    wrapper.appendChild(canvas);
    bodyEl.appendChild(wrapper);

    const syncCanvasResolution = () => {
      const rect = bodyEl.getBoundingClientRect();
      const width = Math.max(120, Math.round(rect.width || wsObj.width || 420));
      const height = Math.max(100, Math.round(rect.height || (wsObj.height - 22) || 260));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      drawAllStrokes();
    };

    const drawStroke = (ctx, stroke) => {
      if (!stroke.points || stroke.points.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (stroke.mode === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = (stroke.size || 3) * 4;
        ctx.globalAlpha = 1;
      } else if (stroke.mode === 'highlighter') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = stroke.color || '#ffe066';
        ctx.lineWidth = (stroke.size || 3) * 4.5;
        ctx.globalAlpha = 0.35;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = stroke.color || '#1e3a4c';
        ctx.lineWidth = stroke.size || 3;
        ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      const first = stroke.points[0];
      ctx.moveTo(first.x, first.y);

      if (stroke.points.length === 1) {
        ctx.lineTo(first.x + 0.1, first.y + 0.1);
      } else {
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawAllStrokes = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const stroke of data.strokes) {
        drawStroke(ctx, stroke);
      }
    };

    this.redrawMap.set(wsObj.id, () => {
      wrapper.classList.toggle('has-grid', Boolean(data.showGrid));
      syncCanvasResolution();
    });

    const getLocalPoint = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
      };
    };

    let activeStroke = null;

    canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const wsEl = bodyEl.closest('.ws-object');
      if (wsEl && !wsEl.classList.contains('selected')) {
        wsEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      }

      syncCanvasResolution();
      canvas.setPointerCapture(e.pointerId);

      activeStroke = {
        mode: data.mode || 'pen',
        color: data.color || '#1e3a4c',
        size: data.size || 3,
        points: [getLocalPoint(e)]
      };
      data.strokes.push(activeStroke);
      drawAllStrokes();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!activeStroke) return;
      activeStroke.points.push(getLocalPoint(e));
      drawAllStrokes();
    });

    const finishStroke = () => {
      if (!activeStroke) return;
      activeStroke = null;
      if (this.onChange) this.onChange();
    };

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);

    requestAnimationFrame(syncCanvasResolution);
  }

  redrawObject(wsObj) {
    if (!wsObj) return;
    const fn = this.redrawMap.get(wsObj.id);
    if (fn) fn();
  }

  syncToolbar(wsObj) {
    if (!wsObj || wsObj.type !== 'board') {
      this.controlsContainer.classList.add('hidden');
      return;
    }

    const data = Object.assign(this.createDefaultBoardData(), wsObj.data || {});
    this.controlsContainer.classList.remove('hidden');

    this.controls.mode.value = data.mode || 'pen';
    this.controls.color.value = data.color || '#1e3a4c';
    this.controls.size.value = String(data.size || 3);
    this.controls.gridToggle.classList.toggle('active', Boolean(data.showGrid));
  }

  _bindToolbarEvents() {
    this.controls.mode?.addEventListener('change', (e) => {
      const wsObj = this.getActiveBoardObject();
      if (!wsObj) return;
      wsObj.data.mode = e.target.value;
      if (this.onChange) this.onChange();
    });

    this.controls.color?.addEventListener('input', (e) => {
      const wsObj = this.getActiveBoardObject();
      if (!wsObj) return;
      wsObj.data.color = e.target.value;
      if (this.onChange) this.onChange();
    });

    this.controls.size?.addEventListener('change', (e) => {
      const wsObj = this.getActiveBoardObject();
      if (!wsObj) return;
      wsObj.data.size = Number(e.target.value) || 3;
      if (this.onChange) this.onChange();
    });

    this.controls.gridToggle?.addEventListener('click', () => {
      const wsObj = this.getActiveBoardObject();
      if (!wsObj) return;
      wsObj.data.showGrid = !wsObj.data.showGrid;
      this.syncToolbar(wsObj);
      this.redrawObject(wsObj);
      if (this.onChange) this.onChange();
    });

    this.controls.undoBtn?.addEventListener('click', () => {
      const wsObj = this.getActiveBoardObject();
      if (!wsObj || !Array.isArray(wsObj.data?.strokes)) return;
      wsObj.data.strokes.pop();
      this.redrawObject(wsObj);
      if (this.onChange) this.onChange();
    });

    this.controls.clearBtn?.addEventListener('click', () => {
      const wsObj = this.getActiveBoardObject();
      if (!wsObj) return;
      wsObj.data.strokes = [];
      this.redrawObject(wsObj);
      if (this.onChange) this.onChange();
    });
  }
}
