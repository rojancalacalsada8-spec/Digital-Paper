/**
 * storage.js
 * Persistent storage engine for Digital Paper using IndexedDB.
 */

const DB_NAME = 'DigitalPaperDB';
const DB_VERSION = 1;

class DigitalPaperStorage {
  constructor() {
    this.db = null;
  }

  async init() {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('notebooks')) {
          db.createObjectStore('notebooks', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('notes')) {
          const noteStore = db.createObjectStore('notes', { keyPath: 'id' });
          noteStore.createIndex('notebookId', 'notebookId', { unique: false });
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        resolve(this.db);
      };

      request.onerror = (event) => {
        console.error('IndexedDB initialization error:', event.target.error);
        reject(event.target.error);
      };
    });
  }

  _runTransaction(storeName, mode, callback) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = callback(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // ==================== NOTEBOOK METHODS ====================

  async getAllNotebooks() {
    const notebooks = await this._runTransaction('notebooks', 'readonly', (store) => store.getAll());
    return notebooks.sort((a, b) => b.lastEdited - a.lastEdited);
  }

  async saveNotebook(notebook) {
    return this._runTransaction('notebooks', 'readwrite', (store) => store.put(notebook));
  }

  async deleteNotebook(notebookId) {
    const notes = await this.getNotesByNotebook(notebookId);
    for (const note of notes) {
      await this.deleteNote(note.id);
    }
    return this._runTransaction('notebooks', 'readwrite', (store) => store.delete(notebookId));
  }

  // ==================== NOTE METHODS ====================

  async getNotesByNotebook(notebookId) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction('notes', 'readonly');
      const store = transaction.objectStore('notes');
      const index = store.index('notebookId');
      const request = index.getAll(notebookId);

      request.onsuccess = () => {
        const sorted = request.result.sort((a, b) => b.lastEdited - a.lastEdited);
        resolve(sorted);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getNote(noteId) {
    return this._runTransaction('notes', 'readonly', (store) => store.get(noteId));
  }

  async saveNote(note) {
    return this._runTransaction('notes', 'readwrite', (store) => store.put(note));
  }

  async deleteNote(noteId) {
    return this._runTransaction('notes', 'readwrite', (store) => store.delete(noteId));
  }
}

export const storage = new DigitalPaperStorage();
