$(function () {
  const defaultThen = `stockprice.ticker = bsp.ticker;\nstockprice.priceDate = java.time.LocalDate.parse(bsp.priceDate, df);\nstockprice.series = bsp.series;\nstockprice.ltp = bsp.ltp;\nstockprice.vwap = bsp.vwap;\nstockprice.high52 = bsp.high52;\nstockprice.low52 = bsp.low52;\nstockprice.ltp = bsp.tradeClosePrice;\nstockprice.open = bsp.tradeOpenPrice;\nstockprice.prevClose = bsp.tradePrevClosePrice;\nstockprice.high = bsp.tradeHighPrice;\nstockprice.low = bsp.tradeLowPrice;\nstockprice.value = bsp.tradeValue;\nstockprice.noOfTrades = bsp.noOfTrades;\n`;

  function showStatus(message, kind) {
    $('#status').removeClass('success error info').addClass(kind || 'info').text(message).show();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function baseUrl() { return NHD.apiUrl('rule'); }
  function addItem(item) {
    const $node = $($('#itemTemplate').html());
    if (item) {
      $node.find('.item-id').val(item.id ?? '');
      $node.find('.item-rule-id').val(item.rule_id ?? item.ruleId ?? $('#ruleId').val() ?? '');
      $node.find('.item-condition').val(item.condition ?? '');
      $node.find('.item-then').val(item.thenValue ?? item.then_value ?? '');
      $node.find('.item-else').val(item.elseValue ?? item.else_value ?? 'null');
    } else {
      $node.find('.item-condition').val('1 == 1');
      $node.find('.item-then').val(defaultThen);
      $node.find('.item-else').val('null');
    }
    $('#ruleItems').append($node);
    syncValuePreviews($node);
    renumberItems();
  }
  function syncValuePreviews($node) {
    const thenValue = $node.find('.item-then').val() || '';
    const elseValue = $node.find('.item-else').val() || '';
    $node.find('.item-then-preview').val(previewText(thenValue)).attr('title', thenValue || 'Click to edit then value');
    $node.find('.item-else-preview').val(previewText(elseValue)).attr('title', elseValue || 'Click to edit else value');
  }
  function previewText(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }
  function renumberItems() {
    $('#ruleItems .rule-item').each(function (i) { $(this).find('.item-number').text('Rule item ' + (i + 1)); });
  }
  function resetForm() {
    $('#ruleId').val('');
    $('#ruleName, #ruleType, #ruleDescription, #ruleAlgoType, #ruleSourceTables, #ruleDestinationTable').val('');
    $('#ruleItems').empty(); addItem(); $('#previewWrap').hide();
  }
  function buildPayload() {
    const id = $('#ruleId').val();
    const payload = {
      name: $('#ruleName').val().trim(),
      type: $('#ruleType').val().trim(),
      description: $('#ruleDescription').val().trim(),
      algoType: $('#ruleAlgoType').val().trim(),
      sourceTables: $('#ruleSourceTables').val().trim(),
      destinationTable: $('#ruleDestinationTable').val().trim(),
      ruleItems: []
    };
    if (id) payload.id = Number(id);
    $('#ruleItems .rule-item').each(function () {
      const $item = $(this);
      const item = {
        condition: $item.find('.item-condition').val(),
        thenValue: $item.find('.item-then').val(),
        elseValue: $item.find('.item-else').val()
      };
      const itemId = $item.find('.item-id').val();
      const itemRuleId = $item.find('.item-rule-id').val() || id;
      if (itemId !== '') item.id = Number(itemId);
      if (itemRuleId !== '' && itemRuleId != null) item.rule_id = Number(itemRuleId);
      payload.ruleItems.push(item);
    });
    return payload;
  }
  function parseRule(response) {
    let rule = response;
    if (response && response.rule) rule = response.rule;
    if (response && response.data && !response.name) rule = response.data.rule || response.data;
    if (Array.isArray(rule)) rule = rule[0];
    return rule;
  }
  function populateRule(response) {
    const rule = parseRule(response);
    if (!rule || typeof rule !== 'object') throw new Error('The API response did not contain a rule object.');
    $('#ruleId').val(rule.id ?? '');
    $('#ruleName').val(rule.name ?? ''); $('#ruleType').val(rule.type ?? ''); $('#ruleDescription').val(rule.description ?? ''); $('#ruleAlgoType').val(rule.algoType ?? ''); $('#ruleSourceTables').val(rule.sourceTables ?? ''); $('#ruleDestinationTable').val(rule.destinationTable ?? '');
    $('#ruleItems').empty();
    const items = rule.ruleItems || rule.rule_items || rule.items || [];
    if (Array.isArray(items) && items.length) items.forEach(addItem); else addItem({ condition: '', thenValue: '', elseValue: 'null' });
    $('#previewWrap').hide();
  }
  function ajaxError(xhr, fallback) {
    let detail = xhr.responseText || xhr.statusText || fallback;
    try { const parsed = JSON.parse(xhr.responseText); detail = parsed.message || parsed.error || xhr.responseText; } catch (_) {}
    showStatus('Request failed (' + xhr.status + '): ' + detail, 'error');
  }

  let activeValueTarget = null;
  $('#addItemBtn').on('click', () => addItem({ condition: '', thenValue: '', elseValue: 'null' }));
  $('#ruleItems').on('click', '.item-condition, .item-then-preview, .item-else-preview', function () {
    const $item = $(this).closest('.rule-item');
    const fieldClass = $(this).hasClass('item-condition') ? '.item-condition' : ($(this).hasClass('item-then-preview') ? '.item-then' : '.item-else');
    activeValueTarget = $item.find(fieldClass);
    const fieldName = fieldClass === '.item-condition' ? 'Condition' : (fieldClass === '.item-then' ? 'Then value' : 'Else value');
    $('#editorTitle').text('Edit ' + fieldName + ' — ' + $item.find('.item-number').text());
    $('#editorText').val(activeValueTarget.val());
    $('#editorText').toggleClass('single-line-editor', fieldClass === '.item-condition');
    $('#valueEditor').fadeIn(120);
    setTimeout(() => $('#editorText').trigger('focus'), 130);
  });
  // Double-click the condition to use the same pop-up editor; all three fields can be edited there.
  function closeValueEditor() { $('#valueEditor').fadeOut(100); activeValueTarget = null; }
  $('#applyEditorBtn').on('click', function () {
    if (activeValueTarget) {
      const $item = activeValueTarget.closest('.rule-item');
      activeValueTarget.val($('#editorText').val());
      syncValuePreviews($item);
    }
    closeValueEditor();
  });
  $('#closeEditorBtn, #cancelEditorBtn').on('click', closeValueEditor);
  $('#valueEditor').on('click', function (e) { if (e.target === this) closeValueEditor(); });
  $(document).on('keydown', function (e) { if (e.key === 'Escape' && $('#valueEditor').is(':visible')) closeValueEditor(); });
  $('#ruleItems').on('click', '.remove-item', function () {
    $(this).closest('.rule-item').remove(); renumberItems();
    if (!$('#ruleItems .rule-item').length) addItem({ condition: '', thenValue: '', elseValue: 'null' });
  });
  $('#newBtn').on('click', function () { resetForm(); showStatus('Ready to create a new rule.', 'info'); });
  $('#previewBtn').on('click', function () { $('#jsonPreview').val(JSON.stringify(buildPayload(), null, 2)); $('#previewWrap').show(); });
  $('#copyBtn').on('click', function () {
    const text = $('#jsonPreview').val();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => showStatus('JSON copied.', 'success')).catch(() => showStatus('Could not copy automatically; select and copy the JSON manually.', 'error'));
    else { $('#jsonPreview').trigger('focus').trigger('select'); showStatus('Select the JSON and copy it manually.', 'info'); }
  });
  $('#saveBtn').on('click', function () {
    const payload = buildPayload();
    if (!payload.name || !payload.type) return showStatus('Name and type are required.', 'error');
    if (!payload.ruleItems.length) return showStatus('Add at least one rule item.', 'error');
    const existingId = $('#ruleId').val();
    const method = existingId ? 'PUT' : 'POST';
    const url = baseUrl();
    $('#saveBtn').prop('disabled', true);
    $.ajax({
      url: url, method: method, contentType: 'application/json; charset=utf-8',
      data: JSON.stringify(payload), xhrFields: { withCredentials: NHD_CONFIG.withCredentials }
    }).done(function (response) {
      const saved = response && (response.rule || response.data || response);
      if (saved && saved.id != null) { $('#ruleId').val(saved.id); }
      showStatus('Rule saved successfully.', 'success');
      loadRules();
    }).fail(function (xhr) { ajaxError(xhr, 'Could not save rule.'); })
      .always(function () { $('#saveBtn').prop('disabled', false); });
  });
  let rules = null;
  let sortKey = null;
  let ascending = true;
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const $sortButtons = $('[data-rule-sort]');
  $sortButtons.on('click', function () {
    const key = this.dataset.ruleSort;
    ascending = key !== sortKey || !ascending;
    sortKey = key;
    $sortButtons.each(function () {
      const active = this.dataset.ruleSort === sortKey;
      const label = this.dataset.ruleSort === 'name' ? 'Name' : 'Type';
      const $header = $(this).parent().removeAttr('aria-sort');
      if (active) $header.attr('aria-sort', ascending ? 'ascending' : 'descending');
      $(this).text(label + (active ? (ascending ? ' ↑' : ' ↓') : ' ↕'))
        .attr('aria-label', 'Sort ' + label + (active && ascending ? ' descending' : ' ascending'));
    });
    renderRules();
  });

  function renderRules() {
    if (!rules) return;
    const query = $('#ruleSearch').val().trim().toLowerCase();
    const visible = rules.filter(rule => [rule.name, rule.type, rule.description]
      .some(value => String(value ?? '').toLowerCase().includes(query)));
    if (sortKey) {
      visible.sort((a, b) => (ascending ? 1 : -1) * collator.compare(a[sortKey] ?? '', b[sortKey] ?? ''));
    }
    const $rows = $('#ruleRows').empty();
    $('#ruleCount').text(visible.length + ' of ' + rules.length + ' rules');
    if (!visible.length) $rows.append('<tr><td colspan="4" class="empty">No rules found.</td></tr>');
    visible.forEach(function (rule) {
      const $row = $('<tr>');
      [rule.name, rule.type, rule.description].forEach(function (value) { $('<td>').text(value ?? '').appendTo($row); });
      $('<td>').append($('<button type="button">').text('Edit').on('click', function () {
        populateRule(rule);
        showStatus('Rule loaded. Review your changes before saving.', 'success');
      })).appendTo($row);
      $rows.append($row);
    });
  }

  function loadRules() {
    rules = null;
    $('#ruleCount').text('');
    $('#ruleRows').html('<tr><td colspan="4" class="empty">Loading rules...</td></tr>');
    $('#refreshRulesBtn').prop('disabled', true);
    $.ajax({ url: baseUrl(), method: 'GET', dataType: 'json', xhrFields: { withCredentials: NHD_CONFIG.withCredentials } })
      .done(function (response) {
        try { rules = NHD.responseArray(response); }
        catch (error) {
          $('#ruleRows').html('<tr><td colspan="4" class="empty">Unexpected rule list response.</td></tr>');
          showStatus(error.message, 'error');
          return;
        }
        renderRules();
      }).fail(function (xhr) {
        $('#ruleRows').html('<tr><td colspan="4" class="empty">Could not load rules. Use Refresh list to retry.</td></tr>');
        ajaxError(xhr, 'Could not load rules.');
      }).always(function () { $('#refreshRulesBtn').prop('disabled', false); });
  }
  $('#refreshRulesBtn').on('click', loadRules);
  $('#ruleSearch').on('input', renderRules);
  resetForm();
  loadRules();
});
