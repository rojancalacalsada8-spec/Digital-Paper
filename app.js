/**
 * app.js
 * Main Application Controller for Digital Paper (Stages 1 - 6).
 */

import { storage } from './storage.js';
import { WorkspaceManager } from './workspace.js';
import { TextEditorManager } from './text-editor.js';
import { PictureEditorManager } from './picture-editor.js';
import { ScreenEditorManager } from './screen-editor.js';
import { BoardEditorManager } from './board-editor.js';

const state = {
  notebooks: [],
  notes: [],
  activeNotebookId: localStorage.getItem('dp_active_notebook') || null,
  activeNote: null,
  sidebarCollapsed: localStorage.getItem('dp_sidebar_collapsed') === 'true',
  saveTimer: null,
  replacingPictureObj: null
};

const dom = {
  homeView: document.getElementById('home-view'),
  editorView: document.getElementById('editor-view'),
  sidebar: document.getElementById('sidebar'),
  toggleSidebarBtn: document.getElementById('toggle-sidebar-btn'),
  addNotebookBtn: document.getElementById('add-notebook-btn'),
  notebookList: document.getElementById('notebook-list'),
  currentNotebookTitle: document.getElementById('current-notebook-title'),
  noteCountBadge: document.getElementById('note-count-badge'),
  notesGrid: document.getElementById('notes-grid'),

  // Editor elements
  backToHomeBtn: document.getElementById('back-to-home-btn'),
  editorNotebookCrumb: document.getElementById('editor-notebook-crumb'),
  saveStatus: document.getElementById('save-status'),
  editorNoteTitle: document.getElementById('editor-note-title'),
  editorMetaLine: document.getElementById('editor-meta-line'),
  contextualToolbar: document.getElementById('contextual-toolbar'),
  textFormattingControls: document.getElementById('text-formatting-controls'),
  pictureFormattingControls: document.getElementById('picture-formatting-controls'),
  screenFormattingControls: document.getElementById('screen-formatting-controls'),
  boardFormattingControls: document.getElementById('board-formatting-controls'),
  pictureFileInput: document.getElementById('picture-file-input'),
  workspaceCanvas: document.getElementById('workspace-canvas'),
  workspaceObjectsLayer: document.getElementById('workspace-objects-layer'),
  toolButtons: document.querySelectorAll('.tool-btn'),

  // Modal & Toast
  modal: document.getElementById('input-modal'),
  modalTitle: document.getElementById('modal-title'),
  modalInput: document.getElementById('modal-input'),
  modalCancelBtn: document.getElementById('modal-cancel-btn'),
  modalConfirmBtn: document.getElementById('modal-confirm-btn'),
  toast: document.getElementById('toast')
};

const textEditor = new TextEditorManager({
  controlsContainer: dom.textFormattingControls,
  getActiveTextObject: () => {
    const selected = workspace.getSelectedObject();
    return selected && selected.type === 'text' ? selected : null;
  },
  onChange: () => scheduleAutosave()
});

const pictureEditor = new PictureEditorManager({
  controlsContainer: dom.pictureFormattingControls,
  getActivePictureObject: () => {
    const selected = workspace.getSelectedObject();
    return selected && selected.type === 'picture' ? selected : null;
  },
  onRequestReplace: (picObj) => {
    state.replacingPictureObj = picObj;
    dom.pictureFileInput.click();
  },
  onChange: () => scheduleAutosave()
});

const screenEditor = new ScreenEditorManager({
  controlsContainer: dom.screenFormattingControls,
  getActiveScreenObject: () => {
    const selected = workspace.getSelectedObject();
    return selected && selected.type === 'screen' ? selected : null;
  },
  onChange: () => scheduleAutosave()
});

const boardEditor = new BoardEditorManager({
  controlsContainer: dom.boardFormattingControls,
  getActiveBoardObject: () => {
    const selected = workspace.getSelectedObject();
    return selected && selected.type === 'board' ? selected : null;
  },
  onChange: () => scheduleAutosave()
});

