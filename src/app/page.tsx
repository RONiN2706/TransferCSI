"use client";
import { useEffect, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { api, upload, download } from "@/lib/transfer";

const authClient = createAuthClient();

export default function Home() {
  const { data: session, isPending } = authClient.useSession();
  const [msg, setMsg] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState(""); // NEW
  const [code, setCode] = useState("");
  const [files, setFiles] = useState<any[]>([]);
  const refresh = () => api("/api/files").then(setFiles).catch((e) => setMsg(e.message));
  useEffect(() => { if (session) refresh(); }, [session?.user.id]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setMsg(""); setProgress(0); setAction(""); // CHANGED
    try { await fn(); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  const share = async (id: string) => setMsg(`Code (valid 24 hours): ${(await api(`/api/files/${id}/code`, "POST")).code}`);

  if (isPending) return <p>Loading…</p>;
  if (!session) return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const signup = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "up";
      const email = String(f.get("email")), password = String(f.get("password"));
      const { error } = signup ? await authClient.signUp.email({ email, password, name: email }) : await authClient.signIn.email({ email, password });
      setMsg(error ? error.message || `Sign-in failed (${error.status}). Check the terminal.` : "");
    }}>
      <h1>TransferCSI</h1>
      <p><input name="email" type="email" placeholder="Email" required /> <input name="password" type="password" placeholder="Password" minLength={8} required /></p>
      <button value="in">Sign in</button> <button value="up">Create account</button>
      <p role="alert">{msg}</p>
    </form>
  );

  return (
    <main>
      <h1>TransferCSI</h1>
      <button onClick={() => authClient.signOut()}>Sign out</button>
      <h2>Send</h2>
      <input type="file" disabled={busy} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) run(async () => { setAction("Uploading…"); const id = await upload(file, setProgress); await share(id); await refresh(); }); // CHANGED
      }} />
      <h2>Receive</h2>
      <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Sharing code" />{" "}
      <button disabled={busy || !code} onClick={() => run(async () => { setAction("Downloading…"); await download(code, setProgress); setMsg("File verified and saved"); })}>Download</button>

      {/* CHANGED: status messages */}
      {busy && action && (progress === 0
        ? <p>Please wait while we prepare your file…</p>
        : <p>{action} <progress value={progress} /> {Math.round(progress * 100)}%</p>)}

      <p role="status">{msg}</p>
      <h2>Your files</h2>
      {!files.length && <p>Files you upload appear here.</p>}
      {files.map((f) => (
        <p key={f.id}>
          {f.name} ({(f.size / 1048576).toFixed(1)} MB, {f.status}, {f.downloads} downloads){" "}
          {f.status === "ready" && <button onClick={() => run(() => share(f.id))}>New code</button>}{" "}
          {f.expires && <button onClick={() => run(async () => { await api(`/api/files/${f.id}/code`, "DELETE"); await refresh(); })}>Revoke code</button>}{" "}
          {/* NEW: delete button */}
          <button disabled={busy} onClick={() => {
            if (confirm(`Delete ${f.name}? This can't be undone.`))
              run(async () => { await api(`/api/files/${f.id}`, "DELETE"); await refresh(); });
          }}>Delete</button>
        </p>
      ))}
    </main>
  );
}