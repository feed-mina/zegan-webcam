/* 파일을 Cloudinary 로 나눠 올린다. 인터넷이 끊기면 그 조각만 몇 번 다시 보낸다. */
export const PIECE = 8e6, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** ask(name) 은 서버에서 받은 { url, fields }. told(보낸 바이트) 로 얼마나 갔는지 알린다 */
export async function sendFile({ name, file, body }, ask, told = () => {}, { get = fetch, piece = PIECE, pause = 2000 } = {}) {
  const id = crypto.randomUUID(); let t = await ask(name);
  for (let from = 0; from < body.size; from += piece) {
    const to = Math.min(body.size, from + piece); for (let n = 1; ; n++) {
      const form = new FormData(); for (const k in t.fields) form.set(k, t.fields[k]); form.set('file', body.slice(from, to), file); let r = null, why = '';
      try { r = await get(t.url, { method: 'POST', body: form, headers: body.size > piece ? { 'X-Unique-Upload-Id': id, 'Content-Range': `bytes ${from}-${to - 1}/${body.size}` } : {} }); } catch (e) { why = String(e?.message || e); }
      if (r?.ok) break; if (r) why = (await r.json().catch(() => null))?.error?.message || `Cloudinary 답 ${r.status}`;
      if ((r && r.status < 500 && r.status !== 429) || n >= 4) throw new Error(why); await wait(pause * n);
    }
    told(to);
  }
}
