import { useCallback, useEffect, useState, type ReactNode } from "react"
import { api, ApiError, createPasskey, getPasskey, onLog, type LogEntry } from "./api"

type Me = { id: string; email: string; email_verified: boolean; display_name: string; locale: string; avatar_url: string | null }
type Methods = { password: boolean; passkeys: number; providers: string[] }
type Passkey = { id: string; name: string; synced: boolean; created_at: string; last_used_at: string | null }
type SessionItem = { id: string; method: string; client: string; ip_address: string; user_agent: string; last_seen_at: string; current: boolean }
type Provider = { id: string; name: string; connection: { id: string; status: string; scopes: string[]; connected_at: string } | null }
type Ceremony = { flow_id: string; options: { publicKey: unknown } }

function useAction() {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setError("")
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : String(e))
    } finally {
      setBusy(false)
    }
  }, [])
  return { error, busy, run }
}

function Card({ title, children, error }: { title: string; children: ReactNode; error?: string }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
      {error && <div className="error">{error}</div>}
    </section>
  )
}

function Log() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  useEffect(() => onLog((e) => setEntries((xs) => [e, ...xs].slice(0, 60))), [])
  return (
    <aside>
      <strong>API</strong>
      {entries.map((e, i) => (
        <div key={i} className="log">
          <span className="muted">{e.at}</span> {e.method} {e.path} <span className={e.status < 400 ? "ok" : "ko"}>{e.status}</span>
          {e.body && <div className="muted">{e.body}</div>}
        </div>
      ))}
    </aside>
  )
}

function Banner() {
  const params = new URLSearchParams(location.search)
  const items = ["auth_error", "linked", "connected", "connect_error"].filter((k) => params.get(k)).map((k) => `${k} = ${params.get(k)}`)
  if (!items.length) return null
  return <div className="banner">{items.join(" · ")}</div>
}

const tabs = ["password", "login", "reset", "passkey", "google"] as const

function SignedOut({ onIn }: { onIn: () => void }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("password")
  return (
    <>
      <div className="tabs">
        {tabs.map((t) => (
          <button key={t} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>
            {{ password: "Inscription mot de passe", login: "Connexion", reset: "Mot de passe oublié", passkey: "Passkey", google: "Google" }[t]}
          </button>
        ))}
      </div>
      {tab === "password" && <PasswordSignUp onIn={onIn} />}
      {tab === "login" && <PasswordLogin onIn={onIn} />}
      {tab === "reset" && <PasswordReset onIn={onIn} />}
      {tab === "passkey" && <PasskeyAuth onIn={onIn} />}
      {tab === "google" && (
        <Card title="Google">
          <a className="button" href="/api/auth/oauth/google/start">Continuer avec Google</a>
        </Card>
      )}
    </>
  )
}

function PasswordSignUp({ onIn }: { onIn: () => void }) {
  const a = useAction()
  const [f, set] = useState({ email: "", password: "", display_name: "", locale: "fr", code: "" })
  const [flow, setFlow] = useState("")
  return (
    <Card title="Inscription par mot de passe" error={a.error}>
      {!flow ? (
        <div className="row">
          <input placeholder="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
          <input placeholder="nom" value={f.display_name} onChange={(e) => set({ ...f, display_name: e.target.value })} />
          <input placeholder="mot de passe (10+)" type="password" value={f.password} onChange={(e) => set({ ...f, password: e.target.value })} />
          <select value={f.locale} onChange={(e) => set({ ...f, locale: e.target.value })}>
            <option value="fr">fr</option>
            <option value="en">en</option>
          </select>
          <button disabled={a.busy} onClick={() => a.run(async () => setFlow((await api<{ flow_id: string }>("POST", "/api/auth/password/register", f)).flow_id))}>
            Recevoir le code
          </button>
        </div>
      ) : (
        <div className="row">
          <span className="muted">Code dans les logs de l'API</span>
          <input placeholder="code" value={f.code} onChange={(e) => set({ ...f, code: e.target.value })} />
          <button disabled={a.busy} onClick={() => a.run(async () => (await api("POST", "/api/auth/password/register/verify", { flow_id: flow, email: f.email, code: f.code }), onIn()))}>
            Créer le compte
          </button>
          <button className="ghost" onClick={() => setFlow("")}>Recommencer</button>
        </div>
      )}
    </Card>
  )
}

