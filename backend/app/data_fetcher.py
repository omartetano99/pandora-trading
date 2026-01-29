import yfinance as yf
import pandas as pd
import os
import logging
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from pathlib import Path

# Set up logger
logger = logging.getLogger(__name__)

# Base data directory for offline data
DATA_DIR = Path(__file__).parent.parent.parent / "Data"

SYMBOL_MAP = {
    "XAUUSD": "GC=F",
    "EURUSD": "EURUSD=X",
    "GBPUSD": "GBPUSD=X",
    "USDJPY": "USDJPY=X",
    "BTCUSD": "BTC-USD",
}

TIMEFRAME_MAP = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1h": "1h",
    "4h": "1h",
    "1d": "1d",
}

TIMEFRAME_DAYS_LIMIT = {
    "1m": 7,
    "5m": 60,
    "15m": 60,
    "30m": 60,
    "1h": 730,
    "4h": 730,
    "1d": 10000,
}

# Offline timeframe file patterns for different symbol types
OFFLINE_TIMEFRAME_PATTERNS = {
    "nq": {
        "1m": "NQ_in_1_minute.csv",
        "3m": "NQ_in_3_minute.csv",
        "5m": "NQ_in_5_minute.csv",
        "15m": "NQ_in_15_minute.csv",
        "30m": "NQ_in_30_minute.csv",
        "45m": "NQ_in_45_minute.csv",
        "1h": "NQ_in_1_hour.csv",
        "2h": "NQ_in_2_hour.csv",
        "3h": "NQ_in_3_hour.csv",
        "4h": "NQ_in_4_hour.csv",
        "1d": "NQ_in_daily.csv",
        "1w": "NQ_in_weekly.csv",
        "1M": "NQ_in_monthly.csv",
    },
    "gold": {
        "1m": "XAU_1m_data.csv",
        "5m": "XAU_5m_data.csv",
        "15m": "XAU_15m_data.csv",
        "30m": "XAU_30m_data.csv",
        "1h": "XAU_1h_data.csv",
        "4h": "XAU_4h_data.csv",
        "1d": "XAU_1d_data.csv",
        "1w": "XAU_1w_data.csv",
        "1M": "XAU_1Month_data.csv",
    }
}


def get_offline_symbols() -> List[Dict[str, Any]]:
    """Scan the Data directory for available offline symbols with their timeframes and date ranges."""
    symbols = []
    
    if not DATA_DIR.exists():
        return symbols
    
    for symbol_dir in DATA_DIR.iterdir():
        if not symbol_dir.is_dir() or symbol_dir.name.startswith('.'):
            continue
        
        symbol_id = symbol_dir.name.upper()
        symbol_name = _get_symbol_display_name(symbol_dir.name)
        
        # Find data subdirectory (could be nested)
        data_subdir = _find_data_subdir(symbol_dir)
        if not data_subdir:
            continue
        
        # Get available timeframes and date range
        timeframes = []
        timeframe_dates = {}
        min_date = None
        max_date = None
        
        for csv_file in data_subdir.glob("*.csv"):
            if csv_file.name.startswith('.') or csv_file.name == 'dataset-metadata.json':
                continue
            
            tf = _extract_timeframe_from_filename(csv_file.name, symbol_dir.name)
            if tf:
                timeframes.append(tf)
                
                # Get date range from first and last lines
                file_dates = _get_csv_date_range(csv_file, symbol_dir.name)
                if file_dates:
                    start, end = file_dates
                    
                    timeframe_dates[tf] = {
                        "start": start.strftime("%Y-%m-%d"),
                        "end": end.strftime("%Y-%m-%d")
                    }
                    
                    if min_date is None or start < min_date:
                        min_date = start
                    if max_date is None or end > max_date:
                        max_date = end
        
        if timeframes:
            symbols.append({
                "id": symbol_id,
                "name": symbol_name,
                "category": "Offline",
                "timeframes": sorted(list(set(timeframes)), key=_timeframe_sort_key),
                "start_date": min_date.strftime("%Y-%m-%d") if min_date else None,
                "end_date": max_date.strftime("%Y-%m-%d") if max_date else None,
                "data_path": str(data_subdir),
                "timeframe_dates": timeframe_dates,
            })
    
    return symbols


