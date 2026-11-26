(() => {
  const $ = (id) => document.getElementById(id);
  let metrics = [];
  let series = [];
  let sources = [];
  let selectedKey = '';
  const num = (n) => new Intl.NumberFormat('en-IN', {maximumFractionDigits: 2}).format(Number(n || 0));

  async function api(url, options = {}) {
    const response = await fetch(url, options);
    const type = response.headers.get('content-type') || '';
    const payload = type.includes('application/json') ? await response.json() : {};
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
    return payload;
  }
  function showMessage(id, message, error = false) {
    const node = $(id); if (!node) return;
    node.textContent = message; node.classList.toggle('error', error);
  }
  function showWorkspace(data) {
    $('loginPanel').hidden = true; $('workspace').hidden = false;
    $('adminStatus').textContent = 'Authenticated • SQLite backend';
    metrics = data.metrics || []; sources = data.sources || [];
    populateSources(); renderMetrics(); renderSources();
    loadSeries();
  }
  function populateSources() {
    ['source_id','series_source_id'].forEach(id => {
      const select = $(id); if (!select) return;
      select.replaceChildren();
      const empty = document.createElement('option'); empty.value = ''; empty.textContent = 'Choose source'; select.appendChild(empty);
      sources.forEach(s => { const opt = document.createElement('option'); opt.value = s.source_id; opt.textContent = `${s.source_id} — ${s.institution}`; select.appendChild(opt); });
    });
  }
  function fillMetric(record) {
    selectedKey = record?.metric_key || '';
    const fields = ['metric_key','section','title','value','unit','period_or_as_of','source_id','confidence','display_on_site','description'];
    fields.forEach(field => { const el = $(field); if (el) el.value = record?.[field] ?? (field === 'display_on_site' ? 'Yes' : ''); });
    $('metric_key').readOnly = Boolean(selectedKey);
    $('metricFormTitle').textContent = selectedKey ? 'Edit metric' : 'Add new metric';
    $('metricMode').textContent = selectedKey ? 'SELECTED ROW' : 'NEW ROW';
    $('deleteMetric').disabled = !selectedKey;
    showMessage('metricMessage', '');
  }
  function renderMetrics() {
    const query = ($('metricSearch').value || '').toLowerCase();
    const body = $('metricsTableBody'); body.replaceChildren();
    const filtered = metrics.filter(m => `${m.metric_key} ${m.title} ${m.section} ${m.source_id}`.toLowerCase().includes(query));
    $('metricCount').textContent = `${filtered.length} of ${metrics.length} metrics`;
    filtered.forEach(m => {
      const row = document.createElement('tr'); row.className = m.metric_key === selectedKey ? 'selected' : '';
      const keyCell = document.createElement('td'); const key = document.createElement('b'); key.textContent = m.metric_key; const title = document.createElement('small'); title.textContent = m.title; keyCell.append(key,title);
      const value = document.createElement('td'); value.textContent = `${m.value} ${m.unit}`;
      const period = document.createElement('td'); period.textContent = m.period_or_as_of || '—';
      const source = document.createElement('td'); source.textContent = m.source_id || '—';
      row.append(keyCell,value,period,source); row.tabIndex = 0;
      row.addEventListener('click', () => { fillMetric(m); renderMetrics(); });
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fillMetric(m); renderMetrics(); } });
      body.appendChild(row);
    });
  }
  async function refreshMetrics() {
    const data = await api('/api/admin/metrics');
    metrics = data.metrics || []; sources = data.sources || []; populateSources(); renderMetrics(); renderSources();
  }
  async function loadSeries() {
    const data = await api('/api/admin/series'); series = data.pledge_series || []; renderSeries();
  }
  function renderSeries() {
    const body = $('seriesTableBody'); body.replaceChildren();
    series.forEach(item => {
      const row = document.createElement('tr');
      [item.financial_year, `₹${num(item.value)} Cr`, item.source_id || '—', item.note || ''].forEach(val => { const td = document.createElement('td'); td.textContent = val; row.appendChild(td); });
      const action = document.createElement('td'); const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'table-delete'; btn.textContent = 'Delete';
      btn.addEventListener('click', async () => { if (!confirm(`Delete FY ${item.financial_year} from the chart?`)) return; try { await api(`/api/admin/series/${encodeURIComponent(item.financial_year)}`, {method:'DELETE'}); await loadSeries(); } catch (e) { alert(e.message); } });
      action.appendChild(btn); row.appendChild(action); body.appendChild(row);
    });
  }
  function fillSource(record) {
    const fields = {source_edit_id:'source_id',source_institution:'institution',source_title:'title',source_date:'date',source_type:'source_type',source_url:'url',source_usage_note:'usage_note'};
    Object.entries(fields).forEach(([elementId, key]) => { $(elementId).value = record?.[key] || ''; });
    $('source_edit_id').readOnly = Boolean(record?.source_id);
    $('sourceFormTitle').textContent = record ? 'Edit source' : 'Add new source';
    $('sourceMode').textContent = record ? 'SELECTED ROW' : 'NEW ROW';
    $('deleteSource').disabled = !record;
    showMessage('sourceMessage','');
  }
  function renderSources() {
    const query = ($('sourceSearch').value || '').toLowerCase(); const body = $('sourcesTableBody'); body.replaceChildren();
    const filtered = sources.filter(s => `${s.source_id} ${s.institution} ${s.title} ${s.date}`.toLowerCase().includes(query));
    $('sourceCount').textContent = `${filtered.length} of ${sources.length} sources`;
    filtered.forEach(source => {
      const row = document.createElement('tr');
      const left = document.createElement('td'); const id = document.createElement('b'); id.textContent = source.source_id; const inst = document.createElement('small'); inst.textContent = source.institution; left.append(id,inst);
      const title = document.createElement('td'); title.textContent = source.title;
      const date = document.createElement('td'); date.textContent = source.date;
      row.append(left,title,date); row.tabIndex = 0;
      row.addEventListener('click', () => { fillSource(source); renderSources(); });
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fillSource(source); } });
      body.appendChild(row);
    });
  }
  async function uploadCsv(inputId, endpoint, statusId) {
    const file = $(inputId).files?.[0];
    if (!file) { showMessage(statusId, 'Choose a CSV file first.', true); return; }
    const form = new FormData(); form.append('file', file);
    try {
      const result = await api(endpoint, {method:'POST', body:form});
      showMessage(statusId, `Imported ${result.imported} rows. Website data will update on refresh.`);
      if (endpoint.includes('series')) await loadSeries(); else await refreshMetrics();
      $(inputId).value = '';
    } catch (e) { showMessage(statusId, e.message, true); }
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); showMessage('loginMessage','Checking…');
    try {
      await api('/api/admin/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({password:$('password').value})});
      const data = await api('/api/admin/metrics'); showWorkspace(data);
    } catch (err) { showMessage('loginMessage', err.message, true); }
  });

  $('metricForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const record = {};
    ['metric_key','section','title','value','unit','period_or_as_of','description','source_id','confidence','display_on_site'].forEach(k => record[k] = $(k).value.trim());
    try {
      await api('/api/admin/metrics', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(record)});
      await refreshMetrics(); fillMetric(metrics.find(m => m.metric_key === record.metric_key));
      showMessage('metricMessage','Saved. The public website will show the updated value on refresh.');
    } catch (err) { showMessage('metricMessage', err.message, true); }
  });
  $('newMetric').addEventListener('click', () => { fillMetric(null); renderMetrics(); $('metric_key').focus(); });
  $('resetMetric').addEventListener('click', () => { fillMetric(null); renderMetrics(); });
  $('deleteMetric').addEventListener('click', async () => {
    if (!selectedKey || !confirm(`Delete metric “${selectedKey}”? This removes it from the site data.`)) return;
    try { await api(`/api/admin/metrics/${encodeURIComponent(selectedKey)}`, {method:'DELETE'}); await refreshMetrics(); fillMetric(null); showMessage('metricMessage','Metric deleted.'); }
    catch (e) { showMessage('metricMessage',e.message,true); }
  });
  $('metricSearch').addEventListener('input', renderMetrics);
  $('importMetrics').addEventListener('click', () => uploadCsv('metricsCsv','/api/admin/import-csv','metricsImportStatus'));
  $('importSeries').addEventListener('click', () => uploadCsv('seriesCsv','/api/admin/import-series-csv','seriesImportStatus'));
  $('seriesForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    try { await api('/api/admin/series',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}); e.currentTarget.reset(); await loadSeries(); showMessage('seriesImportStatus',`Saved FY ${data.financial_year}. Chart updates on website refresh.`); }
    catch (err) { showMessage('seriesImportStatus',err.message,true); }
  });
  $('sourceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const record = {source_id:$('source_edit_id').value.trim(),institution:$('source_institution').value.trim(),title:$('source_title').value.trim(),date:$('source_date').value.trim(),source_type:$('source_type').value.trim(),url:$('source_url').value.trim(),usage_note:$('source_usage_note').value.trim()};
    try {
      await api('/api/admin/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)});
      await refreshMetrics(); fillSource(sources.find(s => s.source_id === record.source_id));
      showMessage('sourceMessage','Source saved. The citations on the public website update on refresh.');
    } catch (err) { showMessage('sourceMessage',err.message,true); }
  });
  $('newSource').addEventListener('click', () => fillSource(null));
  $('sourceSearch').addEventListener('input', renderSources);
  $('deleteSource').addEventListener('click', async () => {
    const id = $('source_edit_id').value.trim();
    if (!id || !confirm(`Delete source “${id}”? Metrics may still refer to this ID.`)) return;
    try { await api(`/api/admin/sources/${encodeURIComponent(id)}`,{method:'DELETE'}); await refreshMetrics(); fillSource(null); showMessage('sourceMessage','Source deleted. Check metric source IDs before publishing.'); }
    catch (err) { showMessage('sourceMessage',err.message,true); }
  });
  $('importSources').addEventListener('click', () => uploadCsv('sourcesCsv','/api/admin/import-sources-csv','sourcesImportStatus'));
  $('logout').addEventListener('click', async () => { try { await api('/api/admin/logout',{method:'POST'}); location.reload(); } catch(e) { alert(e.message); } });

  // Restore an existing admin session when the page is revisited.
  api('/api/admin/metrics').then(showWorkspace).catch(() => { $('loginPanel').hidden = false; $('workspace').hidden = true; $('adminStatus').textContent = 'Sign in required'; });
})();
