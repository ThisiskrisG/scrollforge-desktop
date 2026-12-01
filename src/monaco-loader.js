import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';

export async function loadMonaco() {
  self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
  const [monaco] = await Promise.all([
    import('monaco-editor/esm/vs/editor/editor.api.js'),
    import('monaco-editor/esm/vs/basic-languages/python/python.contribution.js'),
    import('monaco-editor/esm/vs/basic-languages/go/go.contribution.js')
  ]);
  return monaco;
}
