import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

// O banco chama esta rota quando nasce um aviso novo; daqui sai a notificação pros celulares inscritos.
type Inscricao = { endpoint: string; p256dh: string; auth: string };

export async function POST(req: Request) {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!pub || !priv || !url || !key) return Response.json({ erro: "Faltam as chaves VAPID nas variáveis da Vercel" }, { status: 500 });

  const b = await req.json().catch(() => null) as { chave?: string; titulo?: string; corpo?: string; url?: string; tag?: string } | null;
  if (!b?.chave || !b.titulo) return Response.json({ erro: "pedido inválido" }, { status: 400 });

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("push_destinos", { p_chave: b.chave });
  if (error) return Response.json({ erro: error.message }, { status: 500 });

  webpush.setVapidDetails("https://github.com/AdrielHSP/ap-importados-estoque", pub, priv);
  const msg = JSON.stringify({ titulo: b.titulo, corpo: b.corpo ?? "", url: b.url ?? "/", tag: b.tag });
  let enviados = 0;
  await Promise.all(((data as Inscricao[]) ?? []).map(async (i) => {
    try {
      await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, msg, { TTL: 86400 });
      enviados++;
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      if (st === 404 || st === 410) await sb.rpc("push_remover", { p_chave: b.chave, p_endpoint: i.endpoint });
    }
  }));
  return Response.json({ enviados });
}
