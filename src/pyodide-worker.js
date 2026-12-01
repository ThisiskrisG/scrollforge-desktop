let pyodide;
const outputLimit = 128 * 1024;
const indexURL = 'https://cdn.jsdelivr.net/pyodide/v0.23.3/full/';

async function initialize() {
  const { loadPyodide } = await import('https://cdn.jsdelivr.net/pyodide/v0.23.3/full/pyodide.mjs');
  return loadPyodide({ indexURL });
}

self.addEventListener('message', async ({ data: code }) => {
  const bytes = [];
  let truncated = false;
  const stream = { raw(byte) {
    if (bytes.length < outputLimit) bytes.push(byte);
    else truncated = true;
  } };
  const captured = () => new TextDecoder().decode(Uint8Array.from(bytes)) + (truncated ? '\n[Output truncated]' : '');
  const withCaptured = (value) => {
    const text = captured();
    if (value === undefined) return text;
    return text && !text.endsWith('\n') ? `${text}\n${value}` : `${text}${value}`;
  };
  const flush = () => {
    pyodide?.runPython('__import__("sys").stdout.flush(); __import__("sys").stderr.flush()');
  };

  try {
    pyodide ??= await initialize();
    pyodide.setStdout(stream);
    pyodide.setStderr(stream);
    const result = await pyodide.runPythonAsync(code);
    try {
      flush();
      self.postMessage({ type: 'result', text: withCaptured(result) });
    } finally {
      if (result instanceof pyodide.ffi.PyProxy) result.destroy();
    }
  } catch (error) {
    try {
      flush();
    } catch {
    }
    self.postMessage({ type: 'error', text: withCaptured(error) });
  }
});