const workspace = new WorkspaceManager({
  layerEl: dom.workspaceObjectsLayer,
  renderObjectContent: (obj, bodyEl) => {
    if (obj.type === 'text') {
      textEditor.renderIntoObject(obj, bodyEl, false);
    } else if (obj.type === 'picture') {
      pictureEditor.renderIntoObject(obj, bodyEl);
    } else if (obj.type === 'screen') {
      screenEditor.renderIntoObject(obj, bodyEl);
    } else if (obj.type === 'board') {
      boardEditor.renderIntoObject(obj, bodyEl);
    }
  },
  onObjectResized: (obj) => {
    if (obj.type === 'board') {
      boardEditor.redrawObject(obj);
    }
  },
  onSelectionChange: (selectedObj) => {
    if (!selectedObj) {
      dom.contextualToolbar.classList.add('hidden');
      textEditor.syncToolbar(null);
      pictureEditor.syncToolbar(null);
      screenEditor.syncToolbar(null);
      boardEditor.syncToolbar(null);
      return;
    }

    dom.contextualToolbar.classList.remove('hidden');
    textEditor.syncToolbar(selectedObj);
    pictureEditor.syncToolbar(selectedObj);
    screenEditor.syncToolbar(selectedObj);
    boardEditor.syncToolbar(selectedObj);
  },
  onChange: () => scheduleAutosave()
});

// ==================== INITIALIZATION ====================

async function initApp() {
  try {
    await storage.init();

    if (state.sidebarCollapsed) {
      dom.sidebar.classList.add('collapsed');
    }

    await loadNotebooks();
    bindEvents();
  } catch (err) {
    showToast('Failed to initialize local database.');
    console.error(err);
  }
}

async function loadNotebooks() {
  state.notebooks = await storage.getAllNotebooks();

  if (state.notebooks.length === 0) {
    const starter = {
      id: generateId('nb'),
      name: 'Math Notes',
      createdAt: Date.now(),
      lastEdited: Date.now()
    };
    await storage.saveNotebook(starter);
    state.notebooks = [starter];
  }

  const exists = state.notebooks.some((nb) => nb.id === state.activeNotebookId);
  if (!exists) {
    state.activeNotebookId = state.notebooks[0].id;
    localStorage.setItem('dp_active_notebook', state.activeNotebookId);
  }

  renderSidebar();
  await loadNotesForActiveNotebook();
}

async function loadNotesForActiveNotebook() {
  const activeNb = state.notebooks.find((nb) => nb.id === state.activeNotebookId);
  if (!activeNb) return;

  dom.currentNotebookTitle.textContent = activeNb.name;
  state.notes = await storage.getNotesByNotebook(activeNb.id);
  dom.noteCountBadge.textContent = `${state.notes.length} ${state.notes.length === 1 ? 'note' : 'notes'}`;

  renderNotesGrid();
}

// ==================== RENDERING ====================

function renderSidebar() {
  dom.notebookList.innerHTML = '';

  state.notebooks.forEach((notebook) => {
    const isActive = notebook.id === state.activeNotebookId;
    const item = document.createElement('div');
    item.className = `notebook-item ${isActive ? 'active' : ''}`;
    item.dataset.id = notebook.id;

    const initial = notebook.name.charAt(0).toUpperCase() || 'N';

    item.innerHTML = `
      <span class="notebook-initial" title="${escapeHtml(notebook.name)}">${escapeHtml(initial)}</span>
      <div class="notebook-info">
        <div class="notebook-name">${escapeHtml(notebook.name)}</div>
        <div class="notebook-date">Last Edited: ${formatDate(notebook.lastEdited)}</div>
      </div>
      <button type="button" class="menu-trigger" aria-label="Notebook options" title="Notebook options">⋮</button>
    `;

    item.addEventListener('click', async (e) => {
      if (e.target.closest('.menu-trigger') || e.target.closest('.context-menu')) return;
      closeAllContextMenus();
      state.activeNotebookId = notebook.id;
      localStorage.setItem('dp_active_notebook', notebook.id);
      renderSidebar();
      await loadNotesForActiveNotebook();
    });

    const menuBtn = item.querySelector('.menu-trigger');
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openNotebookMenu(item, notebook);
    });

    dom.notebookList.appendChild(item);
  });
}

