type LoadingTask<Document> = {
  promise: Promise<Document>;
  destroy: () => Promise<void>;
};

export function createPdfLoadingSession<Document>(
  task: LoadingTask<Document>,
  onLoaded: (document: Document) => void,
  onError: (error: unknown) => void,
) {
  let disposed = false;
  let cleanup: Promise<void> | undefined;
  const settled = task.promise.then(
    document => { if (!disposed) onLoaded(document); },
    error => { if (!disposed) onError(error); },
  );
  return () => {
    disposed = true;
    cleanup ??= settled.then(() => task.destroy()).catch(error => {
      console.warn('PDF cleanup failed:', error);
    });
    return cleanup;
  };
}
