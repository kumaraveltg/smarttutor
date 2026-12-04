import { useEffect, useState } from 'react';
// Adjust this path to wherever your adminApi lives.
import { adminApi } from '../../api/adminApi';
import MathText from '../../components/MathText';

// Put this on the Questions page, next to your Excel import button.
// Pass the ids already chosen in the left-side selectors:
//   <QuestionJsonImport classId={..} subjectId={..} mediumId={..} chapterId={..}
//                       user={currentUserName} onDone={reloadQuestions} />
//
// It accepts either one exercise file:
//   { "exercise_no": "2.4", "questions": [ { "sort_order": 1, "translations": { "en": "...", "ta": "..." } } ] }
// or several exercises in one file:
//   { "exercises": [ { "exercise_no": "2.1", "questions": [...] }, { "exercise_no": "2.2", "questions": [...] } ] }
//
// `data` (optional): the same JSON passed in directly, e.g. from <TextbookExtract>.
// Questions may carry "q_label" (book number like "2(iii)") and "needs_review"
// (list of reasons); both are shown in the preview and ignored by the server.

function normalise(json) {
  if (Array.isArray(json.exercises)) return json.exercises;
  if (Array.isArray(json.questions)) return [{ exercise_no: json.exercise_no, questions: json.questions }];
  throw new Error('File has neither "exercises" nor "questions".');
}

export default function QuestionJsonImport({ classId, subjectId, mediumId, chapterId, user, onDone, data }) {
  const [exercises, setExercises] = useState([]);
  const [fileName, setFileName] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const ready = classId && subjectId && mediumId && chapterId;
  const total = exercises.reduce((n, e) => n + e.questions.length, 0);
  const flagged = exercises.reduce((n, e) => n + e.questions.filter((q) => q.needs_review?.length).length, 0);

  // Data handed over from the textbook PDF extractor
  useEffect(() => {
    if (!data) return;
    setErrors([]);
    setMessage('');
    try {
      setExercises(normalise(data));
      setFileName('From textbook PDF');
    } catch (err) {
      setMessage('Could not read the data: ' + err.message);
    }
  }, [data]);

  async function onFile(event) {
    const file = event.target.files && event.target.files[0];
    setErrors([]);
    setMessage('');
    setExercises([]);
    if (!file) return;
    setFileName(file.name);
    try {
      const json = JSON.parse(await file.text());
      setExercises(normalise(json));
    } catch (err) {
      setMessage('Could not read the file: ' + err.message);
    }
  }

  async function save() {
    setSaving(true);
    setMessage('');
    try {
      const result = await adminApi.create('questions/import-json', {
        class_id: classId,
        subject_id: subjectId,
        medium_id: mediumId,
        chapter_id: chapterId,
        created_by: user,
        exercises,
      }, user);
      const data = result.data || result;
      setMessage(`Saved ${data.created} question(s). Already existing (skipped): ${data.skipped_existing}.`);
      setErrors(data.errors || []);
      setExercises([]);
      if (onDone) onDone();
    } catch (err) {
      setMessage('Save failed: ' + (err.message || 'unknown error'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ border: '1px solid #ccc', borderRadius: 6, padding: 12, marginBottom: 12 }}>
      <h3 style={{ marginTop: 0 }}>Import questions from JSON</h3>
      {!ready && <p style={{ color: '#b45309' }}>First choose class, subject, medium and chapter on the left.</p>}

      <input type="file" accept=".json,application/json" onChange={onFile} disabled={!ready} />
      {fileName && <span style={{ marginLeft: 8 }}>{fileName}</span>}

      {exercises.length > 0 && (
        <>
          <p>
            <b>{total}</b> question(s) in {exercises.length} exercise(s). Check them, then press Save.
            {flagged > 0 && (
              <span style={{ color: '#b45309' }}> {flagged} marked in orange need a careful look.</span>
            )}
          </p>
          <div style={{ maxHeight: 320, overflow: 'auto', border: '1px solid #eee' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={th}>Exercise</th>
                  <th style={th}>No.</th>
                  <th style={th}>Book</th>
                  <th style={th}>English</th>
                  <th style={th}>Tamil</th>
                </tr>
              </thead>
              <tbody>
                {exercises.map((ex) =>
                  ex.questions.map((q, i) => (
                    <tr
                      key={`${ex.exercise_no}-${i}`}
                      style={q.needs_review?.length ? { background: '#fff7ed' } : undefined}
                    >
                      <td style={td}>{ex.exercise_no}</td>
                      <td style={td}>{q.sort_order || i + 1}</td>
                      <td style={td}>
                        {q.q_label || ''}
                        {q.needs_review?.length > 0 && (
                          <div style={{ color: '#b45309', fontSize: 11 }}>{q.needs_review.join('; ')}</div>
                        )}
                      </td>
                      <td style={{ ...td, whiteSpace: 'pre-wrap' }}><MathText text={q.translations?.en || ''} /></td>
                      <td style={{ ...td, whiteSpace: 'pre-wrap' }}><MathText text={q.translations?.ta || ''} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <button onClick={save} disabled={saving || !ready} style={{ marginTop: 8 }}>
            {saving ? 'Saving...' : `Save ${total} questions`}
          </button>
          <button
            onClick={() => { setExercises([]); setFileName(''); }}
            disabled={saving}
            style={{ marginTop: 8, marginLeft: 8 }}
          >
            Cancel
          </button>
        </>
      )}

      {message && <p>{message}</p>}
      {errors.length > 0 && (
        <ul style={{ color: '#b91c1c' }}>
          {errors.map((e, i) => (
            <li key={i}>{e.item}: {e.reason}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const th = { textAlign: 'left', borderBottom: '1px solid #ddd', padding: 4, position: 'sticky', top: 0, background: '#fafafa' };
const td = { borderBottom: '1px solid #f0f0f0', padding: 4, verticalAlign: 'top' };
