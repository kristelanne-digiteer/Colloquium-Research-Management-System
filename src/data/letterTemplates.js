// Letter templates, mirrored from Colloquium_Letter_Templates.pdf.
// Placeholders: {tracking} {title} {author} {date} {due}
// `comments` = numbered reviewer comments (only used by revisions / rejection).

export const LETTER_TEMPLATES = {
  RECEIVED: {
    label: 'Received',
    badge: 'RECEIVED',
    heading: 'Submission received: {tracking}',
    intro:
      'Thank you for submitting your paper to Colloquium. We confirm that we have received it with the details below.',
    details: [['Tracking No.', '{tracking}'], ['Paper title', '{title}'], ['Author', '{author}'], ['Date received', '{date}']],
    body:
      'Your paper will now go through an initial screening by the editorial team. If it passes, it will be assigned to reviewers. Please keep your tracking number so you can follow the status of your submission and quote it in any correspondence with us.\n\nWe will contact you once a decision has been made.',
    comments: null,
    closing: 'Sincerely,',
  },
  INVITATION: {
    label: 'Review invitation',
    badge: 'REVIEW INVITATION',
    heading: 'Invitation to review: {tracking}',
    intro:
      'We would like to invite you to review a paper submitted to Colloquium, given your expertise in the subject area.',
    details: [['Tracking No.', '{tracking}'], ['Paper title', '{title}'], ['Author', '{author}'], ['Review due', '{due}']],
    body:
      "The abstract and full manuscript are available once you log in to the system. Please accept or decline this invitation as soon as you can so we can reassign the paper if needed. If you accept, we ask that you assess the paper's originality, methodology, clarity, and relevance, and submit your recommendation and comments by the due date above.\n\nPlease let us know if you notice any conflict of interest with the author. Reviews are kept confidential.\n\nThank you for your time and service to the community.",
    comments: null,
    closing: 'Sincerely,',
  },
  ACCEPTED: {
    label: 'Accepted',
    badge: 'ACCEPTED',
    heading: 'Your paper has been accepted: {tracking}',
    intro:
      'We are pleased to inform you that, after peer review, your paper has been accepted for presentation and publication in Colloquium.',
    details: [['Tracking No.', '{tracking}'], ['Paper title', '{title}'], ['Author', '{author}'], ['Decision', 'Accepted'], ['Decision date', '{date}']],
    body:
      'The reviewers and the editorial board found your work to be a valuable contribution. In the coming days we will send the next steps, including the final formatting guidelines, the camera-ready submission, and the presentation schedule.\n\nCongratulations, and thank you for choosing Colloquium.',
    comments: null,
    closing: 'Sincerely,',
  },
  REVISIONS: {
    label: 'Revisions requested',
    badge: 'REVISIONS REQUESTED',
    heading: 'Revisions requested: {tracking}',
    intro:
      'Thank you for submitting your paper to Colloquium. After peer review, the editorial board has decided that your paper requires revision before a final decision can be made.',
    details: [['Tracking No.', '{tracking}'], ['Paper title', '{title}'], ['Author', '{author}'], ['Decision', 'Revisions required'], ['Revised paper due', '{due}']],
    body:
      "Please address each comment in your revised manuscript and include a short response letter explaining the changes you made, or why you chose not to make a change. Replace your file in My Submissions using the same tracking number (no new submission is created). Papers received after the due date may not be considered.\n\nWe appreciate your effort and look forward to your revised paper.",
    comments: [
      'The problem statement is clear, but the related work section needs more recent references.',
      'Please explain how reviewer assignment avoids conflicts of interest.',
    ],
    closing: 'Sincerely,',
  },
  REJECTED: {
    label: 'Not accepted',
    badge: 'DECISION',
    heading: 'Decision on your submission: {tracking}',
    intro:
      'Thank you for submitting your paper to Colloquium and for the time and effort you put into it. After careful peer review, we regret to inform you that we are unable to accept your paper.',
    details: [['Tracking No.', '{tracking}'], ['Paper title', '{title}'], ['Author', '{author}'], ['Decision', 'Not accepted'], ['Decision date', '{date}']],
    body:
      'This decision was based on the reviewers’ evaluations. Their comments are below, in the hope that they help you improve your work. Once the comments are resolved you may resubmit by replacing your file.\n\nWe encourage you to consider this feedback and to submit your work to future calls. We wish you success in your research.',
    comments: ['The scope of the paper is outside the theme of this colloquium.'],
    closing: 'Sincerely,',
  },
  // ---- Updated templates from Doc A / Ma'am Cherry (every line is editable on the sheet) ----
  NOTICE: {
    label: 'Notice of acceptance (conference)',
    badge: 'NOTICE OF ACCEPTANCE',
    heading: 'Notice of Acceptance for Paper Presentation on {conference}',
    greeting: 'Dear: {author}',
    intro:
      'Congratulations! The organizing committee is pleased to inform you that your paper has been accepted for oral presentation, which will take place at {venue}. Meanwhile, your camera-ready paper will be under review upon submission and possibly recommended to be published in one of the indexed journals/proceedings partners.',
    details: [['Paper ID', '{tracking}'], ['Paper title', '{title}']],
    body:
      'Please be reminded that the CONFERENCE FEE for {conference}, scheduled on {event_dates} at {venue}, should be paid seven (7) days after you receive this notice or at least three (3) weeks before the conference date.\n\nFor more information about the conference, please check the website at {website}. Also, feel free to email us at {contact_email} if you have inquiries or concerns.',
    comments: null,
    closing: 'Yours sincerely,\nSecretariat of {conference}',
    signatoryLabel: 'Validated and Verified By:',
  },
  CERTIFICATE: {
    label: 'Certificate of appreciation',
    layout: 'certificate',
    badge: 'CERTIFICATE',
    org: 'Republic of the Philippines\nPolytechnic University of the Philippines\nOffice of the Vice President for Academic Affairs\nUniversity Teaching and Learning Development Office',
    pre: 'This',
    heading: 'CERTIFICATE OF APPRECIATION',
    intro: 'is hereby given to',
    recipient: '{author}',
    body: 'in grateful acknowledgement of her invaluable service as',
    highlight: 'RESOURCE SPEAKER',
    body2:
      'in the 14 training sessions on Learning Management System Use as part of the Training Workshop on Instructional Materials Development, PUPSTAR, and Learning Management System Use held among the officials and faculty members of the Polytechnic University of the Philippines in the fiscal year 2025 and the first half of the fiscal year 2026.',
    footer: 'This certificate is given by the University Teaching and Learning Development Office at PUP Sta. Mesa, Manila.',
    details: [],
    comments: null,
    closing: '',
  },
};

// Templates that are a final decision on a paper: only the Editor-in-Chief may send these.
export const DECISION_TEMPLATES = ['ACCEPTED', 'REJECTED', 'REVISIONS', 'NOTICE'];

export const fillPlaceholders = (text, vars) =>
  String(text ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));

// Build the editable letter state from a template + paper.
export function buildLetter(templateKey, vars) {
  const t = LETTER_TEMPLATES[templateKey];
  const f = (s) => fillPlaceholders(s, vars);
  const letter = {
    template: templateKey,
    badge: t.badge,
    heading: f(t.heading),
    date: vars.date,
    greeting: t.greeting ? f(t.greeting) : `Dear ${vars.author},`,
    intro: f(t.intro),
    details: t.details.map(([k, v]) => [k, f(v)]),
    body: f(t.body),
    comments: t.comments ? [...t.comments] : null,
    closing: f(t.closing),
    tracking: vars.tracking,
  };
  // Optional fields used by the notice (signatory label) and the certificate layout.
  for (const k of ['layout', 'org', 'pre', 'recipient', 'highlight', 'body2', 'footer', 'signatoryLabel']) {
    if (t[k] !== undefined) letter[k] = k === 'layout' ? t[k] : f(t[k]);
  }
  return letter;
}
