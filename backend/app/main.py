from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

from .schemas import (
    BacktestRequest, BacktestResponse,
    DataRequest, DataResponse,
    Candle, Trade, EquityPoint, Metrics,
    TradeSetup, SetupCandle, TradeStep,
    OfflineSymbol, OfflineSymbolsResponse
)
from .data_fetcher import fetch_market_data, dataframe_to_candles, get_offline_symbols, fetch_offline_data
from .strategy_runner import execute_strategy, get_default_strategy, extract_strategy_parameters

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Pandora Backend Starting...")
    yield
    logger.info("👋 Pandora Backend Shutting Down...")


app = FastAPI(
    title="Pandora API",
    description="Premium Algorithmic Trading Backtesting Platform",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    return {
        "name": "Pandora API",
        "version": "1.0.0",
        "status": "operational",
        "endpoints": {
            "health": "/health",
            "backtest": "POST /api/backtest",
            "data": "POST /api/data",
            "symbols": "GET /api/symbols",
            "template": "GET /api/strategy/template"
        }
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/api/symbols")
async def get_symbols():
    return {
        "symbols": [
            {"id": "XAUUSD", "name": "Gold / USD", "category": "Commodities"},
            {"id": "EURUSD", "name": "Euro / USD", "category": "Forex"},
            {"id": "GBPUSD", "name": "British Pound / USD", "category": "Forex"},
            {"id": "USDJPY", "name": "USD / Japanese Yen", "category": "Forex"},
            {"id": "BTCUSD", "name": "Bitcoin / USD", "category": "Crypto"},
        ],
        "timeframes": [
            {"id": "1m", "name": "1 Minute", "minutes": 1},
            {"id": "5m", "name": "5 Minutes", "minutes": 5},
            {"id": "15m", "name": "15 Minutes", "minutes": 15},
            {"id": "1h", "name": "1 Hour", "minutes": 60},
            {"id": "4h", "name": "4 Hours", "minutes": 240},
            {"id": "1d", "name": "1 Day", "minutes": 1440},
        ]
    }


@app.get("/api/offline-symbols", response_model=OfflineSymbolsResponse)
async def get_offline_symbols_endpoint():
    """Get available offline data symbols with their timeframes and date ranges."""
    try:
        symbols = get_offline_symbols()
        logger.info(f"📁 Found {len(symbols)} offline symbols")
        return OfflineSymbolsResponse(
            success=True,
            symbols=[OfflineSymbol(**s) for s in symbols]
        )
    except Exception as e:
        logger.error(f"❌ Error fetching offline symbols: {e}")
        return OfflineSymbolsResponse(
            success=False,
            message=str(e)
        )


@app.get("/api/strategy/template")
async def get_strategy_template():
    return {
        "template": get_default_strategy(),
        "description": "Default SMA Crossover Strategy Template"
    }


@app.post("/api/strategy/analyze")
async def analyze_strategy(request: dict):
    """
    Analyze strategy code and extract parameters.
    Request body: {"code": "...python strategy code..."}
    Returns: {"parameters": [{"name": str, "value": any, "type": str}, ...]}
    """
    code = request.get("code", "")
    if not code:
        return {"success": False, "error": "No code provided", "parameters": []}
    
    try:
        parameters = extract_strategy_parameters(code)
        logger.info(f"📊 Extracted {len(parameters)} parameters from strategy")
        return {"success": True, "parameters": parameters}
    except Exception as e:
        logger.error(f"❌ Strategy analysis error: {str(e)}")
        return {"success": False, "error": str(e), "parameters": []}

@app.post("/api/data", response_model=DataResponse)
async def get_market_data(request: DataRequest):
    try:
        logger.info(f"📊 Fetching data for {request.symbol} ({request.timeframe}) from {request.data_source}")
        
        if request.data_source == "offline":
            df = fetch_offline_data(
                symbol=request.symbol,
                timeframe=request.timeframe,
                start_date=request.start_date,
                end_date=request.end_date
            )
        else:
            df = fetch_market_data(
                symbol=request.symbol,
                timeframe=request.timeframe,
                start_date=request.start_date,
                end_date=request.end_date
            )
        
        all_candles = dataframe_to_candles(df)
        total_count = len(all_candles)
        
        # Apply max_candles limit (return latest N candles)
        has_more_before = False
        if request.max_candles and total_count > request.max_candles:
            all_candles = all_candles[-request.max_candles:]
            has_more_before = True
        
        earliest_time = all_candles[0]['time'] if all_candles else None
        
        logger.info(f"✅ Fetched {total_count} candles for {request.symbol} (returning {len(all_candles)}, has_more={has_more_before})")
        
        return DataResponse(
            success=True,
            candles=[Candle(**c) for c in all_candles],
            symbol=request.symbol,
            timeframe=request.timeframe,
            has_more_before=has_more_before,
            earliest_time=earliest_time
        )
        
    except ValueError as e:
        logger.error(f"❌ Data fetch error: {str(e)}")
        return DataResponse(
            success=False,
            message=str(e),
            symbol=request.symbol,
            timeframe=request.timeframe
        )
    except Exception as e:
        import traceback
        logger.error(f"❌ Unexpected error: {str(e)}")
        logger.error(f"❌ Traceback: {traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/backtest", response_model=BacktestResponse)
async def run_backtest(request: BacktestRequest):
    try:
        logger.info(f"🔬 Running backtest for {request.symbol} ({request.timeframe}) from {request.data_source}")
        logger.info(f"📅 Period: {request.start_date} to {request.end_date}")
        logger.info(f"💰 Initial Capital: ${request.initial_cash}")
        
        if request.data_source == "offline":
            df = fetch_offline_data(
                symbol=request.symbol,
                timeframe=request.timeframe,
                start_date=request.start_date,
                end_date=request.end_date
            )
        else:
            df = fetch_market_data(
                symbol=request.symbol,
                timeframe=request.timeframe,
                start_date=request.start_date,
                end_date=request.end_date
            )
        
        # NOTE: We do NOT filter candles here anymore!
        # Time filters are applied to TRADES after the backtest, not to data before.
        # This preserves indicator calculations which need continuous data.
        
        candles = dataframe_to_candles(df)
        
        result = execute_strategy(
            strategy_code=request.strategy_code,
            df=df,
            initial_cash=request.initial_cash,
            commission=request.commission,
            parameters=request.parameters
        )
        
        if not result["success"]:
            logger.error(f"❌ Strategy execution failed: {result.get('error')}")
            return BacktestResponse(
                success=False,
                message=result.get("error", "Unknown error"),
                candles=[Candle(**c) for c in candles]
            )
        
        # Apply time filters to TRADES (not data)
        trades = result["trades"]
        original_trade_count = len(trades)
        
        if (request.enabled_days is not None and not all(request.enabled_days)) or \
           (request.enabled_hours is not None and not all(request.enabled_hours)):
            
            from datetime import datetime, timezone
            
            def is_trade_allowed(trade):
                """Check if trade entry time falls within allowed days and hours."""
                # Convert unix timestamp to UTC datetime
                entry_dt = datetime.fromtimestamp(trade["entry_time"], tz=timezone.utc)
                
                # Check day filter (JS style: Sun=0, Mon=1, ..., Sat=6)
                if request.enabled_days is not None:
                    js_day = (entry_dt.weekday() + 1) % 7  # Convert from Mon=0 to Sun=0
                    if not request.enabled_days[js_day]:
                        return False
                
                # Check hour filter
                if request.enabled_hours is not None:
                    utc_hour = entry_dt.hour
                    if not request.enabled_hours[utc_hour]:
                        return False
                
                return True
            
            # Filter trades
            trades = [t for t in trades if is_trade_allowed(t)]
            
            # Log filtering results
            disabled_days = [i for i, enabled in enumerate(request.enabled_days or [True]*7) if not enabled]
            disabled_hours = [i for i, enabled in enumerate(request.enabled_hours or [True]*24) if not enabled]
            logger.info(f"🔧 Trade filtering: {original_trade_count} -> {len(trades)} trades")
            logger.info(f"   Disabled days: {disabled_days}, Disabled hours: {disabled_hours}")
        
        # Recalculate metrics based on filtered trades
        if trades:
            total_pnl = sum(t["pnl"] for t in trades)
            winning = [t for t in trades if t["pnl"] > 0]
            losing = [t for t in trades if t["pnl"] < 0]
            total_profit = sum(t["pnl"] for t in winning)
            total_loss = abs(sum(t["pnl"] for t in losing))
            
            metrics = {
                "net_profit": round(total_pnl, 2),
                "net_profit_pct": round((total_pnl / request.initial_cash) * 100, 2),
                "win_rate": round((len(winning) / len(trades)) * 100, 2) if trades else 0,
                "max_drawdown": result["metrics"]["max_drawdown"],  # Keep original (approximate)
                "max_drawdown_pct": result["metrics"]["max_drawdown_pct"],
                "sharpe_ratio": result["metrics"]["sharpe_ratio"],  # Keep original (approximate)
                "profit_factor": round(total_profit / total_loss, 2) if total_loss > 0 else (0 if total_profit == 0 else float('inf')),
                "total_trades": len(trades),
                "winning_trades": len(winning),
                "losing_trades": len(losing),
                "avg_trade_return": round(sum(t["return_pct"] for t in trades) / len(trades), 2) if trades else 0,
                "best_trade": max(t["return_pct"] for t in trades) if trades else 0,
                "worst_trade": min(t["return_pct"] for t in trades) if trades else 0,
                "avg_trade_duration": result["metrics"]["avg_trade_duration"],
                "exposure_time": result["metrics"]["exposure_time"],
            }
        else:
            # No trades after filtering
            metrics = {
                "net_profit": 0, "net_profit_pct": 0, "win_rate": 0,
                "max_drawdown": 0, "max_drawdown_pct": 0, "sharpe_ratio": 0,
                "profit_factor": 0, "total_trades": 0, "winning_trades": 0,
                "losing_trades": 0, "avg_trade_return": 0, "best_trade": 0,
                "worst_trade": 0, "avg_trade_duration": "0:00:00", "exposure_time": 0,
            }
        
        logger.info(f"✅ Backtest complete: {len(trades)} trades (filtered from {original_trade_count})")
        
        # Build trade_setups if available
        trade_setups_list = None
        if "trade_setups" in result and result["trade_setups"]:
            try:
                trade_setups_list = []
                for ts in result["trade_setups"]:
                    setup = TradeSetup(
                        trade_number=ts.get("trade_number", 0),
                        direction=ts.get("direction", "long"),
                        entry_price=ts.get("entry_price", 0),
                        sl=ts.get("sl", 0),
                        tp=ts.get("tp", 0),
                        candles=[SetupCandle(**c) for c in ts.get("candles", [])],
                        steps=[TradeStep(**s) for s in ts.get("steps", [])]
                    )
                    trade_setups_list.append(setup)
                logger.info(f"📊 Extracted {len(trade_setups_list)} trade setups for visualization")
            except Exception as e:
                logger.warning(f"⚠️ Could not extract trade setups: {e}")
                trade_setups_list = None
        
        return BacktestResponse(
            success=True,
            candles=[Candle(**c) for c in candles],
            trades=[Trade(**t) for t in trades],
            equity_curve=[EquityPoint(**e) for e in result["equity_curve"]],
            metrics=Metrics(**metrics),
            trade_setups=trade_setups_list,
            candles_processed=result.get("candles_processed", 0),
            execution_time_seconds=result.get("execution_time_seconds", 0.0)
        )
        
    except ValueError as e:
        logger.error(f"❌ Backtest error: {str(e)}")
        return BacktestResponse(
            success=False,
            message=str(e)
        )
    except Exception as e:
        logger.error(f"❌ Unexpected error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
