$(function () {
  const runnerColumns = [
    ['name', 'Name'], ['ruleName', 'Rule'],
    ['tickerListName', 'Ticker List'], ['initialFund', 'Initial Fund', 2],
    ['startDate', 'Start Date'], ['rebalancePeriod', 'Rebalance Period'],
    ['rebalanceValue', 'DoM/DoW'], ['noOfStocks', 'No. of Stocks']
  ];
  const portfolioColumns = [
    ['id', 'ID'], ['ticker', 'Ticker'], ['rebalanceDate', 'Rebalance date'], ['date', 'Execution date'], ['quantity', 'Quantity', 0],
    ['averagePrice', 'Average Price', 2], ['currentPrice', 'Current Price', 2],
    ['strategyRunnerId', 'Strategy Runner ID']
  ];
  const balanceColumns = [['rebalanceDate', 'Rebalance date'], ['balance', 'Balance', 2], ['portfolioValue', 'Portfolio Value', 2], ['sellValue', 'Sell Value', 2], ['buyValue', 'Buy Value', 2], ['incomingTickers', 'Incoming Tickers'], ['outgoingTickers', 'Outgoing Tickers']];
  const tradeColumns = [['id', 'ID'], ['date', 'Trade date'], ['ticker', 'Ticker'], ['type', 'Type'], ['quantity', 'Quantity', 0], ['averagePrice', 'Average Price', 2], ['strategyRunnerId', 'Strategy Runner ID']];
  let balanceRecords = [];
  let selectedBalanceKey = null;
  let balanceRequest = null;
  let tradeRequest = null;
  let tradeVersion = 0;
  let tradesLoaded = false;
  let activeStrategyTab = 'balances';
  const hiddenPortfolioColumns = new Set(['id', 'strategyRunnerId']);
  let runners = [];
  let selectedRunner = null;
  let portfolioRequest = null;
  let portfolioRecords = [];
  let rebalanceDates = [];
  let rebalanceIndex = -1;
  let runnerSortKey = null;
  let runnerSortAscending = true;
  const runnerCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  let portfolioSortAscending = true;
  let priceRequest = null;
  let priceRequestVersion = 0;
  let priceKey = null;
  let currentPrices = new Map();
  let pricesLoading = false;
  let selectionVersion = 0;
  let runningRunnerId = null;
  let editingVersion = 0;
  let saving = false;
  let editingBalance = 0;
  let tickerListNames = [];
  const formFields = ['username', 'name', 'ruleName', 'tickerListName', 'initialFund', 'startDate', 'rebalanceValue', 'rebalancePeriod', 'noOfStocks'];

  function showStatus(message, kind) {
    $('#status').removeClass('success error info').addClass(kind || 'info').text(message).show();
  }
  function errorMessage(xhr, processor) {
    if (xhr.status === 502 || xhr.status === 504) return processor ? 'The processor connection ended without a result. The strategy may still be running; check processor logs before retrying.' : 'The portfolio service is unavailable or timed out. Check its connection on port 8083.';
    if (xhr.status === 0) return processor ? 'The processor connection was lost. Check its logs before retrying; the strategy may still be running.' : 'Could not connect to the portfolio service.';
    let detail = xhr.responseText && !/^\s*</.test(xhr.responseText) ? xhr.responseText : xhr.statusText || 'Request failed';
    try { const body = JSON.parse(xhr.responseText); detail = body.message || body.error || detail; } catch (_) {}
    return 'Request failed (' + xhr.status + '): ' + detail;
  }
  function getRecords(name, data) {
    return $.ajax({ url: NHD.apiUrl(name), method: 'GET', dataType: 'json', data: data,
      xhrFields: { withCredentials: NHD_CONFIG.withCredentials } });
  }
  function visiblePortfolioColumns() {
    return portfolioColumns.filter(function (column) { return !hiddenPortfolioColumns.has(column[0]); });
  }
  function updatePortfolioColumns() {
    renderHeaders('#portfolioHeader', portfolioColumns, false);
    renderPortfolio();
  }
  function initializePortfolioColumns() {
    const $options = $('#portfolioColumnOptions').empty();
    portfolioColumns.forEach(function (column) {
      const $label = $('<label>');
      $('<input type="checkbox">').val(column[0]).prop('checked', !hiddenPortfolioColumns.has(column[0]))
        .on('change', function () {
          if (this.checked) hiddenPortfolioColumns.delete(column[0]);
          else hiddenPortfolioColumns.add(column[0]);
          updatePortfolioColumns();
        }).appendTo($label);
      $('<span>').text(column[1]).appendTo($label);
      $options.append($label);
    });
  }
  function renderHeaders(target, columns, actions) {
    const $header = $(target).empty();
    if (target === '#portfolioHeader') columns = visiblePortfolioColumns();
    columns.forEach(function (column) {
      const $heading = $('<th>').attr('scope', 'col').text(column[1]);
      if (target === '#runnerHeader' && ['name', 'ruleName'].includes(column[0])) {
        const key = column[0];
        const active = runnerSortKey === key;
        const ascending = !active || !runnerSortAscending;
        if (active) $heading.attr('aria-sort', runnerSortAscending ? 'ascending' : 'descending');
        const label = 'Sort ' + column[1] + (ascending ? ' ascending' : ' descending');
        $('<button type="button">').addClass('column-sort').attr('id', 'sort-' + key)
          .text(active ? (runnerSortAscending ? '↑' : '↓') : '↕')
          .attr('aria-label', label).attr('title', label)
          .on('click', function () {
            runnerSortKey = key;
            runnerSortAscending = ascending;
            renderHeaders('#runnerHeader', runnerColumns, true);
            renderRunners();
            $('#sort-' + key).trigger('focus');
          }).appendTo($heading);
      }
      if (target === '#portfolioHeader' && column[0] === 'rebalanceDate') {
        $heading.attr('id', 'portfolioDateHeading').attr('aria-sort', portfolioSortAscending ? 'ascending' : 'descending');
        $('<button type="button">').attr('id', 'sortRebalanceDateBtn').addClass('column-sort')
          .text(portfolioSortAscending ? '↑' : '↓')
          .attr('aria-label', portfolioSortAscending ? 'Sort rebalance date descending' : 'Sort rebalance date ascending')
          .attr('title', portfolioSortAscending ? 'Sort newest first' : 'Sort oldest first')
          .on('click', function () {
            portfolioSortAscending = !portfolioSortAscending;
            renderHeaders('#portfolioHeader', portfolioColumns, false);
            renderPortfolio();
            $('#sortRebalanceDateBtn').trigger('focus');
          }).appendTo($heading);
      }
      $heading.appendTo($header);
    });
    if (actions) $('<th>').attr('scope', 'col').text('Action').appendTo($header);
  }
  function emptyRow(target, count, message) {
    if (target === '#portfolioRows') count = Math.max(visiblePortfolioColumns().length, 1);
    if (target === '#balanceRows') count = balanceColumns.length;
    $(target).empty().append($('<tr>').append($('<td>').attr('colspan', count).addClass('empty').text(message)));
  }
  function appendCells($row, record, columns) {
    if (columns === portfolioColumns) columns = visiblePortfolioColumns();
    columns.forEach(function (column) {
      let value = record[column[0]];
      if (value == null || value === '') value = '—';
      else if (column[2] != null && Number.isFinite(Number(value))) value = Number(value).toFixed(column[2]);
      $('<td>').toggleClass('numeric', column[2] != null).text(value).appendTo($row);
    });
  }
  function renderRunners() {
    const search = $('#runnerSearch').val().trim().toLowerCase();
    const filtered = runners.filter(function (runner) {
      return [runner.id, runner.name, runner.username, runner.ruleName, runner.tickerListName]
        .some(function (value) { return String(value ?? '').toLowerCase().includes(search); });
    });
    if (runnerSortKey) {
      filtered.sort(function (a, b) {
        return (runnerSortAscending ? 1 : -1) * runnerCollator.compare(
          a[runnerSortKey] ?? '', b[runnerSortKey] ?? '');
      });
    }
    const $rows = $('#runnerRows').empty();
    $('#runnerCount').text(filtered.length + ' displayed / ' + runners.length + ' runner(s)');
    if (!filtered.length) return emptyRow('#runnerRows', runnerColumns.length + 1, runners.length ? 'No runners match your search.' : 'No Strategy Runners found.');
    filtered.forEach(function (runner) {
      const selected = selectedRunner && String(selectedRunner.id) === String(runner.id);
      const $row = $('<tr>').toggleClass('runner-selected', Boolean(selected));
      appendCells($row, runner, runnerColumns);
      const $actions = $('<div>').addClass('runner-actions');
      $('<button type="button">').addClass('primary').text(selected ? 'Selected' : 'Select')
        .attr('aria-pressed', selected ? 'true' : 'false').attr('aria-label', 'Select ' + runner.name)
        .on('click', function () { selectRunner(runner); }).appendTo($actions);
      $('<button type="button">').text('Edit').prop('disabled', saving || runningRunnerId !== null)
        .on('click', function () { editRunner(runner.id); }).appendTo($actions);
      $('<button type="button">').text(String(runningRunnerId) === String(runner.id) ? 'Running...' : 'Run')
        .prop('disabled', runningRunnerId !== null || saving)
        .on('click', function () { runRunner(runner.id); }).appendTo($actions);
      $('<td>').append($actions).appendTo($row);
      $rows.append($row);
    });
  }
  function rebalanceDate(record) {
    return record.rebalanceDate || '';
  }
  function resetCurrentPrices() {
    priceRequestVersion++;
    if (priceRequest) priceRequest.abort();
    priceRequest = null;
    priceKey = null;
    currentPrices = new Map();
    pricesLoading = false;
    $('#portfolioPriceStatus').text('');
    $('#portfolioValue').removeClass('portfolio-value-partial').text('—');
    $('#portfolioValueNote').text('');
  }
  function loadCurrentPrices(records, date) {
    const tickers = Array.from(new Set(records.map(function (record) {
      return String(record.ticker || '').trim();
    }).filter(Boolean))).sort();
    const key = JSON.stringify([selectedRunner.id, date, tickers]);
    if (priceKey === key) return;
    resetCurrentPrices();
    priceKey = key;
    if (!date || !tickers.length) return;
    const version = priceRequestVersion;
    pricesLoading = true;
    $('#portfolioPriceStatus').text('Loading current prices for ' + date + '...');
    priceRequest = $.ajax({
      url: NHD.apiUrl('stockStatsByTickers'), method: 'POST', dataType: 'json',
      contentType: 'application/json; charset=utf-8', data: JSON.stringify({ date: date, tickers: tickers }),
      xhrFields: { withCredentials: NHD_CONFIG.withCredentials }
    }).done(function (response) {
      if (version !== priceRequestVersion) return;
      pricesLoading = false;
      priceRequest = null;
      if (!response || typeof response !== 'object' || Array.isArray(response)) {
        $('#portfolioPriceStatus').text('Could not read stock prices. Refresh portfolio to retry.');
        renderPortfolio();
        return;
      }
      tickers.forEach(function (ticker) {
        const history = response[ticker];
        const price = Array.isArray(history) ? history.find(function (item) {
          return item.priceDate === date && item.ltp != null;
        }) : null;
        if (price) currentPrices.set(ticker, price.ltp);
      });
      const missing = tickers.length - currentPrices.size;
      $('#portfolioPriceStatus').text(missing ? 'No price for ' + missing + ' ticker(s) on ' + date + '; shown as —.' : '');
      renderPortfolio();
    }).fail(function (xhr, status) {
      if (status === 'abort' || version !== priceRequestVersion) return;
      pricesLoading = false;
      priceRequest = null;
      $('#portfolioPriceStatus').text('Could not load stock prices from the stocksdata service. Refresh portfolio to retry.');
      renderPortfolio();
    });
  }
  function resetPortfolioView() {
    resetCurrentPrices();
    portfolioRecords = [];
    balanceRecords = [];
    selectedBalanceKey = null;
    emptyRow('#balanceRows', balanceColumns.length, 'Select a runner to load balances.');
    rebalanceDates = [];
    rebalanceIndex = -1;
  }
  function updatePortfolioValue(records, date) {
    $('#portfolioValue').removeClass('portfolio-value-partial');
    if (!date) {
      $('#portfolioValue').text('—');
      $('#portfolioValueNote').text('');
      return;
    }
    const holdings = records;
    if (pricesLoading && holdings.length) {
      $('#portfolioValue').text('Loading...');
      $('#portfolioValueNote').text('Waiting for current prices.');
      return;
    }
    let value = 0;
    let missing = 0;
    holdings.forEach(function (record) {
      const ticker = String(record.ticker || '').trim();
      const price = currentPrices.get(ticker);
      const quantity = record.quantity;
      if (!currentPrices.has(ticker) || price == null || price === '' || quantity == null || quantity === '' ||
          !Number.isFinite(Number(price)) || !Number.isFinite(Number(quantity))) {
        missing++;
        return;
      }
      value += Number(quantity) * Number(price);
    });
    $('#portfolioValue').toggleClass('portfolio-value-partial', missing > 0).text(value.toFixed(2));
    $('#portfolioValueNote').text(missing
      ? 'Partial value: excluded ' + missing + ' holding(s) with missing price or quantity.'
      : 'Sum of quantity × current price for all displayed holdings on ' + date + '.');
  }
  function renderBalances() {
    const date = rebalanceDates[rebalanceIndex];
    const balances = balanceRecords.map(function (record, index) {
      return { record: record, key: record.id == null ? 'row-' + index : String(record.id), index: index };
    }).sort(function (a, b) {
      return String(a.record.rebalanceDate || '').localeCompare(String(b.record.rebalanceDate || '')) || a.index - b.index;
    });
    if (!balances.some(function (entry) { return entry.key === selectedBalanceKey && entry.record.rebalanceDate === date; })) {
      const current = balances.find(function (entry) { return entry.record.rebalanceDate === date; });
      selectedBalanceKey = current ? current.key : null;
    }
    const $rows = $('#balanceRows').empty();
    if (!balances.length) emptyRow('#balanceRows', balanceColumns.length, selectedRunner ? 'No balance records for this runner.' : 'Select a runner to load balances.');
    balances.forEach(function (entry) {
      const record = entry.record;
      const selected = entry.key === selectedBalanceKey;
      const index = rebalanceDates.indexOf(record.rebalanceDate);
      function selectBalance() {
        if (index < 0) return;
        selectedBalanceKey = entry.key;
        rebalanceIndex = index;
        renderPortfolio();
        activateStrategyTab('portfolio');
        $('#strategyPortfolioTab').trigger('focus');
      }
      const $row = $('<tr>').toggleClass('balance-selected', selected)
        .attr('id', 'balanceRow-' + entry.index).attr('aria-current', selected ? 'true' : 'false')
        .attr('tabindex', index < 0 ? -1 : 0)
        .attr('aria-label', 'Show portfolio for rebalance date ' + (record.rebalanceDate || 'unavailable'));
      appendCells($row, record, balanceColumns);
      $row.on('click', selectBalance).on('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectBalance();
        }
      });
      $rows.append($row);
    });
  }
  function resetTrades() {
    tradeVersion++;
    if (tradeRequest) tradeRequest.abort();
    tradeRequest = null;
    tradesLoaded = false;
    $('#tradeCount').text('');
    $('#strategyTradesTabPanel').attr('aria-busy', 'false');
    $('#refreshTradesBtn').prop('disabled', !selectedRunner);
    emptyRow('#tradeRows', tradeColumns.length, selectedRunner ? 'Open Strategy Trades to load trades.' : 'Select a runner to load trades.');
  }
  function loadTrades() {
    if (!selectedRunner) return;
    const version = ++tradeVersion;
    if (tradeRequest) tradeRequest.abort();
    $('#tradeCount').text('');
    $('#refreshTradesBtn').prop('disabled', true);
    $('#strategyTradesTabPanel').attr('aria-busy', 'true');
    emptyRow('#tradeRows', tradeColumns.length, 'Loading trades...');
    tradeRequest = getRecords('strategyTrades', { strategyRunnerId: selectedRunner.id })
      .done(function (response) {
        if (version !== tradeVersion) return;
        try {
          const trades = NHD.responseArray(response).slice().sort(function (a, b) {
            return String(a.date || '').localeCompare(String(b.date || '')) || Number(a.id || 0) - Number(b.id || 0);
          });
          const $rows = $('#tradeRows').empty();
          $('#tradeCount').text(trades.length + ' trade(s)');
          if (!trades.length) emptyRow('#tradeRows', tradeColumns.length, 'No trades found for this runner.');
          trades.forEach(function (record) {
            const $row = $('<tr>'); appendCells($row, Object.assign({}, record, { type: record.type ?? record.tradeType }), tradeColumns); $rows.append($row);
          });
          tradesLoaded = true;
        } catch (error) {
          emptyRow('#tradeRows', tradeColumns.length, 'Could not read trades. Use Refresh trades to retry.');
          showStatus(error.message, 'error');
        }
      }).fail(function (xhr, status) {
        if (status === 'abort' || version !== tradeVersion) return;
        emptyRow('#tradeRows', tradeColumns.length, 'Could not load trades. Use Refresh trades to retry.');
        showStatus(errorMessage(xhr), 'error');
      }).always(function () {
        if (version !== tradeVersion) return;
        tradeRequest = null;
        $('#strategyTradesTabPanel').attr('aria-busy', 'false');
        $('#refreshTradesBtn').prop('disabled', false);
      });
  }
  function activateStrategyTab(tab) {
    activeStrategyTab = tab;
    [['balances', 'strategyBalances'], ['portfolio', 'strategyPortfolio'], ['trades', 'strategyTrades']].forEach(function (entry) {
      const selected = entry[0] === tab;
      $('#' + entry[1] + 'Tab').attr('aria-selected', String(selected)).attr('tabindex', selected ? 0 : -1);
      $('#' + entry[1] + 'TabPanel').prop('hidden', !selected);
    });
    if (tab === 'trades' && selectedRunner && !tradesLoaded && !tradeRequest) loadTrades();
  }
  function renderPortfolio() {
    renderBalances();
    const date = rebalanceDates[rebalanceIndex];
    if (!selectedRunner) { emptyRow('#portfolioRows', 1, 'No runner selected.'); return; }
    const records = date ? portfolioRecords.filter(function (record) {
      const rowDate = rebalanceDate(record);
      return rowDate === date;
    }).sort(function (a, b) {
      const order = rebalanceDate(a).localeCompare(rebalanceDate(b));
      return (portfolioSortAscending ? order : -order) || String(a.ticker || '').localeCompare(String(b.ticker || ''));
    }) : [];
    loadCurrentPrices(records, date);
    updatePortfolioValue(records, date);
    if (!visiblePortfolioColumns().length) { emptyRow('#portfolioRows', 1, 'Select at least one column to display portfolio rows.'); return; }
    const $rows = $('#portfolioRows').empty();
    if (!records.length) emptyRow('#portfolioRows', portfolioColumns.length, date ? 'No portfolio rows found for this rebalance date.' : 'No dated portfolio rows found for this runner.');
    records.forEach(function (record) {
      const $row = $('<tr>');
      const ticker = String(record.ticker || '').trim();
      appendCells($row, Object.assign({}, record, {
        rebalanceDate: rebalanceDate(record),
        currentPrice: currentPrices.has(ticker) ? currentPrices.get(ticker) : pricesLoading ? 'Loading...' : null
      }), portfolioColumns);
      $rows.append($row);
    });
  }
  function clearSelection() {
    selectionVersion++;
    if (portfolioRequest) portfolioRequest.abort();
    if (balanceRequest) balanceRequest.abort();
    portfolioRequest = null;
    balanceRequest = null;
    selectedRunner = null;
    resetTrades();
    resetPortfolioView();
    $('#portfolioPanel').attr('aria-busy', 'false');
    $('#selectedRunner').text('Select a runner from the table above.');
    $('#refreshPortfolioBtn').prop('disabled', true);
    emptyRow('#portfolioRows', portfolioColumns.length, 'No runner selected.');
  }
  function selectRunner(runner) {
    selectedRunner = runner;
    resetPortfolioView();
    renderRunners();
    $('#selectedRunner').text(runner.name + ' — Runner ID: ' + runner.id + ' — Username: ' + (runner.username || '—'));
    loadPortfolio();
  }
  async function loadPortfolio() {
    if (!selectedRunner) return;
    const version = ++selectionVersion;
    if (portfolioRequest) portfolioRequest.abort();
    if (balanceRequest) balanceRequest.abort();
    resetPortfolioView();
    resetTrades();
    if (activeStrategyTab === 'trades') loadTrades();
    $('#refreshPortfolioBtn').prop('disabled', true);
    $('#portfolioPanel').attr('aria-busy', 'true');
    emptyRow('#balanceRows', balanceColumns.length, 'Loading balances...');
    emptyRow('#portfolioRows', portfolioColumns.length, 'Loading portfolio...');
    const filter = { strategyRunnerId: selectedRunner.id };
    balanceRequest = getRecords('strategyPortfolioBalance', filter);
    portfolioRequest = getRecords('strategyPortfolio', filter);
    try {
      const responses = await Promise.all([balanceRequest, portfolioRequest]);
      if (version !== selectionVersion) return;
      balanceRecords = NHD.responseArray(responses[0]);
      portfolioRecords = NHD.responseArray(responses[1]);
      rebalanceDates = Array.from(new Set(balanceRecords.map(function (record) { return record.rebalanceDate; }).filter(function (date) {
        return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
      }))).sort();
      rebalanceIndex = rebalanceDates.length - 1;
      renderPortfolio();
      if (!rebalanceDates.length) emptyRow('#portfolioRows', portfolioColumns.length, 'No rebalance dates available from Strategy Portfolio Balance for this runner.');
      showStatus('Portfolio and balances loaded for "' + selectedRunner.name + '".', 'success');
    } catch (error) {
      if (version !== selectionVersion) return;
      if (portfolioRequest) portfolioRequest.abort();
      if (balanceRequest) balanceRequest.abort();
      resetPortfolioView();
      emptyRow('#balanceRows', balanceColumns.length, 'Could not load balances. Use Refresh portfolio to retry.');
      emptyRow('#portfolioRows', portfolioColumns.length, 'Could not load portfolio. Use Refresh portfolio to retry.');
      showStatus(error instanceof Error ? error.message : errorMessage(error), 'error');
    } finally {
      if (version === selectionVersion) {
        portfolioRequest = null;
        balanceRequest = null;
        $('#portfolioPanel').attr('aria-busy', 'false');
        $('#refreshPortfolioBtn').prop('disabled', false);
      }
    }
  }
  function loadRunners() {
    const previousRunnerId = selectedRunner && selectedRunner.id;
    clearSelection();
    runners = [];
    $('#runnerCount').text('');
    $('#status').hide();
    $('#refreshRunnersBtn').prop('disabled', true);
    emptyRow('#runnerRows', runnerColumns.length + 1, 'Loading Strategy Runners...');
    getRecords('strategyRunner').done(function (response) {
      try {
        runners = NHD.responseArray(response);
        renderRunners();
        if (runners.length) {
          const runner = runners.find(function (item) { return String(item.id) === String(previousRunnerId); }) || runners[0];
          selectRunner(runner);
        }
      }
      catch (error) { emptyRow('#runnerRows', runnerColumns.length + 1, 'Could not read the runner response.'); showStatus(error.message, 'error'); }
    }).fail(function (xhr) {
      emptyRow('#runnerRows', runnerColumns.length + 1, 'Could not load runners. Use Refresh list to retry.');
      showStatus(errorMessage(xhr), 'error');
    }).always(function () { $('#refreshRunnersBtn').prop('disabled', false); });
  }
  function renderTickerLists(selectedName) {
    const $select = $('#edit_tickerListName').empty();
    $('<option>').val('').text('-- Select ticker list --').appendTo($select);
    tickerListNames.forEach(function (name) { $('<option>').val(name).text(name).appendTo($select); });
    if (selectedName && !tickerListNames.includes(selectedName)) {
      $('<option>').val(selectedName).text(selectedName + ' (current)').appendTo($select);
    }
    $select.val(selectedName || '');
  }
  function loadTickerLists() {
    $('#tickerListStatus').text('Loading ticker lists...');
    getRecords('tickerList').done(function (response) {
      try {
        tickerListNames = Array.from(new Set(NHD.responseArray(response).map(function (list) {
          return list.name || list.tickerListName;
        }).filter(Boolean)));
        renderTickerLists($('#edit_tickerListName').val());
        $('#tickerListStatus').text(tickerListNames.length ? '' : 'No ticker lists available.');
      } catch (error) {
        $('#tickerListStatus').text('Could not read ticker lists. Reload the page to retry.');
      }
    }).fail(function () {
      renderTickerLists($('#edit_tickerListName').val());
      $('#tickerListStatus').text('Could not load ticker lists from the processor. Reload the page to retry.');
    });
  }
  function showNewRunnerForm(visible) {
    $('#runnerEditorPanel').prop('hidden', !visible);
    $('#newRunnerBtn').attr('aria-expanded', String(visible));
    if (visible) {
      $('#runnerFormFields').prop('disabled', false);
      $('#edit_username').trigger('focus');
    }
  }

  function resetForm() {
    editingVersion++;
    editingBalance = 0;
    $('#editRunnerId').val('');
    $('#edit_rebalanceValue').attr('max', 31);
    formFields.forEach(function (field) { $('#edit_' + field).val(''); });
    renderTickerLists('');
    $('#runnerFormTitle').text('New Strategy Runner');
    $('#saveRunnerBtn').text('Create Strategy Runner');
  }
  function formPayload() {
    const payload = { balance: editingBalance };
    formFields.forEach(function (field) {
      const value = $('#edit_' + field).val().trim();
      payload[field] = value === '' ? null : ['rebalanceValue', 'noOfStocks'].includes(field) ? Number(value) : value;
    });
    const id = $('#editRunnerId').val();
    if (id) payload.id = Number(id);
    return payload;
  }
  function validateSchedule(runner, required) {
    if (!runner.rebalancePeriod && runner.rebalanceValue == null && !required) return;
    const maximum = runner.rebalancePeriod === 'MONTHLY' ? 31 : runner.rebalancePeriod === 'WEEKLY' ? 7 : 0;
    if (!maximum || !Number.isInteger(runner.rebalanceValue) || runner.rebalanceValue < 1 || runner.rebalanceValue > maximum) {
      throw new Error('Choose Monthly with value 1–31 or Weekly with value 1–7.');
    }
  }
  function editRunner(id) {
    if (saving || runningRunnerId !== null) return;
    const version = ++editingVersion;
    $('#newRunnerBtn').attr('aria-expanded', 'false');
    $('#runnerEditorPanel').prop('hidden', false);
    $('#runnerFormFields').prop('disabled', true);
    $.ajax({ url: NHD.apiUrl('strategyRunner') + '/' + encodeURIComponent(id), method: 'GET', dataType: 'json', xhrFields: { withCredentials: NHD_CONFIG.withCredentials } })
      .done(function (runner) {
        if (version !== editingVersion) return;
        if (!runner || runner.id == null) return showStatus('The API did not return a saved Strategy Runner.', 'error');
        editingBalance = runner.balance ?? 0;
        $('#editRunnerId').val(runner.id);
        $('#edit_rebalanceValue').attr('max', runner.rebalancePeriod === 'WEEKLY' ? 7 : 31);
        renderTickerLists(runner.tickerListName || '');
        formFields.forEach(function (field) { $('#edit_' + field).val(runner[field] ?? ''); });
        $('#runnerFormTitle').text('Edit Strategy Runner — ' + runner.name);
        $('#saveRunnerBtn').text('Update Strategy Runner');
        $('#edit_name').trigger('focus');
        showStatus('Loaded "' + runner.name + '" for editing.', 'info');
      }).fail(function (xhr) { if (version === editingVersion) showStatus(errorMessage(xhr), 'error'); })
      .always(function () { if (version === editingVersion) $('#runnerFormFields').prop('disabled', false); });
  }
  function saveRunner(event) {
    event.preventDefault();
    if (saving || runningRunnerId !== null || !$('#runnerForm')[0].reportValidity()) return;
    const payload = formPayload();
    if (!payload.username || !payload.name) return showStatus('Username and name are required.', 'error');
    try { validateSchedule(payload, false); } catch (error) { return showStatus(error.message, 'error'); }
    const updating = payload.id != null;
    saving = true;
    $('#runnerFormFields').prop('disabled', true);
    $('#newRunnerBtn').prop('disabled', true);
    renderRunners();
    $.ajax({ url: NHD.apiUrl('strategyRunner') + (updating ? '/' + encodeURIComponent(payload.id) : ''),
      method: updating ? 'PUT' : 'POST', contentType: 'application/json; charset=utf-8', dataType: 'json',
      data: JSON.stringify(payload), xhrFields: { withCredentials: NHD_CONFIG.withCredentials }
    }).done(function (runner) {
      editingBalance = runner.balance ?? editingBalance;
      showNewRunnerForm(false);
      $('#editRunnerId').val(runner.id);
      $('#runnerFormTitle').text('Edit Strategy Runner — ' + runner.name);
      $('#saveRunnerBtn').text('Update Strategy Runner');
      loadRunners();
      showStatus('Strategy Runner ' + (updating ? 'updated' : 'created') + ' successfully.', 'success');
    }).fail(function (xhr) { showStatus(errorMessage(xhr), 'error'); })
      .always(function () { saving = false; $('#runnerFormFields').prop('disabled', false); $('#newRunnerBtn').prop('disabled', false); renderRunners(); });
  }
  async function runRunner(id) {
    if (runningRunnerId !== null || saving) return;
    runningRunnerId = id;
    $('#runnerFormFields, #newRunnerBtn').prop('disabled', true);
    renderRunners();
    let executionStarted = false;
    try {
      const runner = await $.ajax({ url: NHD.apiUrl('strategyRunner') + '/' + encodeURIComponent(id), method: 'GET', dataType: 'json', xhrFields: { withCredentials: NHD_CONFIG.withCredentials } });
      if (!runner || runner.id == null || !runner.ruleName || !runner.ruleName.trim()) throw new Error('Save a valid rule name before running this strategy.');
      validateSchedule(runner, true);
      const payload = {};
      ['id', 'balance'].concat(formFields).forEach(function (field) { payload[field] = runner[field] ?? (field === 'balance' ? 0 : null); });
      showStatus('Running Strategy Runner "' + runner.name + '"...', 'info');
      executionStarted = true;
      await $.ajax({ url: NHD.apiUrl('runStrategyRunner'), method: 'POST', dataType: 'text',
        contentType: 'application/json; charset=utf-8', data: JSON.stringify(payload),
        xhrFields: { withCredentials: NHD_CONFIG.withCredentials } });
      if (selectedRunner && String(selectedRunner.id) === String(id)) loadPortfolio();
      showStatus('Strategy Runner "' + runner.name + '" completed successfully.', 'success');
    } catch (error) {
      showStatus(error instanceof Error ? error.message : errorMessage(error, executionStarted), 'error');
    } finally {
      runningRunnerId = null;
      $('#runnerFormFields, #newRunnerBtn').prop('disabled', false);
      renderRunners();
    }
  }
  $('#strategyBalancesTab').on('click', function () { activateStrategyTab('balances'); });
  $('#strategyPortfolioTab').on('click', function () { activateStrategyTab('portfolio'); });
  $('#strategyTradesTab').on('click', function () { activateStrategyTab('trades'); });
  $('#strategyBalancesTab, #strategyPortfolioTab, #strategyTradesTab').on('keydown', function (event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = ['balances', 'portfolio', 'trades'];
    const index = tabs.indexOf(activeStrategyTab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + (event.key === 'ArrowLeft' ? 2 : 1)) % 3;
    activateStrategyTab(tabs[next]);
    $('#' + ['strategyBalancesTab', 'strategyPortfolioTab', 'strategyTradesTab'][next]).trigger('focus');
  });
  $('#refreshTradesBtn').on('click', loadTrades);
  renderHeaders('#balanceHeader', balanceColumns, false);
  renderHeaders('#tradeHeader', tradeColumns, false);
  renderTickerLists('');
  loadTickerLists();
  $('#runnerForm').on('submit', saveRunner);
  $('#newRunnerBtn').on('click', function () {
    if (saving || runningRunnerId !== null) return;
    const editing = $('#editRunnerId').val() || $('#runnerFormFields').prop('disabled');
    if (editing) resetForm();
    showNewRunnerForm(Boolean(editing) || $('#runnerEditorPanel').prop('hidden'));
  });
  $('#clearRunnerBtn').on('click', function () {
    if (saving || runningRunnerId !== null) return;
    resetForm();
    showNewRunnerForm(true);
  });
  $('#edit_rebalancePeriod').on('change', function () { $('#edit_rebalanceValue').attr('max', $(this).val() === 'WEEKLY' ? 7 : 31); });
  $('#togglePortfolioColumnsBtn').on('click', function () {
    const expanded = $(this).attr('aria-expanded') === 'true';
    $('#portfolioColumnSettings').prop('hidden', expanded);
    $(this).attr('aria-expanded', String(!expanded)).text('Columns');
  });
  $('#allPortfolioColumnsBtn').on('click', function () {
    hiddenPortfolioColumns.clear(); initializePortfolioColumns(); updatePortfolioColumns();
  });
  $('#defaultPortfolioColumnsBtn').on('click', function () {
    hiddenPortfolioColumns.clear();
    ['id', 'strategyRunnerId'].forEach(function (field) { hiddenPortfolioColumns.add(field); });
    initializePortfolioColumns(); updatePortfolioColumns();
  });
  initializePortfolioColumns();
  renderHeaders('#runnerHeader', runnerColumns, true);
  renderHeaders('#portfolioHeader', portfolioColumns, false);
  $('#runnerSearch').on('input', renderRunners);
  $('#refreshRunnersBtn').on('click', loadRunners);
  $('#refreshPortfolioBtn').on('click', loadPortfolio);
  loadRunners();
});