function getNotePreviewText(note) {
  const textParts = [];
  let pictureCount = 0;
  let screenCount = 0;
  let boardCount = 0;

  if (Array.isArray(note.elements)) {
    for (const el of note.elements) {
      if (el.type === 'text' && el.data?.html) {
        const temp = document.createElement('div');
        temp.innerHTML = el.data.html;
        const plain = temp.textContent?.trim();
        if (plain) textParts.push(plain);
      } else if (el.type === 'picture') {
        pictureCount += 1;
      } else if (el.type === 'screen') {
        screenCount += 1;
      } else if (el.type === 'board') {
        boardCount += 1;
      }
    }
  }

  if (pictureCount > 0) {
    textParts.push(`${pictureCount} ${pictureCount === 1 ? 'picture' : 'pictures'}`);
  }
  if (screenCount > 0) {
    textParts.push(`${screenCount} ${screenCount === 1 ? 'screen' : 'screens'}`);
  }
  if (boardCount > 0) {
    textParts.push(`${boardCount} ${boardCount === 1 ? 'board' : 'boards'}`);
  }

  if (note.scratchpadText?.trim()) {
    textParts.push(note.scratchpadText.trim());
  }

  return textParts.length > 0
    ? escapeHtml(textParts.join(' • '))
    : 'Empty workspace — click to open and edit.';
}

function renderNotesGrid() {
  dom.notesGrid.innerHTML = '';

  const addCard = document.createElement('button');
  addCard.type = 'button';
  addCard.className = 'add-note-card';
  addCard.innerHTML = `
    <div class="plus-circle">+</div>
    <span>Add Note</span>
  `;
  addCard.addEventListener('click', handleCreateNote);
  dom.notesGrid.appendChild(addCard);

  state.notes.forEach((note) => {
    const card = document.createElement('div');
    card.className = 'note-card';

    card.innerHTML = `
      <div class="note-card-top">
        <div class="note-card-title">${escapeHtml(note.title || 'Untitled Note')}</div>
        <button type="button" class="menu-trigger" aria-label="Note options" title="Note options">⋮</button>
      </div>
      <div class="note-card-preview">${getNotePreviewText(note)}</div>
      <div class="note-card-footer">Last Edited: ${formatDate(note.lastEdited)}</div>
    `;

    card.addEventListener('click', (e) => {
      if (e.target.closest('.menu-trigger') || e.target.closest('.context-menu')) return;
      closeAllContextMenus();
      openNoteInEditor(note.id);
    });

    const menuBtn = card.querySelector('.menu-trigger');
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openNoteMenu(card, note);
    });

    dom.notesGrid.appendChild(card);
  });
}

// ==================== CONTEXT MENUS ====================

function closeAllContextMenus() {
  document.querySelectorAll('.context-menu').forEach((el) => el.remove());
}

function openNotebookMenu(containerEl, notebook) {
  closeAllContextMenus();
  const menu = document.createElement('div');
  menu.className = 'context-menu';

  menu.innerHTML = `
    <button type="button" data-action="rename">Rename</button>
    <button type="button" data-action="delete" class="danger">Delete</button>
  `;

  menu.querySelector('[data-action="rename"]').addEventListener('click', async () => {
    closeAllContextMenus();
    const newName = await promptUser('Rename Notebook', notebook.name);
    if (!newName || !newName.trim()) return;

    notebook.name = newName.trim();
    notebook.lastEdited = Date.now();
    await storage.saveNotebook(notebook);
    await loadNotebooks();
  });

  menu.querySelector('[data-action="delete"]').addEventListener('click', async () => {
    closeAllContextMenus();
    if (state.notebooks.length <= 1) {
      showToast('You must keep at least one notebook.');
      return;
    }
    const confirmed = confirm(`Delete "${notebook.name}" and all notes inside it?`);
    if (!confirmed) return;

    await storage.deleteNotebook(notebook.id);
    await loadNotebooks();
    showToast('Notebook deleted.');
  });

  containerEl.appendChild(menu);
}

