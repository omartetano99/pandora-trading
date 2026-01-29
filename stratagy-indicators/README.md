# Pandora

Premium Algorithmic Trading Backtesting Platform with Real Market Data.

## Features

- **Real Market Data** - Powered by yfinance for authentic historical OHLCV data
- **Multiple Instruments** - XAUUSD (Gold), EURUSD, GBPUSD, USDJPY, BTCUSD
- **Python Strategy Editor** - Monaco Editor with syntax highlighting and autocomplete
- **Interactive Charts** - TradingView's lightweight-charts with buy/sell markers
- **Comprehensive Metrics** - Win rate, Sharpe ratio, profit factor, drawdown, and more
- **Equity Curve** - Visualize portfolio performance over time
- **Trade History** - Detailed breakdown of all executed trades

## Tech Stack

### Frontend
- Next.js 14 (App Router)
- Tailwind CSS + Shadcn UI
- Framer Motion for animations
- Lightweight Charts (TradingView)
- Monaco Editor

### Backend
- FastAPI (Python)
- Backtesting.py
- yfinance for market data
- pandas & numpy

## Getting Started

### Prerequisites
- Node.js 18+
- Python 3.10+
- pip

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Run the server
uvicorn app.main:app --reload --port 8000
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Run the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

1. Select a trading instrument (XAUUSD, EURUSD, etc.)
2. Choose a timeframe (1h, 4h, 1d)
3. Set the date range for backtesting
4. Edit the Python strategy in the code editor
5. Click "Run Backtest" to execute
6. View results: candlestick chart with trade markers, equity curve, and performance metrics

## Strategy Template

```python
from backtesting import Strategy
from backtesting.lib import crossover
import pandas as pd
import numpy as np

class UserStrategy(Strategy):
    n1 = 10  # Fast SMA period
    n2 = 20  # Slow SMA period
    
    def init(self):
        close = self.data.Close
        self.sma_fast = self.I(lambda x: pd.Series(x).rolling(self.n1).mean(), close)
        self.sma_slow = self.I(lambda x: pd.Series(x).rolling(self.n2).mean(), close)
    
    def next(self):
        if crossover(self.sma_fast, self.sma_slow):
            self.buy()
        elif crossover(self.sma_slow, self.sma_fast):
            self.sell()
```

## API Endpoints

- `GET /` - API info
- `GET /health` - Health check
- `GET /api/symbols` - Available symbols and timeframes
- `GET /api/strategy/template` - Default strategy template
- `POST /api/data` - Fetch market data
- `POST /api/backtest` - Run backtest

## License

MIT
