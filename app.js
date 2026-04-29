/* ============================================================
   AgroMate — Dashboard JavaScript
   WebSocket client for real-time ESP32 data
   ============================================================ */

(function () {
  'use strict';

  // ─── DOM Elements ───
  const $ = (s) => document.getElementById(s);
  const statusDot   = $('statusDot');
  const statusText  = $('statusText');
  const tempValue   = $('tempValue');
  const humValue    = $('humValue');
  const soilValue   = $('soilValue');
  const tempGauge   = $('tempGauge');
  const humGauge    = $('humGauge');
  const soilGauge   = $('soilGauge');
  const tempPct     = $('tempPct');
  const humPct      = $('humPct');
  const soilPct     = $('soilPct');
  const pumpStatus  = $('pumpStatusText');
  const btnOn       = $('btnPumpOn');
  const btnOff      = $('btnPumpOff');
  const uptimeText  = $('uptimeText');
  const soilRawText = $('soilRawText');

  const CIRC = 326.73; // 2 * Math.PI * 52

  let ws = null;
  let reconnectTimer = null;

  // ─── WebSocket Connection ───
  function connect() {
    let host = location.hostname;
    let port = location.port || '80';

    // If hosted on GitHub or externally, we need the local IP of the ESP32
    if (!host || host.includes('github.io') || host === 'localhost' || host === '127.0.0.1') {
      const savedIp = localStorage.getItem('esp32_ip');
      if (savedIp) {
        host = savedIp;
      } else {
        const userIp = prompt("Please enter your ESP32's IP address (e.g. 192.168.1.100):");
        if (userIp) {
          localStorage.setItem('esp32_ip', userIp);
          host = userIp;
        } else {
          statusText.textContent = 'IP Required';
          return;
        }
      }
    }

    const url = 'ws://' + host + ':' + port + '/ws';
    console.log('Connecting to:', url);
    ws = new WebSocket(url);

    ws.onopen = function () {
      statusDot.classList.add('online');
      statusText.textContent = 'Connected';
      if (reconnectTimer) {
        clearInterval(reconnectTimer);
        reconnectTimer = null;
      }
    };

    ws.onclose = function () {
      statusDot.classList.remove('online');
      statusText.textContent = 'Disconnected';
      scheduleReconnect();
    };

    ws.onerror = function () {
      ws.close();
    };

    ws.onmessage = function (evt) {
      try {
        const d = JSON.parse(evt.data);
        updateUI(d);
      } catch (e) {
        console.warn('Bad JSON:', e);
      }
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    statusText.textContent = 'Reconnecting…';
    reconnectTimer = setInterval(function () {
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        connect();
      }
    }, 3000);
  }

  function send(msg) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }

  // ─── UI Update ───
  function setGauge(el, pctEl, value, max) {
    const pct = Math.min(Math.max(value / max, 0), 1);
    const offset = CIRC * (1 - pct);
    el.style.strokeDashoffset = offset;
    pctEl.textContent = Math.round(pct * 100) + '%';
  }

  function flash(el) {
    el.classList.remove('flash');
    void el.offsetWidth; // trigger reflow
    el.classList.add('flash');
  }

  function formatUptime(ms) {
    var s = Math.floor(ms / 1000);
    var h = Math.floor(s / 3600); s %= 3600;
    var m = Math.floor(s / 60);   s %= 60;
    return (h > 0 ? h + 'h ' : '') + m + 'm ' + s + 's';
  }

  function updateUI(d) {
    // Temperature (range 0–50 °C)
    if (d.temperature !== undefined) {
      var t = parseFloat(d.temperature);
      tempValue.textContent = t.toFixed(1);
      setGauge(tempGauge, tempPct, t, 50);
      flash(tempValue);
    }

    // Humidity (range 0–100 %)
    if (d.humidity !== undefined) {
      var h = parseFloat(d.humidity);
      humValue.textContent = h.toFixed(1);
      setGauge(humGauge, humPct, h, 100);
      flash(humValue);
    }

    // Soil Moisture (range 0–100 %)
    if (d.soilMoisture !== undefined) {
      var sm = parseFloat(d.soilMoisture);
      soilValue.textContent = sm.toFixed(1);
      setGauge(soilGauge, soilPct, sm, 100);
      flash(soilValue);
    }

    // Pump Status
    if (d.pumpStatus !== undefined) {
      pumpStatus.textContent = d.pumpStatus;
      if (d.pumpStatus.indexOf('ON') !== -1) {
        pumpStatus.classList.add('is-on');
      } else {
        pumpStatus.classList.remove('is-on');
      }
    }

    // Uptime
    if (d.uptimeMs !== undefined) {
      uptimeText.textContent = formatUptime(d.uptimeMs);
    }

    // Raw ADC
    if (d.soilRaw !== undefined) {
      soilRawText.textContent = d.soilRaw;
    }
  }

  // ─── Button Events ───
  btnOn.addEventListener('click', function () { send('PUMP_ON'); });
  btnOff.addEventListener('click', function () { send('PUMP_OFF'); });

  // ─── Start ───
  connect();
})();