function PasswordLogin({ onIn }: { onIn: () => void }) {
  const a = useAction()
  const [f, set] = useState({ email: "", password: "" })
  return (
    <Card title="Connexion" error={a.error}>
      <div className="row">
        <input placeholder="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
        <input placeholder="mot de passe" type="password" value={f.password} onChange={(e) => set({ ...f, password: e.target.value })} />
        <button disabled={a.busy} onClick={() => a.run(async () => (await api("POST", "/api/auth/password/login", f), onIn()))}>Se connecter</button>
      </div>
    </Card>
  )
}

function PasswordReset({ onIn }: { onIn: () => void }) {
  const a = useAction()
  const [f, set] = useState({ email: "", code: "", password: "" })
  const [sent, setSent] = useState(false)
  return (
    <Card title="Mot de passe oublié" error={a.error}>
      <div className="row">
        <input placeholder="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
        <button disabled={a.busy} onClick={() => a.run(async () => (await api("POST", "/api/auth/password/forgot", { email: f.email }), setSent(true)))}>Envoyer un code</button>
      </div>
      {sent && (
        <div className="row">
          <input placeholder="code" value={f.code} onChange={(e) => set({ ...f, code: e.target.value })} />
          <input placeholder="nouveau mot de passe" type="password" value={f.password} onChange={(e) => set({ ...f, password: e.target.value })} />
          <button disabled={a.busy} onClick={() => a.run(async () => (await api("POST", "/api/auth/password/reset", f), onIn()))}>Réinitialiser</button>
        </div>
      )}
    </Card>
  )
}

function PasskeyAuth({ onIn }: { onIn: () => void }) {
  const a = useAction()
  const [f, set] = useState({ email: "", display_name: "", code: "" })
  const [sent, setSent] = useState(false)
  const login = () =>
    a.run(async () => {
      const c = await api<Ceremony>("POST", "/api/auth/passkey/login")
      await api("POST", `/api/auth/passkey/login/finish?flow_id=${encodeURIComponent(c.flow_id)}`, await getPasskey(c.options))
      onIn()
    })
  const register = () =>
    a.run(async () => {
      const c = await api<Ceremony>("POST", "/api/auth/passkey/register/verify", { email: f.email, code: f.code })
      await api("POST", `/api/auth/passkey/register/finish?flow_id=${encodeURIComponent(c.flow_id)}`, await createPasskey(c.options))
      onIn()
    })
  return (
    <Card title="Passkey" error={a.error}>
      <div className="row">
        <button disabled={a.busy} onClick={login}>Se connecter avec une passkey</button>
      </div>
      <div className="row">
        <input placeholder="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
        <input placeholder="nom" value={f.display_name} onChange={(e) => set({ ...f, display_name: e.target.value })} />
        <button className="ghost" disabled={a.busy} onClick={() => a.run(async () => (await api("POST", "/api/auth/passkey/register", { email: f.email, display_name: f.display_name }), setSent(true)))}>
          S'inscrire avec une passkey
        </button>
      </div>
      {sent && (
        <div className="row">
          <input placeholder="code" value={f.code} onChange={(e) => set({ ...f, code: e.target.value })} />
          <button disabled={a.busy} onClick={register}>Créer la passkey</button>
        </div>
      )}
    </Card>
  )
}

