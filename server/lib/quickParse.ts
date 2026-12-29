export interface ParsedQuickEntry {
  type: 'income' | 'expense' | 'transfer';
  amount: number | null;
  description: string;
  category: string;
  bucket: 'needs' | 'wants' | 'savings' | 'debt' | 'income';
  accountHint: string | null;
}

const INCOME_KEYWORDS = [
  'gaji', 'bonus', 'thr', 'dividen', 'freelance', 'proyek', 'komisi',
  'pemasukan', 'terima', 'refund', 'honor', 'penjualan', 'bunga'
];

const TRANSFER_KEYWORDS = ['transfer', 'tf', 'pindah', 'topup', 'top up', 'isi saldo'];

const CATEGORY_RULES: Array<{
  category: string;
  bucket: 'needs' | 'wants' | 'savings' | 'debt';
  keywords: string[];
}> = [
  {
    category: 'Makanan & Minuman',
    bucket: 'needs',
    keywords: ['makan', 'kopi', 'sarapan', 'siang', 'malam', 'warteg', 'resto', 'cafe', 'minum', 'snack', 'boba', 'gofood', 'grabfood', 'belanja dapur', 'sembako']
  },
  {
    category: 'Hunian & Utilitas',
    bucket: 'needs',
    keywords: ['listrik', 'pln', 'air', 'pdam', 'internet', 'wifi', 'indihome', 'kos', 'kontrakan', 'sewa', 'ipl', 'gas', 'pulsa', 'paket data']
  },
  {
    category: 'Transportasi',
    bucket: 'needs',
    keywords: ['bensin', 'bbm', 'pertalite', 'pertamax', 'parkir', 'tol', 'gojek', 'grab', 'ojek', 'mrt', 'krl', 'transjakarta', 'kereta', 'tiket', 'servis']
  },
  {
    category: 'Kesehatan',
    bucket: 'needs',
    keywords: ['dokter', 'obat', 'apotek', 'klinik', 'rs', 'rumah sakit', 'bpjs', 'vitamin', 'gym']
  },
  {
    category: 'Cicilan & Utang',
    bucket: 'debt',
    keywords: ['cicilan', 'kpr', 'utang', 'hutang', 'pinjaman', 'kartu kredit', 'paylater', 'angsuran']
  },
  {
    category: 'Tabungan & Investasi',
    bucket: 'savings',
    keywords: ['tabung', 'tabungan', 'invest', 'reksadana', 'saham', 'emas', 'sbn', 'deposito', 'dana darurat']
  },
  {
    category: 'Hiburan & Gaya Hidup',
    bucket: 'wants',
    keywords: ['nonton', 'bioskop', 'netflix', 'spotify', 'game', 'buku', 'baju', 'sepatu', 'skincare', 'liburan', 'hotel', 'hobi']
  }
];

const ACCOUNT_HINTS = ['bca', 'mandiri', 'bri', 'bni', 'jago', 'seabank', 'jenius', 'gopay', 'ovo', 'dana', 'shopeepay', 'tunai', 'cash', 'bibit'];

export function parseQuickEntry(rawInput: string): ParsedQuickEntry {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  let amount: number | null = null;
  let cleaned = input;

  // Match Indonesian shorthand amounts like 32rb, 12.5jt, 450k, 1,5m, or plain >=1000 numbers.
  const amountRegex = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(jt|juta|m|rb|ribu|k)?\b/gi;
  const matches = [...lower.matchAll(amountRegex)];

  for (const m of matches) {
    const rawNum = m[1];
    const unit = m[2] ?? '';
    if (!rawNum) continue;

    let numeric: number;
    if (unit) {
      numeric = Number(rawNum.replace(',', '.'));
    } else {
      // Treat dots/commas as thousand separators when no unit suffix is present.
      numeric = Number(rawNum.replace(/[.,]/g, ''));
    }
    if (!Number.isFinite(numeric) || numeric <= 0) continue;

    let multiplier = 1;
    if (unit === 'jt' || unit === 'juta' || unit === 'm') multiplier = 1_000_000;
    else if (unit === 'rb' || unit === 'ribu' || unit === 'k') multiplier = 1_000;

    const candidate = Math.round(numeric * multiplier);
    if (candidate >= 100) {
      amount = candidate;
      const fullMatch = m[0];
      const idx = cleaned.toLowerCase().indexOf(fullMatch);
      if (idx !== -1) {
        cleaned = (cleaned.slice(0, idx) + ' ' + cleaned.slice(idx + fullMatch.length)).trim();
      }
      break;
    }
  }

  let accountHint: string | null = null;
  for (const hint of ACCOUNT_HINTS) {
    const regex = new RegExp(`\\b${hint}\\b`, 'i');
    if (regex.test(cleaned)) {
      accountHint = hint;
      cleaned = cleaned.replace(regex, '').trim();
      break;
    }
  }

  const tokens = lower.split(/\s+/);
  let type: 'income' | 'expense' | 'transfer' = 'expense';
  if (TRANSFER_KEYWORDS.some((kw) => lower.includes(kw))) {
    type = 'transfer';
  } else if (INCOME_KEYWORDS.some((kw) => tokens.includes(kw) || lower.startsWith(kw))) {
    type = 'income';
  }

  let category = type === 'income' ? 'Pemasukan Lain' : type === 'transfer' ? 'Transfer Antar Rekening' : 'Lainnya';
  let bucket: ParsedQuickEntry['bucket'] = type === 'income' ? 'income' : type === 'transfer' ? 'savings' : 'wants';

  if (type === 'income') {
    if (lower.includes('gaji') || lower.includes('thr')) category = 'Gaji';
    else if (lower.includes('bonus') || lower.includes('komisi')) category = 'Bonus & Komisi';
    else if (lower.includes('freelance') || lower.includes('proyek')) category = 'Freelance';
    else if (lower.includes('dividen') || lower.includes('bunga')) category = 'Hasil Investasi';
  } else if (type === 'expense') {
    for (const rule of CATEGORY_RULES) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        category = rule.category;
        bucket = rule.bucket;
        break;
      }
    }
  }

  const description = cleaned.replace(/\s{2,}/g, ' ').trim() || input;

  return {
    type,
    amount,
    description: description.charAt(0).toUpperCase() + description.slice(1),
    category,
    bucket,
    accountHint
  };
}
