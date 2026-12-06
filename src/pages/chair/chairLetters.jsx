import { useMemo, useState } from 'react';
import { Eye, Plus, Search, Trash2, X } from 'lucide-react';
import { useChair } from '../../context/chairContext';
import ChairButton from '../../components/chair/chairButton';
import LetterEditor from '../../components/chair/letterEditor';
import ReviewSheetModal from '../../components/common/reviewSheetModal';
import { LETTER_TEMPLATES } from '../../data/letterTemplates';

const statusStyle = {
  Sent: 'bg-green-100 text-green-700',
  Draft: 'bg-amber-100 text-amber-700',
};

export default function ChairLetters() {
  const { letters, submissions, deleteLetter, clearLetters } = useChair();
  const [open, setOpen] = useState(null); // { paperId, template }
  const [newPaper, setNewPaper] = useState('');
  const [newTemplate, setNewTemplate] = useState('ACCEPTED');
  const [sheet, setSheet] = useState(null); // a reviewer's feedback letter, read-only
  const paper = open && submissions.find((s) => s.id === open.paperId);

  // Searchable paper picker. The letters table below only shows the picked paper's letters.
  const [query, setQuery] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const picked = submissions.find((s) => s.id === newPaper);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return submissions.filter((s) => !q || `${s.id} ${s.title}`.toLowerCase().includes(q));
  }, [submissions, query]);
  const shownLetters = newPaper ? letters.filter((l) => l.trackingId === newPaper) : letters;
  const clearable = shownLetters.filter((l) => !l.isReview);
  const clearAll = () => {
    const scope = newPaper ? `for ${newPaper}` : '';
    if (window.confirm(`Delete ALL ${clearable.length} letter record(s) ${scope}? Drafts and sent letters will be removed. Reviewer feedback letters are not affected. This cannot be undone.`)) clearLetters(clearable);
  };
  const choose = (id) => { setNewPaper(id); setQuery(''); setListOpen(false); };

  const templateFor = (type) =>
    Object.entries(LETTER_TEMPLATES).find(([, t]) => type.startsWith(t.label))?.[0] ?? 'ACCEPTED';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-2xl font-bold text-secondary-900 dark:text-white sm:text-3xl">Formal Letters & Documents</h1>
      <p className="mt-1 text-sm text-secondary-500 dark:text-secondary-400">
        Write decision letters from templates, add e-signatures, and send them to authors.
      </p>

      <div className="mt-8 flex flex-wrap items-end gap-3 rounded-2xl border border-secondary-200 bg-white p-5 shadow-card dark:border-secondary-800 dark:bg-secondary-900">
        <div className="relative min-w-[220px] flex-1">
          <label className="mb-1 block text-xs font-semibold text-secondary-500" htmlFor="nl-paper">Paper</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
            <input
              id="nl-paper"
              type="text"
              autoComplete="off"
              value={listOpen ? query : picked ? `${picked.id} - ${picked.title}` : query}
              onFocus={() => { setListOpen(true); setQuery(''); }}
              onChange={(e) => { setQuery(e.target.value); setListOpen(true); }}
              onBlur={() => setTimeout(() => setListOpen(false), 150)}
              placeholder="Search by title or tracking #..."
              className="w-full rounded-lg border border-secondary-300 bg-white py-2 pl-9 pr-9 text-sm dark:border-secondary-700 dark:bg-secondary-800"
            />
            {newPaper && (
              <button type="button" aria-label="Clear selected paper" onMouseDown={(e) => e.preventDefault()} onClick={() => choose('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-secondary-400 hover:text-secondary-700">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {listOpen && (
            <ul role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-secondary-200 bg-white shadow-card dark:border-secondary-700 dark:bg-secondary-800">
              {matches.length === 0 && <li className="px-3 py-2 text-sm text-secondary-500">No matching paper.</li>}
              {matches.map((s) => (
                <li
                  key={s.id}
                  role="option"
                  aria-selected={s.id === newPaper}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(s.id)}
                  className={`cursor-pointer px-3 py-2 text-sm hover:bg-secondary-100 dark:hover:bg-secondary-700 ${s.id === newPaper ? 'bg-secondary-50 font-semibold' : ''}`}
                >
                  <span className="font-semibold">{s.id}</span> - {s.title}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-secondary-500" htmlFor="nl-template">Template</label>
          <select id="nl-template" value={newTemplate} onChange={(e) => setNewTemplate(e.target.value)} className="rounded-lg border border-secondary-300 bg-white px-3 py-2 text-sm dark:border-secondary-700 dark:bg-secondary-800">
            {Object.entries(LETTER_TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
          </select>
        </div>
        <ChairButton icon={Plus} disabled={!newPaper} onClick={() => setOpen({ paperId: newPaper, template: newTemplate })}>
          New letter
        </ChairButton>
      </div>

      {clearable.length > 0 && (
        <div className="mt-5 flex justify-end">
          <ChairButton size="sm" variant="secondary" icon={Trash2} onClick={clearAll}>
            {newPaper ? `Clear all for ${newPaper}` : 'Clear all'} ({clearable.length})
          </ChairButton>
        </div>
      )}

      <div className="mt-3 overflow-x-auto rounded-2xl border border-secondary-200 bg-white shadow-card dark:border-secondary-800 dark:bg-secondary-900">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-secondary-200 text-xs uppercase tracking-wide text-secondary-500 dark:border-secondary-800">
            <tr>
              {['Reference', 'Letter', 'Tracking #', 'Author', 'Date', 'Status'].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
              <th className="px-4 py-3 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-secondary-100 dark:divide-secondary-800">
            {shownLetters.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-secondary-500">{newPaper ? 'No letters for this paper yet. Create one above.' : 'No letters yet. Create one above.'}</td></tr>
            )}
            {shownLetters.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-bold text-secondary-900 dark:text-white">{l.id}</td>
                <td className="px-4 py-3">{l.type}</td>
                <td className="px-4 py-3"><code className="rounded bg-secondary-100 px-1.5 py-0.5 text-xs dark:bg-secondary-800">{l.trackingId}</code></td>
                <td className="px-4 py-3">{l.author}</td>
                <td className="px-4 py-3">{l.date}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[l.status ?? 'Sent']}`}>{l.status ?? 'Sent'}</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <ChairButton size="sm" variant="secondary" icon={Eye} onClick={() => (l.isReview ? setSheet(l) : setOpen({ paperId: l.trackingId, template: LETTER_TEMPLATES[l.template] ? l.template : templateFor(l.type), saved: l }))}>
                      Open
                    </ChairButton>
                    {!l.isReview && (
                      <ChairButton size="sm" variant="secondary" icon={Trash2} onClick={() => window.confirm(`Delete letter record ${l.id}?`) && deleteLetter(l)}>
                        Delete
                      </ChairButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sheet && <ReviewSheetModal review={sheet.review} trackingNumber={sheet.paper.id} title={sheet.paper.title} onClose={() => setSheet(null)} />}
      {paper && <LetterEditor key={paper.id + open.template + (open.saved?.id ?? '')} paper={paper} initialTemplate={open.template} saved={open.saved} onClose={() => setOpen(null)} />}
    </div>
  );
}