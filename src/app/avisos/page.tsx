"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/Auth";
import { dataHora } from "@/lib/formato";

type Aviso = { id: number; tipo: string; titulo: string; corpo: string | null; url: string | null; lido: boolean; criado_em: string };

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const ICONE: Record<string, string> = { conta: "💸", lote_pago: "✅", esgotou: "📦", teste: "🔔" };

function chaveBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export default function Avisos() {
  const { perfil } = useAuth();
  const [avisos, setAvisos] = useState<Aviso[] | null>(null);
  const [estado, setEstado] = useState<"carregando" | "sem-suporte" | "bloqueado" | "desligado" | "ligado">("carregando");
  const [msg, setMsg] = useState("");

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from("avisos").select("*").order("criado_em", { ascending: false }).limit(100);
    if (error) setMsg("Falta rodar o arquivo supabase/novidades.sql no Supabase.");
    setAvisos((data as Aviso[]) ?? []);
    if (data?.some((a) => !a.lido)) {
      await supabase.from("avisos").update({ lido: true }).eq("lido", false);
      window.dispatchEvent(new Event("avisos-lidos"));
    }
  }, []);

  useEffect(() => {
    carregar();
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !VAPID) return setEstado("sem-suporte");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.ready;
      setEstado((await reg.pushManager.getSubscription()) ? "ligado" : "desligado");
    })();
  }, [carregar]);

  async function ligar() {
    setMsg("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription())
        ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(VAPID) });
      const j = sub.toJSON();
      const { error } = await supabase.from("push_inscricoes").upsert({ endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth });
      if (error) throw error;
      await supabase.from("config").update({ app_url: window.location.origin }).eq("id", 1);
      setEstado("ligado");
      setMsg("Notificações ligadas neste aparelho ✓");
    } catch (e) {
      setMsg("Não deu pra ligar: " + (e as Error).message);
    }
  }

  async function desligar() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await supabase.from("push_inscricoes").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
    setEstado("desligado");
  }

  async function testar() {
    const { error } = await supabase.from("avisos").insert({ tipo: "teste", titulo: "🔔 Teste do AP IMPORTADOS", corpo: "Se você está vendo isso, as notificações estão funcionando!", url: "/avisos" });
    setMsg(error ? error.message : "Teste enviado. A notificação chega em alguns segundos.");
    carregar();
  }

  if (perfil && perfil.papel !== "admin") return <div className="card">Só o admin recebe avisos.</div>;

  return (
    <div>
      <h1 className="text-xl font-bold">Avisos</h1>

      <div className="card mt-3 text-sm">
        <div className="font-semibold">Notificações no celular</div>
        <p className="mt-1 text-[var(--mut)]">Conta vencendo, lote que se pagou e produto que esgotou chegam como notificação, mesmo com o app fechado.</p>
        {estado === "sem-suporte" && <p className="mt-2 text-[var(--bad)]">Esse navegador não aceita notificações. No iPhone, instale o app na tela de início primeiro e abra por lá.</p>}
        {estado === "bloqueado" && <p className="mt-2 text-[var(--bad)]">As notificações estão bloqueadas. Libere nas configurações do navegador/celular pra este site e volte aqui.</p>}
        {estado === "desligado" && <button className="btn mt-3 w-full" onClick={ligar}>🔔 Ligar notificações neste aparelho</button>}
        {estado === "ligado" && (
          <div className="mt-3 flex gap-2">
            <button className="btn flex-1" onClick={testar}>Enviar teste</button>
            <button className="btn-sec" onClick={desligar}>Desligar</button>
          </div>
        )}
        {msg && <p className="mt-2 font-medium">{msg}</p>}
      </div>

      <h2 className="titulo-secao">Últimos avisos</h2>
      {avisos === null ? null : avisos.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">Nenhum aviso ainda.</div>
      ) : (
        <ul className="card divide-y divide-[var(--borda)] p-0">
          {avisos.map((a) => (
            <li key={a.id}>
              <Link href={a.url ?? "#"} className={`flex gap-3 px-4 py-3 ${a.lido ? "" : "bg-[var(--acc)]/10"}`}>
                <span className="text-xl">{ICONE[a.tipo] ?? "🔔"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{a.titulo}</span>
                  {a.corpo && <span className="block text-xs text-[var(--mut)]">{a.corpo}</span>}
                  <span className="block text-[11px] text-[var(--mut)]">{dataHora(a.criado_em)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
