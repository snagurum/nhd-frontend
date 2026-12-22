window.NHD = {
  apiUrl: function (name) {
    const baseUrl = (NHD_CONFIG.apiBaseUrls && NHD_CONFIG.apiBaseUrls[name]) || NHD_CONFIG.apiBaseUrl;
    return baseUrl.replace(/\/$/, '') + '/' + NHD_CONFIG.endpoints[name].replace(/^\//, '');
  },
  responseArray: function (response) {
    if (Array.isArray(response)) return response;
    if (response && Array.isArray(response.content)) return response.content;
    if (response && Array.isArray(response.data)) return response.data;
    throw new Error('Expected an array of records from the API.');
  }
};
$(function () {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  const $nav = $('<nav>').addClass('app-nav').attr('aria-label', 'Main navigation');
  $('<a>').addClass('app-brand').attr('href', 'index.html').text('NHD Console').appendTo($nav);
  [['jobRunner.html', 'Job Runners'], ['StrategyRunner.html', 'Strategy Runners'], ['ruleEngine.html', 'Rule Engine'], ['stockStats.html', 'Stock Stats'], ['stockPrice.html', 'Stock Price'], ['help.html', 'Help']].forEach(function (item) {
    const $link = $('<a>').attr('href', item[0]).text(item[1]);
    if (page === item[0] || (page === 'index.html' && item[0] === 'jobRunner.html')) $link.attr('aria-current', 'page');
    $nav.append($link);
  });
  $('body').prepend($nav);
});
