/**
 * 均匀空间网格（碰撞宽相位）
 * ------------------------------------------------------------------
 * 红线：禁止每帧 O(n²) 全配对。敌弹最多 620、敌机最多 96，
 * 玩家弹最多 280 —— 用 48px 网格把查询降到局部 3×3（或扫掠多格）。
 * 零分配纪律：cells 与其内部数组在构造期一次分配，clear() 只置 length=0；
 * query() 结果写入调用方复用的 out 数组。
 */
export class Grid {
  constructor(w, h, cell) {
    this.w = w; this.h = h; this.cell = cell;
    this.cols = Math.max(1, Math.ceil(w / cell));
    this.rows = Math.max(1, Math.ceil(h / cell));
    this.cells = new Array(this.cols * this.rows);
    for (let i = 0; i < this.cells.length; i++) this.cells[i] = [];
    this.count = 0;
    this._out = [];
  }

  clear() {
    const c = this.cells;
    for (let i = 0; i < c.length; i++) if (c[i].length) c[i].length = 0;
    this.count = 0;
  }

  /** 插入一个带 x/y/r 的对象（r 为包围半径，跨格时写多格） */
  insert(o) {
    const r = o.r || 0;
    const c0 = this._col(o.x - r), c1 = this._col(o.x + r);
    const r0 = this._row(o.y - r), r1 = this._row(o.y + r);
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        this.cells[cy * this.cols + cx].push(o);
        this.count++;
      }
    }
  }

  _col(x) { const i = (x / this.cell) | 0; return i < 0 ? 0 : i >= this.cols ? this.cols - 1 : i; }
  _row(y) { const i = (y / this.cell) | 0; return i < 0 ? 0 : i >= this.rows ? this.rows - 1 : i; }

  /** 圆形查询：结果写入 out（复用数组），返回 out */
  query(x, y, r, out) {
    out.length = 0;
    const c0 = this._col(x - r), c1 = this._col(x + r);
    const r0 = this._row(y - r), r1 = this._row(y + r);
    for (let cy = r0; cy <= r1; cy++) {
      const base = cy * this.cols;
      for (let cx = c0; cx <= c1; cx++) {
        const cell = this.cells[base + cx];
        for (let i = 0; i < cell.length; i++) out.push(cell[i]);
      }
    }
    return out;
  }

  /**
   * 扫掠查询：从 (x0,y0) 到 (x1,y1) 沿路径按 step 采样，合并去重后写入 out。
   * 高速弹（激光/狙击弹）用它保证不穿模；去重用对象自带的 _mark 帧号（零分配）。
   */
  querySegment(x0, y0, x1, y1, r, step, out, frame) {
    out.length = 0;
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + dx * t, y = y0 + dy * t;
      const c0 = this._col(x - r), c1 = this._col(x + r);
      const r0 = this._row(y - r), r1 = this._row(y + r);
      for (let cy = r0; cy <= r1; cy++) {
        const base = cy * this.cols;
        for (let cx = c0; cx <= c1; cx++) {
          const cell = this.cells[base + cx];
          for (let k = 0; k < cell.length; k++) {
            const o = cell[k];
            if (o._mark === frame) continue;
            o._mark = frame;
            out.push(o);
          }
        }
      }
    }
    return out;
  }
}
