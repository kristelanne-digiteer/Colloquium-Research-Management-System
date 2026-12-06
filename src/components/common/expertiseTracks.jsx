import { useState } from 'react';
import { GraduationCap, Plus, X } from 'lucide-react';
import SelectField from './selectField';
import { getExpertiseOptions } from '../../lib/options';

const MAX_TRACKS = 6;
const OTHER = 'Other (type your own)';

export default function ExpertiseTracks({ value, onChange, fieldOfStudy }) {
  const tracks = value && value.length > 0 ? value : [''];
  const [customRows, setCustomRows] = useState([]);

  const options = getExpertiseOptions(fieldOfStudy);
  const needsField = fieldOfStudy === '';

  const setTrack = (index, next) => {
    onChange(tracks.map((t, i) => (i === index ? next : t)));
  };

  const setCustom = (index, isCustom) => {
    setCustomRows((prev) => {
      const rows = [...prev];
      rows[index] = isCustom;
      return rows;
    });
  };

  const handleSelect = (index, next) => {
    setCustom(index, next === OTHER);
    setTrack(index, next === OTHER ? '' : next);
  };

  const handleAdd = () => {
    if (tracks.length < MAX_TRACKS) onChange([...tracks, '']);
  };

  const handleRemove = (index) => {
    setCustomRows((prev) => tracks.map((_, i) => prev[i]).filter((_, i) => i !== index));
    onChange(tracks.filter((_, i) => i !== index));
  };

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
        Field of expertise
      </label>

      <div className="space-y-3">
        {tracks.map((track, index) => (
          <div key={index} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <SelectField
                label={`Track ${index + 1}`}
                name={`expertise-track-${index + 1}`}
                icon={GraduationCap}
                value={customRows[index] ? OTHER : track}
                onChange={(e) => handleSelect(index, e.target.value)}
                options={needsField ? [] : [...options, OTHER]}
                placeholder={
                  needsField ? 'Select your field of study first' : 'Select an area of expertise'
                }
                disabledValues={tracks.filter((_, i) => i !== index)}
                compact
              />
              {customRows[index] && (
                <input
                  type="text"
                  value={track}
                  onChange={(e) => setTrack(index, e.target.value)}
                  placeholder="Type your expertise (max 80 characters)"
                  aria-label={`Custom expertise for track ${index + 1}`}
                  maxLength={80}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              )}
            </div>
            {index > 0 && (
              <button
                type="button"
                onClick={() => handleRemove(index)}
                aria-label={`Remove track ${index + 1}`}
                className="flex h-[46px] w-[46px] flex-shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-500 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      {!needsField && tracks.length < MAX_TRACKS && (
        <button
          type="button"
          onClick={handleAdd}
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:text-primary-700"
        >
          <Plus className="h-4 w-4" />
          Add track
        </button>
      )}
    </div>
  );
}