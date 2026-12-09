// Servidor de mentira para o "modo demonstração": mesmas respostas do Code.gs, com dados fictícios.
(function () {
  const CATS = [
    ['Receita principal', 'Receitas', 5000], ['Receita extra', 'Receitas', 0],
    ['Telefone / Internet', 'Custos Fixos', 150], ['Impostos / MEI', 'Custos Fixos', 80], ['Saúde', 'Custos Fixos', 600],
    ['Academia', 'Custos Fixos', 120], ['Cursos & Desenvolvimento', 'Custos Fixos', 0],
    ['Supermercado', 'Variáveis Essenciais', 800], ['Energia', 'Variáveis Essenciais', 200],
    ['Transporte', 'Variáveis Essenciais', 300], ['Carro', 'Variáveis Essenciais', 400],
    ['Restaurantes & Delivery', 'Estilo de Vida', 350], ['Assinaturas', 'Estilo de Vida', 120],
    ['Eletrônicos / Celular', 'Estilo de Vida', 0], ['Lazer & Entretenimento', 'Estilo de Vida', 200],
    ['Viagens', 'Estilo de Vida', 0], ['Fatura anterior', 'Estilo de Vida', 0],
    ['Reserva de Emergência', 'Reserva', 500], ['Reembolso a receber (escritório)', 'A reembolsar', 0],
  ].map(([nome, grupo, limite]) => ({ nome, grupo, limite }));
  const PAYS = ['Pix / Transferência', 'Cartão de Crédito', 'Cartão de Débito', 'Débito Automático', 'Boleto', 'Dinheiro'];
  const STATUS = ['Pago', 'Pendente', 'Recebido'];
  const grupoDe = Object.fromEntries(CATS.map(c => [c.nome, c.grupo]));
  const pad = n => String(n).padStart(2, '0');
  const hoje = new Date();
  const ym = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1);
  const dia = (mesesAtras, d) => { const x = new Date(hoje.getFullYear(), hoje.getMonth() - mesesAtras, d); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };

  let linha = 5;
  const L = [];
  const add = (data, descricao, categoria, pagamento, valor, status) => L.push({ linha: linha++, data, descricao, categoria, pagamento, valor, status });
  [1, 0].forEach(m => {
    const dd = m === 0 ? Math.min(hoje.getDate(), 28) : 28;
    const d = x => dia(m, Math.min(x, dd));
    add(d(1), 'Salário', 'Receita principal', 'Pix / Transferência', 5000, 'Recebido');
    add(d(5), 'Internet fibra', 'Telefone / Internet', 'Débito Automático', 119.9, 'Pago');
    add(d(5), 'DAS-MEI', 'Impostos / MEI', 'Boleto', 75.6, 'Pago');
    add(d(6), 'Plano de saúde', 'Saúde', 'Boleto', 520, 'Pago');
    add(d(6), 'Academia', 'Academia', 'Cartão de Crédito', 119.9, 'Pago');
    add(d(7), 'Mercado do bairro', 'Supermercado', 'Cartão de Débito', 312.45, 'Pago');
    add(d(8), 'Uber', 'Transporte', 'Cartão de Crédito', 23.5, 'Pago');
    add(d(9), 'Pizzaria', 'Restaurantes & Delivery', 'Cartão de Crédito', 89.9, 'Pago');
    add(d(10), 'Streaming de música', 'Assinaturas', 'Cartão de Crédito', 21.9, 'Pago');
    add(d(10), 'Aporte na reserva', 'Reserva de Emergência', 'Pix / Transferência', 500, 'Pago');
    add(d(12), 'Gasolina', 'Carro', 'Cartão de Débito', 250, 'Pago');
    add(d(14), 'Conta de luz', 'Energia', 'Pix / Transferência', 187.3, m === 0 ? 'Pendente' : 'Pago');
    add(d(15), 'Cinema', 'Lazer & Entretenimento', 'Cartão de Crédito', 64, 'Pago');
    add(d(16), 'Delivery de almoço', 'Restaurantes & Delivery', 'Cartão de Crédito', 42.8, 'Pago');
    add(d(18), 'Mercado grande', 'Supermercado', 'Cartão de Crédito', 455.1, 'Pago');
  });
  let caixa = [
    { id: 'demo1', origem: 'applepay', data: dia(0, Math.max(hoje.getDate() - 1, 1)), descricao: 'Posto Exemplo', valor: 150, tipo: 'Gasto', pagamento: 'Cartão de Crédito', categoria: 'Carro', situacao: 'A revisar', texto: 'Apple Pay · POSTO EXEMPLO · R$ 150,00' },
    { id: 'demo2', origem: 'email', data: dia(0, Math.max(hoje.getDate() - 1, 1)), descricao: 'Ifood Restaurante', valor: 38.9, tipo: 'Gasto', pagamento: 'Cartão de Crédito', categoria: 'Restaurantes & Delivery', situacao: 'A revisar', texto: 'Compra aprovada de R$ 38,90 em IFOOD *RESTAURANTE' },
    { id: 'demo3', origem: 'sms', data: dia(0, Math.max(hoje.getDate() - 2, 1)), descricao: 'Uber Trip', valor: 23.5, tipo: 'Gasto', pagamento: 'Cartão de Crédito', categoria: 'Transporte', situacao: 'Possível duplicado', texto: 'Compra aprovada R$ 23,50 UBER *TRIP' },
  ];

  function resumo(mes) {
    if (!/^\d{4}-\d{2}$/.test(mes || '')) mes = ym(hoje);
    const gasto = {};
    let aportado = 0;
    const lanc = [];
    L.forEach(l => {
      if (grupoDe[l.categoria] === 'Reserva') aportado += l.valor;
      if (l.data.slice(0, 7) !== mes) return;
      gasto[l.categoria] = (gasto[l.categoria] || 0) + l.valor;
      lanc.push({ ...l, grupo: grupoDe[l.categoria] });
    });
    return {
      ok: true, mes,
      categorias: CATS.map(c => ({ ...c, gasto: Math.round((gasto[c.nome] || 0) * 100) / 100 })),
      lancamentos: lanc.sort((a, b) => b.data.localeCompare(a.data) || b.linha - a.linha),
      pagamentos: PAYS, status: STATUS, caixa: caixa.slice(),
      reserva: { saldoInicial: 4000, aportado, metaMinMeses: 3, metaIdealMeses: 6 },
      alerta: 0.85,
    };
  }

  function lancar(r) {
    if (!grupoDe[r.categoria]) return { ok: false, erro: 'Categoria inválida' };
    if (!(Number(r.valor) > 0)) return { ok: false, erro: 'Valor inválido' };
    add(r.data, r.descricao, r.categoria, r.pagamento, Number(r.valor), r.status);
    return { ok: true, linha: linha - 1 };
  }

  window.DemoBackend = {
    call(req) {
      let res;
      switch (req.acao) {
        case 'resumo': res = resumo(req.mes); break;
        case 'lancar': res = lancar(req); break;
        case 'confirmar': {
          const it = caixa.find(c => c.id === req.id);
          if (!it) { res = { ok: false, erro: 'Item não encontrado' }; break; }
          res = lancar({ data: it.data, descricao: req.descricao || it.descricao, categoria: req.categoria || it.categoria,
            pagamento: req.pagamento || it.pagamento, valor: it.valor, status: it.tipo === 'Entrada' ? 'Recebido' : 'Pago' });
          if (res.ok) caixa = caixa.filter(c => c !== it);
          break;
        }
        case 'descartar': caixa = caixa.filter(c => c.id !== req.id); res = { ok: true }; break;
        case 'marcarPago': {
          const l = L.find(x => x.linha === Number(req.linha));
          if (!l || l.status !== 'Pendente') { res = { ok: false, erro: 'Este lançamento não está pendente' }; break; }
          l.status = grupoDe[l.categoria] === 'Receitas' ? 'Recebido' : 'Pago'; res = { ok: true }; break;
        }
        default: res = { ok: false, erro: 'Ação desconhecida' };
      }
      return new Promise(ok => setTimeout(() => ok(JSON.parse(JSON.stringify(res))), 150));
    },
  };
})();
