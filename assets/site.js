{
  const root = document.documentElement;

  // Concentric lines: one path stroked many times, widest first, alternating
  // the line colour and the ground. Overlapping shapes merge into one contour.
  const NS = 'http://www.w3.org/2000/svg';
  for (const svg of document.querySelectorAll('.rings')) {
    const { d, n, step, core } = svg.dataset;
    for (let k = +n; k >= 0; k--) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('stroke-width', +core + 2 * k * step);
      p.style.stroke = k % 2 ? 'var(--b)' : 'var(--a)';
      p.style.setProperty('--k', k);
      svg.append(p);
    }
  }

  // Language: saved choice first, then the browser's (set early in <head>).
  const titles = {
    en: 'Enrique Islas Osorio, AI consultant',
    es: 'Enrique Islas Osorio, consultor de IA',
  };
  const buttons = document.querySelectorAll('.lang button');
  const setLang = (l) => {
    root.lang = l;
    document.title = titles[l];
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.value === l));
  };
  buttons.forEach((b) => b.addEventListener('click', () => {
    setLang(b.value);
    try { localStorage.setItem('lang', b.value); } catch {}
  }));
  setLang(root.lang);

  // Contact form: send in place; without JS it posts to Formspree normally.
  const form = document.querySelector('form');
  const status = document.getElementById('status');
  const say = {
    en: { busy: 'Sending…', ok: 'Message sent. Thank you, I’ll reply by email.', bad: 'The message wasn’t sent. Try again, or write to me on LinkedIn.' },
    es: { busy: 'Enviando…', ok: 'Mensaje enviado. Gracias, te respondo por correo.', bad: 'El mensaje no se envió. Intenta de nuevo o escríbeme por LinkedIn.' },
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    const t = say[root.lang];
    btn.disabled = true;
    status.textContent = t.busy;
    try {
      const r = await fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) });
      if (!r.ok) throw new Error(r.status);
      form.reset();
      status.textContent = t.ok;
    } catch {
      status.textContent = t.bad;
    }
    btn.disabled = false;
  });
}