def _get_symbol_display_name(folder_name: str) -> str:
    """Get human-readable name for a symbol folder."""
    names = {
        "nq": "Nasdaq 100 Futures (NQ)",
        "gold": "Gold / USD (XAU)",
    }
    return names.get(folder_name.lower(), folder_name.upper())


def _find_data_subdir(symbol_dir: Path) -> Optional[Path]:
    """Find the subdirectory containing CSV files."""
    # Check if CSVs are directly in symbol_dir
    if list(symbol_dir.glob("*.csv")):
        return symbol_dir
    
    # Check subdirectories (skip 'no need extra' etc.)
    for subdir in symbol_dir.iterdir():
        if subdir.is_dir() and not subdir.name.startswith('.') and 'no need' not in subdir.name.lower():
            if list(subdir.glob("*.csv")):
                return subdir
            # Check one more level (e.g., nq/1/)
            for subsubdir in subdir.iterdir():
                if subsubdir.is_dir() and list(subsubdir.glob("*.csv")):
                    return subsubdir
    
    return None


def _extract_timeframe_from_filename(filename: str, symbol_folder: str) -> Optional[str]:
    """Extract timeframe from CSV filename based on known patterns."""
    filename_lower = filename.lower()
    
    # NQ pattern: NQ_in_1_hour.csv, NQ_in_15_minute.csv, etc.
    if 'nq' in filename_lower:
        if '_1_minute' in filename_lower or '_1m' in filename_lower:
            return "1m"
        elif '_3_minute' in filename_lower:
            return "3m"
        elif '_5_minute' in filename_lower or '_5m' in filename_lower:
            return "5m"
        elif '_15_minute' in filename_lower or '_15m' in filename_lower:
            return "15m"
        elif '_30_minute' in filename_lower or '_30m' in filename_lower:
            return "30m"
        elif '_45_minute' in filename_lower:
            return "45m"
        elif '_1_hour' in filename_lower or '_1h' in filename_lower:
            return "1h"
        elif '_2_hour' in filename_lower:
            return "2h"
        elif '_3_hour' in filename_lower:
            return "3h"
        elif '_4_hour' in filename_lower or '_4h' in filename_lower:
            return "4h"
        elif '_daily' in filename_lower or '_1d' in filename_lower:
            return "1d"
        elif '_weekly' in filename_lower or '_1w' in filename_lower:
            return "1w"
        elif '_monthly' in filename_lower:
            return "1M"
    
    # XAU pattern: XAU_1h_data.csv, XAU_15m_data.csv, etc.
    elif 'xau' in filename_lower:
        if '_1m_' in filename_lower:
            return "1m"
        elif '_5m_' in filename_lower:
            return "5m"
        elif '_15m_' in filename_lower:
            return "15m"
        elif '_30m_' in filename_lower:
            return "30m"
        elif '_1h_' in filename_lower:
            return "1h"
        elif '_4h_' in filename_lower:
            return "4h"
        elif '_1d_' in filename_lower:
            return "1d"
        elif '_1w_' in filename_lower:
            return "1w"
        elif '_1month_' in filename_lower:
            return "1M"
    
    return None


def _timeframe_sort_key(tf: str) -> int:
    """Sort key for timeframes."""
    order = {"1m": 1, "3m": 2, "5m": 3, "15m": 4, "30m": 5, "45m": 6, 
             "1h": 7, "2h": 8, "3h": 9, "4h": 10, "1d": 11, "1w": 12, "1M": 13}
    return order.get(tf, 99)


