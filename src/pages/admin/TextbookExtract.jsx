import { useState } from 'react';

// Reads exercise questions from the English + Tamil textbook PDFs
// (POST /admin/questions/extract-pdf/) and gives back JSON in the same
// format as the "Import questions from JSON" box.
//
//   <TextbookExtract onExtracted={setExtracted} />
//   <QuestionJsonImport ... data={extracted} />
//
// "Preview & Import" passes the JSON to QuestionJsonImport (it shows the preview
// and saves through /import-json/). "Download JSON" saves it as a file instead.
// Nothing is saved to the database by this component.

// ---------------------------------------------------------------------------
// File upload request. The api client sends JSON or url-encoded text, but PDFs
// need multipart form data, so this uses fetch directly with the SAME base URL,
// token and 401 handling as the client.
const API_BASE = import.meta.env.VITE_API_BASE_URL;
// ---------------------------------------------------------------------------

async function postForm(path, form) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    body: form, // no Content-Type header: the browser sets the multipart boundary
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (res.status === 401) {
    // expired session: same behaviour as the api client
    localStorage.removeItem('token');
    window.location.href = '/login';
    return null;
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const d = body?.detail;
    throw new Error(d ? (typeof d === 'string' ? d : JSON.stringify(d)) : `HTTP ${res.status}`);
  }
  return body;
}

const emptyRow = () => ({ exercise: '', en_pages: '', ta_pages: '' });

export default function TextbookExtract({ onExtracted }) {
  const [open, setOpen] = useState(false);
  const [enFile, setEnFile] = useState(null);
  const [taFile, setTaFile] = useState(null);
  const [rows, setRows] = useState([emptyRow()]);
  const [splitParts, setSplitParts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');

  const filled = rows.filter((r) => r.exercise.trim() && r.en_pages.trim());
  const total = result ? result.exercises.reduce((n, e) => n + e.questions.length, 0) : 0;

  function setRow(i, key, value) {
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, [key]: value } : r)));
  }

  async function extract() {
    setBusy(true);
    setMessage('');
    setResult(null);
    try {
      const form = new FormData();
      form.append('en_pdf', enFile);
      if (taFile) form.append('ta_pdf', taFile);
      form.append('split_parts', splitParts ? 'true' : 'false');
      form.append(
        'exercises',
        JSON.stringify(
          filled.map((r) => ({
            exercise: r.exercise.trim(),
            en_pages: r.en_pages.trim(),
            ta_pages: r.ta_pages.trim(),
          }))
        )
      );
      const data = await postForm('/admin/questions/extract-pdf/', form);
      if (!data) return; // redirected to login
      setResult(data);
      const n = data.exercises.reduce((k, e) => k + e.questions.length, 0);
      if (!n) setMessage('No questions found. Check the exercise numbers and page numbers.');
    } catch (err) {
      setMessage('Extract failed: ' + err.message);
    } finally {
      setBusy(false);
    }
  }

  function exportJson() {
    // same shape as the import box expects; warnings are not part of it
    const { warnings, ...json } = result;
    const name = 'exercise_' + result.exercises.map((e) => e.exercise_no).join('_').replace(/[^\w]+/g, '_') + '.json';
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  function sendToImport() {
    const { warnings, ...json } = result;
    onExtracted?.(json);
    setResult(null);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} style={{ ...btn, marginBottom: 12 }}>
        Import from textbook PDF
      </button>
    );
  }

  return (
    <div style={box}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>Questions from textbook PDF</h3>
        <button type="button" onClick={() => setOpen(false)} style={btn}>Close</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '9rem 1fr', gap: 6, marginTop: 10, alignItems: 'center' }}>
        <label>English PDF</label>
        <input type="file" accept="application/pdf,.pdf" onChange={(e) => setEnFile(e.target.files?.[0] || null)} />
        <label>Tamil PDF</label>
        <input type="file" accept="application/pdf,.pdf" onChange={(e) => setTaFile(e.target.files?.[0] || null)} />
      </div>
      <p style={hint}>
        Pages are the page numbers of the PDF file (as your PDF viewer shows them), not the
        number printed on the book page. Example: 61 or 61-62.
      </p>

      <table style={{ borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr>
            <th style={th}>Exercise</th>
            <th style={th}>English page(s)</th>
            <th style={th}>Tamil page(s)</th>
            <th style={th} />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td style={td}>
                <input value={r.exercise} onChange={(e) => setRow(i, 'exercise', e.target.value)} placeholder="2.4" style={{ width: 70 }} />
              </td>
              <td style={td}>
                <input value={r.en_pages} onChange={(e) => setRow(i, 'en_pages', e.target.value)} placeholder="61" style={{ width: 90 }} />
              </td>
              <td style={td}>
                <input value={r.ta_pages} onChange={(e) => setRow(i, 'ta_pages', e.target.value)} placeholder="62" style={{ width: 90 }} disabled={!taFile} />
              </td>
              <td style={td}>
                {rows.length > 1 && (
                  <button type="button" onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} style={btn}>
                    Remove
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={() => setRows((rs) => [...rs, emptyRow()])} style={{ ...btn, marginTop: 6 }}>
        + Add exercise
      </button>

      <div style={{ marginTop: 10 }}>
        <label>
          <input type="checkbox" checked={splitParts} onChange={(e) => setSplitParts(e.target.checked)} />{' '}
          Make (i), (ii), (iii) separate questions
        </label>
      </div>

      <button
        type="button"
        onClick={extract}
        disabled={busy || !enFile || !filled.length}
        style={{ ...btn, marginTop: 10, fontWeight: 600 }}
      >
        {busy ? 'Reading PDF…' : 'Extract questions'}
      </button>
      {busy && <span style={{ ...hint, marginLeft: 8 }}>Big PDFs take a few seconds to upload.</span>}

      {message && <p style={{ color: '#b91c1c' }}>{message}</p>}

      {result && (
        <div style={{ marginTop: 10 }}>
          {result.warnings?.length > 0 && (
            <ul style={{ color: '#b45309', margin: '4px 0' }}>
              {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}
          {total > 0 && (
            <>
              <p style={{ margin: '4px 0' }}>
                Found <b>{total}</b> question(s) in{' '}
                {result.exercises.map((e) => `Exercise ${e.exercise_no} (${e.questions.length})`).join(', ')}.
              </p>
              <button type="button" onClick={sendToImport} style={{ ...btn, fontWeight: 600 }}>
                Preview &amp; Import
              </button>
              <button type="button" onClick={exportJson} style={{ ...btn, marginLeft: 8 }}>
                Download JSON
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const box = { border: '1px solid #ccc', borderRadius: 6, padding: 12, marginBottom: 12, background: '#fff' };
const btn = { padding: '4px 10px', border: '1px solid #cbd5e1', borderRadius: 4, background: '#fff', cursor: 'pointer' };
const hint = { color: '#64748b', fontSize: 12, margin: '6px 0' };
const th = { textAlign: 'left', padding: 4, borderBottom: '1px solid #ddd' };
const td = { padding: 4 };
