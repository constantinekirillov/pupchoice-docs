// The arithmetic of the vision model, for WebAssembly with SIMD. No libraries.
// Build: clang --target=wasm32 -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory judge.c -o judge.wasm
// Pictures are stored pixel by pixel (all channels of one pixel together). All sizes are multiples of 8 channels.
#include <wasm_simd128.h>
#define API __attribute__((visibility("default")))
typedef v128_t V;
#define LD wasm_v128_load
#define ST wasm_v128_store
#define MUL wasm_f32x4_mul
#define ADD wasm_f32x4_add
#define SET wasm_f32x4_splat

// act: 0 nothing, 1 relu, 2 hard swish
static inline V act4(V v, int act) {
  V zero = SET(0);
  if (act == 1) return wasm_f32x4_pmax(zero, v);
  if (act == 2) return MUL(v, MUL(wasm_f32x4_pmin(SET(6), wasm_f32x4_pmax(zero, ADD(v, SET(3)))), SET(1.f / 6)));
  return v;
}


// every pixel: out = weights x in + bias. 4 pixels by 8 outputs at a time.
API void dense(const float *x, float *y, int n, int in, int out, const float *w, const float *b, int act) {
  int r = 0;
  for (; r + 4 <= n; r += 4, x += 4 * in, y += 4 * out) {
    const float *ww = w;
    for (int p = 0; p < out; p += 8) {
      V b0 = LD(b + p), b1 = LD(b + p + 4), a0 = b0, a1 = b1, c0 = b0, c1 = b1, d0 = b0, d1 = b1, e0 = b0, e1 = b1;
      const float *x0 = x, *x1 = x + in, *x2 = x + 2 * in, *x3 = x + 3 * in;
      for (int i = 0; i < in; i++, ww += 8) {
        V w0 = LD(ww), w1 = LD(ww + 4), s = wasm_v128_load32_splat(x0 + i);
        a0 = ADD(a0, MUL(w0, s)); a1 = ADD(a1, MUL(w1, s)); s = wasm_v128_load32_splat(x1 + i);
        c0 = ADD(c0, MUL(w0, s)); c1 = ADD(c1, MUL(w1, s)); s = wasm_v128_load32_splat(x2 + i);
        d0 = ADD(d0, MUL(w0, s)); d1 = ADD(d1, MUL(w1, s)); s = wasm_v128_load32_splat(x3 + i);
        e0 = ADD(e0, MUL(w0, s)); e1 = ADD(e1, MUL(w1, s));
      }
      float *o = y + p;
      ST(o, act4(a0, act)); ST(o + 4, act4(a1, act)); o += out;
      ST(o, act4(c0, act)); ST(o + 4, act4(c1, act)); o += out;
      ST(o, act4(d0, act)); ST(o + 4, act4(d1, act)); o += out;
      ST(o, act4(e0, act)); ST(o + 4, act4(e1, act));
    }
  }
  for (; r < n; r++, x += in, y += out) {
    const float *ww = w;
    for (int p = 0; p < out; p += 8) {
      V a0 = LD(b + p), a1 = LD(b + p + 4);
      for (int i = 0; i < in; i++, ww += 8) { V s = wasm_v128_load32_splat(x + i); a0 = ADD(a0, MUL(LD(ww), s)); a1 = ADD(a1, MUL(LD(ww + 4), s)); }
      ST(y + p, act4(a0, act)); ST(y + p + 4, act4(a1, act));
    }
  }
}

// each channel filtered on its own by a k by k window; w is [window position][channel]
API void depthwise(const float *x, float *y, int h, int c, int k, int st, const float *w, const float *b, int act) {
  int o = (h + st - 1) / st, pad = (o - 1) * st + k - h; if (pad < 0) pad = 0; pad /= 2;
  for (int r = 0; r < o; r++) for (int q = 0; q < o; q++, y += c) {
    int ty = r * st - pad, tx = q * st - pad, y0 = ty < 0 ? -ty : 0, x0 = tx < 0 ? -tx : 0, y1 = ty + k > h ? h - ty : k, x1 = tx + k > h ? h - tx : k;
    for (int i = 0; i < c; i += 8) {
      V a = LD(b + i), e = LD(b + i + 4);
      for (int v = y0; v < y1; v++) for (int u = x0; u < x1; u++) {
        const float *s = x + ((ty + v) * h + tx + u) * c + i, *z = w + (v * k + u) * c + i;
        a = ADD(a, MUL(LD(s), LD(z))); e = ADD(e, MUL(LD(s + 4), LD(z + 4)));
      }
      ST(y + i, act4(a, act)); ST(y + i + 4, act4(e, act));
    }
  }
}

API void add(float *x, const float *y, int n) { for (int i = 0; i < n; i += 4) ST(x + i, ADD(LD(x + i), LD(y + i))); }
API void mean(const float *x, float *y, int n, int c) {
  for (int i = 0; i < c; i += 4) { V a = SET(0); for (int r = 0; r < n; r++) a = ADD(a, LD(x + r * c + i)); ST(y + i, MUL(a, SET(1.f / n))); }
}
// scale every channel by a gate that runs from 0 to 1
API void gate(float *x, const float *g, int n, int c) {
  for (int i = 0; i < c; i += 4) {
    V s = MUL(wasm_f32x4_pmin(SET(6), wasm_f32x4_pmax(SET(0), ADD(LD(g + i), SET(3)))), SET(1.f / 6));
    for (int r = 0; r < n; r++) ST(x + r * c + i, MUL(LD(x + r * c + i), s));
  }
}
