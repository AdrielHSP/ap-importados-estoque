"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, type ContaBanco, type ContaPagar, type Gasto } from "@/lib/supabase";
import { useAuth } from "@/components/Auth";
import { brl, dataCurta, numero } from "@/lib/formato";

const hoje = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD no fuso local
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
// "AAAA-MM" + n meses
function somaMes(mes: string, n: number) {
  const [y, m] = mes.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
const nomeMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
// Mesma data n meses depois; dia 31 vira o último dia do mês quando ele não existe
function somaData(d: string, n: number) {
  const mes = somaMes(d.slice(0, 7), n);
  const [y, m] = mes.split("-").map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return `${mes}-${String(Math.min(Number(d.slice(8, 10)), ultimo)).padStart(2, "0")}`;
}
// Mês em que a conta aparece: o do vencimento (sem vencimento, o mês em que foi lançada)
const mesDaConta = (c: ContaPagar) => (c.vencimento ?? new Date(c.criado_em).toLocaleDateString("sv-SE")).slice(0, 7);

// Sugestões de categoria (dá pra digitar outra)
const CATEGORIAS = ["Combustível", "Frete", "Embalagem", "Arremate", "Taxas e tarifas", "Anúncios", "Alimentação", "Pedágio", "Outros"];

const diasAte = (d: string) => Math.round((new Date(d + "T12:00").getTime() - new Date(hoje() + "T12:00").getTime()) / 86400000);

function prazo(c: ContaPagar) {
  if (!c.vencimento) return { txt: "Sem vencimento", cor: "text-[var(--mut)]" };
  const d = diasAte(c.vencimento);
  if (d < 0) return { txt: `Venceu ${dataCurta(c.vencimento)} (${-d} dia${d === -1 ? "" : "s"})`, cor: "text-[var(--bad)] font-semibold" };
  if (d === 0) return { txt: "Vence hoje", cor: "text-[var(--bad)] font-semibold" };
  if (d <= 7) return { txt: `Vence ${dataCurta(c.vencimento)} (em ${d} dia${d === 1 ? "" : "s"})`, cor: "text-[var(--acc-txt)] font-semibold" };
  return { txt: `Vence ${dataCurta(c.vencimento)}`, cor: "text-[var(--mut)]" };
}

export default function Caixa() {
  const { perfil } = useAuth();
  const [contas, setContas] = useState<ContaBanco[] | null>(null);
  const [pagar, setPagar] = useState<ContaPagar[]>([]);
  const [erro, setErro] = useState("");
  const [novaConta, setNovaConta] = useState(false);
  const [novaPagar, setNovaPagar] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [pagando, setPagando] = useState<string | null>(null);
  const [verPagas, setVerPagas] = useState(false);
  const [mes, setMes] = useState(() => hoje().slice(0, 7));
  const [aba, setAba] = useState<"pagar" | "gastos">("pagar");
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [novoGasto, setNovoGasto] = useState(false);
  const [abrindoGasto, setAbrindoGasto] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [a, b, g] = await Promise.all([
      supabase.from("contas_banco").select("*").order("criado_em"),
      supabase.from("contas_pagar").select("*").order("vencimento", { nullsFirst: false }).order("criado_em"),
      supabase.from("gastos").select("*").order("data", { ascending: false }).order("criado_em", { ascending: false }),
    ]);
    if (a.error) setErro(a.error.message.includes("contas_banco") ? "Falta rodar o arquivo supabase/caixa.sql no Supabase." : a.error.message);
    setContas((a.data as ContaBanco[]) ?? []);
    setPagar((b.data as ContaPagar[]) ?? []);
    if (g.error && !a.error) setErro(g.error.message.includes("gastos") ? "Falta rodar o arquivo supabase/gastos.sql no Supabase pra usar Gastos." : g.error.message);
    setGastos((g.data as Gasto[]) ?? []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (perfil && perfil.papel !== "admin") return <div className="card">Só o admin vê o caixa.</div>;

  const emConta = (contas ?? []).reduce((s, c) => s + Number(c.saldo), 0);
  const mesAtual = hoje().slice(0, 7);
  const ehMesAtual = mes === mesAtual;
  // No mês atual também entram as atrasadas de meses anteriores e as sem vencimento ainda abertas, pra nada sumir
  const abertas = pagar.filter((c) => !c.paga && (mesDaConta(c) === mes || (ehMesAtual && (!c.vencimento || mesDaConta(c) < mes))));
  const pagas = pagar.filter((c) => c.paga && mesDaConta(c) === mes).sort((x, y) => (y.paga_em ?? "").localeCompare(x.paga_em ?? ""));
  const aPagar = abertas.reduce((s, c) => s + Number(c.valor), 0);
  const vencidas = pagar.filter((c) => !c.paga && c.vencimento && diasAte(c.vencimento) <= 0);
  const atrasadasAntes = vencidas.filter((c) => mesDaConta(c) < mes && !ehMesAtual);
  const sobra = emConta - aPagar;
  const gastosMes = gastos.filter((g) => g.data.slice(0, 7) === mes);
  const totalGastos = gastosMes.reduce((s, g) => s + Number(g.valor), 0);
  const porCategoria = Object.entries(
    gastosMes.reduce<Record<string, number>>((m, g) => { const k = g.categoria || "Sem categoria"; m[k] = (m[k] ?? 0) + Number(g.valor); return m; }, {}),
  ).sort((x, y) => y[1] - x[1]);

  async function rodar(p: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await p;
    if (error) setErro(error.message); else { setErro(""); await carregar(); }
    return !error;
  }

  return (
    <div>
      <h1 className="text-xl font-bold">Caixa</h1>
      {erro && <p className="mt-2 rounded-xl bg-[var(--bad)]/10 p-3 text-sm text-[var(--bad)]">{erro}</p>}

      <div className="card mt-3 bg-[var(--pri)] text-white">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs opacity-80">Dinheiro em conta</div>
            <div className="mt-1 text-2xl font-bold">{brl(emConta)}</div>
          </div>
          <div>
            <div className="text-xs opacity-80">A pagar em {MESES[Number(mes.slice(5, 7)) - 1].toLowerCase()}</div>
            <div className="mt-1 text-2xl font-bold">{brl(aPagar)}</div>
          </div>
        </div>
        <div className="mt-3 border-t border-white/20 pt-2 text-sm">
          {sobra >= 0 ? "Sobra depois de pagar as do mês: " : "Falta pra pagar as do mês: "}
          <b className={sobra >= 0 ? "text-[#86efac]" : "text-[#fdba74]"}>{brl(Math.abs(sobra))}</b>
          <div className="mt-1 opacity-90">Gastos em {MESES[Number(mes.slice(5, 7)) - 1].toLowerCase()}: <b>{brl(totalGastos)}</b></div>
        </div>
      </div>
      {vencidas.length > 0 && (
        <p className="mt-2 text-sm font-semibold text-[var(--bad)]">⚠️ {vencidas.length} conta(s) vencendo hoje ou atrasada(s): {brl(vencidas.reduce((s, c) => s + Number(c.valor), 0))}</p>
      )}

      {/* Dinheiro em conta */}
      <div className="mt-5 flex items-center justify-between">
        <h2 className="font-semibold">Dinheiro em conta</h2>
        <button className="text-sm font-semibold text-[var(--acc-txt)]" onClick={() => setNovaConta(!novaConta)}>{novaConta ? "Cancelar" : "+ Conta"}</button>
      </div>
      {novaConta && (
        <FormConta aoSalvar={async (nome, saldo) => { if (await rodar(supabase.from("contas_banco").insert({ nome, saldo }))) setNovaConta(false); }} />
      )}
      {contas && contas.length === 0 && !novaConta && (
        <div className="card mt-2 text-sm text-[var(--mut)]">Cadastre onde seu dinheiro fica (ex.: Mercado Pago, Nubank, dinheiro vivo) e o saldo de cada um.</div>
      )}
      {contas && contas.length > 0 && (
        <ul className="card mt-2 divide-y divide-[var(--borda)] p-0">
          {contas.map((c) => (
            <li key={c.id} className="px-4 py-3">
              {editando === c.id ? (
                <FormConta conta={c}
                  aoSalvar={async (nome, saldo) => { if (await rodar(supabase.from("contas_banco").update({ nome, saldo, atualizado_em: new Date().toISOString() }).eq("id", c.id))) setEditando(null); }}
                  aoApagar={async () => { if (confirm(`Apagar a conta ${c.nome}?`) && await rodar(supabase.from("contas_banco").delete().eq("id", c.id))) setEditando(null); }}
                  aoCancelar={() => setEditando(null)} />
              ) : (
                <button className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setEditando(c.id)}>
                  <span>
                    <span className="block font-medium">{c.nome}</span>
                    <span className="text-xs text-[var(--mut)]">✏️ Atualizado {dataCurta(c.atualizado_em)}</span>
                  </span>
                  <span className={`font-bold ${Number(c.saldo) < 0 ? "text-[var(--bad)]" : ""}`}>{brl(Number(c.saldo))}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Contas a pagar | Gastos */}
      <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--borda)]/40 p-1 text-sm font-semibold">
        {([["pagar", "Contas a pagar"], ["gastos", "Gastos"]] as const).map(([k, rot]) => (
          <button key={k} className={`rounded-lg py-2 ${aba === k ? "bg-[var(--card)] shadow-sm" : "text-[var(--mut)]"}`} onClick={() => setAba(k)}>{rot}</button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button className="chip border border-[var(--borda)] px-3 py-1" aria-label="Mês anterior" onClick={() => setMes(somaMes(mes, -1))}>‹</button>
        <div className="text-center">
          <div className="font-semibold">{nomeMes(mes)}</div>
          {!ehMesAtual && <button className="text-xs text-[var(--acc-txt)] underline" onClick={() => setMes(mesAtual)}>Voltar pro mês atual</button>}
        </div>
        <button className="chip border border-[var(--borda)] px-3 py-1" aria-label="Próximo mês" onClick={() => setMes(somaMes(mes, 1))}>›</button>
      </div>
      {aba === "pagar" ? (<>
      <div className="mt-3 flex items-center justify-between">
        <h2 className="font-semibold">Contas a pagar</h2>
        <button className="text-sm font-semibold text-[var(--acc-txt)]" onClick={() => setNovaPagar(!novaPagar)}>{novaPagar ? "Cancelar" : "+ Conta a pagar"}</button>
      </div>
      {atrasadasAntes.length > 0 && (
        <p className="mt-2 text-xs text-[var(--bad)]">Tem {atrasadasAntes.length} conta(s) atrasada(s) de meses anteriores. Elas aparecem no mês atual.</p>
      )}
      {novaPagar && (
        <FormPagar aoSalvar={async (lista) => {
          if (await rodar(supabase.from("contas_pagar").insert(lista))) {
            setNovaPagar(false);
            const primeira = lista[0]?.vencimento;
            if (primeira) setMes(primeira.slice(0, 7) < mesAtual ? mesAtual : primeira.slice(0, 7));
          }
        }} />
      )}
      {abertas.length === 0 && !novaPagar ? (
        <div className="card mt-2 text-sm text-[var(--mut)]">Nada pra pagar em {nomeMes(mes).toLowerCase()}. 🎉</div>
      ) : abertas.length > 0 && (
        <ul className="card mt-2 divide-y divide-[var(--borda)] p-0">
          {abertas.map((c) => {
            const pz = prazo(c);
            return (
              <li key={c.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium">{c.descricao}</div>
                    <div className={`text-xs ${pz.cor}`}>{pz.txt}</div>
                    {c.obs && <div className="text-xs text-[var(--mut)]">{c.obs}</div>}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold">{brl(Number(c.valor))}</div>
                    {pagando !== c.id && (
                      <button className="chip mt-1 border border-[var(--borda)] px-3 py-1 text-sm" onClick={() => setPagando(c.id)}>Paguei</button>
                    )}
                  </div>
                </div>
                {pagando === c.id && (
                  <Pagamento contas={contas ?? []} valor={Number(c.valor)}
                    aoConfirmar={async (conta) => { if (await rodar(supabase.rpc("pagar_conta", { p_id: c.id, p_conta: conta, p_paga: true }))) setPagando(null); }}
                    aoApagar={async () => { if (confirm(`Apagar "${c.descricao}"?`) && await rodar(supabase.from("contas_pagar").delete().eq("id", c.id))) setPagando(null); }}
                    aoCancelar={() => setPagando(null)} />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pagas.length > 0 && (
        <>
          <button className="mt-4 text-sm text-[var(--mut)] underline" onClick={() => setVerPagas(!verPagas)}>
            {verPagas ? "Esconder" : "Ver"} {pagas.length} conta(s) paga(s) do mês
          </button>
          {verPagas && (
            <ul className="card mt-2 divide-y divide-[var(--borda)] p-0">
              {pagas.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate text-[var(--mut)] line-through">{c.descricao}</span>
                    <span className="text-xs text-[var(--mut)]">
                      Paga {dataCurta(c.paga_em)}{c.conta_id ? ` · saiu de ${(contas ?? []).find((k) => k.id === c.conta_id)?.nome ?? "conta apagada"}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold">{brl(Number(c.valor))}</span>
                    <button className="text-xs underline" onClick={() => rodar(supabase.rpc("pagar_conta", { p_id: c.id, p_conta: null, p_paga: false }))}>Desfazer</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      </>) : (<>
      <div className="mt-3 flex items-center justify-between">
        <h2 className="font-semibold">Gastos do mês <span className="font-normal text-[var(--mut)]">· {brl(totalGastos)}</span></h2>
        <button className="text-sm font-semibold text-[var(--acc-txt)]" onClick={() => setNovoGasto(!novoGasto)}>{novoGasto ? "Cancelar" : "+ Gasto"}</button>
      </div>
      {novoGasto && (
        <FormGasto contas={contas ?? []} aoSalvar={async (g) => {
          if (await rodar(supabase.rpc("lancar_gasto", { p_descricao: g.descricao, p_valor: g.valor, p_data: g.data, p_categoria: g.categoria, p_conta: g.conta, p_obs: g.obs }))) {
            setNovoGasto(false);
            setMes(g.data.slice(0, 7));
          }
        }} />
      )}
      {porCategoria.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-1 text-xs">
          {porCategoria.map(([cat, v]) => (
            <span key={cat} className="chip border border-[var(--borda)] px-2 py-1">{cat}: <b>{brl(v)}</b></span>
          ))}
        </div>
      )}
      {gastosMes.length === 0 && !novoGasto ? (
        <div className="card mt-2 text-sm text-[var(--mut)]">Nenhum gasto lançado em {nomeMes(mes).toLowerCase()}. Lança aqui gasolina, embalagem, frete, taxa... o que já saiu do bolso.</div>
      ) : gastosMes.length > 0 && (
        <ul className="card mt-2 divide-y divide-[var(--borda)] p-0">
          {gastosMes.map((g) => (
            <li key={g.id} className="px-4 py-3">
              <button className="flex w-full items-start justify-between gap-2 text-left" onClick={() => setAbrindoGasto(abrindoGasto === g.id ? null : g.id)}>
                <span className="min-w-0">
                  <span className="block font-medium">{g.descricao}</span>
                  <span className="text-xs text-[var(--mut)]">
                    {dataCurta(g.data)}{g.categoria ? ` · ${g.categoria}` : ""}{g.conta_id ? ` · saiu de ${(contas ?? []).find((k) => k.id === g.conta_id)?.nome ?? "conta apagada"}` : ""}
                  </span>
                  {g.obs && <span className="block text-xs text-[var(--mut)]">{g.obs}</span>}
                </span>
                <span className="shrink-0 font-bold">{brl(Number(g.valor))}</span>
              </button>
              {abrindoGasto === g.id && (
                <div className="mt-2 flex items-center gap-2 rounded-xl bg-[var(--borda)]/40 p-3 text-sm">
                  <span className="text-[var(--mut)]">{g.conta_id ? "Apagar devolve o valor pra conta." : "Não foi descontado de nenhuma conta."}</span>
                  <button className="ml-auto text-[var(--bad)] underline" onClick={async () => {
                    if (confirm(`Apagar o gasto "${g.descricao}"?`) && await rodar(supabase.rpc("apagar_gasto", { p_id: g.id }))) setAbrindoGasto(null);
                  }}>Apagar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      </>)}
    </div>
  );
}

type NovoGasto = { descricao: string; valor: number; data: string; categoria: string | null; conta: string | null; obs: string | null };

function FormGasto({ contas, aoSalvar }: { contas: ContaBanco[]; aoSalvar: (g: NovoGasto) => void }) {
  const [f, setF] = useState({ descricao: "", valor: "", data: hoje(), categoria: "", conta: contas[0]?.id ?? "", obs: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const valor = numero(f.valor);
  return (
    <form className="card mt-2 flex flex-col gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (!f.descricao.trim() || !valor || valor <= 0) return;
      aoSalvar({ descricao: f.descricao.trim(), valor, data: f.data || hoje(), categoria: f.categoria.trim() || null, conta: f.conta || null, obs: f.obs.trim() || null });
    }}>
      <input className="campo" placeholder="O que foi (ex.: Gasolina retirada Jundiaí)" value={f.descricao} onChange={set("descricao")} required />
      <div className="grid grid-cols-2 gap-2">
        <input className="campo" inputMode="decimal" placeholder="Valor R$" value={f.valor} onChange={set("valor")} required />
        <input className="campo" type="date" value={f.data} onChange={set("data")} aria-label="Data do gasto" required />
      </div>
      <input className="campo" list="categorias-gasto" placeholder="Categoria (ex.: Combustível)" value={f.categoria} onChange={set("categoria")} />
      <datalist id="categorias-gasto">{CATEGORIAS.map((c) => <option key={c} value={c} />)}</datalist>
      <label className="text-xs text-[var(--mut)]">Saiu de qual conta?</label>
      <select className="campo" value={f.conta} onChange={set("conta")}>
        {contas.map((k) => <option key={k.id} value={k.id}>{k.nome} ({brl(Number(k.saldo))}{valor ? ` → ${brl(Number(k.saldo) - valor)}` : ""})</option>)}
        <option value="">Não descontar de nenhuma</option>
      </select>
      <input className="campo" placeholder="Obs. (opcional)" value={f.obs} onChange={set("obs")} />
      <button className="btn">Salvar gasto</button>
    </form>
  );
}

function FormConta({ conta, aoSalvar, aoApagar, aoCancelar }: {
  conta?: ContaBanco; aoSalvar: (nome: string, saldo: number) => void; aoApagar?: () => void; aoCancelar?: () => void;
}) {
  const [nome, setNome] = useState(conta?.nome ?? "");
  const [saldo, setSaldo] = useState(conta ? String(conta.saldo).replace(".", ",") : "");
  return (
    <form className={conta ? "" : "card mt-2"} onSubmit={(e) => { e.preventDefault(); if (nome.trim()) aoSalvar(nome.trim(), numero(saldo) ?? 0); }}>
      <div className="grid grid-cols-2 gap-2">
        <input className="campo" placeholder="Nome (ex.: Mercado Pago)" value={nome} onChange={(e) => setNome(e.target.value)} required />
        <input className="campo" inputMode="decimal" placeholder="Saldo R$" value={saldo} onChange={(e) => setSaldo(e.target.value)} autoFocus={Boolean(conta)} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button className="btn py-2">Salvar</button>
        {aoCancelar && <button type="button" className="btn-sec py-2" onClick={aoCancelar}>Cancelar</button>}
        {aoApagar && <button type="button" className="ml-auto text-sm text-[var(--bad)] underline" onClick={aoApagar}>Apagar</button>}
      </div>
    </form>
  );
}

type NovaConta = { descricao: string; valor: number; vencimento: string | null; obs: string | null };

function FormPagar({ aoSalvar }: { aoSalvar: (lista: NovaConta[]) => void }) {
  const [f, setF] = useState({ descricao: "", valor: "", vencimento: "", obs: "", vezes: "1" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const vezes = Number(f.vezes);
  const valor = numero(f.valor);
  return (
    <form className="card mt-2 flex flex-col gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (!f.descricao.trim() || !valor) return;
      const base = { descricao: f.descricao.trim(), valor, obs: f.obs.trim() || null };
      if (vezes <= 1 || !f.vencimento) return aoSalvar([{ ...base, vencimento: f.vencimento || null }]);
      aoSalvar(Array.from({ length: vezes }, (_, i) => ({
        ...base,
        descricao: `${base.descricao} (${i + 1}/${vezes})`,
        vencimento: somaData(f.vencimento, i),
      })));
    }}>
      <input className="campo" placeholder="O que é (ex.: Frete lote 186)" value={f.descricao} onChange={set("descricao")} required />
      <div className="grid grid-cols-2 gap-2">
        <input className="campo" inputMode="decimal" placeholder="Valor R$" value={f.valor} onChange={set("valor")} required />
        <input className="campo" type="date" value={f.vencimento} onChange={set("vencimento")} aria-label="Vencimento" required={vezes > 1} />
      </div>
      <label className="text-xs text-[var(--mut)]">Repetir todo mês?</label>
      <select className="campo" value={f.vezes} onChange={set("vezes")}>
        <option value="1">Não repetir</option>
        {Array.from({ length: 35 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n} meses</option>)}
      </select>
      {vezes > 1 && (
        <p className="text-xs text-[var(--mut)]">
          {f.vencimento
            ? <>Vai criar {vezes} contas{valor ? ` de ${brl(valor)}` : ""}, de {dataCurta(f.vencimento)} até {dataCurta(somaData(f.vencimento, vezes - 1))} (total {valor ? brl(valor * vezes) : "—"}).</>
            : "Coloca a data do 1º vencimento pra repetir."}
        </p>
      )}
      <input className="campo" placeholder="Obs. (opcional)" value={f.obs} onChange={set("obs")} />
      <button className="btn">Salvar</button>
    </form>
  );
}

function Pagamento({ contas, valor, aoConfirmar, aoApagar, aoCancelar }: {
  contas: ContaBanco[]; valor: number; aoConfirmar: (conta: string | null) => void; aoApagar: () => void; aoCancelar: () => void;
}) {
  const [conta, setConta] = useState(contas[0]?.id ?? "");
  return (
    <div className="mt-2 rounded-xl bg-[var(--borda)]/40 p-3">
      <label className="text-xs text-[var(--mut)]">Saiu de qual conta?</label>
      <select className="campo mt-1" value={conta} onChange={(e) => setConta(e.target.value)}>
        {contas.map((k) => <option key={k.id} value={k.id}>{k.nome} ({brl(Number(k.saldo))} → {brl(Number(k.saldo) - valor)})</option>)}
        <option value="">Não descontar de nenhuma</option>
      </select>
      <div className="mt-2 flex items-center gap-2">
        <button className="btn py-2" onClick={() => aoConfirmar(conta || null)}>Confirmar</button>
        <button className="btn-sec py-2" onClick={aoCancelar}>Cancelar</button>
        <button className="ml-auto text-sm text-[var(--bad)] underline" onClick={aoApagar}>Apagar</button>
      </div>
    </div>
  );
}
