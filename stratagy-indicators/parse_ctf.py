#!/usr/bin/env python3
"""
CTF (cTrader Tick Format) Parser
Converts cTrader CTF tick data to CSV format.
"""

import struct
import os
import sys
from datetime import datetime, timedelta

def parse_ctf_file(ctf_path, output_csv_path, max_ticks=None):
    """
    Parse a cTrader CTF file and convert to CSV.
    
    CTF format (based on analysis):
    - Header: ~100KB of metadata/padding
    - Tick data: 8-byte timestamps followed by price data
    """
    
    file_size = os.path.getsize(ctf_path)
    print(f"CTF File size: {file_size / (1024*1024*1024):.2f} GB")
    
    # Try different header sizes to find where data starts
    header_offsets = [100000, 50000, 20000, 10000, 5000, 1000]
    
    with open(ctf_path, 'rb') as f:
        # Read initial header bytes to understand structure
        header = f.read(100)
        print(f"First 12 bytes (hex): {header[:12].hex()}")
        
        # Parse header values
        val1 = struct.unpack('<I', header[0:4])[0]  # 4-byte little-endian int
        val2 = struct.unpack('<I', header[4:8])[0]
        val3 = struct.unpack('<I', header[8:12])[0]
        print(f"Header values: {val1}, {val2}, {val3}")
        
        # Seek to data start
        data_offset = 100000  # Start looking around 100KB
        f.seek(data_offset)
        
        # Read sample data to understand tick structure
        sample = f.read(1000)
        print(f"\nSample data at offset {data_offset}:")
        print(f"  Hex: {sample[:64].hex()}")
        
        # Try to detect tick structure
        # Common tick formats:
        # - Timestamp (8 bytes) + Bid (8 bytes) + Ask (8 bytes) = 24 bytes
        # - Timestamp (8 bytes) + Price (4 bytes) + volume (4 bytes) = 16 bytes
        
        # Try 24-byte structure
        ticks_found = []
        f.seek(data_offset)
        
        print("\nAttempting to parse ticks (24-byte structure)...")
        for i in range(min(100, (file_size - data_offset) // 24)):
            try:
                raw = f.read(24)
                if len(raw) < 24:
                    break
                    
                # Try: timestamp (8 bytes), bid (8 bytes as double), ask (8 bytes as double)
                timestamp = struct.unpack('<Q', raw[0:8])[0]
                bid = struct.unpack('<d', raw[8:16])[0]
                ask = struct.unpack('<d', raw[16:24])[0]
                
                # Sanity check - prices should be reasonable for XAUUSD (gold ~1500-2500)
                if 1000 < bid < 5000 and 1000 < ask < 5000 and abs(ask - bid) < 50:
                    ticks_found.append({
                        'timestamp': timestamp,
                        'bid': bid,
                        'ask': ask
                    })
                    if len(ticks_found) <= 10:
                        print(f"  Tick {i}: ts={timestamp}, bid={bid:.2f}, ask={ask:.2f}")
            except Exception as e:
                print(f"  Error at tick {i}: {e}")
                break
        
        if not ticks_found:
            # Try 16-byte structure
            print("\nAttempting to parse ticks (16-byte structure)...")
            f.seek(data_offset)
            for i in range(min(100, (file_size - data_offset) // 16)):
                try:
                    raw = f.read(16)
                    if len(raw) < 16:
                        break
                        
                    timestamp = struct.unpack('<Q', raw[0:8])[0]
                    price = struct.unpack('<d', raw[8:16])[0]
                    
                    if 1000 < price < 5000:
                        ticks_found.append({
                            'timestamp': timestamp,
                            'price': price
                        })
                        if len(ticks_found) <= 10:
                            print(f"  Tick {i}: ts={timestamp}, price={price:.2f}")
                except Exception as e:
                    print(f"  Error at tick {i}: {e}")
                    break
        
        if not ticks_found:
            # Try 8-byte structure (just timestamps)
            print("\nAttempting to detect timestamp pattern...")
            f.seek(data_offset)
            timestamps = []
            for i in range(100):
                raw = f.read(8)
                if len(raw) < 8:
                    break
                ts = struct.unpack('<Q', raw)[0]
                timestamps.append(ts)
                if i < 10:
                    print(f"  Value {i}: {ts}")
            
            # Check if values are sequential (timestamps usually increase)
            diffs = [timestamps[i+1] - timestamps[i] for i in range(len(timestamps)-1) if timestamps[i+1] > timestamps[i]]
            if diffs:
                print(f"\nTimestamp differences: min={min(diffs)}, max={max(diffs)}, avg={sum(diffs)/len(diffs):.0f}")
        
        print(f"\nTotal ticks found in sample: {len(ticks_found)}")
        
        if ticks_found:
            print(f"\nWriting sample to {output_csv_path}...")
            with open(output_csv_path, 'w') as out:
                if 'bid' in ticks_found[0]:
                    out.write("timestamp,bid,ask\n")
                    for t in ticks_found:
                        out.write(f"{t['timestamp']},{t['bid']},{t['ask']}\n")
                else:
                    out.write("timestamp,price\n")
                    for t in ticks_found:
                        out.write(f"{t['timestamp']},{t['price']}\n")
            print("Done!")
        else:
            print("\nCould not detect tick format. The file may use a different structure.")


if __name__ == "__main__":
    ctf_file = "/Volumes/ExternalSSD/aicoding/trader-windsurf/sim_ticks_XAUUSD (1).ctf"
    output_file = "/Volumes/ExternalSSD/aicoding/trader-windsurf/xauusd_ticks_sample.csv"
    
    parse_ctf_file(ctf_file, output_file)
