export const KNOWLEDGE = [
  {title:"Volatility", tags:["volatility","atr","risk","movement"], content:"Volatility describes how widely an asset price fluctuates over a period. Historical volatility is calculated from returns and does not predict future price direction. High volatility can increase both potential gains and losses."},
  {title:"Drawdown", tags:["drawdown","portfolio","loss","risk"], content:"Maximum drawdown measures the largest peak-to-trough decline in portfolio value over a selected period. It describes historical downside experienced, not a guaranteed limit on future losses."},
  {title:"Liquidity and order book", tags:["liquidity","order book","spread","depth"], content:"Liquidity describes how easily an asset can be traded without causing a large price impact. Order-book depth and bid-ask spread are useful indicators, but a snapshot may change quickly and may not represent every exchange."},
  {title:"RSI", tags:["rsi","technical indicator","overbought","oversold"], content:"The Relative Strength Index (RSI) is a momentum indicator calculated from recent average gains and losses. Common reference levels are 70 and 30, but they are not standalone buy or sell signals."},
  {title:"Risk diversification", tags:["correlation","diversification","portfolio","risk"], content:"Diversification can reduce concentration in a single asset, but crypto assets may become highly correlated during market stress. Historical correlation can change and does not remove market risk."},
  {title:"Scenario analysis", tags:["scenario","bullish","bearish","forecast"], content:"A scenario is a conditional description of a possible market path. A sound scenario states its assumptions, supporting evidence, trigger conditions and invalidation factors. It is not a guaranteed prediction."}
];
export function retrieveKnowledge(query: string, limit = 4) {
  const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter(term => term.length > 2);
  return KNOWLEDGE.map(item => {
    const text = `${item.title} ${item.tags.join(" ")} ${item.content}`.toLowerCase();
    const score = terms.reduce((sum, term) => sum + (text.includes(term) ? 1 : 0), 0);
    return {...item, score};
  }).filter(item => item.score > 0).sort((a,b) => b.score-a.score).slice(0,limit);
}