function openNoteMenu(cardEl, note) {
  closeAllContextMenus();
  const menu = document.createElement('div');
  menu.className = 'context-menu';

  menu.innerHTML = `
    <button type="button" data-action="rename">Rename</button>
    <button type="button" data-action="duplicate">Duplicate</button>
    <button type="button" data-action="delete" class="danger">Delete</button>
  `;

  menu.querySelector('[data-action="rename"]').addEventListener('click', async () => {
    closeAllContextMenus();
    const newTitle = await promptUser('Rename Note', note.title);
    if (!newTitle || !newTitle.trim()) return;

    note.title = newTitle.trim();
    note.lastEdited = Date.now();
    await storage.saveNote(note);
    await loadNotesForActiveNotebook();
  });

  menu.querySelector('[data-action="duplicate"]').addEventListener('click', async () => {
    closeAllContextMenus();
    const copy = {
      ...structuredClone(note),
      id: generateId('note'),
      title: `${note.title} (Copy)`,
      createdAt: Date.now(),
      lastEdited: Date.now()
    };
    await storage.saveNote(copy);
    await loadNotesForActiveNotebook();
    showToast('Note duplicated.');
  });

  menu.querySelector('[data-action="delete"]').addEventListener('click', async () => {
    closeAllContextMenus();
    const confirmed = confirm(`Delete "${note.title}"?`);
    if (!confirmed) return;

    await storage.deleteNote(note.id);
    await loadNotesForActiveNotebook();
    showToast('Note deleted.');
  });

  cardEl.appendChild(menu);
}

// ==================== NOTE CREATION & EDITOR ====================

async function handleCreateNotebook() {
  const name = await promptUser('New Notebook', '');
  if (!name || !name.trim()) return;

  const newNotebook = {
    id: generateId('nb'),
    name: name.trim(),
    createdAt: Date.now(),
    lastEdited: Date.now()
  };

  await storage.saveNotebook(newNotebook);
  state.activeNotebookId = newNotebook.id;
  localStorage.setItem('dp_active_notebook', newNotebook.id);
  await loadNotebooks();
}

async function handleCreateNote() {
  const title = await promptUser('New Note Title', '');
  if (title === null) return;

  const finalTitle = title.trim() || 'Untitled Note';
  const now = Date.now();

  const newNote = {
    id: generateId('note'),
    notebookId: state.activeNotebookId,
    title: finalTitle,
    elements: [],
    createdAt: now,
    lastEdited: now
  };

  await storage.saveNote(newNote);
  await touchActiveNotebookTimestamp();
  await openNoteInEditor(newNote.id);
}

function normalizeNoteElements(note) {
  const elements = Array.isArray(note.elements) ? structuredClone(note.elements) : [];

  if (Array.isArray(note.textElements) && note.textElements.length > 0 && elements.length === 0) {
    note.textElements.forEach((blk, idx) => {
      elements.push({
        id: blk.id || generateId('obj'),
        type: 'text',
        x: 48,
        y: 32 + idx * 140,
        width: 480,
        height: 120,
        zIndex: idx + 1,
        data: blk
      });
    });
  }

  if (note.scratchpadText && note.scratchpadText.trim() && elements.length === 0) {
    elements.push({
      id: generateId('obj'),
      type: 'text',
      x: 48,
      y: 32,
      width: 520,
      height: 180,
      zIndex: 1,
      data: {
        ...textEditor.createDefaultTextData(),
        html: escapeHtml(note.scratchpadText).replace(/\n/g, '<br>')
      }
    });
  }

  return elements;
}

