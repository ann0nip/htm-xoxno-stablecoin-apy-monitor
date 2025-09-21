# APY Monitor

Continuous APY monitoring tool for HATOM and XOXNO DeFi protocols with arbitrage analysis.

## Features

- 🔄 **Continuous Monitoring**: Runs every 15 minutes to track APY fluctuations
- 📊 **Dual Protocol Support**: Monitors both HATOM and XOXNO protocols
- 💰 **Arbitrage Analysis**: Identifies profitable arbitrage opportunities
- 🎯 **Delegation Recommendations**: Suggests best tokens and protocols for delegation
- 📈 **Historical Data**: Tracks and averages APY over time
- 🛡️ **Error Handling**: Robust retry mechanisms and graceful shutdown

## Supported Assets

- **USDC**: Supply and borrow APY tracking
- **USDT**: Supply and borrow APY tracking

## Installation

```bash
npm install
npm run install-browsers
```

## Usage

```bash
# Start monitoring
npm start

# Alternative start command
npm run monitor

# Debug mode
npm run debug
```

## Scripts

- `npm start` - Start continuous APY monitoring
- `npm run monitor` - Alias for start
- `npm run debug` - Run in debug mode
- `npm run install-browsers` - Install Playwright browsers
- `npm test` - Run tests (placeholder)

## Output

The tool provides:
- Real-time APY comparison tables
- Lending and borrowing rate analysis
- Arbitrage opportunity detection
- Delegation recommendations
- Historical APY averages

## Requirements

- Node.js >= 16.0.0
- Playwright browsers installed

## License

MIT
