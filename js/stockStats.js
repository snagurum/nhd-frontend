$(function () {
  const columns = [
    { field: 'id', label: 'ID', type: 'number', visible: false, decimals: 0 },
    { field: 'ticker', label: 'Ticker', type: 'text', visible: true },
    { field: 'priceDate', label: 'Price Date', type: 'text', visible: true },
    { field: 'series', label: 'Series', type: 'text', visible: false },
    { field: 'open', label: 'Open', type: 'number', visible: true, decimals: 2 },
    { field: 'high', label: 'High', type: 'number', visible: true, decimals: 2 },
    { field: 'low', label: 'Low', type: 'number', visible: true, decimals: 2 },
    { field: 'close', label: 'Close', type: 'number', visible: true, decimals: 2 },
    { field: 'ltp', label: 'LTP', type: 'number', visible: true, decimals: 2 },
    { field: 'prevClose', label: 'Previous Close', type: 'number', visible: false, decimals: 2 },
    { field: 'vwap', label: 'VWAP', type: 'number', visible: false, decimals: 2 },
    { field: 'high52', label: '52-Week High', type: 'number', visible: false, decimals: 2 },
    { field: 'low52', label: '52-Week Low', type: 'number', visible: false, decimals: 2 },
    { field: 'volume', label: 'Volume', type: 'number', visible: false, decimals: 0 },
    { field: 'value', label: 'Trade Value', type: 'number', visible: false, decimals: 2 },
    { field: 'noOfTrades', label: 'Trades', type: 'number', visible: false, decimals: 0 },
    { field: 'ffmc', label: 'Free-Float Market Cap', type: 'number', visible: false, decimals: 0 },
    { field: 'dailyReturn', label: 'Daily Return', type: 'number', visible: false },
    { field: 'lnDailyReturn', label: 'Ln Daily Return', type: 'number', visible: false },
    { field: 'dma50', label: 'DMA 50', type: 'number', visible: true },
    { field: 'dma200', label: 'DMA 200', type: 'number', visible: true },
    { field: 'dma50Gradient', label: 'DMA 50 Gradient', type: 'number', visible: true },
    { field: 'dma200Gradient', label: 'DMA 200 Gradient', type: 'number', visible: true },
    { field: 'return1yr', label: 'Return 1Y', type: 'number', visible: true },
    { field: 'return6m', label: 'Return 6M', type: 'number', visible: true },
    { field: 'return3m', label: 'Return 3M', type: 'number', visible: true },
    { field: 'return1m', label: 'Return 1M', type: 'number', visible: true },
    { field: 'stdDev1yr', label: 'Std Dev 1Y', type: 'number', visible: true },
    { field: 'stdDev6m', label: 'Std Dev 6M', type: 'number', visible: false },
    { field: 'stdDev3m', label: 'Std Dev 3M', type: 'number', visible: false },
    { field: 'stdDev1m', label: 'Std Dev 1M', type: 'number', visible: false },
    { field: 'rsi14', label: 'RSI 14', type: 'number', visible: true },
    { field: 'rsi7', label: 'RSI 7', type: 'number', visible: true },
    { field: 'r2v1yr', label: 'Return / Volatility (1yr)', type: 'number', visible: true },
    { field: 'r2v6m', label: 'Return / Volatility (6m)', type: 'number', visible: true },
    { field: 'r2v3m', label: 'Return / Volatility (3m)', type: 'number', visible: true },
    { field: 'r2v1m', label: 'Return / Volatility (1m)', type: 'number', visible: true },
    { field: 'dropPercentage', label: 'Drop Percentage', type: 'number', visible: true }
  ];

  let records = [];
  let sortField = 'ticker';
  let sortAscending = true;

  function showStatus(message, kind) {
    $('#status').removeClass('success error info').addClass(kind || 'info').text(message).show();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function apiUrl() {
    return NHD.apiUrl('stockStats');
  }

  function xhrOptions() {
    return { xhrFields: { withCredentials: NHD_CONFIG.withCredentials } };
  }

  function ajaxError(xhr, fallback) {
    let detail = xhr.responseText || xhr.statusText || fallback;
    try {
      const parsed = JSON.parse(xhr.responseText);
      detail = parsed.message || parsed.error || xhr.responseText;
    } catch (_) {}
    showStatus('Request failed (' + xhr.status + '): ' + detail, 'error');
  }

  function initializeColumns() {
    const $options = $('#columnOptions').empty();
    columns.forEach(function (column) {
      const $label = $('<label>');
      $('<input type="checkbox" class="column-toggle">')
        .val(column.field).prop('checked', column.visible).appendTo($label);
      $('<span>').text(column.label).appendTo($label);
      $options.append($label);
    });
    renderTable();
  }

  function visibleColumns() {
    return columns.filter(function (column) {
      return $('.column-toggle[value="' + column.field + '"]').is(':checked');
    });
  }

  function formatValue(value, decimals) {
    if (value === null || value === undefined || value === '') return '—';
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(decimals == null ? 4 : decimals) : String(value);
  }

  function escapeHtml(value) {
    return $('<div>').text(value == null ? '' : String(value)).html();
  }

  function compareValues(a, b, type) {
    if (a == null && b == null) return 0;
    if (a == null) return -1;
    if (b == null) return 1;
    if (type === 'number') {
      const x = Number(a), y = Number(b);
      if (!Number.isFinite(x) && !Number.isFinite(y)) return 0;
      if (!Number.isFinite(x)) return -1;
      if (!Number.isFinite(y)) return 1;
      return x - y;
    }
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }

  function renderTable() {
    const selectedColumns = visibleColumns();
    const sortColumn = columns.find(function (column) { return column.field === sortField; }) || columns[0];

    let headerHtml = '';
    selectedColumns.forEach(function (column) {
      const indicator = sortField === column.field
        ? '<span class="sort-indicator">' + (sortAscending ? '▲' : '▼') + '</span>'
        : '';
      headerHtml += '<th data-field="' + column.field + '">' +
        escapeHtml(column.label) + indicator + '</th>';
    });
    $('#tableHeader').html(headerHtml);

    const search = $('#tickerSearch').val().trim().toUpperCase();
    const filtered = records.filter(function (record) {
      return !search || String(record.ticker || '').toUpperCase().includes(search);
    });

    filtered.sort(function (a, b) {
      const result = compareValues(a[sortField], b[sortField], sortColumn.type);
      return sortAscending ? result : -result;
    });

    const $body = $('#tableBody').empty();
    if (!filtered.length) {
      $('<tr>').append(
        $('<td>').attr('colspan', Math.max(selectedColumns.length, 1))
          .addClass('empty').text(records.length ? 'No records match the ticker search.' : 'No records loaded.')
      ).appendTo($body);
    } else {
      filtered.forEach(function (record) {
        const $row = $('<tr>');
        selectedColumns.forEach(function (column) {
          const value = record[column.field];
          const $cell = $('<td>');
          if (column.field === 'ticker') {
            $cell.addClass('ticker').text(value == null ? '' : value);
          } else if (column.type === 'number') {
            const numeric = Number(value);
            $cell.text(formatValue(value, column.decimals));
            if (Number.isFinite(numeric) &&
                ['dailyReturn', 'lnDailyReturn', 'return1yr', 'return6m', 'return3m', 'return1m'].includes(column.field)) {
              if (numeric > 0) $cell.addClass('positive');
              if (numeric < 0) $cell.addClass('negative');
            }
          } else {
            $cell.text(value == null ? '' : value);
          }
          $row.append($cell);
        });
        $body.append($row);
      });
    }

    $('#recordCount').text(
      filtered.length + ' displayed / ' + records.length + ' record(s)'
    );
  }

  async function fetchRecords() {
    if ($('#fetchBtn').prop('disabled')) return;
    const date = $('#priceDate').val();
    if (!date) return showStatus('Select a price date before fetching records.', 'error');

    $('#fetchBtn').prop('disabled', true);
    showStatus('Fetching StockStats for ' + date + ' ...', 'info');

    try {
      const loaded = [];
      const size = 2000;
      let page = 0;
      let totalElements;
      do {
        const response = await $.ajax($.extend({
          url: apiUrl(),
          method: 'POST',
          contentType: 'application/json',
          dataType: 'json',
          data: JSON.stringify({ date: date, page: page, size: size })
        }, xhrOptions()));
        if (!response || !Array.isArray(response.content) ||
            !Number.isSafeInteger(response.totalElements) || response.totalElements < 0 ||
            (!response.content.length && loaded.length < response.totalElements)) {
          throw { status: 'invalid response', statusText: 'Invalid stock-stats page returned by the server.' };
        }
        loaded.push(...response.content);
        totalElements = response.totalElements;
        page++;
      } while (loaded.length < totalElements);
      records = loaded;
      sortField = 'ticker';
      sortAscending = true;
      renderTable();
      showStatus('Loaded ' + records.length + ' StockStats record(s) for ' + date + '.', 'success');
    } catch (xhr) {
      records = [];
      renderTable();
      ajaxError(xhr, 'Could not fetch StockStats.');
    } finally {
      $('#fetchBtn').prop('disabled', false);
    }
  }

  $('#fetchBtn').on('click', fetchRecords);

  $('#tableHeader').on('click', 'th', function () {
    const field = $(this).data('field');
    if (sortField === field) sortAscending = !sortAscending;
    else { sortField = field; sortAscending = true; }
    renderTable();
  });

  $('#columnOptions').on('change', '.column-toggle', renderTable);
  $('#selectAllBtn').on('click', function () {
    $('.column-toggle').prop('checked', true);
    renderTable();
  });
  $('#defaultColumnsBtn').on('click', function () {
    columns.forEach(function (column) {
      $('.column-toggle[value="' + column.field + '"]').prop('checked', column.visible);
    });
    renderTable();
  });
  $('#tickerSearch').on('input', renderTable);
  $('#clearSearchBtn').on('click', function () {
    $('#tickerSearch').val('');
    renderTable();
  });
  $('#priceDate').on('keydown', function (event) {
    if (event.key === 'Enter') fetchRecords();
  });

  // Use the browser's local date rather than UTC.
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
  $('#priceDate').val(localDate);

  initializeColumns();
});
