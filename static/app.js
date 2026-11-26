(function () {
  const number = (value, decimals = 0) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: decimals }).format(Number(value || 0));
  const metricMap = (items) => Object.fromEntries(items.map((item) => [item.metric_key, item]));
  const put = (id, value) => { const node = document.getElementById(id); if (node && value !== undefined && value !== null) node.textContent = value; };
  const money = (value, decimals = 0) => `₹${number(value, decimals)}`;
  const formatMetric = (m, options = {}) => {
    if (!m) return '';
    const v = Number(m.value);
    if (options.kind === 'rupee-lakh') return `${money(v)} lakh`;
    if (options.kind === 'rupee-crore') return `${money(v, options.decimals ?? 0)} Cr`;
    if (options.kind === 'percent') return `${number(v, 1)}%`;
    if (options.kind === 'plain') return number(v, options.decimals ?? 0);
    return `${number(v, options.decimals ?? 0)} ${m.unit || ''}`.trim();
  };

  function renderChart(series) {
    const chart = document.getElementById('pledgeChart');
    if (!chart || !series?.length) return;
    const max = Math.max(...series.map(x => Number(x.value) || 0), 1);
    chart.replaceChildren();
    series.forEach((item) => {
      const col = document.createElement('div'); col.className = 'chart-column';
      const value = document.createElement('span'); value.className = 'chart-value'; value.textContent = number(item.value);
      const barWrap = document.createElement('div'); barWrap.className = 'chart-bar-wrap';
      const bar = document.createElement('div'); bar.className = 'chart-bar';
      bar.style.height = `${Math.max(5, (Number(item.value) / max) * 100)}%`;
      bar.title = `FY ${item.financial_year}: ₹${number(item.value)} crore`;
      if (item === series[series.length - 1]) bar.classList.add('latest');
      barWrap.appendChild(bar);
      const year = document.createElement('span'); year.className = 'chart-year'; year.textContent = item.financial_year;
      col.append(value, barWrap, year); chart.appendChild(col);
    });
    put('chartRange', `FY ${series[0].financial_year} to FY ${series[series.length - 1].financial_year}`);
  }

  function renderSources(sources) {
    const grid = document.getElementById('sourceGrid');
    if (!grid) return;
    grid.replaceChildren();
    sources.forEach((source) => {
      const card = document.createElement('article'); card.className = 'source-card';
      const badge = document.createElement('div'); badge.className = 'source-id'; badge.textContent = source.source_id;
      const body = document.createElement('div');
      const title = document.createElement('h4'); title.textContent = source.institution;
      const subtitle = document.createElement('p'); subtitle.textContent = source.title;
      const date = document.createElement('small'); date.textContent = `${source.date} • ${source.source_type}`;
      const note = document.createElement('small'); note.textContent = source.usage_note;
      const link = document.createElement('a'); link.href = source.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Open source ↗';
      body.append(title, subtitle, date, note, link); card.append(badge, body); grid.appendChild(card);
    });
  }

  function updateFromData(data) {
    const m = metricMap(data.metrics || []);
    const targets = {pledge_fy24_25:['heroPledge'],psl_indiv_enwr:['heroRbi','limitIndEnwr'],aif_warehouse_projects:['heroWarehouses','aifWarehouses'],enwr_partial:['wdraReceipts'],loan_partial:['wdraLoans'],warehouse_reg_partial:['wdraRegistrations'],commodity_qty_partial:['wdraCommodity'],psl_indiv_other:['limitIndOther'],psl_fpo_enwr:['limitFpoEnwr'],psl_fpo_other:['limitFpoOther'],aif_projects:['aifProjects'],aif_loan_sanction:['aifLoanSanction'],aif_subvention_cap:['aifSubventionCap'],aif_rate_cap:['aifRateCap'],aif_investment_mobilised:['aifInvestment'],aif_subvention:['aifSubvention'],enam_mandis:['enamMandiCount'],enam_farmers:['enamFarmers'],maharashtra_wrf_2018:['mahaWrf'],maharashtra_production_2018:['mahaProduction']};
    const metricText = (key, formatter) => {
      const record = m[key]; if (!record) return;
      (targets[key] || []).forEach(id => {
        const node = document.getElementById(id); if (!node) return;
        node.textContent = String(record.display_on_site || 'Yes').toLowerCase() === 'no' ? 'Not published' : formatter(record);
      });
    };
    metricText('pledge_fy24_25', r => formatMetric(r, {kind: 'rupee-crore'}));
    metricText('psl_indiv_enwr', r => formatMetric(r, {kind: 'rupee-lakh'}));
    metricText('aif_warehouse_projects', r => formatMetric(r, {kind: 'plain'}));
    metricText('enwr_partial', r => formatMetric(r, {kind: 'plain'}));
    metricText('loan_partial', r => formatMetric(r, {kind: 'rupee-crore', decimals: 2}));
    metricText('warehouse_reg_partial', r => formatMetric(r, {kind: 'plain'}));
    metricText('commodity_qty_partial', r => `${number(r.value, 2)} LMT`);
    metricText('psl_indiv_other', r => formatMetric(r, {kind: 'rupee-lakh'}));
    metricText('psl_fpo_enwr', r => formatMetric(r, {kind: 'rupee-crore', decimals: 0}));
    metricText('psl_fpo_other', r => formatMetric(r, {kind: 'rupee-crore', decimals: 1}));
    metricText('aif_projects', r => formatMetric(r, {kind: 'plain'}));
    metricText('aif_loan_sanction', r => `${money(r.value, 2)} Cr`);
    metricText('aif_subvention_cap', r => `${money(r.value, 0)} Cr`);
    metricText('aif_rate_cap', r => formatMetric(r, {kind: 'percent'}));
    metricText('aif_investment_mobilised', r => `${money(r.value, 2)} Cr`);
    metricText('aif_subvention', r => formatMetric(r, {kind: 'percent'}));
    metricText('enam_mandis', r => formatMetric(r, {kind: 'plain'}));
    metricText('enam_farmers', r => `${number(r.value, 2)} Cr+`);
    metricText('maharashtra_wrf_2018', r => formatMetric(r, {kind: 'rupee-crore'}));
    metricText('maharashtra_production_2018', r => `${money(r.value, 0)} Cr`);
    renderChart(data.pledge_series || []);
    renderSources(data.sources || []);
  }

  function setupCalculator() {
    const qty = document.getElementById('qty');
    const price = document.getElementById('price');
    const rate = document.getElementById('advanceRate');
    if (!qty || !price || !rate) return;
    const fmt = (n) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, n || 0))}`;
    const update = () => {
      const q = Math.max(0, Number(qty.value) || 0);
      const p = Math.max(0, Number(price.value) || 0);
      const r = Math.min(100, Math.max(0, Number(rate.value) || 0));
      const value = q * p; const loan = value * r / 100; const margin = value - loan;
      put('ltvOutput', `${r}%`); put('inventoryValue', fmt(value)); put('loanValue', fmt(loan)); put('marginValue', `${100-r}% margin / haircut: ${fmt(margin)}`);
    };
    [qty, price, rate].forEach(el => el.addEventListener('input', update)); update();
  }

  function setupMobileMenu() {
    const toggle = document.getElementById('menuToggle'); const nav = document.getElementById('mainNav');
    if (!toggle || !nav) return;
    toggle.addEventListener('click', () => nav.classList.toggle('open'));
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
  }

  fetch('/api/data')
    .then(response => { if (!response.ok) throw new Error('Unable to load data'); return response.json(); })
    .then(updateFromData)
    .catch(() => { const grid = document.getElementById('sourceGrid'); if (grid) grid.textContent = 'Live data could not be loaded. Check that the website server is running.'; });
  setupCalculator();
  setupMobileMenu();
})();
