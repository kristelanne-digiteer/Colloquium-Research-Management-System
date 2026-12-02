import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// DRAFT text. Replace the [bracketed] parts and have it reviewed before launch.
const DOCUMENTS = {
  terms: {
    title: 'Terms of Service',
    sections: [
      ['1. Acceptance', 'By creating an account, you agree to these Terms. Colloquium is a platform for conference paper submission and peer review.'],
      ['2. Your account', 'Provide accurate information, keep your password private, and tell us if you suspect unauthorized use of your account.'],
      ['3. Submissions', 'You keep ownership of your work. You allow Colloquium and the conference organizers to store it and share it with assigned reviewers for evaluation. Submit only work you have the right to submit, with all co-authors’ permission.'],
      ['4. Peer review', 'Reviewers must keep submissions confidential, declare conflicts of interest, and not use unpublished work for their own benefit.'],
      ['5. Acceptable use', 'Do not plagiarize, falsify data, impersonate others, upload harmful files, or try to access data you are not authorized to see.'],
      ['6. Suspension', 'Accounts that break these Terms may be suspended or removed.'],
      ['7. Changes and contact', 'We will notify users of important changes to these Terms. Questions: [contact email].'],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    sections: [
      ['1. Who we are', 'Colloquium is operated by [organization name]. Contact for privacy concerns: [contact email].'],
      ['2. What we collect', 'Name, email address, password, professional affiliation, field of study, areas of expertise, phone number, optional profile photo, your submissions and reviews, and basic account details from Google if you sign in with it.'],
      ['3. Why we use it', 'To create and secure your account, manage submissions, match reviewers, and send notices about your account and the conference.'],
      ['4. How it is processed and shared', 'Your data is stored electronically by [hosting and database providers]. Relevant details may be seen by conference organizers, administrators and reviewers. We do not sell your data.'],
      ['5. How long we keep it', 'We keep your data for [retention period], then delete or anonymize it unless the law requires us to keep it.'],
      ['6. Your rights', 'Under the Data Privacy Act of 2012 (Republic Act No. 10173), you may ask to be informed about, access, correct, block or remove your data, obtain a copy of it, claim damages where the law allows, and file a complaint with the National Privacy Commission.'],
    ],
  },
};

export default function LegalModal({ type, onClose }) {
  const ref = useRef(null);
  const doc = DOCUMENTS[type];

  useEffect(() => {
    if (doc && !ref.current.open) ref.current.showModal();
  }, [doc]);

  if (!doc) return null;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="legal-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-slate-700 shadow-xl backdrop:bg-black/50 dark:bg-slate-800 dark:text-slate-200"
    >
      <div className="flex max-h-[80vh] flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 id="legal-title" className="text-lg font-bold">
            {doc.title}
          </h2>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm leading-relaxed">
          {doc.sections.map(([heading, body]) => (
            <section key={heading}>
              <h3 className="font-semibold">{heading}</h3>
              <p className="mt-1">{body}</p>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}