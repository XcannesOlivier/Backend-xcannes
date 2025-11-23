/**
 * Indicateurs Techniques pour Lightweight Charts
 * Calculs des indicateurs PRO (EMA, SMA, RSI, Bollinger, MACD)
 */

class TechnicalIndicators {
  
  /**
   * Simple Moving Average (SMA)
   * @param {Array} data - Array de prix {time, close}
   * @param {number} period - Période (ex: 20, 50, 200)
   * @returns {Array} - [{time, value}]
   */
  static SMA(data, period = 20) {
    if (data.length < period) return [];
    
    const result = [];
    for (let i = period - 1; i < data.length; i++) {
      let sum = 0;
      for (let j = 0; j < period; j++) {
        sum += parseFloat(data[i - j].close);
      }
      result.push({
        time: data[i].time,
        value: sum / period
      });
    }
    return result;
  }

  /**
   * Exponential Moving Average (EMA)
   * @param {Array} data - Array de prix {time, close}
   * @param {number} period - Période (ex: 12, 26, 50)
   * @returns {Array} - [{time, value}]
   */
  static EMA(data, period = 12) {
    if (data.length < period) return [];
    
    const multiplier = 2 / (period + 1);
    const result = [];
    
    // Premier EMA = SMA
    let ema = 0;
    for (let i = 0; i < period; i++) {
      ema += parseFloat(data[i].close);
    }
    ema = ema / period;
    
    result.push({
      time: data[period - 1].time,
      value: ema
    });
    
    // Calcul EMA suivants
    for (let i = period; i < data.length; i++) {
      const close = parseFloat(data[i].close);
      ema = (close - ema) * multiplier + ema;
      result.push({
        time: data[i].time,
        value: ema
      });
    }
    
    return result;
  }

  /**
   * Relative Strength Index (RSI)
   * @param {Array} data - Array de prix {time, close}
   * @param {number} period - Période (défaut: 14)
   * @returns {Array} - [{time, value}] (0-100)
   */
  static RSI(data, period = 14) {
    if (data.length < period + 1) return [];
    
    const result = [];
    const changes = [];
    
    // Calculer les variations
    for (let i = 1; i < data.length; i++) {
      const change = parseFloat(data[i].close) - parseFloat(data[i - 1].close);
      changes.push(change);
    }
    
    // Premier RSI
    let avgGain = 0;
    let avgLoss = 0;
    
    for (let i = 0; i < period; i++) {
      if (changes[i] > 0) {
        avgGain += changes[i];
      } else {
        avgLoss += Math.abs(changes[i]);
      }
    }
    
    avgGain /= period;
    avgLoss /= period;
    
    let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    let rsi = 100 - (100 / (1 + rs));
    
    result.push({
      time: data[period].time,
      value: rsi
    });
    
    // RSI suivants (Wilder smoothing)
    for (let i = period; i < changes.length; i++) {
      const change = changes[i];
      
      if (change > 0) {
        avgGain = (avgGain * (period - 1) + change) / period;
        avgLoss = (avgLoss * (period - 1)) / period;
      } else {
        avgGain = (avgGain * (period - 1)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.abs(change)) / period;
      }
      
      rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi = 100 - (100 / (1 + rs));
      
      result.push({
        time: data[i + 1].time,
        value: rsi
      });
    }
    
    return result;
  }

  /**
   * Bollinger Bands
   * @param {Array} data - Array de prix {time, close}
   * @param {number} period - Période SMA (défaut: 20)
   * @param {number} stdDev - Écart-type multiplicateur (défaut: 2)
   * @returns {Array} - [{time, upper, middle, lower}]
   */
  static BollingerBands(data, period = 20, stdDev = 2) {
    if (data.length < period) return [];
    
    const result = [];
    
    for (let i = period - 1; i < data.length; i++) {
      // Calculer SMA (middle band)
      let sum = 0;
      for (let j = 0; j < period; j++) {
        sum += parseFloat(data[i - j].close);
      }
      const sma = sum / period;
      
      // Calculer écart-type
      let variance = 0;
      for (let j = 0; j < period; j++) {
        const diff = parseFloat(data[i - j].close) - sma;
        variance += diff * diff;
      }
      const std = Math.sqrt(variance / period);
      
      result.push({
        time: data[i].time,
        upper: sma + (stdDev * std),
        middle: sma,
        lower: sma - (stdDev * std)
      });
    }
    
    return result;
  }

