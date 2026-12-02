import { useState } from 'react';
// Adjust this path to wherever your adminApi lives.
import { adminApi } from '../../api/adminApi';

// Put this on the Questions page, next to your Excel import button.
// Pass the ids already chosen in the left-side selectors:
//   <QuestionJsonImport classId={..} subjectId={..} mediumId={..} chapterId={..}
//                       user={currentUserName} onDone={reloadQuestions} />
//
// It accepts either one exercise file:
//   { "exercise_no": "2.4", "questions": [ { "sort_order": 1, "translations": { "en": "...", "ta": "..." } } ] }
// or several exercises in one file:
//   { "exercises": [ { "exercise_no": "2.1", "questions": [...] }, { "exercise_no": "2.2", "questions": [...] } ] }

function normalise(json) {
  if (Array.isArray(json.exercises)) return json.exercises;
  if (Array.isArray(json.questions)) return [{ exercise_no: json.exercise_no, questions: json.questions }];
  throw new Error('File has neither "exercises" nor "questions".');
}

export default function QuestionJsonImport({ classId, subjectId, mediumId, chapterId, user, onDone }) {
  const [exercises, setExercises] = useState([]);
  const [fileName, setFileName] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const ready = classId && subjectId && mediumId && chapterId;
  const total = exercises.reduce((n, e) => n + e.questions.length, 0);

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
          </p>
          <div style={{ maxHeight: 320, overflow: 'auto', border: '1px solid #eee' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={th}>Exercise</th>
                  <th style={th}>No.</th>
                  <th style={th}>English</th>
                  <th style={th}>Tamil</th>
                </tr>
              </thead>
              <tbody>
                {exercises.map((ex) =>
                  ex.questions.map((q, i) => (
                    <tr key={`${ex.exercise_no}-${i}`}>
                      <td style={td}>{ex.exercise_no}</td>
                      <td style={td}>{q.sort_order || i + 1}</td>
                      <td style={{ ...td, whiteSpace: 'pre-wrap' }}>{q.translations?.en}</td>
                      <td style={{ ...td, whiteSpace: 'pre-wrap' }}>{q.translations?.ta}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <button onClick={save} disabled={saving} style={{ marginTop: 8 }}>
            {saving ? 'Saving...' : `Save ${total} questions`}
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
