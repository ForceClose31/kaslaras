import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatDateID, formatIDR } from '../lib/format';
import {
  btnPrimaryClass,
  EmptyState,
  ErrorState,
  fieldClass,
  LoadingState,
  StatusTag
} from '../components/Primitives';

interface NoteRow {
  id: string;
  title: string;
  content: string;
  tag: string;
  linked_amount: number | null;
  is_pinned: number;
  updated_at: string;
}

const TAGS = ['umum', 'strategi', 'pajak', 'investasi', 'utang'];

export function NotesPage() {
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('semua');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState('umum');
  const [linkedAmount, setLinkedAmount] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNoteMsg, setSaveNoteMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (tagFilter !== 'semua') params.set('tag', tagFilter);
      const res = await api<{ notes: NoteRow[] }>(`/api/notes?${params.toString()}`);
      setNotes(res.notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat catatan.');
    } finally {
      setLoading(false);
    }
  }, [search, tagFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const selectNote = (n: NoteRow) => {
    setSelectedId(n.id);
    setTitle(n.title);
    setContent(n.content);
    setTag(n.tag);
    setLinkedAmount(n.linked_amount !== null ? String(n.linked_amount) : '');
    setIsPinned(Boolean(n.is_pinned));
    setSaveNoteMsg('');
  };

  const resetEditor = () => {
    setSelectedId(null);
    setTitle('');
    setContent('');
    setTag('umum');
    setLinkedAmount('');
    setIsPinned(false);
    setSaveNoteMsg('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveNoteMsg('');
    try {
      const amountVal = linkedAmount.trim() ? Number(linkedAmount.replace(/\D/g, '')) : null;
      if (selectedId) {
        await api(`/api/notes/${selectedId}`, {
          method: 'PATCH',
          body: JSON.stringify({ title, content, tag, linkedAmount: amountVal, isPinned })
        });
      } else {
        const res = await api<{ note: NoteRow }>('/api/notes', {
          method: 'POST',
          body: JSON.stringify({ title, content, tag, linkedAmount: amountVal, isPinned })
        });
        setSelectedId(res.note.id);
      }
      setSaveNoteMsg('Catatan tersimpan.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api(`/api/notes/${id}`, { method: 'DELETE' });
    if (selectedId === id) resetEditor();
    await load();
  };

  return (
    <div className="space-y-6">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Jurnal Keputusan & Rencana Keuangan
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Catatan Keuangan</h1>
        </div>
        <button type="button" onClick={resetEditor} className={btnPrimaryClass}>
          Catatan Baru
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex gap-2">
            <label htmlFor="note-search" className="sr-only">
              Cari catatan
            </label>
            <input
              id="note-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul atau isi..."
              className={`${fieldClass} flex-1`}
            />
            <label htmlFor="note-tag-filter" className="sr-only">
              Filter label
            </label>
            <select
              id="note-tag-filter"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className={`${fieldClass} w-auto`}
            >
              <option value="semua">Semua Label</option>
              {TAGS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <LoadingState label="Memuat daftar catatan..." />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : notes.length === 0 ? (
            <EmptyState
              title="Belum ada catatan"
              description="Simpan pertimbangan pembelian besar, catatan pajak, atau rencana alokasi bonus di editor sebelah kanan."
            />
          ) : (
            <ul className="space-y-2">
              {notes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => selectNote(n)}
                    className={`w-full text-left p-4 rounded-[6px] border transition-colors ${
                      selectedId === n.id
                        ? 'bg-[var(--bg-well)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-well)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm">{n.title}</p>
                      {n.is_pinned === 1 && <StatusTag tone="ok" label="Disematkan" />}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-1">{n.content}</p>
                    <div className="flex items-center justify-between mt-2 text-[11px] text-[var(--text-muted)] tabular">
                      <span>
                        #{n.tag}
                        {n.linked_amount !== null ? ` · ${formatIDR(n.linked_amount)}` : ''}
                      </span>
                      <span>{formatDateID(n.updated_at)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Right Editor */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-4 ledger-rule-top"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">
              {selectedId ? 'Sunting Catatan' : 'Tulis Catatan Baru'}
            </h2>
            {selectedId && (
              <button
                type="button"
                onClick={() => handleDelete(selectedId)}
                className="min-h-[44px] px-2 text-xs font-medium text-[var(--danger)] hover:underline"
              >
                Hapus Catatan
              </button>
            )}
          </div>

          <div>
            <label htmlFor="note-title" className="block text-sm font-medium mb-1">
              Judul
            </label>
            <input
              id="note-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Evaluasi asuransi kesehatan tahunan"
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="note-tag" className="block text-sm font-medium mb-1">
                Label
              </label>
              <select
                id="note-tag"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className={fieldClass}
              >
                {TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="note-amt" className="block text-sm font-medium mb-1">
                Nominal Terkait (IDR, opsional)
              </label>
              <input
                id="note-amt"
                inputMode="numeric"
                value={linkedAmount}
                onChange={(e) => setLinkedAmount(e.target.value)}
                placeholder="0"
                className={`${fieldClass} tabular`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="note-content" className="block text-sm font-medium mb-1">
              Isi Catatan
            </label>
            <textarea
              id="note-content"
              rows={7}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tulis pertimbangan, perhitungan, atau pengingat keputusan finansial Anda..."
              className={`${fieldClass} min-h-[160px] py-3`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-sm min-h-[44px]">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span>Sematkan di bagian atas</span>
            </label>

            <div className="flex items-center gap-3">
              {saveNoteMsg && <span className="text-xs text-[var(--accent)] font-medium">{saveNoteMsg}</span>}
              <button type="submit" disabled={saving} className={btnPrimaryClass}>
                {saving ? 'Menyimpan...' : 'Simpan Catatan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
