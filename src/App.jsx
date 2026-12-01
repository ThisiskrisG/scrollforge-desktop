import React, { useEffect, useRef, useState } from 'react';
import { loadMonaco } from './monaco-loader';
import './workspace.css';

const files = {
  python: { name: 'main.py', label: 'Python', mark: 'PY', code: 'def greet(name):\n    return f"Hello, {name}!"\n\nprint(greet("ScrollForge"))\n' },
  go: { name: 'main.go', label: 'Go', mark: 'GO', code: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, ScrollForge!")\n}\n' }
};

const idle = { status: 'Idle', text: '' };

export default function App() {
  const [language, setLanguage] = useState('python');
  const [editorStatus, setEditorStatus] = useState('Loading');
  const [run, setRun] = useState(idle);
  const [drafts, setDrafts] = useState({ python: files.python.code, go: files.go.code });
  const hostRef = useRef(null);
  const editorRef = useRef(null);
  const modelsRef = useRef({});
  const workerRef = useRef(null);
  const file = files[language];
  const isPython = language === 'python';
  const running = run.status === 'Running';

  useEffect(() => {
    let active = true;

    loadMonaco().then((monaco) => {
      if (!active) return;
      monaco.editor.defineTheme('forge-paper', {
        base: 'vs',
        inherit: true,
        rules: [
          { token: 'keyword', foreground: '943917', fontStyle: 'bold' },
          { token: 'string', foreground: '42643f' },
          { token: 'comment', foreground: '6e675d' }
        ],
        colors: {
          'editor.background': '#fffcf6',
          'editor.foreground': '#25221e',
          'editorLineNumber.foreground': '#746c60',
          'editorLineNumber.activeForeground': '#963b17',
          'editor.lineHighlightBackground': '#f4eddf',
          'editor.selectionBackground': '#eed3bd'
        }
      });
      for (const [id, entry] of Object.entries(files)) {
        modelsRef.current[id] = monaco.editor.createModel(entry.code, id);
      }
      editorRef.current = monaco.editor.create(hostRef.current, {
        model: null,
        theme: 'forge-paper',
        ariaLabel: 'Source code',
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: 14,
        lineHeight: 26,
        minimap: { enabled: false },
        automaticLayout: true,
        scrollBeyondLastLine: false,
        wordWrap: 'on',
        padding: { top: 16, bottom: 16 }
      });
      setEditorStatus('Ready');
    }).catch(() => {
      if (active) setEditorStatus('Unavailable');
    });

    return () => {
      active = false;
      editorRef.current?.dispose();
      for (const model of Object.values(modelsRef.current)) model.dispose();
      editorRef.current = null;
      modelsRef.current = {};
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (editorStatus === 'Ready') editorRef.current.setModel(modelsRef.current[language]);
  }, [editorStatus, language]);

  function stopPython() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setRun({ status: 'Stopped', text: 'Execution stopped.' });
  }

  function runPython() {
    if (!isPython || running) return;
    const code = editorStatus === 'Ready' ? modelsRef.current.python.getValue() : drafts.python;
    setRun({ status: 'Running', text: '' });
    try {
      if (!workerRef.current) {
        const worker = new Worker(new URL('./pyodide-worker.js', import.meta.url), { type: 'module' });
        workerRef.current = worker;
        worker.onmessage = ({ data }) => {
          if (workerRef.current !== worker) return;
          setRun({ status: data.type === 'error' ? 'Error' : 'Finished', text: data.text });
        };
        worker.onerror = () => {
          if (workerRef.current !== worker) return;
          worker.terminate();
          workerRef.current = null;
          setRun({ status: 'Error', text: 'The Python runtime could not start. Check your connection and try again.' });
        };
      }
      workerRef.current.postMessage(code);
    } catch (error) {
      setRun({ status: 'Error', text: String(error) });
    }
  }

  const status = isPython ? run.status : 'Edit only';
  const output = isPython ? run.text : '';
  const hint = !isPython ? 'Go execution is not available in this workspace.'
    : running ? 'Running Python in your browser…'
      : status === 'Finished' ? 'The program finished without output.'
        : 'Run your Python code to see the result here.';

  return (
    <div className="forge">
      <header className="masthead">
        <div className="wordmark"><span className="forge-mark" aria-hidden="true">↳</span> ScrollForge</div>
        <span className="masthead-label">Browser workspace</span>
      </header>

      <main className="workbench">
        <div className="workbench-heading">
          <div>
            <p className="eyebrow">01 / Development workspace</p>
            <h1>Code workbench<span>.</span></h1>
            <p className="intro">Edit Python or Go, and run Python right here in your browser.</p>
          </div>
          <span className="runtime-label"><span aria-hidden="true" /> Python · Pyodide</span>
        </div>

        <div className="workspace">
          <section className="source-panel" aria-label="Source editor">
            <div className="editor-toolbar">
              <div className="file-switcher" role="group" aria-label="Source files">
                {Object.entries(files).map(([id, entry]) => (
                  <button type="button" className="file-button" aria-pressed={language === id} key={id} onClick={() => setLanguage(id)}>
                    <span className="file-mark" aria-hidden="true">{entry.mark}</span>{entry.name}
                  </button>
                ))}
              </div>
              {running ? (
                <button type="button" className="run-button" onClick={stopPython}><span aria-hidden="true">■</span> Stop Python</button>
              ) : (
                <button type="button" className="run-button" onClick={runPython} disabled={!isPython || editorStatus === 'Loading'}>
                  <span aria-hidden="true">▶</span> Run Python
                </button>
              )}
            </div>
            <div className="editor-body">
              <div className="editor-host" ref={hostRef} aria-hidden={editorStatus !== 'Ready'} />
              {editorStatus === 'Loading' && <p className="editor-loading" role="status">Loading editor…</p>}
              {editorStatus === 'Unavailable' && (
                <textarea className="editor-fallback" aria-label={`${file.label} source code`} value={drafts[language]} spellCheck={false}
                  onChange={(event) => setDrafts({ ...drafts, [language]: event.target.value })} />
              )}
            </div>
            <div className="editor-footer"><span>{file.label}</span><span>{editorStatus === 'Unavailable' ? 'Plain-text editor' : file.name}</span></div>
          </section>

          <section className="console-panel" aria-labelledby="output-heading">
            <div className="console-toolbar">
              <h2 id="output-heading"><span aria-hidden="true">›_</span> Output</h2>
              <span className="console-status" data-status={status} role="status">{status}</span>
            </div>
            <div className="console-body" tabIndex={0} role="region" aria-label="Program output" aria-live="polite" aria-busy={isPython && running}>
              {output ? <pre>{output}</pre> : <p className="console-hint"><span aria-hidden="true">›</span> {hint}</p>}
            </div>
            <div className="console-footer">{isPython ? 'LOCAL SESSION' : 'GO SOURCE MODE'}</div>
          </section>
        </div>
      </main>
    </div>
  );
}