async function openNoteInEditor(noteId) {
  const note = await storage.getNote(noteId);
  if (!note) {
    showToast('Could not load note.');
    return;
  }

  state.activeNote = note;
  const parentNotebook = state.notebooks.find((nb) => nb.id === note.notebookId);

  dom.editorNotebookCrumb.textContent = parentNotebook ? parentNotebook.name : 'Notebook';
  dom.editorNoteTitle.value = note.title;
  dom.editorMetaLine.textContent = `Last edited: ${formatDateTime(note.lastEdited)}`;

  const normalizedElements = normalizeNoteElements(note);
  workspace.loadObjects(normalizedElements);
  setSaveStatus('saved');

  dom.homeView.classList.remove('active');
  dom.editorView.classList.add('active');
}

async function closeEditorAndReturnHome() {
  if (state.saveTimer) {
    clearTimeout(state.saveTimer);
  }
  await persistActiveNote();

  workspace.clearSelection();
  state.activeNote = null;
  dom.editorView.classList.remove('active');
  dom.homeView.classList.add('active');
  await loadNotebooks();
}

// ==================== PICTURE INSERTION ====================

async function insertOrReplacePictureFromFile(file, dropPos = null) {
  try {
    const { src, naturalWidth, naturalHeight } = await pictureEditor.readImageFile(file);

    if (state.replacingPictureObj) {
      const target = state.replacingPictureObj;
      state.replacingPictureObj = null;
      Object.assign(
        target.data,
        pictureEditor.createDefaultPictureData({
          src,
          naturalWidth,
          naturalHeight,
          caption: file.name
        })
      );
      workspace.renderAll();
      pictureEditor.syncToolbar(target);
      scheduleAutosave();
      showToast('Picture replaced.');
      return;
    }

    const maxInitialWidth = 380;
    const scale = naturalWidth > maxInitialWidth ? maxInitialWidth / naturalWidth : 1;
    const width = Math.max(120, Math.round(naturalWidth * scale));
    const height = Math.max(90, Math.round(naturalHeight * scale));

    workspace.addObject({
      type: 'picture',
      x: dropPos ? Math.max(0, Math.round(dropPos.x - width / 2)) : undefined,
      y: dropPos ? Math.max(0, Math.round(dropPos.y - height / 2)) : undefined,
      width,
      height,
      data: pictureEditor.createDefaultPictureData({
        src,
        naturalWidth,
        naturalHeight,
        caption: file.name
      })
    });
  } catch (err) {
    state.replacingPictureObj = null;
    showToast(err.message || 'Unable to insert picture.');
  }
}

// ==================== AUTOSAVE ENGINE ====================

function scheduleAutosave() {
  if (!state.activeNote) return;
  setSaveStatus('saving');

  if (state.saveTimer) {
    clearTimeout(state.saveTimer);
  }

  state.saveTimer = setTimeout(() => {
    persistActiveNote();
  }, 450);
}

async function persistActiveNote() {
  if (!state.activeNote) return;

  try {
    state.activeNote.title = dom.editorNoteTitle.value.trim() || 'Untitled Note';
    state.activeNote.elements = workspace.getObjectsData();
    delete state.activeNote.textElements;
    delete state.activeNote.scratchpadText;
    state.activeNote.lastEdited = Date.now();

    await storage.saveNote(state.activeNote);
    await touchActiveNotebookTimestamp();

    dom.editorMetaLine.textContent = `Last edited: ${formatDateTime(state.activeNote.lastEdited)}`;
    setSaveStatus('saved');
  } catch (err) {
    console.error('Autosave error:', err);
    setSaveStatus('error');
  }
}

async function touchActiveNotebookTimestamp() {
  const nb = state.notebooks.find((n) => n.id === state.activeNotebookId);
  if (nb) {
    nb.lastEdited = Date.now();
    await storage.saveNotebook(nb);
  }
}