def _get_csv_date_range(csv_path: Path, symbol_folder: str) -> Optional[tuple]:
    """Get start and end dates from a CSV file by reading first and last lines."""
    try:
        # Detect delimiter and date format based on symbol
        is_gold = 'gold' in symbol_folder.lower() or 'xau' in csv_path.name.lower()
        delimiter = ';' if is_gold else ','
        
        with open(csv_path, 'r') as f:
            # Read header
            header = f.readline()
            # Read first data line
            first_line = f.readline().strip()
            if not first_line:
                return None
            
            # Read last line efficiently
            f.seek(0, 2)  # Go to end
            file_size = f.tell()
            
            # Read last chunk
            chunk_size = min(4096, file_size)
            f.seek(file_size - chunk_size)
            last_chunk = f.read()
            lines = last_chunk.strip().split('\n')
            last_line = lines[-1].strip()
        
        # Parse dates
        start_date = _parse_date_from_line(first_line, delimiter, is_gold)
        end_date = _parse_date_from_line(last_line, delimiter, is_gold)
        
        return (start_date, end_date) if start_date and end_date else None
    
    except Exception as e:
        print(f"Error reading date range from {csv_path}: {e}")
        return None


def _parse_date_from_line(line: str, delimiter: str, is_gold: bool) -> Optional[datetime]:
    """Parse date from a CSV line."""
    try:
        parts = line.split(delimiter)
        date_str = parts[0].strip()
        
        if is_gold:
            # Gold format: 2004.06.11 07:00
            return datetime.strptime(date_str, "%Y.%m.%d %H:%M")
        else:
            # NQ format: 2024-01-01 23:00:00
            return datetime.strptime(date_str, "%Y-%m-%d %H:%M:%S")
    except:
        return None


def fetch_offline_data(
    symbol: str,
    timeframe: str,
    start_date: str,
    end_date: str
) -> pd.DataFrame:
    """Fetch market data from local CSV files."""
    symbol_lower = symbol.lower()
    
    # Find data directory
    symbol_dir = DATA_DIR / symbol_lower
    if not symbol_dir.exists():
        raise ValueError(f"No offline data found for symbol: {symbol}")
    
    data_subdir = _find_data_subdir(symbol_dir)
    if not data_subdir:
        raise ValueError(f"No CSV data found for symbol: {symbol}")
    
    # Find appropriate file for timeframe
    csv_file = None
    for f in data_subdir.glob("*.csv"):
        if f.name.startswith('.'):
            continue
        extracted_tf = _extract_timeframe_from_filename(f.name, symbol_lower)
        if extracted_tf == timeframe:
            csv_file = f
            break
    
    if not csv_file:
        raise ValueError(f"No data available for {symbol} at timeframe {timeframe}")
    
    # Get file size for progress tracking
    file_size_mb = csv_file.stat().st_size / (1024 * 1024)
    logger.info(f"📂 Loading {csv_file.name} ({file_size_mb:.1f} MB)...")
    
    # Read CSV with appropriate format
    is_gold = 'gold' in symbol_lower or 'xau' in csv_file.name.lower()
    
    import time
    start_time = time.time()
    
    if is_gold:
        # For large files, use low_memory=False for better type inference
        logger.info(f"⏳ Reading CSV (this may take a moment for large files)...")
        df = pd.read_csv(csv_file, sep=';', low_memory=False)
        read_time = time.time() - start_time
        logger.info(f"✅ CSV read in {read_time:.1f}s ({len(df)} rows)")
        
        df.columns = [c.strip() for c in df.columns]
        df = df.rename(columns={'Date': 'date', 'Open': 'open', 'High': 'high', 
                                'Low': 'low', 'Close': 'close', 'Volume': 'volume'})
        
        logger.info(f"⏳ Parsing dates...")
        df['date'] = pd.to_datetime(df['date'], format='%Y.%m.%d %H:%M')
    else:
        df = pd.read_csv(csv_file, low_memory=False)
        df = df.rename(columns={'datetime': 'date', 'Open': 'open', 'High': 'high',
                                'Low': 'low', 'Close': 'close', 'Volume': 'volume'})
        # Handle both column name cases
        if 'open' not in df.columns and 'Open' in df.columns:
            df = df.rename(columns={'Open': 'open', 'High': 'high', 'Low': 'low', 
                                   'Close': 'close', 'Volume': 'volume'})
        df['date'] = pd.to_datetime(df['date'])
    
    # Filter by date range
    start_dt = pd.to_datetime(start_date)
    end_dt = pd.to_datetime(end_date)
    
    # Ensure start is before end
    if start_dt > end_dt:
        start_dt, end_dt = end_dt, start_dt
        
    # Add one day to end_dt to include the full end date
    end_dt = end_dt + timedelta(days=1)
    
    logger.info(f"⏳ Filtering date range {start_date} to {end_date}...")
    df = df[(df['date'] >= start_dt) & (df['date'] < end_dt)]
    
    total_time = time.time() - start_time
    logger.info(f"✅ Loaded {len(df)} candles in {total_time:.1f}s")
    
    if df.empty:
        raise ValueError(f"No data available for {symbol} in the specified date range")
    
    # Ensure expected columns
    return df[['date', 'open', 'high', 'low', 'close', 'volume']]


