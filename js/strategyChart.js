$(function () {
  const fields = {"stockStats":[{"field":"open","label":"Open"},{"field":"high","label":"High"},{"field":"low","label":"Low"},{"field":"prevClose","label":"Previous Close"},{"field":"close","label":"Close"},{"field":"ltp","label":"LTP"},{"field":"vwap","label":"VWAP"},{"field":"high52","label":"52-Week High"},{"field":"low52","label":"52-Week Low"},{"field":"volume","label":"Volume"},{"field":"value","label":"Trade Value"},{"field":"noOfTrades","label":"Trades"},{"field":"ffmc","label":"Free-Float Market Cap"},{"field":"dailyReturn","label":"Daily Return"},{"field":"lnDailyReturn","label":"Ln Daily Return"},{"field":"dma50","label":"DMA 50"},{"field":"dma200","label":"DMA 200"},{"field":"return1yr","label":"Return 1Y"},{"field":"return6m","label":"Return 6M"},{"field":"return3m","label":"Return 3M"},{"field":"return1m","label":"Return 1M"},{"field":"stdDev1yr","label":"Std Dev 1Y"},{"field":"stdDev6m","label":"Std Dev 6M"},{"field":"stdDev3m","label":"Std Dev 3M"},{"field":"stdDev1m","label":"Std Dev 1M"},{"field":"rsi14","label":"RSI 14"},{"field":"rsi7","label":"RSI 7"},{"field":"r2v1yr","label":"Return / Volatility (1yr)"},{"field":"r2v6m","label":"Return / Volatility (6m)"},{"field":"r2v3m","label":"Return / Volatility (3m)"},{"field":"r2v1m","label":"Return / Volatility (1m)"},{"field":"dropPercentage","label":"Drop Percentage"}]};
  let chart;
  let version = 0;
  const colors = ['#2563eb', '#dc2626', '#059669', '#9333ea', '#d97706', '#0891b2'];
  const labels = { stockStats: 'Stock Stats' };
  Object.keys(fields).forEach(function (source) {
    const group = $('<fieldset>').append($('<legend>').text(labels[source]));
    fields[source].forEach(function (field) {
      const input = $('<input type="checkbox">').val(source + ':' + field.field);
      if (field.field === 'ltp') input.prop('checked', true);
      $('<label>').append(input, document.createTextNode(' ' + field.label)).appendTo(group);
    });
    $('#chartFieldOptions').append(group);
  });
  function localDate(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  const now = new Date();
  $('#chartEnd').val(localDate(now));
  $('#chartStart').val(localDate(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())));
  $.ajax({url: NHD.apiUrl('tickerList'), dataType: 'json', xhrFields: {withCredentials: !!NHD_CONFIG.withCredentials}}).done(function (response) {
    try {
      const tickers = new Set();
      NHD.responseArray(response).forEach(function (list) {
        String(list.tickerList || '').split(',').forEach(function (ticker) {
          if (ticker.trim()) tickers.add(ticker.trim().toUpperCase());
        });
      });
      Array.from(tickers).sort().forEach(function (ticker) { $('<option>').val(ticker).appendTo('#chartTickers'); });
    } catch (_) { /* Tickers can also be entered directly. */ }
  });
  async function history(ticker, start, end, requestVersion) {
    const result = [];
    const size = 1000;
    let page = 0;
    let count = 0;
    while (true) {
      if (requestVersion !== version) return [];
      const response = await $.ajax({
        url: NHD.apiUrl('stockStats').replace(/\/date$/, '/ticker'), method: 'POST', dataType: 'json',
        contentType: 'application/json', timeout: 60000,
        xhrFields: {withCredentials: !!NHD_CONFIG.withCredentials},
        data: JSON.stringify({ticker: ticker, date: start, page: page, size: size})
      });
      const rows = NHD.responseArray(response);
      rows.forEach(function (row) {
        const date = String(row.priceDate || '').slice(0, 10);
        if (date >= start && date <= end) result.push(row);
      });
      count += rows.length;
      // Ticker history is returned in ascending date order.
      if (!rows.length || rows.some(function (row) { return String(row.priceDate).slice(0, 10) > end; }) ||
          (Number.isFinite(response.totalElements) ? count >= response.totalElements : rows.length < size)) break;
      page++;
    }
    return result;
  }
  $('#stockChartForm').on('submit', async function (event) {
    event.preventDefault();
    const requestVersion = ++version;
    const tickers = Array.from(new Set($('#chartTicker').val().toUpperCase().split(',')
      .map(ticker => ticker.trim()).filter(Boolean)));
    const symbols = tickers.join(', ');
    const start = $('#chartStart').val();
    const end = $('#chartEnd').val();
    const selected = $('#chartFieldOptions input:checked').map(function () { return this.value; }).get();
    if (!tickers.length || !start || !end || start > end || !selected.length) {
      $('#stockChartStatus').text('Choose at least one ticker, at least one field, and a start date on or before the end date.');
      return;
    }
    if (typeof Chart === 'undefined') { $('#stockChartStatus').text('Chart.js could not load. Check your connection and reload.'); return; }
    if (chart) { chart.destroy(); chart = null; }
    $('#stockChartContainer').prop('hidden', true);
    $('#drawStockChart').prop('disabled', true);
    $('#stockChartStatus').text('Loading ' + symbols + ' history…');
    try {
      const results = await Promise.all(tickers.map(ticker => history(ticker, start, end, requestVersion)));
      if (requestVersion !== version) return;
      const dates = new Set();
      const histories = results.map(rows => {
        const byDate = new Map();
        rows.forEach(row => {
          const date = String(row.priceDate).slice(0, 10);
          dates.add(date);
          byDate.set(date, row);
        });
        return byDate;
      });
      const orderedDates = Array.from(dates).sort();
      const missing = new Set(tickers);
      const scales = {x: {title: {display: true, text: 'Date'}, ticks: {maxTicksLimit: 12}}};
      const datasets = [];
      selected.forEach(function (key, index) {
        const [source, field] = key.split(':');
        const label = fields[source].find(item => item.field === field).label;
        const axis = 'y' + index;
        scales[axis] = {type: 'linear', position: index % 2 ? 'right' : 'left',
          title: {display: true, text: label}, grid: {drawOnChartArea: index === 0}};
        tickers.forEach(function (ticker, i) {
          const data = orderedDates.map(date => {
            const value = histories[i].get(date)?.[field];
            return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
          });
          if (data.every(value => value === null)) return;
          missing.delete(ticker);
          const color = colors[(index * tickers.length + i) % colors.length];
          datasets.push({label: ticker + ' · ' + label, yAxisID: axis, data: data,
            borderColor: color, backgroundColor: color, borderWidth: 2,
            pointRadius: data.map((value, j) => value != null && data[j - 1] == null && data[j + 1] == null ? 3 : 0),
            pointHitRadius: 8, spanGaps: false});
        });
      });
      if (!datasets.length) {
        $('#stockChartStatus').text('No values found for ' + symbols + ' in the selected fields and date range.');
        return;
      }
      $('#stockChartContainer').prop('hidden', false);
      chart = new Chart(document.getElementById('stockChart'), {type: 'line', data: {labels: orderedDates, datasets: datasets},
        options: {responsive: true, maintainAspectRatio: false, animation: false, interaction: {mode: 'index', intersect: false}, scales: scales}});
      const warning = missing.size ? ' No values for ' + Array.from(missing).join(', ') + '.' : '';
      $('#stockChartStatus').text(symbols + ' · ' + start + ' to ' + end + ' · ' + orderedDates.length +
        ' trading dates.' + warning + ' Missing values appear as gaps. Click a legend label to hide/show a line.');
    } catch (error) {
      if (requestVersion === version) $('#stockChartStatus').text('Could not load chart data' + (error.status ? ' (HTTP ' + error.status + ')' : '') + '. Please retry.');
    } finally {
      if (requestVersion === version) $('#drawStockChart').prop('disabled', false);
    }
  });
});