function setSaveStatus(status) {
  dom.saveStatus.className = `save-status ${status}`;
  if (status === 'saving') dom.saveStatus.textContent = 'Saving...';
  else if (status === 'error') dom.saveStatus.textContent = 'Save error';
  else dom.saveStatus.textContent = 'Saved';
}

// ==================== EVENT LISTENERS ====================

function bindEvents() {
  dom.toggleSidebarBtn.addEventListener('click', () => {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    dom.sidebar.classList.toggle('collapsed', state.sidebarCollapsed);
    localStorage.setItem('dp_sidebar_collapsed', state.sidebarCollapsed);
  });

  dom.addNotebookBtn.addEventListener('click', handleCreateNotebook);
  dom.backToHomeBtn.addEventListener('click', closeEditorAndReturnHome);
  dom.editorNoteTitle.addEventListener('input', scheduleAutosave);

  // Left Tool Dock
  dom.toolButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const toolName = btn.dataset.tool;
      if (toolName === 'text') {
        const created = workspace.addObject({
          type: 'text',
          width: 380,
          height: 140,
          data: textEditor.createDefaultTextData()
        });
        const contentEl = document.querySelector(`.text-block-content[data-obj-id="${created.id}"]`);
        if (contentEl) contentEl.focus();
      } else if (toolName === 'picture') {
        state.replacingPictureObj = null;
        dom.pictureFileInput.value = '';
        dom.pictureFileInput.click();
      } else if (toolName === 'screen') {
        workspace.addObject({
          type: 'screen',
          width: 480,
          height: 320,
          data: screenEditor.createDefaultScreenData('')
        });
      } else if (toolName === 'board') {
        workspace.addObject({
          type: 'board',
          width: 440,
          height: 290,
          data: boardEditor.createDefaultBoardData()
        });
      }
    });
  });

  dom.pictureFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await insertOrReplacePictureFromFile(file);
    }
    dom.pictureFileInput.value = '';
  });

  dom.workspaceObjectsLayer.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  dom.workspaceObjectsLayer.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const rect = dom.workspaceObjectsLayer.getBoundingClientRect();
      await insertOrReplacePictureFromFile(file, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    }
  });

  document.addEventListener('paste', async (e) => {
    if (!state.activeNote) return;
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await insertOrReplacePictureFromFile(file);
          break;
        }
      }
    }
  });

  dom.workspaceObjectsLayer.addEventListener('pointerdown', (e) => {
    if (e.target === dom.workspaceObjectsLayer) {
      workspace.clearSelection();
    }
  });

  document.addEventListener('click', () => {
    closeAllContextMenus();
  });
}

// ==================== UTILITIES ====================

function promptUser(title, defaultValue = '') {
  return new Promise((resolve) => {
    dom.modalTitle.textContent = title;
    dom.modalInput.value = defaultValue;
    dom.modal.classList.remove('hidden');
    dom.modalInput.focus();
    dom.modalInput.select();

    const cleanup = (result) => {
      dom.modal.classList.add('hidden');
      dom.modalConfirmBtn.onclick = null;
      dom.modalCancelBtn.onclick = null;
      dom.modalInput.onkeydown = null;
      resolve(result);
    };

    dom.modalConfirmBtn.onclick = () => cleanup(dom.modalInput.value);
    dom.modalCancelBtn.onclick = () => cleanup(null);
    dom.modalInput.onkeydown = (e) => {
      if (e.key === 'Enter') cleanup(dom.modalInput.value);
      if (e.key === 'Escape') cleanup(null);
    };
  });
}

let toastTimeout = null;
function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    dom.toast.classList.add('hidden');
  }, 2600);
}

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

function formatDate(timestamp) {
  const d = new Date(timestamp);
  return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
}

function formatDateTime(timestamp) {
  const d = new Date(timestamp);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

initApp();
