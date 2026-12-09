// 一个宇宙漫步者的遐想 — animated binary-black-hole merger background.
//
// Face-on view of the orbital plane. The strain pattern is the leading
// quadrupole mode, h ∝ A(t_r) · cos(2φ − 2Φ(t_r)), evaluated at the retarded
// time t_r = t − r/c, so the wave pattern trails the binary in a two-armed
// spiral and every ripple travels outward at c.
//   • inspiral: ω(t) = ω0 (1 − t/Tc)^(−3/8), A ∝ ω^(2/3), separation ∝ ω^(−2/3)
//   • merger:   peak amplitude, a flash, two horizons become one
//   • ringdown: constant frequency, exponentially damped
// The cycle repeats; old wave trains keep propagating off-screen.
(function () {
  const canvas = document.getElementById("gw-bg");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const mode = document.body.dataset.gw || "home";
  const label = document.getElementById("gw-phase");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── Waveform table for one cycle (orbital phase Φ and amplitude A) ──
  const W0 = 2 * Math.PI * 0.3;       // initial orbital angular frequency (rad/s)
  const WMAX_RATIO = 6.4;             // ω_merger / ω0
  const TC = 14;                      // coalescence time of the chirp law (s)
  const TM = TC * (1 - Math.pow(WMAX_RATIO, -8 / 3)); // time of merger (s)
  const TAU_RD = 0.55;                // ringdown damping time (s)
  const W_RD = W0 * WMAX_RATIO * 1.12;
  const PERIOD = TM + 5.5;            // one full cycle (s)
  const FADE_IN = 2.0;                // soften the start of each new wave train (s)
  const DT = 1 / 240;
  const N = Math.ceil(PERIOD / DT) + 2;
  const PHI = new Float32Array(N), AMP = new Float32Array(N), OMEGA = new Float32Array(N);
  {
    let phi = 0;
    for (let i = 0; i < N; i++) {
      const t = i * DT;
      let w, a;
      if (t < TM) {
        w = W0 * Math.pow(1 - t / TC, -3 / 8);
        a = Math.pow(w / (W0 * WMAX_RATIO), 2 / 3);
      } else {
        const s = t - TM;
        const blend = Math.min(1, s / 0.12);           // short hand-off to ringdown
        w = W0 * WMAX_RATIO * (1 - blend) + W_RD * blend;
        a = Math.exp(-s / TAU_RD) * (1 + 0.25 * Math.exp(-s / 0.08));
      }
      if (t < FADE_IN) a *= 0.5 - 0.5 * Math.cos((Math.PI * t) / FADE_IN);
      OMEGA[i] = w; AMP[i] = a; PHI[i] = phi;
      phi += w * DT;
    }
  }
  const lookup = (arr, tLocal) => arr[Math.min(N - 1, Math.max(0, (tLocal / DT) | 0))];

  // ── Geometry ──
  const Q = 0.72;                     // mass ratio m2/m1
  const M1 = 1 / (1 + Q), M2 = Q / (1 + Q);
  let W = 0, H = 0, dpr = 1, S = 1, cx = 0, cy = 0;
  let buf, bctx, img, bw = 0, bh = 0, R, PHIPIX, FALL;
  const C_WAVE = 0.1;                 // wave speed, in units of S per second
  const A0_SEP = 0.05;                // initial separation, in units of S

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    S = Math.max(W, H);
    const narrow = W < 720;
    if (mode === "home") { cx = narrow ? W * 0.68 : W * 0.74; cy = narrow ? H * 0.74 : H * 0.34; }
    else { cx = narrow ? W * 0.8 : W * 0.86; cy = narrow ? H * 0.12 : H * 0.22; }

    // low-resolution field buffer, smoothed when scaled up → soft glow
    const scale = Math.min(1, 440 / Math.max(W, H));
    bw = Math.max(80, Math.round(W * scale)); bh = Math.max(60, Math.round(H * scale));
    buf = document.createElement("canvas"); buf.width = bw; buf.height = bh;
    bctx = buf.getContext("2d");
    img = bctx.createImageData(bw, bh);
    R = new Float32Array(bw * bh); PHIPIX = new Float32Array(bw * bh); FALL = new Float32Array(bw * bh);
    const sx = W / bw, sy = H / bh;
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const x = (i + 0.5) * sx - cx, y = (j + 0.5) * sy - cy;
      const r = Math.hypot(x, y) / S, k = j * bw + i;
      R[k] = r; PHIPIX[k] = Math.atan2(y, x);
      const near = Math.min(1, Math.max(0, (r - 0.012) / 0.03));   // hide the near zone
      FALL[k] = (near * near * (3 - 2 * near)) / (1 + r / 0.09) * Math.exp(-(r / 0.8) * (r / 0.8));
    }
  }

  // ── Drawing ──
  const GOLD = [245, 194, 107], BLUE = [90, 169, 255];
  const STRENGTH = mode === "home" ? 1.0 : 0.55;

  function drawField(t) {
    const d = img.data;
    for (let k = 0, p = 0; k < R.length; k++, p += 4) {
      let tl = (t - R[k] / C_WAVE) % PERIOD;
      if (tl < 0) tl += PERIOD;
      const idx = (tl / DT) | 0;
      const cs = Math.cos(2 * (PHIPIX[k] - PHI[idx]));
      const v = AMP[idx] * FALL[k] * cs;
      // sharpen the crests so the spiral reads as thin luminous arms
      const m = Math.min(1, Math.abs(v) * 1.9) * Math.pow(Math.abs(cs), 1.6);
      const c = v > 0 ? GOLD : BLUE;
      d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2];
      d[p + 3] = 255 * STRENGTH * 0.7 * Math.pow(m, 0.9);
    }
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(buf, 0, 0, W, H);
  }

  function hole(x, y, rad, glow) {
    const g = ctx.createRadialGradient(x, y, rad * 0.8, x, y, rad * (3.2 + glow));
    g.addColorStop(0, `rgba(255, 214, 150, ${0.55 + 0.4 * glow})`);
    g.addColorStop(0.25, `rgba(245, 160, 80, ${0.18 + 0.25 * glow})`);
    g.addColorStop(1, "rgba(245, 160, 80, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rad * (3.2 + glow), 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = `rgba(255, 220, 160, ${0.7 + 0.3 * glow})`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, rad * 1.08, 0, 2 * Math.PI); ctx.stroke();
  }

  function drawBinary(t) {
    const tl = ((t % PERIOD) + PERIOD) % PERIOD;
    const base = S * 0.0075 * (mode === "home" ? 1 : 0.8);
    // fade the remnant out at the end of a cycle and the new binary in
    const alpha = Math.min(1, tl / 0.8, (PERIOD - tl) / 0.8);
    ctx.globalAlpha = Math.max(0, alpha) * (mode === "home" ? 1 : 0.7);
    if (tl < TM) {
      const w = lookup(OMEGA, tl), phi = lookup(PHI, tl);
      const a = S * A0_SEP * Math.pow(W0 / w, 2 / 3);
      const ux = Math.cos(phi), uy = Math.sin(phi);
      const heat = Math.pow(w / (W0 * WMAX_RATIO), 2);
      hole(cx + ux * a * M2, cy + uy * a * M2, base * Math.cbrt(M1 * 2), heat);
      hole(cx - ux * a * M1, cy - uy * a * M1, base * Math.cbrt(M2 * 2), heat);
    } else {
      const s = tl - TM;
      const flash = Math.exp(-s / 0.6);
      ctx.globalCompositeOperation = "lighter";   // additive light over the wave field
      if (flash > 0.01) {
        const fr = S * (0.16 + 0.35 * (1 - flash));
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, fr);
        g.addColorStop(0, `rgba(255, 250, 235, ${flash})`);
        g.addColorStop(0.25, `rgba(255, 220, 160, ${0.85 * flash})`);
        g.addColorStop(0.6, `rgba(245, 160, 80, ${0.3 * flash})`);
        g.addColorStop(1, "rgba(245, 160, 80, 0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, fr, 0, 2 * Math.PI); ctx.fill();
      }
      // the merger wavefront, racing outward at c
      const front = Math.exp(-s / 1.6);
      if (front > 0.02) {
        ctx.strokeStyle = `rgba(255, 226, 170, ${0.9 * front})`;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "rgba(245, 194, 107, .9)"; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(cx, cy, C_WAVE * S * s, 0, 2 * Math.PI); ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.globalCompositeOperation = "source-over";
      hole(cx, cy, base * Math.cbrt(2 * 0.95) * 1.05, 0.25 + 0.75 * flash);
    }
    ctx.globalAlpha = 1;

    if (label) {
      const phase = tl < TM - 1.2 ? "inspiral" : tl < TM + 0.15 ? "merger" : "ringdown";
      if (label.dataset.phase !== phase) {
        label.dataset.phase = phase;
        label.querySelectorAll("b").forEach((b) => b.classList.toggle("on", b.dataset.p === phase));
      }
    }
  }

  function frame(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawField(t);
    drawBinary(t);
  }

  layout();
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { layout(); if (reduceMotion) frame(TM - 0.6 + PERIOD); }, 120);
  });

  if (reduceMotion) { frame(TM - 0.6 + PERIOD); return; }

  // Start a few seconds into a cycle with wave trains already filling the screen.
  let sim = PERIOD + 3, last = performance.now(), frozen = false;
  function loop(now) {
    if (!frozen) sim += Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(sim);
    requestAnimationFrame(loop);
  }
  // debug: gwDebug.at(seconds after merger) freezes that moment; gwDebug.play() resumes
  window.gwDebug = {
    at(s) { frozen = true; sim = 2 * PERIOD + TM + s; },
    play() { frozen = false; },
  };
  requestAnimationFrame(loop);
})();
