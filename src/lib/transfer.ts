export async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch(path, { method, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

const sha256 = async (b: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");

async function retry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) { if (i === tries) throw e; await new Promise((r) => setTimeout(r, 1000 * 2 ** i)); }
  }
}

// Runs `count` jobs, 3 at a time
async function pool(count: number, job: (i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { while (next < count) await job(next++); }));
}

export async function upload(file: File, progress: (p: number) => void) {
  const { id, partSize } = await api("/api/uploads", "POST", { name: file.name, size: file.size, fingerprint: `${file.name}:${file.size}:${file.lastModified}` });
  const { done, ready } = await api(`/api/uploads/${id}/parts`);
  const total = Math.ceil(file.size / partSize);
  let finished = 0;
  if (!ready) await pool(total, async (i) => {
    const buf = await file.slice(i * partSize, (i + 1) * partSize).arrayBuffer();
    const hash = await sha256(buf);
    await retry(async () => {
      // Also verifies that a resumed chunk matches the original
      const { url } = await api(`/api/uploads/${id}/parts`, "POST", { partNumber: i + 1, sha256: hash });
      if (done.includes(i + 1)) return;
      const res = await fetch(url, { method: "PUT", body: buf });
      if (!res.ok) throw new Error("Chunk upload failed");
    });
    progress(++finished / total);
  });
  await api(`/api/uploads/${id}/complete`, "POST");
  return id as string;
}

export async function download(code: string, progress: (p: number) => void) {
  let info = await api("/api/download", "POST", { code });
  // Chrome and Edge stream to disk; other browsers build the file in memory
  const picker = (window as any).showSaveFilePicker;
  const out = picker ? await (await picker({ suggestedName: info.name })).createWritable() : null;
  const chunks: ArrayBuffer[] = [];
  try {
    await pool(info.hashes.length, async (i) => {
      const start = i * info.partSize;
      const buf = await retry(async () => {
        const res = await fetch(info.url, { headers: { Range: `bytes=${start}-${Math.min(start + info.partSize, info.size) - 1}` } });
        if (res.status === 403) info = await api("/api/download", "POST", { code });
        if (!res.ok) throw new Error("Chunk download failed");
        const b = await res.arrayBuffer();
        if ((await sha256(b)) !== info.hashes[i]) throw new Error("Integrity check failed");
        return b;
      });
      if (out) await out.write({ type: "write", position: start, data: buf });
      else chunks[i] = buf;
      progress((i + 1) / info.hashes.length);
    });
  } catch (e) { await out?.abort(); throw e; }
  if (out) return out.close();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(chunks));
  a.download = info.name;
  a.click();
}