function SignedIn({ me, onOut, reload }: { me: Me; onOut: () => void; reload: () => void }) {
  const a = useAction()
  const [methods, setMethods] = useState<Methods | null>(null)
  const [passkeys, setPasskeys] = useState<Passkey[]>([])
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [providers, setProviders] = useState<Provider[]>([])
  const [profile, setProfile] = useState({ display_name: me.display_name, locale: me.locale })
  const [pw, setPw] = useState({ current_password: "", new_password: "" })

  const refresh = useCallback(async () => {
    const [m, p, s, h] = await Promise.all([
      api<Methods>("GET", "/api/auth/methods"),
      api<Passkey[]>("GET", "/api/auth/passkeys"),
      api<SessionItem[]>("GET", "/api/auth/sessions"),
      api<Provider[]>("GET", "/api/connections/providers"),
    ])
    setMethods(m)
    setPasskeys(p)
    setSessions(s)
    setProviders(h)
  }, [])
  useEffect(() => {
    a.run(refresh)
  }, [refresh])

  const act = (fn: () => Promise<unknown>) => a.run(async () => (await fn(), await refresh()))
  const google = methods?.providers.includes("google")

  return (
    <>
      <Card title={`Compte : ${me.email}`} error={a.error}>
        <div className="muted">
          id {me.id} · email {me.email_verified ? "vérifié" : "non vérifié"}
        </div>
        <div className="row">
          <input value={profile.display_name} onChange={(e) => setProfile({ ...profile, display_name: e.target.value })} />
          <select value={profile.locale} onChange={(e) => setProfile({ ...profile, locale: e.target.value })}>
            <option value="fr">fr</option>
            <option value="en">en</option>
          </select>
          <button onClick={() => act(async () => (await api("PATCH", "/api/me", profile), reload()))}>Enregistrer</button>
          <button className="ghost" onClick={() => a.run(async () => (await api("POST", "/api/auth/logout"), onOut()))}>Se déconnecter</button>
        </div>
      </Card>

      <Card title="Moyens de connexion">
        <div className="muted">
          mot de passe {methods?.password ? "oui" : "non"} · passkeys {methods?.passkeys ?? 0} · fournisseurs {methods?.providers.join(", ") || "aucun"}
        </div>
        <div className="row">
          <input placeholder="mot de passe actuel" type="password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} />
          <input placeholder="nouveau mot de passe" type="password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />
          <button onClick={() => act(() => api("PUT", "/api/auth/password", pw))}>{methods?.password ? "Changer" : "Définir"} le mot de passe</button>
        </div>
        <div className="row">
          {google ? (
            <button className="ghost" onClick={() => act(() => api("DELETE", "/api/auth/oauth/google"))}>Délier Google</button>
          ) : (
            <a className="button" href="/api/auth/oauth/google/start?intent=link">Lier Google</a>
          )}
        </div>
      </Card>

      <Card title="Passkeys">
        <table>
          <tbody>
            {passkeys.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td className="muted">{p.synced ? "synchronisée" : "locale"} · {p.last_used_at ? `utilisée ${new Date(p.last_used_at).toLocaleString()}` : "jamais utilisée"}</td>
                <td>
                  <button className="ghost" onClick={() => { const name = prompt("Nom", p.name); if (name) act(() => api("PATCH", `/api/auth/passkeys/${p.id}`, { name })) }}>Renommer</button>
                  <button className="danger" onClick={() => act(() => api("DELETE", `/api/auth/passkeys/${p.id}`))}>Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row">
          <button
            onClick={() =>
              act(async () => {
                const c = await api<Ceremony>("POST", "/api/auth/passkeys")
                await api("POST", `/api/auth/passkeys/finish?flow_id=${encodeURIComponent(c.flow_id)}`, await createPasskey(c.options))
              })
            }
          >
            Ajouter une passkey
          </button>
        </div>
      </Card>

      <Card title="Sources de santé">
        <table>
          <tbody>
            {providers.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td className="muted">{p.connection ? `${p.connection.status} · ${p.connection.scopes.length} scopes` : "non connecté"}</td>
                <td>
                  {p.connection ? (
                    <button className="danger" onClick={() => act(() => api("DELETE", `/api/connections/${p.connection!.id}`))}>Déconnecter</button>
                  ) : (
                    <a className="button" href={`/api/connections/${p.id}/start`}>Connecter</a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!providers.length && <div className="muted">Aucun fournisseur (GOOGLE_CLIENT_ID vide)</div>}
      </Card>

      <Card title="Sessions">
        <table>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <td>{s.method} · {s.client}{s.current ? " · celle-ci" : ""}</td>
                <td className="muted">{s.ip_address} · {new Date(s.last_seen_at).toLocaleString()}</td>
                <td>{!s.current && <button className="ghost" onClick={() => act(() => api("DELETE", `/api/auth/sessions/${s.id}`))}>Révoquer</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row">
          <button className="ghost" onClick={() => act(() => api("DELETE", "/api/auth/sessions"))}>Révoquer les autres</button>
        </div>
      </Card>

      <Card title="Zone dangereuse">
        <button className="danger" onClick={() => confirm("Supprimer le compte ?") && a.run(async () => (await api("DELETE", "/api/me"), onOut()))}>
          Supprimer mon compte
        </button>
      </Card>
    </>
  )
}

export function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const load = useCallback(() => {
    api<Me>("GET", "/api/me").then(setMe, () => setMe(null))
  }, [])
  useEffect(load, [load])
  return (
    <div className="layout">
      <main>
        <h1>Aorta playground</h1>
        <div className="muted">Console de test de l'API Go. Les codes email sont dans les logs de l'API.</div>
        <Banner />
        {me === undefined ? null : me ? <SignedIn me={me} onOut={() => setMe(null)} reload={load} /> : <SignedOut onIn={load} />}
      </main>
      <Log />
    </div>
  )
}
