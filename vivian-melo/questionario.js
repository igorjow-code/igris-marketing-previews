/* Vivian Melo — questionários de cliente.
   Passo a passo, rascunho salvo no aparelho e envio para o Google Forms dela (formResponse).
   Sem JS a página continua sendo um formulário comum que envia para o mesmo endereço. */
(function () {
  'use strict';
  var form = document.getElementById('q');
  if (!form || !document.documentElement.classList.contains('js')) return;

  var CHAVE = form.dataset.chave;
  var TOTAL = +form.dataset.blocos;
  var passos = [].slice.call(document.querySelectorAll('.passo'));
  var trilha = document.querySelector('[data-trilha]');
  var onde = document.querySelector('[data-onde]');
  var btnEnviar = form.querySelector('[data-enviar]');
  var erroEnvio = form.querySelector('[data-envio-erro]');
  var atual = 0, enviado = false, enviando = false;

  form.noValidate = true;

  /* ---------- rascunho ---------- */
  function ler() { try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch (e) { return null; } }
  function campos() {
    return [].filter.call(form.elements, function (el) { return el.name && el.type !== 'hidden' && el.type !== 'submit'; });
  }
  function salvar() {
    if (enviado) return;
    var d = {};
    campos().forEach(function (el) {
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      if (!el.value) return;
      (d[el.name] = d[el.name] || []).push(el.value);
    });
    try { localStorage.setItem(CHAVE, JSON.stringify({ v: 1, passo: atual, campos: d })); } catch (e) {}
  }
  var tSalvar;
  function salvarLogo() { clearTimeout(tSalvar); tSalvar = setTimeout(salvar, 300); }
  function restaurar(d) {
    campos().forEach(function (el) {
      var v = d.campos[el.name];
      if (!v) return;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = v.indexOf(el.value) > -1;
      else el.value = v[0];
    });
  }
  function temResposta(d) { return d && d.campos && Object.keys(d.campos).length > 0; }

  /* ---------- navegação ---------- */
  function ir(n, foco) {
    n = Math.max(0, Math.min(passos.length - 1, n));
    atual = n;
    passos.forEach(function (p, i) { p.classList.toggle('ativo', i === n); p.hidden = i !== n; });
    var noBloco = n >= 1 && n <= TOTAL;
    trilha.classList.toggle('on', noBloco);
    [].forEach.call(trilha.children, function (s, i) {
      s.classList.toggle('feito', i < n - 1);
      s.classList.toggle('aqui', i === n - 1);
    });
    onde.textContent = noBloco ? 'Bloco ' + n + ' de ' + TOTAL : '';
    if (n === TOTAL) contarBrancos();
    var alvo = n === 0 ? '#topo' : '#bloco-' + n;
    if (noBloco && location.hash !== alvo) history.pushState({ p: n }, '', alvo);
    window.scrollTo(0, 0);
    if (foco !== false) {
      var h = passos[n].querySelector('h1, h2');
      if (h) h.focus({ preventScroll: true });
    }
    passos[n].querySelectorAll('textarea').forEach(crescer);
    salvar();
  }
  window.addEventListener('popstate', function () {
    if (enviado) return;
    var m = /^#bloco-(\d+)$/.exec(location.hash);
    var n = m ? +m[1] : 0;
    if (n !== atual && n <= TOTAL) { atual = n; ir(n); }
  });

  /* ---------- validação (espelha o que o Google Forms exige) ---------- */
  var RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function problema(el) {
    var v = el.value.trim();
    if (el.required && !v) return 'Preencha este campo para continuar.';
    if (!v) return '';
    if (el.type === 'email' && !RE_EMAIL.test(v)) return 'Confira o e-mail: falta algo, como o @ ou o final (.com).';
    if (el.dataset.mascara === 'data') {
      var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v), ok = false;
      if (m) { var dt = new Date(+m[3], +m[2] - 1, +m[1]); ok = dt.getDate() === +m[1] && dt.getMonth() === +m[2] - 1 && +m[3] > 1900 && dt < new Date(); }
      if (!ok) return 'Escreva a data assim: dia/mês/ano (ex.: 05/09/1990).';
    }
    if (el.dataset.mascara === 'fone' && v.replace(/\D/g, '').length < 10) return 'Confira o telefone com DDD.';
    return '';
  }
  function marcar(el, msg) {
    var q = el.closest('[data-q]'); if (!q) return;
    var p = q.querySelector('.q-erro');
    q.classList.toggle('erro', !!msg);
    p.hidden = !msg; p.textContent = msg || '';
    if (msg) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', p.id); }
    else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
  }
  function validar(escopo) {
    var primeiro = null;
    escopo.querySelectorAll('input.campo:not(.campo--outro), textarea.campo').forEach(function (el) {
      var msg = problema(el);
      marcar(el, msg);
      if (msg && !primeiro) primeiro = el;
    });
    /* pergunta de marcar que o Google Forms exige */
    escopo.querySelectorAll('fieldset[data-obrig]').forEach(function (fs) {
      var ops = fs.querySelectorAll('input[type=radio], input[type=checkbox]');
      var ok = [].some.call(ops, function (o) { return o.checked; });
      marcar(ops[0], ok ? '' : 'Escolha uma opção para continuar.');
      if (!ok && !primeiro) primeiro = ops[0];
    });
    return primeiro;
  }

  /* ---------- respostas em branco (só informa; nada é obrigatório fora do bloco 1) ---------- */
  function respondida(q) {
    return [].some.call(q.querySelectorAll('input, textarea'), function (el) {
      return (el.type === 'checkbox' || el.type === 'radio') ? el.checked : !!el.value.trim();
    });
  }
  function contarBrancos() {
    var box = form.querySelector('[data-brancos]'); if (!box) return;
    var faltam = [];
    passos.forEach(function (p, i) {
      if (i < 1 || i > TOTAL) return;
      var n = [].filter.call(p.querySelectorAll('[data-q]'), function (q) { return !respondida(q); }).length;
      if (n) faltam.push({ bloco: i, n: n });
    });
    var total = faltam.reduce(function (s, f) { return s + f.n; }, 0);
    box.hidden = !total;
    if (!total) return;
    box.textContent = (total === 1 ? 'Ficou 1 pergunta em branco' : 'Ficaram ' + total + ' perguntas em branco') + '. Pode enviar assim, ou voltar: ';
    faltam.forEach(function (f, k) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = 'bloco ' + f.bloco + ' (' + f.n + ')';
      b.addEventListener('click', function () { ir(f.bloco); });
      box.appendChild(b);
      box.appendChild(document.createTextNode(k < faltam.length - 1 ? ', ' : '.'));
    });
  }

  /* ---------- campos ---------- */
  function crescer(t) { if (!t.offsetParent) return; t.style.height = 'auto'; t.style.height = Math.max(112, t.scrollHeight + 2) + 'px'; }
  var MASCARAS = {
    idade: function (v) { return v.replace(/\D/g, '').slice(0, 3); },
    data: function (v) { var d = v.replace(/\D/g, '').slice(0, 8); return d.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2'); },
    fone: function (v) {
      var d = v.replace(/\D/g, ''); if (d.length > 11) return v.replace(/[^\d+() -]/g, '');
      if (d.length < 3) return d;
      if (d.length < 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
      if (d.length < 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
      return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    }
  };
  function outroDe(el) { return el.closest('.opcoes').querySelector('.campo--outro'); }
  function sincronizarOutros() {
    form.querySelectorAll('[data-outro]').forEach(function (el) { outroDe(el).classList.toggle('on', el.checked); });
  }

  form.addEventListener('input', function (ev) {
    var el = ev.target;
    if (el.dataset.mascara) { var m = MASCARAS[el.dataset.mascara](el.value); if (m !== el.value) el.value = m; }
    if (el.tagName === 'TEXTAREA') crescer(el);
    if (el.closest('.q.erro')) marcar(el, problema(el));
    if (atual === TOTAL) contarBrancos();
    salvarLogo();
  });
  form.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.type === 'radio' || el.type === 'checkbox') {
      if (el.checked && el.closest('.q.erro')) marcar(el.closest('.q').querySelector('input'), '');
      sincronizarOutros();
      if (el.dataset.outro !== undefined && el.checked) outroDe(el).focus();
      if (atual === TOTAL) contarBrancos();
    }
    salvarLogo();
  });
  /* escolha única é opcional: tocar de novo desmarca */
  form.addEventListener('pointerdown', function (ev) {
    var r = ev.target.type === 'radio' ? ev.target : null;
    if (r) r.dataset.estava = r.checked ? '1' : '';
  });
  form.addEventListener('click', function (ev) {
    var el = ev.target;
    if (el.type === 'radio' && el.dataset.estava === '1') { el.checked = false; el.dataset.estava = ''; sincronizarOutros(); salvarLogo(); }
    var b = el.closest('[data-ir]');
    if (b) avancar(+b.dataset.ir);
  });
  /* Enter em campo de uma linha vai para a próxima pergunta, não envia */
  form.addEventListener('keydown', function (ev) {
    var el = ev.target;
    if (ev.key !== 'Enter' || el.tagName !== 'INPUT' || el.type === 'checkbox' || el.type === 'radio') return;
    ev.preventDefault();
    var lista = [].filter.call(passos[atual].querySelectorAll('input.campo, textarea.campo'), function (c) { return c.offsetParent; });
    var prox = lista[lista.indexOf(el) + 1];
    if (prox) prox.focus(); else el.blur();
  });

  function avancar(dir) {
    if (dir > 0) {
      var ruim = validar(passos[atual]);
      if (ruim) { ruim.focus(); return; }
    }
    ir(atual + dir);
  }

  /* ---------- envio ---------- */
  function montar() {
    var p = new URLSearchParams();
    var outros = {};
    form.querySelectorAll('[data-outro]').forEach(function (el) {
      outros[el.name] = el.checked && outroDe(el).value.trim();
    });
    [].forEach.call(form.elements, function (el) {
      if (!el.name || el.type === 'submit') return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      var v = el.value.trim();
      if (!v) return;
      if (el.dataset.outro !== undefined && !outros[el.name]) return;
      if (/\.other_option_response$/.test(el.name) && !outros[el.name.replace(/\.other_option_response$/, '')]) return;
      p.append(el.name, v);
    });
    return p;
  }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (enviando || enviado) return;
    var ruim = validar(form);
    if (ruim) { ir(+ruim.closest('.passo').dataset.passo, false); ruim.focus(); return; }
    enviando = true;
    erroEnvio.hidden = true;
    btnEnviar.disabled = true; btnEnviar.textContent = 'Enviando…';
    /* no-cors: o Google não deixa ler a resposta. Sucesso aqui = o pedido saiu do aparelho. */
    fetch(form.action, { method: 'POST', mode: 'no-cors', body: montar() }).then(function () {
      enviado = true;
      try { localStorage.removeItem(CHAVE); } catch (e) {}
      history.replaceState(null, '', location.pathname + location.search);
      ir(TOTAL + 1);
    }).catch(function () {
      enviando = false;
      btnEnviar.disabled = false; btnEnviar.textContent = 'Tentar de novo';
      erroEnvio.hidden = false;
      erroEnvio.innerHTML = 'Não consegui enviar agora. Suas respostas continuam salvas neste aparelho: confira a internet e toque em “Tentar de novo”. Se continuar, me avise pelo <a href="https://wa.me/5575991828488" target="_blank" rel="noopener">WhatsApp</a>.';
    });
  });

  /* ---------- início ---------- */
  var rasc = ler();
  var comecar = form.querySelector('[data-comecar]');
  var zerar = form.querySelector('[data-zerar]');
  if (temResposta(rasc)) {
    restaurar(rasc);
    var volta = Math.max(1, Math.min(TOTAL, rasc.passo || 1));
    comecar.textContent = 'Continuar do bloco ' + volta;
    comecar.dataset.para = volta;
    zerar.hidden = false;
  }
  sincronizarOutros();
  comecar.addEventListener('click', function () { ir(+(comecar.dataset.para || 1)); });
  zerar.addEventListener('click', function () {
    if (zerar.dataset.certeza !== '1') { zerar.dataset.certeza = '1'; zerar.textContent = 'Toque de novo para apagar tudo'; return; }
    try { localStorage.removeItem(CHAVE); } catch (e) {}
    form.reset(); sincronizarOutros();
    comecar.textContent = 'Começar'; delete comecar.dataset.para; zerar.hidden = true;
  });
  window.addEventListener('pagehide', salvar);
  passos.forEach(function (p, i) { p.hidden = i !== 0; });
  /* recarregou no meio: volta direto para o bloco em que estava */
  var mh = /^#bloco-(\d+)$/.exec(location.hash);
  if (mh && temResposta(rasc) && +mh[1] >= 1 && +mh[1] <= TOTAL) ir(+mh[1], false);
  else if (location.hash) history.replaceState(null, '', location.pathname + location.search);
})();
