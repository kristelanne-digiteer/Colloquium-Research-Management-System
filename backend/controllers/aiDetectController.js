// In-site AI detection. The reviewer presses "Run AI detection"; this route fetches the paper's
// manuscript from Supabase Storage, scans it with GPTZero (third-party API) and saves a comment
// "AI detection was run using GPTZero ..." on the paper. The API key never reaches the browser.
import { createClient } from '@supabase/supabase-js';

const admin = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const GPTZERO_URL = 'https://api.gptzero.me/v2/predict/files';
const BUCKET = 'manuscripts';
const ADMIN_ROLES = ['ADMIN', 'EC_CHAIR'];
const MAX_BYTES = 50 * 1024 * 1024; // GPTZero file limit
const OK_EXT = /\.(pdf|docx?|txt)$/i;
const httpError = (status, message) => Object.assign(new Error(message), { status });

const LABEL = { human: 'Human-written', ai: 'AI-generated', mixed: 'Mixed (human + AI)' };

export const runAiDetection = async (req, res) => {
  try {
    const apiKey = process.env.GPTZERO_API_KEY;
    if (!apiKey) throw httpError(503, 'AI detection is not set up yet. Ask the EC Chair to add the GPTZERO_API_KEY.');

    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const { data: u, error: uErr } = await admin.auth.getUser(token);
    if (uErr || !u?.user) throw httpError(401, 'Please log in again.');
    const user = u.user;

    const { submissionId } = req.body || {};
    if (!submissionId) throw httpError(400, 'submissionId is required.');

    const { data: sub } = await admin.from('submissions').select('id, author_id').eq('id', submissionId).maybeSingle();
    if (!sub) throw httpError(404, 'Paper not found.');

    // Only the assigned reviewer or the EC Chair may run it.
    const { data: prof } = await admin.from('profiles').select('roles').eq('id', user.id).maybeSingle();
    const isChair = (prof?.roles || []).some((r) => ADMIN_ROLES.includes(String(r).toUpperCase()));
    if (!isChair) {
      const { data: a } = await admin.from('reviewer_assignments').select('id')
        .eq('submission_id', submissionId).eq('reviewer_id', user.id).limit(1);
      if (!a?.length) throw httpError(403, 'This paper is not assigned to you.');
    }

    // Latest manuscript file (same rule as the manuscript viewer).
    const folder = `${sub.author_id}/${submissionId}`;
    const { data: files } = await admin.storage.from(BUCKET).list(folder, { sortBy: { column: 'created_at', order: 'desc' } });
    const file = (files || []).find((f) => f.name && f.id);
    if (!file) throw httpError(404, 'The author has not uploaded a manuscript file yet.');
    if (!OK_EXT.test(file.name)) throw httpError(400, 'Only PDF, Word or text manuscripts can be scanned.');
    const { data: blob, error: dErr } = await admin.storage.from(BUCKET).download(`${folder}/${file.name}`);
    if (dErr || !blob) throw httpError(500, 'Could not read the manuscript file.');
    if (blob.size > MAX_BYTES) throw httpError(400, 'The manuscript is too large to scan (50 MB max).');

    const form = new FormData();
    form.append('files', blob, file.name.replace(/^\d+-/, ''));
    const r = await fetch(GPTZERO_URL, { method: 'POST', headers: { 'x-api-key': apiKey }, body: form });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      const map = { 401: 'The AI detection key is invalid or expired.', 403: 'The AI detection key is invalid.', 429: 'AI detection limit reached. Try again later.' };
      throw httpError(502, map[r.status] || body.error || 'The AI detection service failed. Try again.');
    }
    const doc = body.documents?.[0];
    if (!doc) throw httpError(502, 'The AI detection service returned no result.');

    const scored = (doc.sentences || []).filter((s) => !s.should_mask);
    const flagged = scored.filter((s) => s.highlight_sentence_for_ai).length;
    const flaggedPct = scored.length ? Math.round((flagged / scored.length) * 100) : 0;
    const cls = doc.predicted_class || 'unknown';
    const probs = doc.class_probabilities || {};
    const pct = (x) => Math.round((x || 0) * 100);

    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const comment_text =
      `AI detection was run using GPTZero on ${date}: ${LABEL[cls] || cls} ` +
      `(AI ${pct(probs.ai)}%, mixed ${pct(probs.mixed)}%, human ${pct(probs.human)}%). ` +
      `${flaggedPct}% of sentences flagged as AI. Confidence: ${doc.confidence_category || 'n/a'}. ` +
      `This is a signal for the reviewer, not proof of authorship.`;

    const anchor_data = {
      kind: 'AI_DETECTION', tool: 'GPTZero', predicted_class: cls, flagged_pct: flaggedPct,
      ai_prob: probs.ai ?? null, mixed_prob: probs.mixed ?? null, human_prob: probs.human ?? null,
      confidence: doc.confidence_category ?? null, version: doc.version ?? null,
    };
    const { error: iErr } = await admin.from('manuscript_comments')
      .insert({ submission_id: submissionId, user_id: user.id, comment_text, anchor_data });
    if (iErr) throw httpError(500, `Scan done but the comment was not saved: ${iErr.message}`);

    res.status(200).json({ success: true, comment_text, anchor_data });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[AI detect]', err);
    res.status(500).json({ error: 'AI detection failed.' });
  }
};
