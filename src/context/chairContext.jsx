import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './authContext';
import { supabase, isBackendConfigured } from '../lib/supabaseClient';
import { chairStatus, fmtDate, initialsOf, MANUSCRIPT_BUCKET, folderOf } from '../lib/db';

// Live data for every /chair/* page, straight from Supabase:
// submissions (all authors), reviewer roster (profiles), assignments, reviews, letters.
// A realtime listener re-fetches whenever any of those tables change.

const ChairContext = createContext(null);

const DEFAULT_SIGNATORIES = [
  { id: 'default-1', full_name: 'Dr. Maria Santos', position: 'Editor-in-Chief', signature_url: null, is_active: true },
];

const LOCAL_LETTERS_KEY = 'colloquium-chair-letters';
const readLocalLetters = () => {
  try { return JSON.parse(localStorage.getItem(LOCAL_LETTERS_KEY) || '[]'); } catch { return []; }
};

const parseLetter = (content) => {
  try { return typeof content === 'string' ? JSON.parse(content) : content ?? null; } catch { return null; }
};

const formatDate = () =>
  new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

export function ChairProvider({ children }) {
  const { profile, user, isEic } = useAuth();
  const [submissions, setSubmissions] = useState([]);
  const [eicExists, setEicExists] = useState(false);
  const [reviewers, setReviewers] = useState([]);
  const [dbLetters, setDbLetters] = useState([]); // sent letters archived in public.letters
  // Drafts (and a fallback copy of sent letters) are kept here and in localStorage, so a reload
  // of the data never wipes them and they still show when the letters table can't be read.
  const [localLetters, setLocalLetters] = useState(readLocalLetters);
  const saveLocal = (next) => {
    try { localStorage.setItem(LOCAL_LETTERS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setLocalLetters(next);
  };
  const letters = useMemo(() => {
    const archived = new Set(dbLetters.map((l) => l.trackingId));
    // Every reviewer's feedback / revision letter, from public.reviews (all rounds).
    const reviewLetters = submissions.flatMap((p) =>
      (p.allReviews ?? []).map((r) => ({
        id: `REV-${String(r.id).slice(0, 8).toUpperCase()}`,
        type: `Reviewer feedback: ${r.reviewerName}${p.reviewRound > 1 ? ` (round ${r.round})` : ''}`,
        trackingId: p.id,
        author: p.author,
        date: fmtDate(r.createdAt),
        sortAt: r.createdAt,
        status: 'Sent',
        isReview: true,
        review: r,
        paper: p,
      }))
    );
    return [
      ...dbLetters,
      ...reviewLetters,
      ...localLetters.filter((l) => l.status !== 'Sent' || l.unarchived || !archived.has(l.trackingId)),
    ];
  }, [dbLetters, localLetters, submissions]);
  const [signatories, setSignatories] = useState(DEFAULT_SIGNATORIES);
  const [loading, setLoading] = useState(isBackendConfigured);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const chairName = profile?.full_name || 'EC Chair';
  // The Editor-in-Chief decides. If no one holds that role yet, the chair can still decide (so nothing gets stuck).
  const canDecide = isEic || !eicExists;

  const notify = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const load = useCallback(async () => {
    if (!isBackendConfigured) {
      setLoading(false);
      return;
    }
    const [subsRes, asgRes, revRes, profRes, trackRes, letRes, sigRes, cmtRes] = await Promise.all([
      supabase.from('submissions').select('*').order('created_at', { ascending: false }),
      supabase.from('reviewer_assignments').select('*'),
      supabase.from('reviews').select('*'),
      supabase.from('profiles').select('id, full_name, work_field, roles'),
      supabase.from('reviewer_tracks').select('user_id, track_code'),
      supabase.from('letters').select('id, reference_code, letter_type, template_used, content, signatories_data, generated_at, submission_id').order('generated_at'),
      supabase.from('letter_signatories').select('*').eq('is_active', true).order('created_at'),
      supabase.from('manuscript_comments').select('submission_id, comment_text, anchor_data, created_at').or('anchor_data->>kind.eq.EIC_RECOMMENDATION,anchor_data->>kind.eq.EIC_DECISION').order('created_at', { ascending: false }),
    ]);

    const firstError = [subsRes, asgRes, revRes, profRes].find((r) => r.error)?.error;
    setLoadError(firstError ? firstError.message : '');
    if (firstError) {
      setLoading(false);
      return;
    }

    const profiles = profRes.data ?? [];
    setEicExists(profiles.some((p) => (p.roles ?? []).some((r) => String(r).toUpperCase() === 'EDITOR_IN_CHIEF')));
    const notes = cmtRes.data ?? [];
    const nameOf = Object.fromEntries(profiles.map((p) => [p.id, p.full_name || 'Unnamed user']));
    const assignments = asgRes.data ?? [];
    const reviews = revRes.data ?? [];
    const tracksOf = {};
    (trackRes.data ?? []).forEach((t) => {
      (tracksOf[t.user_id] ||= []).push(t.track_code);
    });

    const mapRev = (r) => ({
      id: r.id,
      reviewerId: r.reviewer_id,
      reviewerName: nameOf[r.reviewer_id] || 'Unnamed reviewer',
      decision: r.decision,
      rating: r.rating,
      comments: r.comments_summary,
      letter: r.feedback_letter?.letter ?? null,
      signatories: r.feedback_letter?.signatories ?? null,
      createdAt: r.created_at,
      round: r.review_round,
    });

    const subs = (subsRes.data ?? []).map((s) => {
      const asg = assignments.filter((a) => a.submission_id === s.id);
      const revs = reviews.filter((r) => r.submission_id === s.id && r.review_round === s.review_round);
      const total = asg.length;
      // Latest recommendation / final decision recorded for this paper (newest first).
      const mine = notes.filter((n) => n.submission_id === s.id);
      const rec = mine.find((n) => n.anchor_data?.kind === 'EIC_RECOMMENDATION');
      const fin = mine.find((n) => n.anchor_data?.kind === 'EIC_DECISION');
      const pendingRec = rec && (!fin || rec.created_at > fin.created_at) ? rec : null;
      return {
        id: s.tracking_number || s.id.slice(0, 8),
        dbId: s.id,
        stage: s.current_stage,
        title: s.title,
        abstract: s.abstract,
        keywords: s.keywords?.length ? s.keywords : s.track_sector ? [s.track_sector] : [],
        author: nameOf[s.author_id] || 'Unknown author',
        authorId: s.author_id,
        status: chairStatus(s.status, s.revision_deadline),
        revisionDeadline: s.revision_deadline,
        reviewRound: s.review_round,
        dbStatus: s.status,
        submittedAt: fmtDate(s.created_at),
        reviewsDone: revs.length,
        reviewsTotal: total,
        consensus:
          (total === 0 ? 'No reviewer assigned yet' : `${revs.length}/${total} reviews submitted`) +
          (pendingRec ? ` · Awaiting EIC decision (recommended: ${pendingRec.anchor_data?.label ?? ''} by ${pendingRec.anchor_data?.by ?? 'a chair'})` : '') +
          (fin ? ` · Final decision: ${fin.anchor_data?.label ?? ''} (${fin.anchor_data?.by ?? ''})` : ''),
        pendingRecommendation: pendingRec ? pendingRec.anchor_data : null,
        finalDecision: fin ? fin.anchor_data : null,
        assignments: asg.map((a) => ({
          id: a.id,
          reviewerId: a.reviewer_id,
          reviewerName: nameOf[a.reviewer_id] || 'Unnamed reviewer',
          status: a.assignment_status,
          dueDate: fmtDate(a.due_date),
        })),
        reviews: revs.map(mapRev),
        allReviews: reviews.filter((r) => r.submission_id === s.id).map(mapRev),
      };
    });
    const trackingById = Object.fromEntries(subs.map((s) => [s.dbId, s]));

    const roster = profiles.map((p) => {
      const mine = assignments.filter((a) => a.reviewer_id === p.id);
      const active = mine.filter((a) => a.assignment_status !== 'COMPLETED');
      return {
        id: p.id,
        name: p.full_name || 'Unnamed user',
        initials: initialsOf(p.full_name || ''),
        roles: (p.roles ?? []).map((x) => String(x).toUpperCase()),
        isReviewer: (p.roles ?? []).some((x) => String(x).toUpperCase() === 'REVIEWER'),
        specialization: tracksOf[p.id]?.join(', ') || p.work_field || 'No expertise listed',
        workloadCount: active.length,
        assignedPapers: mine.map((a) => trackingById[a.submission_id]?.id).filter(Boolean),
      };
    });

    setSubmissions(subs);
    setReviewers(roster);
    if (letRes.error) console.warn('[Colloquium] Could not load letters:', letRes.error.message);
    setDbLetters(
      (letRes.data ?? []).map((l) => ({
        id: l.reference_code,
        type: String(l.letter_type).replace(/_/g, ' '),
        trackingId: trackingById[l.submission_id]?.id ?? '',
        author: trackingById[l.submission_id]?.author ?? '',
        date: fmtDate(l.generated_at),
        status: 'Sent',
        template: l.template_used || l.letter_type,
        letter: parseLetter(l.content),
        signatories: l.signatories_data ?? [],
      }))
    );
    if (!sigRes.error && sigRes.data?.length) setSignatories(sigRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    if (!isBackendConfigured) return;
    const channel = supabase.channel('chair-live');
    ['submissions', 'reviewer_assignments', 'reviews', 'letters', 'profiles'].forEach((table) =>
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => load())
    );
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const pushNotification = async (row) => {
    const { error } = await supabase.from('notifications').insert({ send_email: true, ...row });
    return error;
  };

  // Only the EC Chair can reach this (ChairRoute + RLS). Errors never throw: the caller gets false.
  const assignReviewer = async (paperId, reviewerId) => {
    const reviewer = reviewers.find((r) => r.id === reviewerId);
    const paper = submissions.find((p) => p.id === paperId);
    if (!reviewer || !paper) return false;
    if (!reviewer.isReviewer) {
      notify(`${reviewer.name} does not have the Reviewer role yet. Grant it on the Peer Reviewers page.`);
      return false;
    }
    if (reviewer.assignedPapers.includes(paperId)) {
      notify(`${reviewer.name} is already assigned to this paper.`);
      return false;
    }
    if (reviewer.id === paper.authorId) {
      notify('An author cannot review their own paper.');
      return false;
    }

    const due = new Date(Date.now() + 14 * 86400000).toISOString();
    const { error } = await supabase.from('reviewer_assignments').insert({
      submission_id: paper.dbId,
      reviewer_id: reviewerId,
      stage: paper.stage,
      due_date: due,
    });
    if (error) {
      notify(`Could not assign reviewer: ${error.message}`);
      return false;
    }

    const noteError = await pushNotification({
      user_id: reviewerId,
      type: 'REVIEW_ASSIGNED',
      title: 'New paper assigned for review',
      message: `${paper.id}: ${paper.title}`,
      data: { submissionId: paper.dbId, trackingNumber: paper.id },
    });
    notify(
      noteError
        ? `Assigned ${reviewer.name}, but the notification failed: ${noteError.message}`
        : `Assigned ${reviewer.name} to ${paper.id}. They have been notified.`
    );
    await load();
    return true;
  };

  // Remove a reviewer from a paper (their submitted review, if any, is kept).
  const unassignReviewer = async (assignmentId) => {
    const { data, error } = await supabase.from('reviewer_assignments').delete().eq('id', assignmentId).select('id');
    if (error) return notify(`Could not remove assignment: ${error.message}`);
    if (!data?.length) return notify('Could not remove the assignment (blocked by the database).');
    notify('Reviewer removed from this paper.');
    await load();
  };

  // EC Chair deletes one reviewer's review. The assignment goes back to pending so the reviewer can write it again.
  const deleteReview = async (paper, review) => {
    const { data, error } = await supabase.from('reviews').delete().eq('id', review.id).select('id');
    if (error) return notify(`Could not delete the review: ${error.message}`);
    if (!data?.length) return notify('Could not delete the review (blocked by the database). Run supabase-chair-delete.sql once.');
    const asg = paper.assignments.find((a) => a.reviewerId === review.reviewerId);
    if (asg) await supabase.from('reviewer_assignments').update({ assignment_status: 'PENDING' }).eq('id', asg.id);
    await pushNotification({
      user_id: review.reviewerId,
      type: 'REVIEW_REMOVED',
      title: 'Your review was removed',
      message: `${paper.id}: the EC Chair removed your review. Please submit it again.`,
      data: { submissionId: paper.dbId, trackingNumber: paper.id },
    });
    notify(`Review by ${review.reviewerName} deleted. The assignment is pending again.`);
    await load();
  };

  // EC Chair deletes a whole submission (reviews and assignments go with it) and its uploaded file.
  const deleteSubmission = async (paperId) => {
    const paper = submissions.find((p) => p.id === paperId);
    if (!paper) return;
    const { data, error } = await supabase.from('submissions').delete().eq('id', paper.dbId).select('id');
    if (error) return notify(`Could not delete ${paperId}: ${error.message}`);
    if (!data?.length) return notify('Could not delete the submission (blocked by the database). Run supabase-chair-delete.sql once.');
    const folder = folderOf(paper.authorId, paper.dbId);
    const { data: files } = await supabase.storage.from(MANUSCRIPT_BUCKET).list(folder);
    const paths = (files ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (paths.length) await supabase.storage.from(MANUSCRIPT_BUCKET).remove(paths);
    // Plagiarism / AI reports uploaded by the reviewers (best-effort)
    const { data: reviewerDirs } = await supabase.storage.from('review-reports').list(paper.dbId);
    for (const dir of reviewerDirs ?? []) {
      const { data: rf } = await supabase.storage.from('review-reports').list(`${paper.dbId}/${dir.name}`);
      const rp = (rf ?? []).filter((f) => f.id).map((f) => `${paper.dbId}/${dir.name}/${f.name}`);
      if (rp.length) await supabase.storage.from('review-reports').remove(rp);
    }
    await pushNotification({
      user_id: paper.authorId,
      type: 'SUBMISSION_DELETED',
      title: 'Submission removed',
      message: `${paper.id}: ${paper.title} was removed by the EC Chair.`,
      data: { trackingNumber: paper.id },
    });
    notify(`Submission ${paperId} deleted.`);
    await load();
  };

  // Delete EVERY submission (and, through the database cascade, their reviews / assignments / files),
  // the files in storage, and the locally kept letter drafts. No per-author notifications are sent.
  const deleteAllSubmissions = async () => {
    let removed = 0;
    let lastError = '';
    for (const paper of submissions) {
      const { data, error } = await supabase.from('submissions').delete().eq('id', paper.dbId).select('id');
      if (error || !data?.length) {
        lastError = error?.message || 'blocked by the database (run supabase-chair-delete.sql once)';
        continue;
      }
      removed += 1;
      const folder = folderOf(paper.authorId, paper.dbId);
      const { data: files } = await supabase.storage.from(MANUSCRIPT_BUCKET).list(folder);
      const paths = (files ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
      if (paths.length) await supabase.storage.from(MANUSCRIPT_BUCKET).remove(paths);
      const { data: reviewerDirs } = await supabase.storage.from('review-reports').list(paper.dbId);
      for (const dir of reviewerDirs ?? []) {
        const { data: rf } = await supabase.storage.from('review-reports').list(`${paper.dbId}/${dir.name}`);
        const rp = (rf ?? []).filter((f) => f.id).map((f) => `${paper.dbId}/${dir.name}/${f.name}`);
        if (rp.length) await supabase.storage.from('review-reports').remove(rp);
      }
    }
    saveLocal([]);
    await load();
    if (lastError) notify(`Deleted ${removed} of ${submissions.length} submissions. Some failed: ${lastError}`);
    else notify(`Cleared all data: ${removed} submission${removed === 1 ? '' : 's'} deleted.`);
    return removed;
  };

  // Delete a letter: drafts live only in this session, sent ones are rows in public.letters.
  const deleteLetter = async (letter) => {
    if (String(letter.id).startsWith('LOCAL-')) {
      saveLocal(localLetters.filter((l) => l.id !== letter.id));
      return;
    }
    const { data, error } = await supabase.from('letters').delete().eq('reference_code', letter.id).select('id');
    if (error) return notify(`Could not delete the letter record: ${error.message}`);
    if (!data?.length) return notify('Nothing was deleted. The database blocked it (check the RLS policy on public.letters).');
    notify('Letter record deleted.');
    await load();
  };

  // Clear many letters at once (drafts + sent records). Reviewer feedback letters are never touched.
  const clearLetters = async (list) => {
    const targets = list.filter((l) => !l.isReview);
    const isLocal = (l) => String(l.id).startsWith('LOCAL-');
    const localIds = targets.filter(isLocal).map((l) => l.id);
    const dbCodes = targets.filter((l) => !isLocal(l)).map((l) => l.id);
    if (localIds.length) saveLocal(localLetters.filter((l) => !localIds.includes(l.id)));
    if (dbCodes.length) {
      const { data, error } = await supabase.from('letters').delete().in('reference_code', dbCodes).select('id');
      if (error) return notify(`Could not clear the letters: ${error.message}`);
      if ((data?.length ?? 0) < dbCodes.length) notify('Some letters were not deleted. The database blocked it (check the RLS policy on public.letters).');
      else notify(`Cleared ${targets.length} letter${targets.length === 1 ? '' : 's'}.`);
      await load();
      return;
    }
    notify(`Cleared ${targets.length} letter${targets.length === 1 ? '' : 's'}.`);
  };

  // Recommendations and final decisions are kept as comments on the paper (documentation for the conference).
  const addNote = async (dbId, kind, label, text) => {
    if (!dbId || !user) return;
    const { error } = await supabase.from('manuscript_comments').insert({
      submission_id: dbId, user_id: user.id, comment_text: text,
      anchor_data: { kind, label, by: `${chairName}${isEic ? ' (Editor-in-Chief)' : ''}` },
    });
    if (error) console.warn('[Colloquium] Could not record note:', error.message);
  };
  const NO_RIGHT = 'Only the Editor-in-Chief can make the final decision. Use "Recommend" so the Editor-in-Chief can decide.';

  // EC Chair (not the EIC) suggests a decision; the Editor-in-Chief confirms or overrides it.
  const recommendDecision = async (paperId, label) => {
    const paper = submissions.find((p) => p.id === paperId);
    if (!paper) return;
    await addNote(paper.dbId, 'EIC_RECOMMENDATION', label, `Recommended to the Editor-in-Chief: ${label}.`);
    notify(`Recommendation sent: ${label} for ${paper.id}. The Editor-in-Chief will decide.`);
    await load();
  };

  // Open the paper for revision: the author can then replace the file and resubmit (same submission).
  const requestRevision = async (paperId, days = 14) => {
    if (!canDecide) return notify(NO_RIGHT);
    const paper = submissions.find((p) => p.id === paperId);
    if (!paper) return;
    const due = new Date(Date.now() + days * 86400000).toISOString();
    const { error } = await supabase.from('submissions').update({ revision_deadline: due, updated_at: new Date().toISOString() }).eq('id', paper.dbId);
    if (error) return notify(`Could not request a revision: ${error.message}`);
    await pushNotification({
      user_id: paper.authorId,
      type: 'REVISION_REQUESTED',
      title: 'Revisions requested for your paper',
      message: `${paper.id}: replace your file and resubmit by ${fmtDate(due)}.`,
      data: { submissionId: paper.dbId, trackingNumber: paper.id },
    });
    await addNote(paper.dbId, 'EIC_DECISION', 'Revisions requested', `Final decision: revisions requested (due ${fmtDate(due)}).`);
    notify(`Revision requested for ${paper.id}. The author can now replace the file and resubmit.`);
    await load();
  };

  const setDecision = async (paperId, dbStatus, message) => {
    if (!canDecide) return notify(NO_RIGHT);
    const paper = submissions.find((p) => p.id === paperId);
    if (!paper) return;
    const { error } = await supabase.from('submissions').update({ status: dbStatus, updated_at: new Date().toISOString() }).eq('id', paper.dbId);
    if (error) return notify(`Could not update status: ${error.message}`);
    await pushNotification({
      user_id: paper.authorId,
      type: 'STATUS_CHANGED',
      title: `Your paper was ${dbStatus === 'REJECTED' ? 'declined' : 'accepted'}`,
      message: `${paper.id}: ${paper.title}`,
      data: { submissionId: paper.dbId, trackingNumber: paper.id },
    });
    await addNote(paper.dbId, 'EIC_DECISION', dbStatus === 'REJECTED' ? 'Rejected' : 'Accepted', `Final decision: ${dbStatus === 'REJECTED' ? 'rejected' : 'accepted'}.`);
    notify(message);
    await load();
  };

  const approveSubmission = (paperId) => setDecision(paperId, 'ACCEPTED_FOR_PRESENTATION', `Submission ${paperId} has been approved.`);
  const rejectSubmission = (paperId) => setDecision(paperId, 'REJECTED', `Submission ${paperId} marked as declined.`);

  // EC Chair grants / removes the REVIEWER role (profiles.roles). The database only allows
  // reviewer_assignments for users that hold this role.
  const setReviewerRole = async (userId, enabled) => {
    const person = reviewers.find((r) => r.id === userId);
    if (!person) return false;
    const base = person.roles.length ? person.roles : ['AUTHOR'];
    const roles = enabled
      ? [...new Set([...base, 'REVIEWER'])]
      : base.filter((r) => r !== 'REVIEWER').length ? base.filter((r) => r !== 'REVIEWER') : ['AUTHOR'];

    // Goes through a SQL function (admin only) because normal users have no UPDATE privilege on profiles.
    const { error } = await supabase.rpc('admin_set_roles', { p_user: userId, p_roles: roles });
    if (error) {
      notify(`Could not update role: ${error.message}`);
      return false;
    }
    notify(enabled ? `${person.name} is now a Peer Reviewer.` : `${person.name} is no longer a Peer Reviewer.`);
    load(); // refresh in the background, do not make the button wait for it
    return true;
  };

  // Signatories live in public.letter_signatories
  const saveSignatory = async (sig) => {
    const row = { full_name: sig.full_name, position: sig.position, signature_url: sig.signature_url ?? null, is_active: true };
    let saved = { ...sig, ...row };
    if (isBackendConfigured) {
      const isReal = sig.id && !String(sig.id).startsWith('default-') && !String(sig.id).startsWith('new-');
      const res = isReal
        ? await supabase.from('letter_signatories').update(row).eq('id', sig.id).select().single()
        : await supabase.from('letter_signatories').insert(row).select().single();
      if (!res.error && res.data) saved = res.data;
    }
    setSignatories((prev) => (prev.some((p) => p.id === sig.id) ? prev.map((p) => (p.id === sig.id ? saved : p)) : [...prev, saved]));
    return saved;
  };

  // Drafts (and sent letters whose archive in public.letters failed) are kept with their full content,
  // so reopening them restores exactly what was written. Saving a draft again updates it, not duplicates it.
  const logLetter = ({ paperId, label, status, recipientEmail, template, letter, signatories, draftId, archived }) => {
    const paper = submissions.find((p) => p.id === paperId);
    const id = draftId || `LOCAL-${Date.now()}`;
    const rest = localLetters.filter(
      (l) => l.id !== id && !(status === 'Sent' && l.status === 'Draft' && l.trackingId === paperId && l.template === template)
    );
    // A sent letter that reached public.letters needs no local copy.
    const record = { id, type: label, template, trackingId: paperId, author: paper?.author ?? '', date: formatDate(), status, recipientEmail, letter, signatories };
    if (status === 'Sent' && archived) saveLocal(rest);
    else saveLocal([...rest, { ...record, unarchived: status === 'Sent' }]);
    if (status === 'Sent') return load();
  };

  const value = useMemo(
    () => ({
      submissions, reviewers, letters, signatories, chairName, loading, loadError, userId: user?.id, isEic, canDecide, eicExists, recommendDecision,
      notify, assignReviewer, requestRevision, unassignReviewer, deleteReview, deleteSubmission, deleteLetter, clearLetters, deleteAllSubmissions, setReviewerRole, approveSubmission, rejectSubmission, saveSignatory, logLetter, reload: load,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [submissions, reviewers, letters, signatories, chairName, loading, loadError, canDecide]
  );

  return (
    <ChairContext.Provider value={value}>
      {children}
      {toast && (
        <div role="status" className="fixed bottom-6 right-6 z-[80] max-w-sm rounded-xl bg-primary-600 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </ChairContext.Provider>
  );
}

export function useChair() {
  const ctx = useContext(ChairContext);
  if (!ctx) throw new Error('useChair must be used within a ChairProvider');
  return ctx;
}
