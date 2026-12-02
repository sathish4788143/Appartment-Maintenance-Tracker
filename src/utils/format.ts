const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Format amount in Indian Rupees with en-IN grouping (e.g., ₹24,784) */
export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNeg = safe < 0;
  const formatted = Math.round(Math.abs(safe)).toLocaleString('en-IN');
  return `${isNeg ? '-' : ''}₹${formatted}`;
}

/** Format YYYY-MM-DD or Date into strict DD-MMM-YYYY (e.g., 15-Nov-2026) */
export function formatDateDMY(input: string | Date | null | undefined): string {
  if (!input) return '—';
  let d: Date;
  if (input instanceof Date) {
    d = input;
  } else {
    const trimmed = input.trim();
    if (!trimmed) return '—';
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const year = Number(match[1]);
      const monthIdx = Number(match[2]) - 1;
      const day = Number(match[3]);
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${String(day).padStart(2, '0')}-${MONTHS_SHORT[monthIdx]}-${year}`;
      }
    }
    d = new Date(trimmed);
  }
  if (Number.isNaN(d.getTime())) return String(input);
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS_SHORT[d.getMonth()];
  const yyyy = d.getFullYear();
  return `${dd}-${mmm}-${yyyy}`;
}

/** Format YYYY-MM into MMM-YYYY (e.g., Nov-2026) */
export function formatMonthKey(monthKey: string): string {
  if (!monthKey) return '—';
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${MONTHS_SHORT[monthIdx]}-${year}`;
}

/** Today as YYYY-MM-DD in local time */
export function todayISO(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Current month as YYYY-MM */
export function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

/** Previous month key from a given YYYY-MM */
export function previousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return currentMonthKey();
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Add months to a YYYY-MM-DD date string */
export function addMonthsISO(dateStr: string, months: number): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return todayISO();
  const d = new Date(Number(match[1]), Number(match[2]) - 1 + months, Number(match[3]));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Days until a YYYY-MM-DD date (negative = overdue) */
export function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/** Deterministic Firestore-safe invite ID from email */
export function emailToInviteId(email: string): string {
  return 'inv_' + email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

/** Generate clean alphanumeric ID safe for Firestore rules isValidId() */
export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/** Build WhatsApp share URL (safe for <a href=... target="_blank" rel="noopener noreferrer">) */
export function buildWhatsAppUrl(text: string, phone?: string): string {
  const cleanedPhone = phone ? phone.replace(/[^\d]/g, '') : '';
  const encoded = encodeURIComponent(text);
  return cleanedPhone
    ? `https://wa.me/${cleanedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

/** Compress an uploaded image file to a compact JPEG data URI (<= ~150KB) for Firestore & offline viewing */
export async function compressImageToDataUrl(file: File, maxDim = 960, quality = 0.68): Promise<string> {
  if (file.type === 'application/pdf') {
    if (file.size > 140_000) {
      throw new Error('PDF is larger than 140 KB. Please attach a compressed PDF or take a clear photo of the bill/quote.');
    }
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read PDF file.'));
      reader.readAsDataURL(file);
    });
  }

  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 200_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.45);
        }
        if (dataUrl.length > 215_000) {
          reject(new Error('Image is still too large after compression. Please choose a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

/** Trigger browser download of a text/blob file without window.open */
export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
