import { CONFIG } from '../config.js';
import { LEVELS, validateLevel } from '../levels/levels.js';
import {
  SHEET_KEY, FENCE, RED, BROWN, FRAMES, COLORS,
  LEGEND, WALKABLE_GROUND, DEST_COLORS,
} from '../levels/tiles.js';

const T = CONFIG.TILE * CONFIG.SCALE; // 48 بكسل
const DEBUG = true;            // G شبكة، N/B مراحل، رقم البلاطة تحت الماوس
const DEBUG_TEST_ROBOT = true; // روبوت تجريبي بالأسهم — زميل الحركة يطفيه ويحط روبوته

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  init(data) {
    this.levelIndex = Phaser.Math.Clamp(data?.level ?? 0, 0, LEVELS.length - 1);
    this.level = LEVELS[this.levelIndex];
    this.rows = this.level.map;
    this.COLS = this.rows[0].length;
    this.ROWS = this.rows.length;
  }
 preload(){
  this.load.spritesheet(SHEET_KEY, 'assets/tiny-city/Tilemap/tilemap_packed.png', {
  frameWidth: CONFIG.TILE, frameHeight: CONFIG.TILE,
  });
}

  create() {
    validateLevel(this.level, this.levelIndex);
    this.makeTextures();

    // مجموعات الفيزياء 
    this.walls = this.physics.add.staticGroup();     // جدران + مباني + أشجار + سور → collider
    this.obstacles = this.physics.add.staticGroup(); // أقماع + حواجز → collider
    this.puddles = this.physics.add.staticGroup();   // برك → overlap
    this.batteries = this.physics.add.staticGroup(); // بطاريات → overlap
    this.coins = this.physics.add.staticGroup();     // عملات → overlap
    this.depot = this.physics.add.staticGroup();     // استلام الطرود → overlap
    this.destinations = this.physics.add.staticGroup(); // وجهات: getData('id'|'type'|'color'|'delivered')
    this.center = this.physics.add.staticGroup();    // مركز المدينة (المرحلة 5)
    this.spawns = { robot: null, cars: [] };         // cars: [{x, y, dir}]
    this.rules = this.level.rules;                   // time, battery, ... لكل مرحلة
    this.totalPackages = Object.keys(this.level.destinations).length;

    this.computeGround();
    this.drawGround();
    this.drawRoadLines();
    this.drawFence();
    this.drawBuildings();
    this.drawTrees();
    this.addWallBodies();
    this.addObjects();

    // حدود العالم والكاميرا (الخريطة أكبر من الشاشة)
    const W = this.COLS * T, H = this.ROWS * T;
    this.physics.world.setBounds(0, 0, W, H);
    this.cameras.main.setBounds(0, 0, W, H);
    this.cameras.main.centerOn(this.spawns.robot.x, this.spawns.robot.y);

    // ========== مكان شغل الزملاء ==========
    // const { x, y } = this.spawns.robot;
    // this.player = new Player(this, x, y);
    // this.physics.add.collider(this.player, this.walls);
    // this.physics.add.collider(this.player, this.obstacles);
    // this.cameras.main.startFollow(this.player);
    // this.scene.launch('UIScene');
    // =======================================

    if (DEBUG) this.setupDebug();
    if (DEBUG && DEBUG_TEST_ROBOT) this.spawnTestRobot();
  }

  // ------------------------------------------------ المراحل
  goToLevel(i) {
    if (i >= 0 && i < LEVELS.length) this.scene.restart({ level: i });
  }
  nextLevel() { this.goToLevel(this.levelIndex + 1); }
  hasNextLevel() { return this.levelIndex < LEVELS.length - 1; }
  getDestination(id) {
    return this.destinations.getChildren().find((d) => d.getData('id') === String(id));
  }

  // ------------------------------------------------ أدوات
  cell(c, r) { return this.rows[r]?.[c]; }
  pos(c, r) { return { x: c * T + T / 2, y: r * T + T / 2 }; }
  img(c, r, frame, depth = 1) {
    const { x, y } = this.pos(c, r);
    return this.add.image(x, y, SHEET_KEY, frame).setScale(CONFIG.SCALE).setDepth(depth);
  }

  // نوع الأرض لكل بلاطة (شارع/رصيف/عشب)
  computeGround() {
    this.ground = this.rows.map((row, r) => [...row].map((ch, c) => {
      const def = LEGEND[ch] || LEGEND['.'];
      if (def.ground) return def.ground;
      for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const n = this.cell(c + dc, r + dr);
        if (n && WALKABLE_GROUND.includes(n)) return LEGEND[n].ground;
      }
      return 'road';
    }));
  }

  drawGround() {
    const g = this.add.graphics().setDepth(0);
    this.ground.forEach((row, r) => row.forEach((type, c) => {
      g.fillStyle(COLORS[type], 1);
      g.fillRect(c * T, r * T, T, T);
    }));
  }

  // خطوط منتصف الشارع المتقطعة (تنحسب تلقائي وتتجنب التقاطعات)
  drawRoadLines() {
    const g = this.add.graphics().setDepth(0.5);
    g.fillStyle(COLORS.line, 1);
    const road = (c, r) => this.ground[r]?.[c] === 'road';
    for (let r = 0; r < this.ROWS; r++) {
      for (let c = 0; c < this.COLS; c++) {
        // شارع أفقي عرضه 2
        if (road(c, r) && road(c, r + 1) && !road(c, r - 1) && !road(c, r + 2)) {
          g.fillRect(c * T + 12, (r + 1) * T - 2, 24, 4);
        }
        // شارع عمودي عرضه 2
        if (road(c, r) && road(c + 1, r) && !road(c - 1, r) && !road(c + 2, r)) {
          g.fillRect((c + 1) * T - 2, r * T + 12, 4, 24);
        }
      }
    }
  }

  drawFence() {
    const C = this.COLS - 1, R = this.ROWS - 1;
    for (let c = 1; c < C; c++) { this.img(c, 0, FENCE.t); this.img(c, R, FENCE.b); }
    for (let r = 1; r < R; r++) { this.img(0, r, FENCE.l); this.img(C, r, FENCE.r); }
    this.img(0, 0, FENCE.tl); this.img(C, 0, FENCE.tr);
    this.img(0, R, FENCE.bl); this.img(C, R, FENCE.br);
  }

  // المباني: نلقى كل مستطيل # أو R ونحط فيه مباني 6x2 كاملة، والباقي شجيرات
  drawBuildings() {
    const done = new Set();
    const key = (c, r) => c + ',' + r;
    for (let r = 1; r < this.ROWS - 1; r++) {
      for (let c = 1; c < this.COLS - 1; c++) {
        const ch = this.cell(c, r);
        if ((ch !== '#' && ch !== 'R') || done.has(key(c, r))) continue;
        let w = 0, h = 0;
        while (this.cell(c + w, r) === ch) w++;
        while (this.cell(c, r + h) === ch) h++;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) done.add(key(c + x, r + y));

        const tiles = ch === 'R' ? RED : BROWN;
        const bw = tiles[0].length, bh = tiles.length;
        const nx = Math.floor(w / bw), ny = Math.floor(h / bh);
        const ox = c + Math.floor((w - nx * bw) / 2);
        const oy = r + Math.floor((h - ny * bh) / 2);
        const used = new Set();
        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            tiles.forEach((line, tr) => line.forEach((frame, tc) => {
              const cc = ox + i * bw + tc, rr = oy + j * bh + tr;
              this.img(cc, rr, frame, 1);
              used.add(key(cc, rr));
            }));
          }
        }
        // الفراغ الباقي: عشب + شجيرة
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (used.has(key(c + x, r + y))) continue;
          this.add.rectangle(c * T + x * T + T / 2, (r + y) * T + T / 2, T, T, COLORS.grass).setDepth(0.6);
          this.img(c + x, r + y, FRAMES.bush, 1);
        }
      }
    }
  }

  // الأشجار: جذع في البلاطة + رأس فوقها (مثل شغلك)
  drawTrees() {
    this.rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch !== 'T') return;
      this.img(c, r, FRAMES.treeTrunk, 1);
      this.img(c, r - 1, FRAMES.tree, 5); // فوق الروبوت عشان يبان كأنه يمر وراها
    }));
  }

  // تصادم: نجمع البلاطات الصلبة المتتالية في كل صف بمستطيل واحد
  addWallBodies() {
    const solid = (ch) => ch !== undefined && LEGEND[ch]?.solid !== undefined;
    for (let r = 0; r < this.ROWS; r++) {
      let c = 0;
      while (c < this.COLS) {
        if (!solid(this.cell(c, r))) { c++; continue; }
        const start = c;
        while (c < this.COLS && solid(this.cell(c, r))) c++;
        const w = (c - start) * T;
        const body = this.add.rectangle(start * T + w / 2, r * T + T / 2, w, T);
        this.physics.add.existing(body, true);
        this.walls.add(body);
      }
    }
  }

  addObjects() {
    const place = (group, c, r, texKey, frame) => {
      const { x, y } = this.pos(c, r);
      const s = group.create(x, y, texKey, frame).setScale(CONFIG.SCALE).setDepth(3);
      s.refreshBody();
      return s;
    };
    this.rows.forEach((row, r) => [...row].forEach((ch, c) => {
      const def = LEGEND[ch];
      if (!def || !def.obj) return;
      const { x, y } = this.pos(c, r);
      switch (def.obj) {
        case 'robotStart': this.spawns.robot = { x, y, col: c, row: r }; break;
        case 'car':        this.spawns.cars.push({ x, y, col: c, row: r, dir: def.dir }); break;
        case 'depot':      place(this.depot, c, r, SHEET_KEY, FRAMES.box); break;
        case 'battery':    place(this.batteries, c, r, 'w-battery'); break;
        case 'coin':       place(this.coins, c, r, 'w-coin'); break;
        case 'puddle':     place(this.puddles, c, r, 'w-puddle'); break;
        case 'cone':       place(this.obstacles, c, r, 'w-cone').setData('kind', 'cone'); break;
        case 'barrier':    place(this.obstacles, c, r, SHEET_KEY, FRAMES.barrier).setData('kind', 'barrier'); break;
        case 'center':     place(this.center, c, r, 'w-flag'); break;
        case 'destination': {
          const info = this.level.destinations[def.id];
          const d = place(this.destinations, c, r, 'w-marker').setTint(DEST_COLORS[info.color] ?? 0xffffff);
          d.setData({ id: def.id, type: info.type, color: info.color, delivered: false });
          this.add.text(x, y, def.id, {
            fontFamily: 'monospace', fontSize: '22px', color: '#ffffff', stroke: '#000000', strokeThickness: 4,
          }).setOrigin(0.5).setDepth(4);
          break;
        }
      }
    }));
  }

  // رسومات بسيطة بالكود للكائنات اللي ما لها بلاطة
  makeTextures() {
    if (this.textures.exists('w-coin')) return;
    const S = CONFIG.TILE, h = S / 2;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const bake = (k) => { g.generateTexture(k, S, S); g.clear(); };
    g.fillStyle(0x3b8fd9, 0.85); g.fillEllipse(h, h + 1, S - 2, S * 0.6); bake('w-puddle');
    g.fillStyle(0xff7a1a); g.fillTriangle(h, 1, 3, S - 3, S - 3, S - 3);
    g.fillStyle(0xffffff); g.fillRect(h - 3, h, 6, 2); bake('w-cone');
    g.fillStyle(0x222222); g.fillRect(4, 3, S - 8, S - 5);
    g.fillStyle(0x4cff6a); g.fillRect(5, 6, S - 10, S - 9);
    g.fillStyle(0xcccccc); g.fillRect(h - 2, 1, 4, 2); bake('w-battery');
    g.fillStyle(0xffc928); g.fillCircle(h, h, h - 3); bake('w-coin');
    g.lineStyle(2, 0xffffff); g.strokeRect(1, 1, S - 2, S - 2); bake('w-marker');
    g.fillStyle(0xffffff); g.fillRect(3, 2, 2, S - 3);
    g.fillStyle(0xff3355); g.fillTriangle(5, 2, S - 2, 5, 5, 9); bake('w-flag');
    g.fillStyle(0xffffff); g.fillTriangle(S - 2, h, 3, 3, 3, S - 3); bake('w-arrow');
    g.destroy();
  }

  // ------------------------------------------------ أدوات المطوّر
  setupDebug() {
    const grid = this.add.graphics().setDepth(10).setVisible(false);
    grid.lineStyle(1, 0xffffff, 0.15);
    for (let c = 0; c <= this.COLS; c++) grid.lineBetween(c * T, 0, c * T, this.ROWS * T);
    for (let r = 0; r <= this.ROWS; r++) grid.lineBetween(0, r * T, this.COLS * T, r * T);
    grid.fillStyle(0xff3c3c, 0.3);
    this.walls.getChildren().forEach((b) => grid.fillRect(b.x - b.width / 2, b.y - b.height / 2, b.width, b.height));

    const ang = { right: 0, down: 90, left: 180, up: 270 };
    this.spawns.cars.forEach((s) => this.add.image(s.x, s.y, 'w-arrow')
      .setScale(CONFIG.SCALE).setAngle(ang[s.dir]).setTint(0xffee55).setAlpha(0.7).setDepth(5));

    const info = this.add.text(10, 10, '', {
      fontFamily: 'monospace', fontSize: '16px', color: '#88ffcc', backgroundColor: '#000000aa', padding: { x: 6, y: 3 },
    }).setScrollFactor(0).setDepth(100);

    this.input.keyboard.on('keydown-G', () => grid.setVisible(!grid.visible));
    this.input.keyboard.on('keydown-N', () => this.nextLevel());
    this.input.keyboard.on('keydown-B', () => this.goToLevel(this.levelIndex - 1));
    this.input.on('pointermove', (p) => {
      const c = Math.floor(p.worldX / T), r = Math.floor(p.worldY / T);
      const ch = this.cell(c, r);
      if (ch !== undefined) info.setText(`L${this.levelIndex + 1}  (${c}, ${r}) '${ch}'`);
    });
  }

  spawnTestRobot() {
    const { x, y } = this.spawns.robot;
    const r = this.physics.add.sprite(x, y, SHEET_KEY, FRAMES.robot).setScale(CONFIG.SCALE).setDepth(4);
    r.body.setSize(CONFIG.TILE * 0.7, CONFIG.TILE * 0.7, true);
    r.setCollideWorldBounds(true);
    this.physics.add.collider(r, this.walls);
    this.physics.add.collider(r, this.obstacles);
    this.cameras.main.startFollow(r, true, 0.15, 0.15);
    this.testRobot = r;
    this.cursors = this.input.keyboard.createCursorKeys();
  }

  update() {
    if (!this.testRobot) return;
    const s = 250, k = this.cursors;
    this.testRobot.setVelocity(
      (k.left.isDown ? -s : 0) + (k.right.isDown ? s : 0),
      (k.up.isDown ? -s : 0) + (k.down.isDown ? s : 0),
    );
  }
}

export { GameScene };
 