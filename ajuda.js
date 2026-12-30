/* Guia de uso (botão "?" no celular e seção Ajuda no computador).
   Para mudar um texto, edite aqui: cada seção tem um título e uma lista de passos.
   Ao publicar uma versão nova, mude o número em sw.js e acrescente a linha em novidades.js. */
window.AJUDA = {
  cel: {
    titulo: 'Como usar no celular ou tablet',
    intro: 'Este aparelho serve para contar. Cadastros, saldo do sistema e demais configurações são feitos no computador.',
    secoes: [
      ['1. Receber e iniciar uma conferência', [
        'A caixa no topo mostra a empresa e, em vermelho, quantas conferências estão aguardando. Quando chega uma nova, a caixa fica azul com “Nova conferência a realizar”.',
        'Toque na caixa para ver as conferências de cada empresa. Cada uma tem um ID (#0001), o grupo e a situação: Para contar, Contando, Recontar ou Enviada.',
        'Os itens só aparecem depois de aceitar: toque no aviso do alto, escolha uma conferência “Para contar” e confirme o início. O que já foi contado em outra empresa fica guardado.',
        'Depois de iniciada, a conferência sai da lista e vira um filtro (#0001, #0002…) logo abaixo da caixa. Toque no filtro para ir de uma conferência a outra.'
      ]],
      ['2. Contar os itens', [
        'Cada item mostra o Físico (o que você contou), o Sistema (saldo) e a Diferença.',
        'Digite a quantidade contada. O OK do teclado grava, e o cursor continua no mesmo campo.',
        'Em locais com mais de um ponto (como o Bar da piscina), cada ponto tem o seu campo e o Físico é a soma deles.',
        'Contar na ordem da prateleira: monte a sua lista no computador, em Configurações › Ordem da prateleira. Aqui, “Organizar” ajusta a posição e “A a Z” volta à ordem comum.',
        'Toque no número do Físico para ver quanto foi lançado em cada lugar. Para apagar um lançamento errado, toque nele e confirme.',
        'Lanches e Refeições dos motéis: depois de contar, informe a validade. Se houver mais de uma, toque em “+ Outra validade” e diga a quantidade de cada.',
        'Neste botão de ajuda, em Aparência, dá para mudar o tema, o tamanho da letra e ligar som ou vibração ao gravar.'
      ]],
      ['3. Andamento e busca', [
        'A barra abaixo dos filtros #0001, #0002… mostra o andamento. O número laranja ao lado é quantos itens faltam: toque nele para ir ao próximo sem contagem.',
        'Ao rolar a lista, o topo some e ficam só os filtros #0001, #0002… e a barra de andamento. Toque na barra para mostrar o topo de novo.',
        'A lupa busca um item pelo nome ou pelo código.'
      ]],
      ['4. Motivo, observação e recontagem', [
        'Em cada item, toque nos três pontinhos (⋮): motivo da diferença, observação e pedido de recontagem.',
        'Quando o computador pede recontagem, o celular mostra só os itens pedidos. Toque no ícone laranja para ver todos e toque de novo para voltar aos pedidos.',
        'Recontar é contar de novo o item pedido e conferir se a diferença mudou.'
      ]],
      ['5. Enviar para o computador', [
        'O ✔ de enviar só aparece no topo quando todos os itens estiverem contados. Se não houver o produto no local, digite 0.',
        'Nos itens com mais de um campo, preencha todos, com 0 onde não houver nada.',
        'Toque no ✔ para abrir o envio.',
        'Se algum item ficou sem contar, o app pergunta: “Não tem: contar como 0” ou “Esqueci: voltar e contar”.',
        'Escolha o grupo, confira o resumo e toque em “Enviar”. A mensagem “Contagem enviada” indica que deu certo; quem finaliza a conferência é o computador.',
        'Sem internet, a contagem fica PENDENTE e é enviada quando a conexão voltar, com o app aberto.',
        'Se o app pedir conexão, abra o link de conexão que o administrador enviou.'
      ]],
      ['6. Cuidados', [
        'Cada aparelho guarda as próprias contagens. Limpar os “dados do site” no Chrome apaga tudo o que não foi enviado.',
        'Depois de uma atualização, abra o app com internet duas vezes. A versão aparece no topo, ao lado da data.',
        'Dúvida ou erro de saldo: avise o responsável pelo computador. O saldo vem de lá.'
      ]]
    ]
  },
  pc: {
    titulo: 'Como usar no computador',
    intro: 'O computador comanda: cadastra, envia a lista e a conferência para os celulares e depois confere o que foi contado.',
    secoes: [
      ['1. Início: as conferências do dia', [
        'Mostra as conferências da data escolhida, com ID, local, grupo, responsável, itens e situação. Troque a data e a empresa nos filtros.',
        '“Nova conferência” cria uma conferência; “Enviar para o celular” entrega as criadas aos aparelhos.',
        '“Excluir” só vale para conferência ainda não concluída, e o número dela não é usado de novo.',
        'Para contar pelo computador: ⋮ na linha da conferência → “Contar aqui”. Digite as quantidades e use “Enviar para o computador”.'
      ]],
      ['2. Cadastros: Empresa, Setor, Grupo e Itens', [
        'O cadastro segue sempre esta ordem: Empresa → Setor → Grupo → Itens. O botão “+ Novo” cria o que a aba mostra: empresa, setor, grupo, item, requisição ou regra.',
        'A janela mostra o destino escrito e colorido (cada empresa tem a sua cor). Confira se está na empresa e no setor certos antes de confirmar.',
        'Uma empresa nova pode copiar os grupos de outra. O nome do grupo não pode se repetir dentro da mesma empresa.',
        'Itens: a tela mostra a empresa inteira, com os setores de cada item; o filtro Setor mostra um só. Em “+ Novo item”, marque um ou mais setores; “Criar e fazer outro” deixa a janela aberta. Colar lista e Importar Excel ficam nos três pontos.',
        'O lápis abre o item, e a mudança vale em todos os setores dele; a lixeira desativa ou exclui de todos. Para excluir ou copiar, escolha um setor no filtro: excluir vale só para ele, e “Mover” leva os itens marcados para outro grupo.',
        'Depois de cadastrar ou excluir, aparece a opção Desfazer.',
        'O administrador altera setores, grupos e itens em qualquer computador. O que muda é salvo para todos sozinho; sem internet, fica “Falta enviar” ao lado do título e vai quando ela voltar.',
        'Empresa ou grupo usado em conferência, agendamento, requisição ou na importação do OMIE não pode ser renomeado.',
        'Itens desativados ficam no botão “Itens inativos”, na aba Itens: mostra a empresa inteira, com Ativar e a lixeira em cada item.',
        'Motéis: na aba Apartamentos, informe o número de apartamentos, marque no funil os grupos que ficam no apartamento, preencha a quantidade por apartamento e salve. Os itens vêm do setor PDV e vão sozinhos para os celulares. Na Início do computador, o botão “Liberar aptos para conferência” (ao lado de “Enviar para o celular”) libera a conferência: a partir daí, “Conferir apartamentos” aparece na lista de “trocar empresa” do celular. Marque OK ou Incompleto e envie. Quando os apartamentos chegarem, a conferência do PDV (Conferir) mostra o contado de cada item como Apartamentos + Cozinha. A Cozinha é contada na conferência do setor Cozinha.'
      ]],
      ['3. Informar saldo', [
        'No Início: antes do envio, use “Informar saldo” na linha; depois de enviada, ⋮ → “Informar saldo”.',
        'Cole duas colunas (código e quantidade) ou as linhas copiadas do sistema (OMIE ou, nos motéis, Sismotel).',
        '“Importar Excel do sistema”, no alto desta tela, carrega a planilha Posição de Estoque.',
        'O app casa pelo nome do produto; o código é só uma pista. “Água sem gás” não é confundida com “com gás”, “zero” ou outro tamanho.',
        'Item novo não entra: cadastre-o antes, em Cadastros, ou importe o Excel do sistema.',
        'Ao gravar, o saldo novo substitui o anterior dos grupos mostrados na tela, neste setor. Os celulares recebem o saldo sozinhos.'
      ]],
      ['4. Conferência: Conferir, Ajustar e Finalizar', [
        'Conferir: veja faltas e sobras de cada conferência enviada e peça recontagem do que estiver estranho. O motivo e a observação de cada item vêm do aplicativo de contagem; aqui você só consulta (passe o mouse no ⓘ).',
        'Ajustar: copie o nome e a diferença do item para lançar o ajuste no OMIE IA. Nos motéis o ajuste é manual, direto no Sismotel; marque “Feito” em cada item lançado.',
        'Finalizar: só é possível depois que todas as recontagens pedidas voltarem.',
        'Finalizar sem escolher o número (Sem ID): o app reconhece as contagens do dia; marque as que quer finalizar. Para corrigir uma linha da planilha escolhida antes, abra “Linhas escolhidas” e toque em Trocar.',
        'Finalizar sem gravar: a conferência fica no aviso “não está na planilha”, no Início. Toque em Gravar agora quando quiser mandar.',
        'Botão Colunas: escolha o que aparece na tabela de Conferir. Na etapa Ajustar, toque no código do produto para copiar.',
        'Encerrar contagem: botão na etapa Conferir para fechar a conferência sem passar por Ajustar e Finalizar. Escolha o motivo (Não consegui contar, Contagem incompleta ou Saldo desatualizado) e, se quiser, escreva uma observação.',
        'No Bar da piscina, cada item mostra quanto foi contado em cada ponto (Restaurante, Bar piscina e Bar molhado).',
        'Relatório por dia: botão no alto da tela. Escolha a empresa, o dia e um ou mais setores. Salvar imagem guarda a lista inteira para enviar no WhatsApp.',
        'A tela depende de o computador estar conectado ao Google e de o seu usuário ter permissão.'
      ]],
      ['Inventário cíclico', [
        'No Início, “Inventário cíclico”: escolha a empresa, o grupo do Almoxarifado e quantos itens quer conferir hoje. Toque em “Gerar agora” quando puder fazer; não há dia marcado.',
        'O app escolhe quem ainda não foi contado. Um item só volta depois que todos os outros do grupo passarem.'
      ]],
      ['Perdas', [
        'A tela Perdas mostra, por mês, o que saiu por perda ou quebra, vencido, congelada e choca. Só entra o que teve o motivo informado na contagem.'
      ]],
      ['O que foi apagado', [
        'Em Configurações, “O que foi apagado” mostra as quantidades que saíram da contagem: quanto era, por quê, quem e em qual aparelho.'
      ]],
      ['Histórico de conferências', [
        'Na tela Conferência, a lista do alto mostra só as conferências em aberto. Toque em Histórico para ver as concluídas e canceladas (últimos 90 dias) e em Ver para abrir uma delas.'
      ]],
      ['5. Comparar setores', [
        'É uma ferramenta à parte, no menu lateral. Escolha a empresa, a data, o Setor A e o Setor B (quaisquer dois setores; o botão ⇄ troca os lados).',
        'A tabela mostra, lado a lado, o sistema, o contado e a diferença de cada produto que existe nos dois setores. Quando um setor tem falta e o outro tem sobra, aparece “Possível transferência não lançada”.',
        'Passe o mouse no nome do setor para ver quando o saldo dele foi informado. O ⚠ avisa que o saldo não é do dia escolhido ou que falta saldo.',
        'Os dois setores precisam ter contagem na data e saldo informado em Informar saldo.'
      ]],
      ['6. Requisição', [
        'Monte uma vez em Cadastros › Requisição: “+ Nova requisição” (empresa, setor e grupos). Crie as colunas pelo +, com o nome que quiser, e preencha quanto cada lugar precisa ter. Os três pontinhos editam ou excluem.',
        'Com mais de um grupo na requisição, a lista “Todos os grupos” mostra um grupo por vez. O total acompanha o grupo escolhido.',
        'Na aba Requisição, clique no botão da requisição: aparecem os itens e a quantidade ideal, que é a soma das colunas. Nas doses, com as colunas “Garrafas” e “Doses por garrafa”, a quantidade ideal é uma vezes a outra.',
        'Clique em Informar saldo, cole as linhas do sistema (Ctrl+V), confira e clique em Usar este saldo. Requisitar é a quantidade ideal menos o saldo.',
        'Esse saldo não é gravado nem altera o saldo das conferências: ao fechar ou recarregar o app, cole de novo.'
      ]],
      ['7. Configurações', [
        'Pessoas e aparelhos: definir o administrador, cadastrar usuários e permissões, conectar um aparelho novo por QR Code ou link, enviar a lista de itens e conectar ao Google.',
        'O que cada pessoa pode: em Usuários, escolha um perfil pronto (Contador, Conferente, Supervisor ou Só consulta) ou marque uma a uma. A tela que a pessoa não abre some do menu dela.',
        'Segurança dos dados: baixar backup e restaurar. Guarde o arquivo de backup fora do computador.',
        'Zerar (cuidado): apaga contagens, saldo e observações de um grupo, ou o saldo de uma empresa. O app baixa um backup antes.'
      ]],
      ['8. Cuidados', [
        'Faça um backup com frequência. Os dados ficam no navegador de cada aparelho.',
        'Não publique planilhas, saldos ou backups no GitHub: o repositório é público.',
        'O link de conexão leva a chave de acesso: envie só para quem vai usar.'
      ]]
    ]
  }
};
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };

  /* Monta o guia: uma lista de seções que abrem e fecham. */
  function guia(g, abertas) {
    const raiz = el('div', 'guia');
    if (g.intro) raiz.append(el('p', 'guiaIntro', g.intro));
    g.secoes.forEach(([titulo, passos], i) => {
      const d = el('details', 'guiaSecao'), s = el('summary', '', titulo), ol = el('ol');
      if (abertas || i === 0) d.open = true;
      for (const p of passos) ol.append(el('li', '', p));
      d.append(s, ol); raiz.append(d);
    });
    return raiz;
  }

  /* Celular e tablet: o botão "?" abre o guia da contagem. */
  const bAjuda = $('bAjuda');
  if (bAjuda) bAjuda.onclick = () => {
    const corpo = $('ajudaCorpo');
    const ap = document.createElement('section'), t = document.createElement('h2');
    t.textContent = 'Aparência'; const A = window.App; ap.append(t, window.Aparencia.painel(A && A.identificado() ? { usuario: A.usuario(), empresas: A.empresas().map(e => e.nome) } : null));
    corpo.replaceChildren(ap, guia(window.AJUDA.cel, false));
    $('dAjuda').showModal();
  };

  /* Computador: a seção Ajuda do menu lateral traz os dois guias. */
  if (window.PC) window.PC.telas.ajuda = raiz => {
    const topo = el('div', 'topoPc');
    topo.append(el('h1', '', 'Ajuda'));
    const a = guia(window.AJUDA.pc, false), b = guia(window.AJUDA.cel, false);
    const t1 = el('h2', 'guiaTitulo', window.AJUDA.pc.titulo), t2 = el('h2', 'guiaTitulo', window.AJUDA.cel.titulo);
    raiz.replaceChildren(topo, t1, a, t2, b);
  };
})();
