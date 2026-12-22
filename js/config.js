// Public deployment configuration. Never put passwords or tokens here.
window.NHD_CONFIG = {
  apiBaseUrl: '/re/api/v1',
  apiBaseUrls: { strategyRunner: '/pf', strategyPortfolio: '/pf', strategyPortfolioBalance: '/pf', strategyTrades: '/pf', stockStats: '/core/ss/api/v1', stockPrice: '/core/ss/api/v1', stockPricesByTickers: '/core/ss/api/v1', stockStatsByTickers: '/core/ss/api/v1', runJobRunner: '/re', runStrategyRunner: '/re' },
  endpoints: {
    strategyRunner: '/api/v1/strategy-runner',
    runStrategyRunner: '/runJob/strategyRunner',
    strategyPortfolio: '/api/v1/strategy-portfolios',
    strategyPortfolioBalance: '/api/v1/strategy-portfolio-balances',
    strategyTrades: '/api/v1/strategy-trades',
    jobRunner: '/jobrunner',
    runJobRunner: '/runJob/jobRunner',
    tickerList: '/ticker-list',
    rule: '/rule',
    stockStats: '/stock-stats/date',
    stockPrice: '/stock-prices/date',
    stockPricesByTickers: '/stock-prices/tickers',
    stockStatsByTickers: '/stock-stats/tickers'
  },
  withCredentials: false
};
