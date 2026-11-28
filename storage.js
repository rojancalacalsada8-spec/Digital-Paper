  _runTransaction(storeName, mode, callback) {
    return new Promise((resolve, reject) => {
      let request;
      let transaction;
      try {
        transaction = this.db.transaction(storeName, mode);
        request = callback(transaction.objectStore(storeName));
      } catch (error) {
        reject(error);
        return;
      }

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('Database transaction aborted.'));
      transaction.onerror = () => reject(transaction.error || new Error('Database transaction failed.'));
    });
  }
