import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { type NavKey } from '../components/AppShell';
import {
  btnPrimaryClass,
  btnSecondaryClass,
  ErrorState,
  fieldClass,
  LoadingState,
  StatusTag
} from '../components/Primitives';

interface MemoData {
  headline: string;
  observations: string[];
  actions: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: 'local' | 'external';
  created_at: string;
}

const QUICK_PROMPTS = [
  'Audit arus kas dan kondisi bulan ini',
  'Bandingkan strategi lunas utang Avalanche vs Snowball',
  'Cek ketahanan dana darurat dan skor kesehatan saya',
  'Di mana pengeluaran terbesar saya bulan ini?'
];

export function AdvisorPage({ onNavigate }: { onNavigate: (key: NavKey) => void }) {
  const [memo, setMemo] = useState<MemoData | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasExternalAi, setHasExternalAi] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [mRes, msgRes, sRes] = await Promise.all([
        api<{ memo: MemoData }>('/api/ai/memo'),
        api<{ messages: ChatMessage[] }>('/api/ai/messages'),
        api<{ settings: { hasApiKey: boolean } }>('/api/ai/settings')
      ]);
      setMemo(mRes.memo);
      setMessages(msgRes.messages);
      setHasExternalAi(sRes.settings.hasApiKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat penasihat keuangan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError('');
    try {
      const tempUserMsg: ChatMessage = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: trimmed,
        mode: 'local',
        created_at: new Date().toISOString()
      };
      setMessages((prev) => [...prev, tempUserMsg]);
      setInput('');

      const res = await api<{ reply: ChatMessage }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed })
      });
      setMessages((prev) => [...prev, res.reply]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pertanyaan.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleClear = async () => {
    await api('/api/ai/messages', { method: 'DELETE' });
    setMessages([]);
  };

  if (loading) return <LoadingState label="Menyusun memo audit keuangan..." />;
  if (error && !memo) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-8">
      <header className="ledger-rule-top pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Audit Berbasis Data Aktual
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Penasihat Keuangan</h1>
        </div>
        <div className="flex items-center gap-2">
          <StatusTag
            tone={hasExternalAi ? 'ok' : 'neutral'}
            label={hasExternalAi ? 'Mode: LLM Eksternal + Mesin Lokal' : 'Mode: Mesin Analisis Lokal'}
          />
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={btnSecondaryClass}
          >
            Atur Penyedia AI
          </button>
        </div>
      </header>

      {/* Editorial CFO Audit Memo */}
      {memo && (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-control)] rounded-[6px] p-6 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Memo Audit Otomatis
          </p>
          <h2 className="font-display text-xl font-semibold">{memo.headline}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[var(--border-subtle)] text-sm">
            <div>
              <h3 className="font-semibold text-xs uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Temuan Angka
              </h3>
              <ul className="space-y-1.5 list-disc pl-4">
                {memo.observations.map((o, idx) => (
                  <li key={idx}>{o}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-xs uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Langkah Disarankan
              </h3>
              <ul className="space-y-1.5 list-disc pl-4">
                {memo.actions.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Interactive Consultation */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2 className="font-display text-lg font-semibold">Tanya Jawab Keuangan</h2>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[44px] px-2 text-xs text-[var(--text-muted)] hover:text-[var(--danger)]"
            >
              Bersihkan Riwayat
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => sendPrompt(q)}
              className="min-h-[40px] px-3 py-1.5 text-xs rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-left"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="space-y-3 max-h-[420px] overflow-y-auto py-2">
          {messages.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-4">
              Pilih salah satu pertanyaan cepat di atas atau ketik pertanyaan spesifik tentang kas,
              anggaran, atau utang Anda.
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`p-4 rounded-[6px] text-sm whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[var(--bg-well)] ml-6 sm:ml-16 border border-[var(--border-subtle)]'
                    : 'bg-[var(--bg-canvas)] mr-6 sm:mr-16 border border-[var(--border-control)]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1">
                  <span className="font-semibold">
                    {m.role === 'user' ? 'Anda' : m.mode === 'external' ? 'Penasihat (LLM)' : 'Penasihat (Mesin Lokal)'}
                  </span>
                </div>
                <p>{m.content}</p>
              </div>
            ))
          )}
        </div>

        {error && <ErrorState message={error} />}

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <label htmlFor="advisor-input" className="sr-only">
            Pertanyaan keuangan
          </label>
          <input
            id="advisor-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan tentang arus kas, utang, atau pengeluaran Anda..."
            className={`${fieldClass} flex-1`}
          />
          <button type="submit" disabled={sending || !input.trim()} className={btnPrimaryClass}>
            {sending ? 'Menganalisis...' : 'Kirim Pertanyaan'}
          </button>
        </form>
      </section>
    </div>
  );
}
