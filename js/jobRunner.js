$(function () {
  let nameOrder = 0;
  const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  let tickerLists = [];
  let jobStatus;
  let submittingJob;
  let statusRequest;
  const $jobStatus = $('<p role="status" aria-live="polite">').insertAfter('#status').hide();

  function showStatus(message, kind) {
    $('#status').removeClass('success error info').addClass(kind || 'info').text(message).show();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function jobRunnerUrl() { return NHD.apiUrl('jobRunner'); }
  function tickerListUrl() { return NHD.apiUrl('tickerList'); }
  function xhrOptions() {
    return { xhrFields: { withCredentials: NHD_CONFIG.withCredentials } };
  }
  function responseArray(response) {
    if (Array.isArray(response)) return response;
    if (response && Array.isArray(response.content)) return response.content;
    if (response && Array.isArray(response.data)) return response.data;
    return [];
  }
  function getTickerName(jr) {
    return jr.tickerListName || (jr.tickerList && jr.tickerList.name) || '';
  }
  function ajaxError(xhr, fallback) {
    let detail = xhr.responseText || xhr.statusText || fallback;
    try {
      const parsed = JSON.parse(xhr.responseText);
      detail = parsed.message || parsed.error || xhr.responseText;
    } catch (_) {}
    showStatus('Request failed (' + xhr.status + '): ' + detail, 'error');
  }

  function loadTickerLists(selectedName) {
    return $.ajax($.extend({
      url: tickerListUrl(), method: 'GET', dataType: 'json'
    }, xhrOptions())).done(function (response) {
      tickerLists = Array.from(new Set(responseArray(response).map(function (tickerList) {
        return tickerList.name || tickerList.tickerListName;
      }).filter(Boolean)));
      const $select = $('#tickerListName').empty();
      $('<option>').val('').text('-- Select ticker list --').appendTo($select);
      tickerLists.forEach(function (listName) {
        $('<option>').val(listName).text(listName).appendTo($select);
      });
      if (selectedName && !$select.find('option').filter(function () {
        return this.value === selectedName;
      }).length) {
        $('<option>').val(selectedName).text(selectedName + ' (current)').appendTo($select);
      }
      $select.val(selectedName || '');
    }).fail(function (xhr) {
      $('#tickerListName').html('<option value="">Could not load ticker lists</option>');
      ajaxError(xhr, 'Could not load ticker lists.');
    });
  }

  function filterJobs() {
    const query = $('#jobSearch').val().trim().toLowerCase();
    const $rows = $('#jobRunnerRows tr[data-search]');
    if (!$rows.length) return;
    let count = 0;
    $rows.each(function () {
      this.hidden = !this.dataset.search.includes(query);
      if (!this.hidden) count++;
    });
    $('#noJobMatches').prop('hidden', count > 0);
    $('#listCount').text(count + ' of ' + $rows.length + ' JobRunners');
  }

  function sortJobs() {
    if (!nameOrder) return;
    const $body = $('#jobRunnerRows');
    const rows = $body.children('tr[data-search]').get();
    rows.sort((a, b) => nameOrder * nameCollator.compare(a.cells[0].textContent, b.cells[0].textContent));
    $body.append(rows);
  }

  function renderJobRunners(jobRunners) {
    const $tbody = $('#jobRunnerRows').empty();
    $('#listCount').text(jobRunners.length + ' JobRunner(s)');
    if (!jobRunners.length) {
      $tbody.append('<tr><td colspan="6" class="empty">No JobRunners found.</td></tr>');
      return;
    }
    jobRunners.forEach(function (jr) {
      const $tr = $('<tr>').attr('data-search',
        [jr.name, getTickerName(jr), jr.description].join(' ').toLowerCase());
      $('<td>').text(jr.name || '').appendTo($tr);
      $('<td>').text(getTickerName(jr)).appendTo($tr);
      $('<td>').text(jr.description || '').appendTo($tr);
      const $fromDate = $('<input type="date">').addClass('run-date').attr('aria-label', 'From date for ' + jr.name);
      const $tickers = $('<input type="text">').addClass('run-tickers').attr('aria-label', 'Tickers for ' + jr.name).attr('placeholder', 'e.g. TCS,INFY');
      $('<td>').append($fromDate).appendTo($tr);
      $('<td>').append($tickers).appendTo($tr);
      const $actions = $('<td>').addClass('actions');
      $('<button type="button">').addClass('primary run-job').attr('data-job-name', jr.name || '').text('Run')
        .on('click', function () { runJobRunner(jr, $fromDate, $tickers); }).appendTo($actions);
      $('<button type="button">').text('Edit').on('click', function () { loadJobRunnerById(jr.id); }).appendTo($actions);
      $('<button type="button">').addClass('danger').text('Delete').on('click', function () { deleteJobRunner(jr); }).appendTo($actions);
      $tr.append($actions);
      $tbody.append($tr);
    });
    $tbody.append('<tr id="noJobMatches" hidden><td colspan="6" class="empty">No matching JobRunners.</td></tr>');
    sortJobs();
    filterJobs();
  }

  function updateRunButtons() {
    const activeName = jobStatus && jobStatus.running ? jobStatus.jobName : submittingJob;
    $('.run-job').each(function () {
      const $button = $(this);
      $button.prop('disabled', Boolean(activeName))
        .text(activeName && $button.attr('data-job-name') === activeName ? 'Running...' : 'Run');
    });
  }

  function loadJobStatus() {
    if (statusRequest || submittingJob) return;
    statusRequest = $.ajax($.extend({
      url: NHD.apiUrl('runJobRunner') + '/status', method: 'GET', dataType: 'json', cache: false
    }, xhrOptions()))
      .done(function (status) {
        jobStatus = status;
        const name = 'JobRunner "' + status.jobName + '"';
        const message = {
          RUNNING: name + ' is running.',
          SUCCEEDED: name + ' completed successfully.',
          FAILED: name + ' failed. See the processor logs for details.'
        }[status.state];
        if ($jobStatus.text() !== (message || '')) $jobStatus.text(message || '');
        $jobStatus.toggle(Boolean(message));
        updateRunButtons();
      })
      .fail(function () {
        if (!submittingJob) $jobStatus.text('Could not check JobRunner status. Retrying…').show();
      })
      .always(function () { statusRequest = null; });
  }

  function runJobRunner(jr, $fromDate, $tickers) {
    if (submittingJob || (jobStatus && jobStatus.running)) return;
    if (!jr.name) return showStatus('This JobRunner has no name and cannot be run.', 'error');
    if (!$fromDate[0].reportValidity()) return;
    const parameters = { jobName: jr.name };
    const fromDate = $fromDate.val();
    const tickers = $tickers.val().split(',').map(function (ticker) { return ticker.trim(); }).filter(Boolean);
    if (fromDate) parameters.fromDate = fromDate;
    if (tickers.length) parameters.tickers = tickers.join(',');

    submittingJob = jr.name;
    if (statusRequest) statusRequest.abort();
    updateRunButtons();
    $('#status').hide();
    $.ajax($.extend({
      url: NHD.apiUrl('runJobRunner'), method: 'GET', dataType: 'text', data: parameters, cache: false
    }, xhrOptions()))
      .done(function () {
        jobStatus = { running: true, jobName: jr.name };
        $jobStatus.text('JobRunner "' + jr.name + '" was accepted.').show();
      })
      .fail(function (xhr) {
        if (xhr.status === 0 || xhr.status === 502 || xhr.status === 504) {
          showStatus('Could not confirm submission. Check JobRunner status before retrying.', 'error');
          return;
        }
        ajaxError(xhr, 'Could not run JobRunner "' + jr.name + '".');
      })
      .always(function () {
        submittingJob = null;
        updateRunButtons();
        loadJobStatus();
      });
  }

  function loadJobRunners() {
    $('#listCount').text('');
    $('#jobRunnerRows').html('<tr><td colspan="6" class="empty">Loading...</td></tr>');
    $.ajax($.extend({ url: jobRunnerUrl(), method: 'GET', dataType: 'json' }, xhrOptions()))
      .done(function (response) {
        renderJobRunners(responseArray(response));
        updateRunButtons();
      })
      .fail(function (xhr) {
        $('#jobRunnerRows').html('<tr><td colspan="6" class="empty">Could not load JobRunners.</td></tr>');
        ajaxError(xhr, 'Could not load JobRunners.');
      });
  }

  function populateForm(jr) {
    $('#jobRunnerId').val(jr.id == null ? '' : jr.id);
    $('#name').val(jr.name || '');
    $('#description').val(jr.description || '');
    $('#rules').val(jr.rules || '');
    $('#saveBtn').text(jr.id == null ? 'Create JobRunner' : 'Update JobRunner');
    $('#previewWrap').hide();
    loadTickerLists(getTickerName(jr));
  }

  function setEditorVisible(visible) {
    $('#jobRunnerEditor').prop('hidden', !visible);
    $('#newBtn').attr('aria-expanded', String(visible));
    if (visible) $('#name').trigger('focus');
  }

  function loadJobRunnerById(id) {
    if (!id) return showStatus('This JobRunner has no ID.', 'error');
    $.ajax($.extend({
      url: jobRunnerUrl() + '/' + encodeURIComponent(id),
      method: 'GET', dataType: 'json'
    }, xhrOptions()))
      .done(function (jr) {
        populateForm(jr);
        showStatus('JobRunner loaded. Review your changes before saving.', 'success');
        setEditorVisible(true);
      })
      .fail(function (xhr) { ajaxError(xhr, 'Could not load JobRunner.'); });
  }

  function resetForm() {
    $('#jobRunnerId, #name, #description, #rules').val('');
    $('#tickerListName').val('');
    $('#saveBtn').text('Create JobRunner');
    $('#previewWrap').hide();
    loadTickerLists('');
  }

  function buildPayload() {
    return {
      name: $('#name').val().trim(),
      description: $('#description').val().trim(),
      tickerListName: $('#tickerListName').val(),
      rules: $('#rules').val()
    };
  }

  function saveJobRunner() {
    const id = $('#jobRunnerId').val();
    const payload = buildPayload();

    if (!payload.name || !payload.tickerListName || !payload.rules.trim()) {
      return showStatus('Name, ticker list and rules are required.', 'error');
    }


    const updating = Boolean(id);
    $('#saveBtn').prop('disabled', true).text('Saving...');
    $.ajax($.extend({
      url: updating ? jobRunnerUrl() + '/' + encodeURIComponent(id) : jobRunnerUrl(),
      method: updating ? 'PUT' : 'POST',
      contentType: 'application/json; charset=utf-8',
      data: JSON.stringify(payload)
    }, xhrOptions()))
      .done(function () {
        showStatus(updating ? 'JobRunner updated successfully.' : 'JobRunner created successfully.', 'success');
        loadJobRunners();
        if (!updating) resetForm();
      })
      .fail(function (xhr) { ajaxError(xhr, 'Could not save JobRunner.'); })
      .always(function () {
        $('#saveBtn').prop('disabled', false).text($('#jobRunnerId').val() ? 'Update JobRunner' : 'Create JobRunner');
      });
  }

  function deleteJobRunner(jr) {
    if (!window.confirm('Delete JobRunner "' + jr.name + '"?')) return;
    $.ajax($.extend({
      url: jobRunnerUrl() + '/' + encodeURIComponent(jr.id),
      method: 'DELETE'
    }, xhrOptions()))
      .done(function () {
        showStatus('JobRunner deleted successfully.', 'success');
        if (String($('#jobRunnerId').val()) === String(jr.id)) resetForm();
        loadJobRunners();
      })
      .fail(function (xhr) { ajaxError(xhr, 'Could not delete JobRunner.'); });
  }

  $('#jobSearch').on('input', filterJobs);
  $('#sortJobName').on('click', function () {
    nameOrder = nameOrder === 1 ? -1 : 1;
    $(this).text(nameOrder === 1 ? 'Name ↑' : 'Name ↓')
      .attr('aria-label', nameOrder === 1 ? 'Sort Name descending' : 'Sort Name ascending')
      .parent().attr('aria-sort', nameOrder === 1 ? 'ascending' : 'descending');
    sortJobs();
  });
  $('#newBtn').on('click', function () {
    const opening = $('#jobRunnerEditor').prop('hidden');
    if (opening) {
      resetForm();
      showStatus('Ready to create a new JobRunner.', 'info');
    }
    setEditorVisible(opening);
  });
  $('#clearBtn').on('click', function () {
    resetForm();
    showStatus('Ready to create a new JobRunner.', 'info');
  });
  $('#refreshBtn').on('click', loadJobRunners);
  $('#saveBtn').on('click', saveJobRunner);
  $('#previewBtn').on('click', function () {
    $('#jsonPreview').val(JSON.stringify(buildPayload(), null, 2));
    $('#previewWrap').show();
  });
  $('#copyBtn').on('click', function () {
    const text = $('#jsonPreview').val();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(function () { showStatus('JSON copied.', 'success'); })
        .catch(function () { showStatus('Could not copy automatically; select and copy the JSON manually.', 'error'); });
    } else {
      $('#jsonPreview').trigger('focus').trigger('select');
      showStatus('Select the JSON and copy it manually.', 'info');
    }
  });

  resetForm();
  loadJobRunners();
  loadJobStatus();
  window.setInterval(loadJobStatus, 10000);
});
