/* HeartLab replica - offline ECG companion. No AI/network features. */
(function () {
  'use strict';

  const KEY = 'heartlab_replica_records_v1';
  const SET_KEY = 'heartlab_replica_settings_v1';

  const sampleRecords = [
    { id: 'ECG-20261208-001', date: '2026-12-08 08:12', duration: 30, hr: 72, rhythm: '窦性心律', hrv: 58, pac: 1, pvc: 0, score: 86, cls: 'Normal', note: '晨起记录，节律规整。' },
    { id: 'ECG-20261206-001', date: '2026-12-06 21:40', duration: 30, hr: 68, rhythm: '窦性心律', hrv: 64, pac: 0, pvc: 0, score: 91, cls: 'Normal', note: '睡前记录。' },
    { id: 'ECG-20261203-001', date: '2026-12-03 13:05', duration: 30, hr: 81, rhythm: '窦性心律不齐', hrv: 47, pac: 3, pvc: 1, score: 74, cls: 'PAC', note: '午休后，可见少量房性早搏。' },
    { id: 'ECG-20261129-001', date: '2026-11-29 07:55', duration: 30, hr: 76, rhythm: '窦性心律', hrv: 52, pac: 0, pvc: 2, score: 78, cls: 'PVC', note: '活动后记录，偶发室性早搏。' },
    { id: 'ECG-20261124-001', date: '2026-11-24 19:20', duration: 30, hr: 70, rhythm: '窦性心律', hrv: 61, pac: 0, pvc: 0, score: 88, cls: 'Normal', note: '静息状态。' }
  ];

  const defaultSettings = { hrvLow: 45, hrHigh: 100, hrLow: 50, showGrid: true };

  function load(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  let records = load(KEY, null);
  if (!Array.isArray(records)) { records = sampleRecords.slice(); save(KEY, records); }
  let settings = Object.assign({}, defaultSettings, load(SET_KEY, {}));

  let tab = 'list';
  let detailId = null;
  let recording = false;
  let recTimer = null;
  let recElapsed = 0;
  let recHr = 72;

  const main = document.getElementById('main');
  const topbar = document.getElementById('topbar');
  const tabbar = document.getElementById('tabbar');
  const toastEl = document.getElementById('toast');

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* Deterministic pseudo-random waveform around a given seed. */
  function seeded(seed) {
    let x = seed >>> 0;
    return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
  }

  function ecgPath(seed, width, height, opts) {
    opts = opts || {};
    const rand = seeded(seed);
    const beats = opts.beats || 7;
    const step = width / beats;
    const base = height * 0.62;
    let d = '';
    for (let b = 0; b < beats; b++) {
      const x0 = b * step;
      const amp = height * (0.28 + rand() * 0.06);
      const wide = (opts.cls === 'PVC' && b === Math.floor(beats / 2)) ? 1.7 : 1;
      const pts = [
        [0, 0], [.06, -.03], [.12, .06], [.18, .02], [.24, -.02],
        [.30, -.06], [.34, -.02], [.38, .04], [.42, -amp * wide],
        [.46, amp * .28 * wide], [.52, -.02], [.60, .10], [.70, .02], [.82, 0], [1, 0]
      ];
      pts.forEach((p, i) => {
        const x = x0 + p[0] * step;
        const y = base - p[1] * height * 1.2 + (rand() - .5) * 1.4;
        d += (i === 0 && b === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
      });
    }
    return d.trim();
  }

  function sparkSvg(record) {
    const seed = parseInt(record.id.replace(/\D/g, '').slice(-6), 10) || 1;
    return '<svg class="ecg-spark" viewBox="0 0 320 42" preserveAspectRatio="none">' +
      '<path d="' + ecgPath(seed, 320, 42, { beats: 9, cls: record.cls }) + '" fill="none" stroke="#1479e6" stroke-width="1.6"/></svg>';
  }

  function waveSvg(record, animate) {
    const seed = parseInt(record.id.replace(/\D/g, '').slice(-6), 10) || 1;
    const grid = settings.showGrid
      ? '<defs><pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#e8eef6" stroke-width="1"/></pattern></defs><rect width="100%" height="100%" fill="url(#g)"/>'
      : '';
    const path = ecgPath(seed, 640, 180, { beats: 8, cls: record.cls });
    return '<svg class="wave" viewBox="0 0 640 180" preserveAspectRatio="none">' + grid +
      '<path d="' + path + '" fill="none" stroke="#0e2a44" stroke-width="2" stroke-linejoin="round"' +
      (animate ? '><animate attributeName="stroke-dasharray" values="1200 0;0 1200" dur="3s" repeatCount="indefinite"/></path>' : '/>') + '</svg>';
  }

  function seedOf(id) { return parseInt(String(id).replace(/\D/g, '').slice(-6), 10) || 1; }

  function rhythmBadge(r) {
    if (r === '窦性心律') return '<span class="badge ok">正常</span>';
    if (r.indexOf('不齐') >= 0) return '<span class="badge warn">需关注</span>';
    return '<span class="badge">' + esc(r) + '</span>';
  }

  function header(title, sub, back) {
    topbar.innerHTML = '<div class="topbar-row"><div>' +
      (back ? '<button class="back" data-act="back">返回</button> ' : '') +
      '<h1>' + esc(title) + '</h1><div class="sub">' + esc(sub || '') + '</div></div>' +
      (back ? '' : '<span style="font-size:22px">♥</span>') + '</div>';
  }

  function setTabs() {
    const items = [
      ['list', '▤', '心电图'], ['analysis', '◫', '分析'],
      ['record', '◎', '记录'], ['settings', '⚙', '设置']
    ];
    tabbar.innerHTML = items.map(t =>
      '<button data-tab="' + t[0] + '" class="' + (tab === t[0] && !detailId ? 'active' : '') + '">' +
      '<span class="ico">' + t[1] + '</span><span>' + t[2] + '</span></button>'
    ).join('');
  }

  function renderList() {
    header('心电图', '共 ' + records.length + ' 条记录 · 本地数据');
    main.innerHTML = '<div class="card"><div class="row between"><div><div class="small muted">最近一次记录</div>' +
      '<div class="big">' + (records[0] ? records[0].hr : '--') + '<span class="unit"> BPM</span></div></div>' +
      rhythmBadge(records[0] ? records[0].rhythm : '') + '</div>' +
      '<div class="small muted" style="margin-top:6px">' + esc(records[0] ? records[0].date : '尚无记录') + '</div></div>' +
      (records.length ? records.map(r =>
        '<button class="ecg-item" data-open="' + r.id + '">' +
        '<div class="row between"><span class="date">' + esc(r.date) + '</span>' + rhythmBadge(r.rhythm) + '</div>' +
        '<div class="meta"><span>心率 ' + r.hr + ' BPM</span><span>HRV ' + r.hrv + ' ms</span>' +
        '<span>PAC ' + r.pac + '</span><span>PVC ' + r.pvc + '</span><span>' + r.duration + ' 秒</span></div>' +
        sparkSvg(r) + '</button>'
      ).join('') : '<div class="empty">还没有心电图记录，去「记录」页生成一条。</div>');
  }

  function renderDetail() {
    const r = records.find(x => x.id === detailId);
    if (!r) { detailId = null; return renderList(); }
    header('心电图详情', r.date, true);
    const cls = [
      ['Normal', '正常窦性', r.cls === 'Normal' ? 92 : 8],
      ['PAC', '房性早搏', r.cls === 'PAC' ? 68 : Math.min(30, r.pac * 8)],
      ['PVC', '室性早搏', r.cls === 'PVC' ? 64 : Math.min(30, r.pvc * 8)],
      ['Other', '其他', 5]
    ];
    main.innerHTML =
      '<div class="card">' + waveSvg(r, false) +
      '<div class="row between" style="margin-top:10px"><span class="small muted">单导联 · Lead I · 512 Hz</span>' +
      '<span class="small muted">' + r.duration + ' 秒</span></div></div>' +
      '<div class="metrics">' +
      '<div class="metric"><div class="label">平均心率</div><div class="value">' + r.hr + '<span> BPM</span></div></div>' +
      '<div class="metric"><div class="label">HRV (SDNN)</div><div class="value">' + r.hrv + '<span> ms</span></div></div>' +
      '<div class="metric"><div class="label">房性早搏 PAC</div><div class="value">' + r.pac + '<span> 次</span></div></div>' +
      '<div class="metric"><div class="label">室性早搏 PVC</div><div class="value">' + r.pvc + '<span> 次</span></div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px"><h2>搏动形态分类</h2>' +
      cls.map(c => '<div class="bar-row"><span>' + c[1] + '</span><div class="bar-track"><div class="bar-fill" style="width:' + c[2] + '%"></div></div><span>' + c[2] + '%</span></div>').join('') +
      '<h3>记录备注</h3><div class="small">' + esc(r.note || '无') + '</div>' +
      '<div class="actions"><button class="primary" data-act="export-video">导出视频</button>' +
      '<button class="ghost" data-act="export-json">导出数据</button>' +
      '<button class="danger" data-act="delete">删除记录</button></div></div>';
  }

  function renderAnalysis() {
    header('分析', '基于本地心电图的统计');
    const avgHr = Math.round(records.reduce((s, r) => s + r.hr, 0) / (records.length || 1));
    const avgHrv = Math.round(records.reduce((s, r) => s + r.hrv, 0) / (records.length || 1));
    const totalPac = records.reduce((s, r) => s + r.pac, 0);
    const totalPvc = records.reduce((s, r) => s + r.pvc, 0);
    const score = records.length ? Math.round(records.reduce((s, r) => s + r.score, 0) / records.length) : 0;
    const latest = records.slice().reverse();
    const circumference = 2 * Math.PI * 38;
    const dash = (score / 100 * circumference).toFixed(1) + ' ' + circumference.toFixed(1);

    main.innerHTML =
      '<div class="card"><h2>心脏评分</h2><div class="score-wrap">' +
      '<svg class="ring" viewBox="0 0 92 92"><circle cx="46" cy="46" r="38" fill="none" stroke="#eef2f7" stroke-width="9"/>' +
      '<circle cx="46" cy="46" r="38" fill="none" stroke="#1479e6" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + dash + '" transform="rotate(-90 46 46)"/></svg>' +
      '<div><div class="score-num">' + score + '</div><div class="small muted">综合评分 · ' + (score >= 85 ? '状态良好' : score >= 70 ? '基本正常' : '建议关注') + '</div></div></div></div>' +
      '<div class="metrics">' +
      '<div class="metric"><div class="label">平均心率</div><div class="value">' + avgHr + '<span> BPM</span></div></div>' +
      '<div class="metric"><div class="label">平均 HRV</div><div class="value">' + avgHrv + '<span> ms</span></div></div>' +
      '<div class="metric"><div class="label">累计 PAC</div><div class="value">' + totalPac + '<span> 次</span></div></div>' +
      '<div class="metric"><div class="label">累计 PVC</div><div class="value">' + totalPvc + '<span> 次</span></div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px"><h2>HRV 趋势</h2>' + barChart(latest.map(r => r.hrv), 'ms') + '</div>' +
      '<div class="card"><h2>心律分布</h2>' + donut(latest) +
      '<div class="small muted" style="margin-top:8px">统计口径：按每条心电图的主节律分类。</div></div>' +
      '<div class="card"><h2>分析阈值</h2>' +
      '<div class="setting-row"><span>HRV 偏低阈值</span><b>' + settings.hrvLow + ' ms</b></div>' +
      '<div class="setting-row"><span>心率过高阈值</span><b>' + settings.hrHigh + ' BPM</b></div>' +
      '<div class="small muted" style="margin-top:8px">阈值可在「设置」中修改，用于本报告的状态标记。</div></div>';
  }

  function barChart(values, unit) {
    if (!values.length) return '<div class="empty">无数据</div>';
    const max = Math.max.apply(null, values) * 1.15 || 1;
    const w = 320, h = 170, pad = 18, bw = (w - pad * 2) / values.length;
    let bars = values.map((v, i) => {
      const bh = (v / max) * (h - 42);
      const x = pad + i * bw + bw * .18;
      const y = h - 26 - bh;
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * .64).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="5" fill="#1479e6"/>' +
        '<text x="' + (x + bw * .32).toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" font-size="10" fill="#71809a" text-anchor="middle">' + v + '</text>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '">' + bars +
      '<line x1="' + pad + '" y1="' + (h - 26) + '" x2="' + (w - pad) + '" y2="' + (h - 26) + '" stroke="#e4eaf2"/>' +
      '<text x="' + pad + '" y="' + (h - 8) + '" font-size="10" fill="#71809a">' + esc(unit) + '</text></svg>';
  }

  function donut(list) {
    const normal = list.filter(r => r.cls === 'Normal').length;
    const pac = list.filter(r => r.cls === 'PAC').length;
    const pvc = list.filter(r => r.cls === 'PVC').length;
    const other = list.length - normal - pac - pvc;
    const parts = [['正常', normal, '#2fa36b'], ['房性早搏', pac, '#e8a33d'], ['室性早搏', pvc, '#e0503f'], ['其他', other, '#8fa0b8']];
    let off = 0;
    const r = 46, c = 2 * Math.PI * r;
    const arcs = parts.map(p => {
      const len = list.length ? (p[1] / list.length) * c : 0;
      const s = '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="' + p[2] + '" stroke-width="14" stroke-dasharray="' + len.toFixed(1) + ' ' + (c - len).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 60 60)"/>';
      off += len; return s;
    }).join('');
    return '<div class="row"><svg width="120" height="120" viewBox="0 0 120 120">' + arcs +
      '<text x="60" y="65" font-size="20" font-weight="700" fill="#142033" text-anchor="middle">' + list.length + '</text></svg>' +
      '<div style="flex:1">' + parts.map(p => '<div class="row between small" style="margin:5px 0"><span>' + p[0] + '</span><b>' + p[1] + '</b></div>').join('') + '</div></div>';
  }

  function renderRecord() {
    header('记录', '模拟单导联心电图采集');
    main.innerHTML =
      '<div class="card"><div class="row between"><div><div class="small muted">当前心率</div><div class="big"><span id="rec-hr">' + recHr + '</span><span class="unit"> BPM</span></div></div>' +
      '<div class="small muted">' + (recording ? '<span class="rec-dot"></span> 记录中' : '未开始') + '</div></div>' +
      '<div id="rec-wave">' + waveSvg({ id: 'REC' + (recElapsed % 97), cls: 'Normal' }, recording) + '</div>' +
      '<div class="row between small muted" style="margin-top:8px"><span>时长 ' + recElapsed + ' 秒</span><span>Lead I · 本地模拟</span></div>' +
      '<div class="actions"><button class="primary" data-act="' + (recording ? 'stop-rec' : 'start-rec') + '">' + (recording ? '停止并保存' : '开始记录') + '</button>' +
      '<button class="ghost" data-act="reset-rec">重置</button></div></div>' +
      '<div class="card"><h2>使用说明</h2><div class="small muted">此页面使用本地生成的示例波形演示记录流程，不读取 Apple Health，也不会上传任何数据。实际心电图请在支持 HealthKit 的设备中使用原版应用采集。</div></div>';
  }

  function renderSettings() {
    header('设置', '本地偏好与数据');
    main.innerHTML =
      '<div class="card"><h2>分析阈值</h2>' +
      '<div class="setting-row"><span>HRV 偏低阈值 (ms)</span><input id="set-hrv" type="number" value="' + settings.hrvLow + '"></div>' +
      '<div class="setting-row"><span>心率过高阈值 (BPM)</span><input id="set-high" type="number" value="' + settings.hrHigh + '"></div>' +
      '<div class="setting-row"><span>心率过低阈值 (BPM)</span><input id="set-low" type="number" value="' + settings.hrLow + '"></div>' +
      '<div class="setting-row"><span>显示网格</span><select id="set-grid"><option value="1"' + (settings.showGrid ? ' selected' : '') + '>开启</option><option value="0"' + (!settings.showGrid ? ' selected' : '') + '>关闭</option></select></div>' +
      '<div class="actions"><button class="primary" data-act="save-settings">保存设置</button></div></div>' +
      '<div class="card"><h2>数据管理</h2><div class="actions">' +
      '<button class="ghost" data-act="export-all">导出全部数据</button>' +
      '<button class="danger" data-act="clear-all">清空本地数据</button></div></div>' +
      '<div class="card"><h2>关于</h2><div class="small muted">HeartLab 复刻版 · 本地离线运行<br>版本 1.0.0 · 无 AI 问询、无网络请求、无账号与订阅。</div></div>';
  }

  function render() {
    setTabs();
    if (detailId) renderDetail();
    else if (tab === 'list') renderList();
    else if (tab === 'analysis') renderAnalysis();
    else if (tab === 'record') renderRecord();
    else renderSettings();
  }

  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime || 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function exportVideo() {
    const r = records.find(x => x.id === detailId);
    if (!r) return;
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    let frame = 0;
    const total = 90;
    const draw = () => {
      ctx.fillStyle = '#fbfcfe'; ctx.fillRect(0, 0, 640, 180);
      ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 1;
      for (let x = 0; x < 640; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 180); ctx.stroke(); }
      for (let y = 0; y < 180; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke(); }
      const d = ecgPath(seedOf(r.id) + frame, 640, 180, { beats: 8, cls: r.cls });
      ctx.strokeStyle = '#0e2a44'; ctx.lineWidth = 2;
      if (typeof Path2D !== 'undefined') {
        ctx.stroke(new Path2D(d));
      } else {
        const nums = d.match(/-?\d+(?:\.\d+)?/g) || [];
        ctx.beginPath();
        for (let i = 0; i < nums.length; i += 2) {
          if (i === 0) ctx.moveTo(+nums[i], +nums[i + 1]); else ctx.lineTo(+nums[i], +nums[i + 1]);
        }
        ctx.stroke();
      }
      frame++;
    };
    draw();
    if (window.MediaRecorder && canvas.captureStream) {
      try {
        const stream = canvas.captureStream(15);
        const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
        const chunks = [];
        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = r.id + '.webm';
          document.body.appendChild(a); a.click(); a.remove();
          URL.revokeObjectURL(url); toast('视频已导出');
        };
        rec.start();
        const anim = setInterval(() => { draw(); if (frame > total) { clearInterval(anim); rec.stop(); } }, 66);
        return;
      } catch (e) { /* fallback below */ }
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="180">' + waveSvg(r, false).replace('<svg class="wave" viewBox="0 0 640 180" preserveAspectRatio="none">', '').replace('</svg>', '') + '</svg>';
    download(r.id + '.svg', svg, 'image/svg+xml');
    toast('已导出波形图');
  }

  function stopRecording() {
    recording = false; clearInterval(recTimer); recTimer = null;
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const r = {
      id: 'ECG-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()),
      date: now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()),
      duration: Math.max(1, recElapsed), hr: recHr,
      rhythm: recHr >= settings.hrHigh ? '心率偏快' : recHr <= settings.hrLow ? '心率偏慢' : '窦性心律',
      hrv: 40 + (seedOf(String(recElapsed)) % 28), pac: recElapsed > 20 ? 1 : 0, pvc: 0,
      score: 80 + (seedOf(String(recElapsed)) % 15), cls: 'Normal', note: '本地模拟记录。'
    };
    records.unshift(r); save(KEY, records);
    recElapsed = 0; toast('记录已保存'); render();
  }

  document.addEventListener('click', e => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { tab = tabBtn.dataset.tab; detailId = null; render(); return; }
    const open = e.target.closest('[data-open]');
    if (open) { detailId = open.dataset.open; render(); return; }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    switch (act.dataset.act) {
      case 'back': detailId = null; render(); break;
      case 'export-video': exportVideo(); break;
      case 'export-json': {
        const r = records.find(x => x.id === detailId);
        if (r) download(r.id + '.json', JSON.stringify(r, null, 2));
        break;
      }
      case 'delete': {
        const r = records.find(x => x.id === detailId);
        if (r && confirm('删除这条心电图记录？')) {
          records = records.filter(x => x.id !== r.id); save(KEY, records); detailId = null; render(); toast('已删除');
        }
        break;
      }
      case 'start-rec':
        recording = true; recElapsed = 0;
        recTimer = setInterval(() => {
          recElapsed++;
          recHr = 68 + (seedOf(String(recElapsed)) % 12);
          if (recElapsed % 2 === 0) {
            const wave = document.getElementById('rec-wave');
            if (wave) wave.innerHTML = waveSvg({ id: 'REC' + recElapsed, cls: 'Normal' }, true);
            const hr = document.getElementById('rec-hr'); if (hr) hr.textContent = recHr;
            const t = document.querySelector('.card .row.between .small.muted');
            if (t) t.innerHTML = '<span class="rec-dot"></span> 记录中';
            const dur = document.querySelector('#rec-wave + .row.between span');
            if (dur) dur.textContent = '时长 ' + recElapsed + ' 秒';
          }
        }, 1000);
        render(); break;
      case 'stop-rec': stopRecording(); break;
      case 'reset-rec':
        recording = false; clearInterval(recTimer); recTimer = null; recElapsed = 0; recHr = 72; render(); break;
      case 'save-settings': {
        const n = id => parseInt(document.getElementById(id).value, 10);
        settings.hrvLow = n('set-hrv') || 45;
        settings.hrHigh = n('set-high') || 100;
        settings.hrLow = n('set-low') || 50;
        settings.showGrid = document.getElementById('set-grid').value === '1';
        save(SET_KEY, settings); toast('设置已保存'); render(); break;
      }
      case 'export-all': download('heartlab-records.json', JSON.stringify({ records, settings }, null, 2)); toast('数据已导出'); break;
      case 'clear-all':
        if (confirm('清空全部本地记录？此操作不可撤销。')) {
          records = []; save(KEY, records); detailId = null; render(); toast('已清空');
        }
        break;
    }
  });

  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'set-grid') {
      settings.showGrid = e.target.value === '1'; save(SET_KEY, settings);
    }
  });

  render();
})();