def get_yahoo_symbol(symbol: str) -> str:
    return SYMBOL_MAP.get(symbol.upper(), symbol)


def fetch_market_data(
    symbol: str,
    timeframe: str,
    start_date: str,
    end_date: str
) -> pd.DataFrame:
    yahoo_symbol = get_yahoo_symbol(symbol)
    yf_interval = TIMEFRAME_MAP.get(timeframe, "1h")
    
    start_dt = datetime.strptime(start_date, "%Y-%m-%d")
    end_dt = datetime.strptime(end_date, "%Y-%m-%d")
    
    # Ensure start is before end
    if start_dt > end_dt:
        start_dt, end_dt = end_dt, start_dt
        
    end_dt = end_dt + timedelta(days=1)
    
    max_days = TIMEFRAME_DAYS_LIMIT.get(timeframe, 730)
    days_requested = (end_dt - start_dt).days
    
    if days_requested > max_days:
        start_dt = end_dt - timedelta(days=max_days)
    
    ticker = yf.Ticker(yahoo_symbol)
    df = ticker.history(
        start=start_dt.strftime("%Y-%m-%d"),
        end=end_dt.strftime("%Y-%m-%d"),
        interval=yf_interval,
        auto_adjust=True
    )
    
    if df.empty:
        raise ValueError(f"No data available for {symbol} ({yahoo_symbol})")
    
    if timeframe == "4h" and yf_interval == "1h":
        df = resample_to_4h(df)
    
    df = df.reset_index()
    
    if 'Datetime' in df.columns:
        df = df.rename(columns={'Datetime': 'Date'})
    
    df = df.rename(columns={
        'Open': 'open',
        'High': 'high',
        'Low': 'low',
        'Close': 'close',
        'Volume': 'volume',
        'Date': 'date'
    })
    
    return df[['date', 'open', 'high', 'low', 'close', 'volume']]


def resample_to_4h(df: pd.DataFrame) -> pd.DataFrame:
    df_resampled = df.resample('4h').agg({
        'Open': 'first',
        'High': 'max',
        'Low': 'min',
        'Close': 'last',
        'Volume': 'sum'
    }).dropna()
    return df_resampled


def dataframe_to_candles(df: pd.DataFrame) -> List[Dict[str, Any]]:
    candles = []
    for _, row in df.iterrows():
        dt = row['date']
        # Ensure UTC normalization for consistent timestamps
        if hasattr(dt, 'tz') and dt.tz is not None:
            # Convert timezone-aware datetime to UTC
            dt = dt.tz_convert('UTC')
        elif hasattr(dt, 'tzinfo') and dt.tzinfo is not None:
            # Handle standard Python datetime with tzinfo
            dt = dt.astimezone(pd.Timestamp.now('UTC').tz)
        timestamp = int(dt.timestamp())
        candles.append({
            "time": timestamp,
            "open": round(float(row['open']), 5),
            "high": round(float(row['high']), 5),
            "low": round(float(row['low']), 5),
            "close": round(float(row['close']), 5),
            "volume": float(row['volume']) if pd.notna(row['volume']) else 0
        })
    return candles
