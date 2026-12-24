/* Conversa com o Supabase. Etapa 4 da mudança: por enquanto, SÓ O LOGIN.
   Nenhum dado do dia a dia passa por aqui ainda — itens, saldo e contagens
   continuam indo e vindo pelo script do Google.

   O endereço e a chave pública ficam só neste aparelho, nunca no GitHub
   (o repositório do app é público). A chave pública sozinha não abre nada:
   todas as tabelas têm regra de acesso e, sem login, não devolvem uma linha.

   A chavinha (cfg.login) é DESTE APARELHO. Desligada, este arquivo não faz
   nada e o app entra como sempre entrou. */
(function () {
  'use strict';
  const KEY = 'conferencia-estoque-v1';
  const KCFG = KEY + '-supabase';          /* endereço, chave e chavinha */
  const KPASSE = KEY + '-passe';           /* o passe de entrada, só deste aparelho */
  const EMAIL = '@conferencia.soberano';   /* endereço que o cofre exige; ninguém digita */
  const PRAZO = 20000;

  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const grava = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) { /* aparelho sem espaço */ } };

  const cfg = () => ler(KCFG);
  const configurado = () => { const c = cfg(); return !!(c && c.url && c.chave); };
  /* Ligado = configurado E com a chavinha virada neste aparelho. */
  const ligado = () => { const c = cfg(); return !!(c && c.url && c.chave && c.login); };
  const gravarCfg = c => grava(KCFG, c);
  const emailDe = login => String(login || '').toLowerCase() + EMAIL;

  const passe = () => ler(KPASSE);
  const guardarPasse = r => {
    if (!r || !r.access_token) return null;
    const p = { access_token: r.access_token, refresh_token: r.refresh_token,
      vence: Date.now() + (Number(r.expires_in) || 3600) * 1000, uid: (r.user || {}).id || '' };
    grava(KPASSE, p);
    return p;
  };
  const limparPasse = () => grava(KPASSE, null);

  /* Erro de rede vem marcado com semRede, igual ao chamar() do Google,
     para o app saber a diferença entre "senha errada" e "sem internet". */
  async function pedir(caminho, opc) {
    const c = cfg();
    if (!c || !c.url || !c.chave) throw new Error('Este aparelho não está conectado ao Supabase.');
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), PRAZO);
    let res;
    try {
      res = await fetch(c.url.replace(/\/+$/, '') + caminho, Object.assign({ signal: corta.signal }, opc, {
        headers: Object.assign({ apikey: c.chave, 'Content-Type': 'application/json' }, (opc && opc.headers) || {})
      }));
    } catch (e) {
      throw Object.assign(new Error('O Supabase não respondeu.'), { semRede: true });
    } finally { clearTimeout(t); }
    const texto = await res.text();
    let corpo = null;
    try { corpo = texto ? JSON.parse(texto) : null; } catch (e) { corpo = null; }
    if (!res.ok) {
      const msg = (corpo && (corpo.error_description || corpo.msg || corpo.message || corpo.error)) || ('Erro ' + res.status);
      throw Object.assign(new Error(msg), { status: res.status, semRede: res.status >= 500 });
    }
    return corpo;
  }

  const comPasse = async (caminho, opc, p) => {
    const t = p || await token();
    if (!t) throw Object.assign(new Error('Sem acesso ao banco. Saia e entre de novo no app.'), { semPasse: true });
    return pedir(caminho, Object.assign({}, opc, { headers: Object.assign({ Authorization: 'Bearer ' + t }, (opc && opc.headers) || {}) }));
  };

  /* Entrar: o cofre quer e-mail, então o login vira nome.sobrenome@conferencia.soberano. */
  async function entrar(login, senha) {
    const r = await pedir('/auth/v1/token?grant_type=password', {
      method: 'POST', body: JSON.stringify({ email: emailDe(login), password: senha })
    });
    return guardarPasse(r);
  }

  /* Renova o passe. Sem internet, devolve null e o app segue com o que tem. Cada passe só renova uma vez: com duas
     janelas abertas, a segunda era recusada e apagava o passe novo que a primeira acabara de guardar. Por isso é um
     pedido por vez, e a recusa só apaga o passe que foi recusado. */
  let renovando = null;
  function renovar() {
    if (!renovando) renovando = (async () => {
      const p = passe();
      if (!p || !p.refresh_token) return null;
      try {
        return guardarPasse(await pedir('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: JSON.stringify({ refresh_token: p.refresh_token })
        }));
      } catch (e) {
        const agora = passe();
        if (agora && agora.refresh_token !== p.refresh_token) return agora;
        /* Passe recusado de vez (não é falta de internet): some com ele. */
        if (!e.semRede && e.status && e.status < 500) limparPasse();
        return null;
      }
    })().finally(() => { renovando = null; });
    return renovando;
  }

  /* O passe válido de agora. Renova sozinho quando falta pouco (5 minutos). */
  async function token() {
    const p = passe();
    if (!p) return '';
    if (p.vence - Date.now() > 300000) return p.access_token;
    const novo = await renovar();
    return (novo && novo.access_token) || (p.vence > Date.now() ? p.access_token : '');
  }

  /* Trocar a senha no cofre. Precisa de internet. */
  const trocarSenha = async nova => comPasse('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: nova }) });

  /* O cadastro de quem entrou. A regra do banco só devolve a própria linha
     (o administrador enxerga todas, por isso o filtro pelo login). */
  async function meuCadastro(login, p) {
    const r = await comPasse('/rest/v1/usuarios?select=login,nome,admin,situacao,senha_definida&login=eq.' +
      encodeURIComponent(String(login || '').toLowerCase()) + '&limit=1', {}, p);
    return (r && r[0]) || null;
  }

  /* Marca que a pessoa já criou a própria senha. A regra do banco só deixa
     mexer na própria linha, e só nesta coluna. */
  const marcarSenhaDefinida = login => comPasse('/rest/v1/usuarios?login=eq.' + encodeURIComponent(String(login || '').toLowerCase()),
    { method: 'PATCH', body: JSON.stringify({ senha_definida: true }) });

  async function sair() {
    const p = passe();
    limparPasse();
    if (!p) return;
    try { await comPasse('/auth/v1/logout', { method: 'POST', body: '{}' }, p.access_token); } catch (e) { /* o passe já foi embora daqui */ }
  }

  /* Etapa 5: a chavinha de gravar as contagens no banco, separada da do login. */
  const gravaContagens = () => { const c = cfg(); return !!(c && c.url && c.chave && c.gravar); };

  /* Uma conversa qualquer com as tabelas, já com o passe. Devolve o corpo. */
  const rest = (caminho, opc) => comPasse('/rest/v1' + caminho, opc);

  /* ---- Fotos das sugestões (espaço "sugestoes" do Storage, privado) ----
     Guardar manda a imagem já encolhida; ver devolve um link que vence em
     uma hora, porque o espaço não é público. */
  const subirFoto = (caminho, blob) =>
    comPasse('/storage/v1/object/sugestoes/' + caminho, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'image/jpeg' } });
  async function linkFoto(caminho) {
    const r = await comPasse('/storage/v1/object/sign/sugestoes/' + caminho, { method: 'POST', body: JSON.stringify({ expiresIn: 3600 }) });
    if (!r || !r.signedURL) return '';
    return cfg().url.replace(/\/+$/, '') + '/storage/v1' + r.signedURL;
  }

  /* Uma função do Supabase (Edge Function). Vai com o passe de quem está logado; sem passe, só com a chave
     pública: é o caso da recuperação do administrador, que a própria função confere pelo código. */
  async function funcao(nome, dados) {
    const t = await token();
    return pedir('/functions/v1/' + nome, { method: 'POST', body: JSON.stringify(dados), headers: t ? { Authorization: 'Bearer ' + t } : {} });
  }

  /* Confere se o endereço e a chave servem, sem precisar de login. */
  const testar = () => pedir('/auth/v1/settings', {});

  window.Supa = { cfg, gravarCfg, configurado, ligado, emailDe, entrar, renovar, token, passe,
    limparPasse, trocarSenha, meuCadastro, marcarSenhaDefinida, sair, testar, rest, funcao, gravaContagens, subirFoto, linkFoto };
})();
