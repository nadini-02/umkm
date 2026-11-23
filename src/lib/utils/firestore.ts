/**
 * Membersihkan objek payload dari field yang bernilai undefined
 * secara rekursif sebelum dikirim ke Firestore atau LocalStorage.
 */
export function sanitizePayload<T extends Record<string, any>>(data: T): T {
  if (data === null || typeof data !== 'object') {
    return data;
  }

  const clean: any = {};
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) {
      if (val !== null && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
        clean[key] = sanitizePayload(val);
      } else if (Array.isArray(val)) {
        clean[key] = val.map((item) =>
          item !== null && typeof item === 'object' ? sanitizePayload(item) : item
        );
      } else {
        clean[key] = val;
      }
    }
  }
  return clean as T;
}