  /**
   * MACD (Moving Average Convergence Divergence)
   * @param {Array} data - Array de prix {time, close}
   * @param {number} fastPeriod - EMA rapide (défaut: 12)
   * @param {number} slowPeriod - EMA lent (défaut: 26)
   * @param {number} signalPeriod - Signal line (défaut: 9)
   * @returns {Array} - [{time, macd, signal, histogram}]
   */
  static MACD(data, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
    if (data.length < slowPeriod) return [];
    
    const fastEMA = this.EMA(data, fastPeriod);
    const slowEMA = this.EMA(data, slowPeriod);
    
    // Calculer MACD line
    const macdLine = [];
    const startIndex = slowPeriod - fastPeriod;
    
    for (let i = startIndex; i < fastEMA.length; i++) {
      macdLine.push({
        time: fastEMA[i].time,
        close: fastEMA[i].value - slowEMA[i - startIndex].value
      });
    }
    
    // Calculer signal line (EMA du MACD)
    const signalLine = this.EMA(macdLine, signalPeriod);
    
    // Résultat final
    const result = [];
    for (let i = 0; i < signalLine.length; i++) {
      const macdValue = macdLine[i + signalPeriod - 1].close;
      const signalValue = signalLine[i].value;
      
      result.push({
        time: signalLine[i].time,
        macd: macdValue,
        signal: signalValue,
        histogram: macdValue - signalValue
      });
    }
    
    return result;
  }

  /**
   * Volume avec coloration (buy/sell pressure)
   * @param {Array} data - Array de candles {time, open, close, volume}
   * @returns {Array} - [{time, value, color}]
   */
  static ColoredVolume(data) {
    return data.map(candle => ({
      time: candle.time,
      value: parseFloat(candle.volume),
      color: parseFloat(candle.close) >= parseFloat(candle.open) 
        ? 'rgba(38, 166, 154, 0.5)' // Vert (achat)
        : 'rgba(239, 83, 80, 0.5)'   // Rouge (vente)
    }));
  }

  /**
   * ATR (Average True Range) - Volatilité
   * @param {Array} data - Array de candles {time, high, low, close}
   * @param {number} period - Période (défaut: 14)
   * @returns {Array} - [{time, value}]
   */
  static ATR(data, period = 14) {
    if (data.length < period + 1) return [];
    
    const trueRanges = [];
    
    for (let i = 1; i < data.length; i++) {
      const high = parseFloat(data[i].high);
      const low = parseFloat(data[i].low);
      const prevClose = parseFloat(data[i - 1].close);
      
      const tr = Math.max(
        high - low,
        Math.abs(high - prevClose),
        Math.abs(low - prevClose)
      );
      
      trueRanges.push(tr);
    }
    
    // ATR = EMA des True Ranges
    const result = [];
    let atr = 0;
    
    // Premier ATR = moyenne simple
    for (let i = 0; i < period; i++) {
      atr += trueRanges[i];
    }
    atr /= period;
    
    result.push({
      time: data[period].time,
      value: atr
    });
    
    // ATR suivants (Wilder smoothing)
    for (let i = period; i < trueRanges.length; i++) {
      atr = ((atr * (period - 1)) + trueRanges[i]) / period;
      result.push({
        time: data[i + 1].time,
        value: atr
      });
    }
    
    return result;
  }

  /**
   * VWAP (Volume Weighted Average Price)
   * @param {Array} data - Array de candles {time, high, low, close, volume}
   * @returns {Array} - [{time, value}]
   */
  static VWAP(data) {
    const result = [];
    let cumulativeTPV = 0; // Total (Price * Volume)
    let cumulativeVolume = 0;
    
    for (const candle of data) {
      const typicalPrice = (
        parseFloat(candle.high) + 
        parseFloat(candle.low) + 
        parseFloat(candle.close)
      ) / 3;
      
      const volume = parseFloat(candle.volume);
      
      cumulativeTPV += typicalPrice * volume;
      cumulativeVolume += volume;
      
      result.push({
        time: candle.time,
        value: cumulativeVolume > 0 ? cumulativeTPV / cumulativeVolume : typicalPrice
      });
    }
    
    return result;
  }
}

module.exports = { TechnicalIndicators };
